// Camera -> worker (hand + arm) -> relief map -> material shader.
const MATERIALS = [['1_glass', 'Glass'], ['2_silk', 'Silk'], ['3_bismuth', 'Bismuth'],
  ['4_silicon', 'Silicon'], ['5_ice', 'Ice'], ['6_fire', 'Fire']];
const VERSION = new URL(import.meta.url).search; // the ?v= from index.html, reused for the worker and shaders
const $ = (id) => document.getElementById(id);
const canvas = $('view'), video = $('cam');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
const state = { mat: 0, prev: -1, sweep: 9, light: [0.35, 0.25], split: 0, time: null, hands: 0, ready: false, frames: 0, weak: false, hits: 0 };
const SWEEP_FROM = -2.2, SWEEP_TO = 2.6, GW = 640, GH = 360;
let W = 1280, HH = 720, aspect = 16 / 9, worker, busy = false, reset = 1, lost = 0, det = [], prog = {}, T = {}, pts = new Float32Array(126), scale = 0.22;

// ---------- One Euro filter: steadies the landmarks without adding lag to fast moves
const filt = [];
function euro(i, x, dt) {
  const f = filt[i] || (filt[i] = { x, d: 0 });
  const al = (c) => { const r = 1 / (2 * Math.PI * c); return 1 / (1 + r / dt); };
  const d = (x - f.x) / dt; f.d += al(1) * (d - f.d);
  f.x += al(1.6 + 4 * Math.abs(f.d)) * (x - f.x); return f.x;
}

// ---------- WebGL helpers
function compile(type, src, name) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(s));
  return s;
}
function link(vs, fs, name) {
  const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, vs, 'quad'));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs, name)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, k); }
  return { p, u };
}
function tex(w, h, kind = 'rgba8', mips = false) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  const f = { rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], half: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] }[kind];
  gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, f[0], w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { t, w, h };
}
function target(w, h, kind, mips) {
  const o = tex(w, h, kind, mips); o.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, o.fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Your browser does not support this image type.');
  return o;
}
function draw(pr, dst, set, samplers) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null);
  gl.viewport(0, 0, dst ? dst.w : canvas.width, dst ? dst.h : canvas.height);
  gl.useProgram(pr.p);
  gl.uniform1f(pr.u.uFlip, dst ? 0 : 1);
  gl.uniform2f(pr.u.uCover, ...(dst ? [1, 1] : cover()));
  let i = 0;
  for (const k in samplers) if (pr.u[k]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, samplers[k].t); gl.uniform1i(pr.u[k], i++); }
  if (set) set(pr.u);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function cover() { const a = canvas.width / canvas.height; return a > aspect ? [1, aspect / a] : [a / aspect, 1]; }
function mip(o) { gl.bindTexture(gl.TEXTURE_2D, o.t); gl.generateMipmap(gl.TEXTURE_2D); }

async function setupGL() {
  if (!gl) throw new Error('Your browser does not support WebGL2.');
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('Your graphics card does not support this effect.');
  const get = async (f) => { const r = await fetch('shaders/' + f + VERSION); if (!r.ok) throw new Error('Missing shaders/' + f); return r.text(); };
  const [vs, common, ...rest] = await Promise.all(['quad.vert', 'common.glsl', 'refine.frag', 'blur.frag', 'geometry.frag', 'plate.frag', 'background.frag',
    ...MATERIALS.map((m) => 'materials/' + m[0] + '.glsl')].map(get));
  ['refine', 'blur', 'geometry', 'plate', 'background'].forEach((n, i) => { prog[n] = link(vs, rest[i], n); });
  MATERIALS.forEach((m, i) => { prog[m[0]] = link(vs, (m[0] === '6_fire' ? common.replace('precision highp float;', '#define SPILLS\nprecision highp float;') : common) + rest[5 + i], m[0]); });
  gl.bindVertexArray(gl.createVertexArray()); gl.disable(gl.DEPTH_TEST);
}
function setupTargets(w, h) {
  W = w; HH = h; aspect = w / h; reset = 1;
  T = { video: tex(w, h, 'rgba8', true), raw: tex(256, 144, 'r8'), mask: target(GW, GH, 'rgba8'), tmp: target(320, 180, 'rgba8'),
    b1: target(320, 180, 'rgba8'), b2: target(320, 180, 'rgba8'), b3: target(320, 180, 'rgba8'),
    geo: target(GW, GH, 'half'), gtmp: target(GW, GH, 'half'), gout: target(GW, GH, 'half'),
    pa: target(w, h, 'rgba8', true), pb: target(w, h, 'rgba8', true) };
}

// ---------- One detection result -> updated textures
function ingest(r) {
  if (r.frame.width !== W || r.frame.height !== HH || !T.video) setupTargets(r.frame.width, r.frame.height);
  gl.bindTexture(gl.TEXTURE_2D, T.video.t);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, r.frame); r.frame.close(); mip(T.video);
  gl.bindTexture(gl.TEXTURE_2D, T.raw.t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, r.MW, r.MH, gl.RED, gl.UNSIGNED_BYTE, r.mask);

  const now = performance.now(), dt = Math.min(0.2, Math.max(0.008, (now - (ingest.t || now - 33)) / 1000)); ingest.t = now;
  // Keep each hand in the same slot so filters and textures do not swap.
  let L = r.marks.slice(0, 2);
  if (L.length === 2 && state.hands === 2) {
    const d = (a, s) => Math.hypot(a[9][0] * aspect - pts[s * 63 + 27], a[9][1] - pts[s * 63 + 28]);
    if (d(L[0], 1) + d(L[1], 0) < d(L[0], 0) + d(L[1], 1)) L = [L[1], L[0]];
  }
  if (L.length !== state.hands) filt.length = 0;
  L.forEach((hand, h) => hand.forEach((p, i) => {
    const o = (h * 21 + i) * 3;
    pts[o] = euro(o, p[0] * aspect, dt); pts[o + 1] = euro(o + 1, p[1], dt); pts[o + 2] = euro(o + 2, p[2] * aspect, dt);
  }));
  state.hands = L.length; state.weak = r.weak; if (L.length) state.hits++;
  if (L.length) { scale = 0; for (let h = 0; h < L.length; h++) scale = Math.max(scale, Math.hypot(pts[h * 63] - pts[h * 63 + 27], pts[h * 63 + 1] - pts[h * 63 + 28])); scale = Math.max(scale, 0.03); }

  gl.disable(gl.BLEND);
  draw(prog.refine, T.mask, (u) => gl.uniform2f(u.uMaskSize, r.MW, r.MH), { uVideo: T.video, uMaskRaw: T.raw });
  const blur = (src, dst, tmp, k) => {
    draw(prog.blur, tmp, (u) => gl.uniform2f(u.uDir, k / tmp.w, 0), { uTex: src });
    draw(prog.blur, dst, (u) => gl.uniform2f(u.uDir, 0, k / tmp.h), { uTex: tmp });
  };
  // Blur sizes follow the hand, so near and far hands look equally round.
  const k = Math.min(2.2, Math.max(0.5, scale / 0.22));
  blur(T.mask, T.b1, T.tmp, 0.8 * k); blur(T.b1, T.b2, T.tmp, 1.7 * k); blur(T.b2, T.b3, T.tmp, 3.4 * k);
  draw(prog.geometry, T.geo, (u) => { gl.uniform1f(u.uAspect, aspect); gl.uniform1i(u.uHands, state.hands); gl.uniform3fv(u.uPts, pts); },
    { uMask: T.mask, uB1: T.b1, uB2: T.b2, uB3: T.b3 });
  blur(T.geo, T.gout, T.gtmp, 0.32 * k);
  [T.pa, T.pb] = [T.pb, T.pa];
  draw(prog.plate, T.pa, (u) => gl.uniform1f(u.uReset, reset), { uVideo: T.video, uPrev: T.pb, uB2: T.b2 }); mip(T.pa); reset = 0;

  det.push(now); while (det.length && now - det[0] > 1000) det.shift();
  state.handMs = r.handMs; state.segMs = r.segMs;
  lost = L.length ? 0 : lost + 1; $('hint').hidden = lost < 20 || !state.ready;
}

function render(t) {
  requestAnimationFrame(render);
  const dpr = Math.min(devicePixelRatio || 1, 2), cw = Math.round(innerWidth * dpr), ch = Math.round(innerHeight * dpr);
  const cap = Math.min(1, 1920 / cw); const w = Math.round(cw * cap), h = Math.round(ch * cap);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  if (!T.video) return;
  state.frames++;
  gl.disable(gl.BLEND); draw(prog.background, null, null, { uVideo: T.video });
  if (state.hands) {
    if (state.sweep < SWEEP_TO) { state.sweep += Math.min(0.05, (t - (render.t || t)) / 1000) * 6; if (state.sweep >= SWEEP_TO) { state.prev = -1; state.sweep = 9; } }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const go = (i, wave) => draw(prog[MATERIALS[i][0]], null, (u) => {
      gl.uniform2f(u.uGeoSize, GW, GH); gl.uniform2f(u.uLight, ...state.light); gl.uniform1f(u.uAspect, aspect);
      gl.uniform1f(u.uTime, state.time ?? t / 1000); gl.uniform1f(u.uScale, scale); gl.uniform1i(u.uHands, state.hands);
      gl.uniform3fv(u.uPts, pts); gl.uniform2f(u.uWave, wave[0], wave[1]); gl.uniform1f(u.uSplit, state.split ? 0.5 : -1);
    }, { uVideo: T.video, uGeo: T.gout, uPlate: T.pa, uB1: T.b1, uB2: T.b2, uB3: T.b3 });
    if (state.prev >= 0) { go(state.prev, [state.sweep, -1]); go(state.mat, [state.sweep, 1]); }
    else go(state.mat, [9, 1]);
    gl.disable(gl.BLEND);
  }
  render.t = t;
}

// ---------- Camera loop: send a new frame only when the worker is free
let fresh = false;
function pump() { fresh = true; send(); (video.requestVideoFrameCallback ? video.requestVideoFrameCallback.bind(video) : requestAnimationFrame)(pump); }
function send() {
  if (!busy && fresh && video.readyState >= 2 && video.videoWidth) {
    busy = true; fresh = false;
    createImageBitmap(video).then((b) => worker.postMessage({ type: 'frame', bitmap: b, t: performance.now(), mirror: true }, [b])).catch(() => { busy = false; });
  }
}
function pick(i) { if (i === state.mat || i < 0 || i >= MATERIALS.length) return; state.prev = state.mat; state.mat = i; state.sweep = SWEEP_FROM; paint(); }
function paint() { [...$('bar').children].forEach((b, i) => b.setAttribute('aria-pressed', i === state.mat)); }
function say(t) { $('status').textContent = t; }

let rec = null;
function record(btn) {
  if (rec) { rec.stop(); return; }
  const type = ['video/mp4;codecs=avc1.640028', 'video/webm;codecs=vp9', 'video/webm'].find((x) => window.MediaRecorder && MediaRecorder.isTypeSupported(x));
  if (!type) { $('fps').textContent = 'This browser cannot record'; return; }
  const parts = []; rec = new MediaRecorder(canvas.captureStream(60), { mimeType: type, videoBitsPerSecond: 16e6 });
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  rec.onstop = () => {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob(parts, { type }));
    a.href = url; a.download = 'material-midas.' + (type.includes('mp4') ? 'mp4' : 'webm'); a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000); rec = null; btn.classList.remove('on'); btn.textContent = 'Record';
  };
  rec.start(500); btn.classList.add('on'); btn.textContent = 'Stop';
}
function act(what) {
  if (what === 'split') state.split ^= 1;
  if (what === 'hide') document.body.classList.toggle('clean');
  if (what === 'record') record(document.querySelector('[data-do=record]'));
}

async function start() {
  const btn = $('go'); btn.disabled = true;
  try {
    if (!navigator.mediaDevices) throw new Error('The camera needs https or localhost.');
    say('Asking for camera permission…');
    video.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: 'user' } });
    await video.play();
    say('Preparing materials…'); if (!prog.refine) await setupGL();
    say('Loading the hand detector (about 40 MB the first time)…');
    await new Promise((ok, no) => {
      worker = new Worker(new URL('worker.js' + VERSION, import.meta.url), { type: 'module' });
      worker.onerror = (e) => no(new Error(e.message || 'The detector could not start.'));
      worker.onmessage = ({ data }) => {
        if (data.type === 'ready') ok();
        else if (data.type === 'result') { busy = false; send(); ingest(data); }
        else if (data.type === 'error') { busy = false; state.error = data.message; no(new Error(data.message)); }
      };
      worker.postMessage({ type: 'init' });
    });
    state.ready = true; $('start').hidden = true; $('bar').hidden = $('tools').hidden = false;
    pump(); requestAnimationFrame(render);
  } catch (e) {
    btn.disabled = false;
    const m = { NotAllowedError: 'Camera permission was denied. Allow it in your browser and try again.', NotFoundError: 'No camera was found.', NotReadableError: 'Another app is using the camera.' };
    say(m[e.name] || 'Could not start: ' + e.message); state.error = e.message;
    if (video.srcObject) video.srcObject.getTracks().forEach((k) => k.stop());
  }
}

MATERIALS.forEach(([, name], i) => {
  const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<kbd>${i + 1}</kbd>${name}`; b.onclick = () => pick(i); $('bar').append(b);
});
paint(); $('go').onclick = start;
document.querySelectorAll('[data-do]').forEach((b) => { b.onclick = () => act(b.dataset.do); });
addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^[1-6]$/.test(e.key)) pick(+e.key - 1);
  const k = { s: 'split', r: 'record', h: 'hide' }[e.key.toLowerCase()]; if (k && state.ready) act(k);
});
addEventListener('pointermove', (e) => { const c = cover(); state.light = [0.5 + (e.clientX / innerWidth - 0.5) * c[0], 0.5 + (e.clientY / innerHeight - 0.5) * c[1]]; });
setInterval(() => { if (state.ready) { $('fps').textContent = `${state.frames} fps · ${det.length} hand/s`; state.fps = state.frames; state.det = det.length; state.frames = 0; } }, 1000);
window.__MIDAS__ = { state, pick, setLight: (x, y) => { state.light = [x, y]; } };
