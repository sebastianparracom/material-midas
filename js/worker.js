// Finds hands and bare arms. Runs off the main thread; the video never leaves this device.
import { FilesetResolver, HandLandmarker, ImageSegmenter } from '../vendor/mediapipe/vision_bundle.mjs';

const MW = 256, MH = 144;            // working mask size (16:9)
const BODY_SKIN = 2, FACE_SKIN = 3, OTHERS = 5;
const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17],[0,9],[0,13]];
let hands, seg, full, fctx, small, sctx, lastT = 0;

async function init() {
  const base = new URL('../', import.meta.url).href;
  const fs = await FilesetResolver.forVisionTasks(base + 'vendor/mediapipe/wasm', true);
  // MediaPipe clears this factory after each task, and a cached import() does not set it again.
  const factory = (await import(base + 'vendor/mediapipe/wasm/vision_wasm_module_internal.js')).default;
  const open = (Cls, file, extra) => {
    const go = (delegate) => {
      self.ModuleFactory = factory;
      return Cls.createFromOptions(fs, {
        baseOptions: { modelAssetPath: base + 'models/' + file, delegate }, runningMode: 'VIDEO', ...extra });
    };
    return go('GPU').catch((err) => { console.warn('GPU not available, using CPU:', err); return go('CPU'); });
  };
  hands = await open(HandLandmarker, 'hand_landmarker.task', { numHands: 2,
    minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
  seg = await open(ImageSegmenter, 'selfie_multiclass_256x256.tflite',
    { outputConfidenceMasks: true, outputCategoryMask: false });
  small = new OffscreenCanvas(MW, MH);
  sctx = small.getContext('2d', { alpha: false });
  postMessage({ type: 'ready' });
}

// Finger and palm thickness as a share of palm length, per joint (wrist = 0).
const RADII = [0.27, 0.23, 0.17, 0.135, 0.115, 0.18, 0.125, 0.11, 0.095, 0.18, 0.125, 0.11, 0.095,
  0.175, 0.12, 0.105, 0.09, 0.17, 0.11, 0.095, 0.085];
const PALM = [0, 1, 5, 9, 13, 17];
const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Distance to the hand measured in finger widths: 0 on the bone, 1 at the skin, above 1 outside.
function handField(L, aspect, near) {
  const k = MW / MH / aspect;                       // mask pixels may not be square
  const P = L.map((p) => [p.x * MW, p.y * MH * k]); // x,y now share one unit
  const dist = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]);
  const s = Math.max(dist(0, 9), dist(5, 17) * 1.2, 2); // palm width helps when the hand points at the camera
  const R = s * 0.5;
  let x0 = MW, y0 = 1e9, x1 = 0, y1 = -1e9;
  for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const px0 = Math.max(0, Math.floor(x0 - R)), px1 = Math.min(MW - 1, Math.ceil(x1 + R));
  const py0 = Math.max(0, Math.floor((y0 - R) / k)), py1 = Math.min(MH - 1, Math.ceil((y1 + R) / k));
  const bones = BONES.map(([a, b]) => {
    const dx = P[b][0] - P[a][0], dy = P[b][1] - P[a][1];
    return { x: P[a][0], y: P[a][1], dx, dy, inv: 1 / (dx * dx + dy * dy + 1e-6), r0: s * RADII[a], dr: s * (RADII[b] - RADII[a]) };
  });
  for (let j = py0; j <= py1; j++) for (let x = px0; x <= px1; x++) {
    const y = j * k; let best = 81;
    for (let n = 0; n < bones.length; n++) {
      const B = bones[n], ex = x - B.x, ey = y - B.y;
      let t = (ex * B.dx + ey * B.dy) * B.inv; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ex - B.dx * t, qy = ey - B.dy * t, r = B.r0 + B.dr * t, d = (qx * qx + qy * qy) / (r * r);
      if (d < best) best = d;
    }
    if (best > 3.7) continue;                       // too far away to matter
    best = Math.sqrt(best);
    let inside = false;                             // the palm is solid
    for (let m = 0, n = PALM.length - 1; m < PALM.length; n = m++) {
      const A = P[PALM[m]], B = P[PALM[n]];
      if ((A[1] > y) !== (B[1] > y) && x < (B[0] - A[0]) * (y - A[1]) / (B[1] - A[1]) + A[0]) inside = !inside;
    }
    if (inside) best = Math.min(best, 0.4);
    const i = j * MW + x; if (best < near[i]) near[i] = best;
  }
  // Forearm starts at the wrist and points away from the palm (average of the knuckles).
  const mx = (P[5][0] + P[9][0] + P[13][0] + P[17][0]) / 4, my = (P[5][1] + P[9][1] + P[13][1] + P[17][1]) / 4;
  const l = Math.hypot(P[0][0] - mx, P[0][1] - my) + 1e-6;
  return { k, s, x: P[0][0], y: P[0][1], ux: (P[0][0] - mx) / l, uy: (P[0][1] - my) / l };
}

// Walks from the wrist along bare skin, re-centring and measuring the width at each step.
function followArm(a, body, face, prob) {
  const at = (x, y) => {
    const i = Math.round(x), j = Math.round(y / a.k);
    if (i < 0 || j < 0 || i >= MW || j >= MH) return 0;
    const n = j * MW + i; return body[n] * (1 - face[n]);
  };
  const s = a.s, step = 0.14 * s;
  let x = a.x, y = a.y, dir = Math.atan2(a.uy, a.ux), hw = 0.34 * s, gone = 0;
  const nodes = [];
  for (let n = 0; n < 60; n++) {
    // Measure skin on each side, never much wider than the step before: a neck next to the arm stays out.
    const px = -Math.sin(dir), py = Math.cos(dir), cap = Math.min(0.62 * s, hw * 1.12);
    const extent = (sign) => { let d = 0; while (d < cap && at(x + px * sign * (d + 1), y + py * sign * (d + 1)) > 0.4) d++; return d; };
    const p = extent(1), m = extent(-1), mid = (p - m) / 2;
    if (n > 0) { x += px * mid; y += py * mid; hw = Math.max(0.16 * s, Math.min(cap, (p + m) / 2)); }
    nodes.push([x, y, hw + 1]);
    // Choose the direction with the most skin ahead. A forearm barely bends; after the elbow it can.
    const range = gone < 1.5 * s ? 0.35 : 1.25; let best = 0, pick = dir;
    for (let q = -8; q <= 8; q++) {
      const off = q / 8 * range, c = Math.cos(dir + off), d = Math.sin(dir + off); let sum = 0;
      for (let r = 1; r <= 5; r++) sum += at(x + c * s * 0.1 * r, y + d * s * 0.1 * r);
      const score = sum / 5 - 0.10 * Math.abs(off); if (score > best) { best = score; pick = dir + off; }
    }
    if (best < 0.35) break;
    dir += (pick - dir) * 0.6; x += Math.cos(dir) * step; y += Math.sin(dir) * step; gone += step;
    if (x < -hw || x > MW + hw || y < -hw || y > MH * a.k + hw) break;
  }
  // Extend the last node so the arm reaches its natural end.
  const l = nodes[nodes.length - 1]; nodes.push([l[0] + Math.cos(dir) * 0.45 * s, l[1] + Math.sin(dir) * 0.45 * s, l[2]]);
  for (let n = 1; n < nodes.length; n++) {
    const A = nodes[n - 1], B = nodes[n], R = Math.max(A[2], B[2]) * 1.2 + 1;
    const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0]) - R)), x1 = Math.min(MW - 1, Math.ceil(Math.max(A[0], B[0]) + R));
    const y0 = Math.max(0, Math.floor((Math.min(A[1], B[1]) - R) / a.k)), y1 = Math.min(MH - 1, Math.ceil((Math.max(A[1], B[1]) + R) / a.k));
    const dx = B[0] - A[0], dy = B[1] - A[1], q = dx * dx + dy * dy + 1e-6;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const t = Math.max(0, Math.min(1, ((i - A[0]) * dx + (j * a.k - A[1]) * dy) / q)), w = A[2] + (B[2] - A[2]) * t;
      const d = Math.hypot(i - A[0] - dx * t, j * a.k - A[1] - dy * t), v = body[j * MW + i] * (1 - face[j * MW + i]) * (1 - ramp(w, w * 1.15 + 1, d));
      if (v > prob[j * MW + i]) prob[j * MW + i] = v;
    }
  }
}

// The hand is limited to its own skeleton, the arm to skin that leaves through the wrist.
// Face skin is never accepted outside the finger shape.
function buildMask(conf, marks, aspect) {
  const N = MW * MH, prob = new Float32Array(N), out = new Uint8Array(N), near = new Float32Array(N).fill(9);
  const arms = marks.map((L) => handField(L, aspect, near));
  const body = conf[BODY_SKIN], face = conf[FACE_SKIN], oth = conf[OTHERS];
  let core = 0, hit = 0;
  for (let i = 0; i < N; i++) if (near[i] < 0.6) { core++; if (body[i] + face[i] + oth[i] > 0.5) hit++; }
  const weak = core > 0 && hit / core < 0.45;       // the skin model missed the hand: trust the skeleton
  for (let i = 0; i < N; i++) {
    const d = near[i]; if (d > 1.9) continue;
    // Inside the fingers any skin counts. Near the edge only "body skin" does, and it fades out beyond it.
    const shape = 1 - ramp(0.8, 1.05, d), reach = 1 - ramp(1.08, 1.32, d);
    const skin = Math.min(1, body[i] + (face[i] + oth[i]) * shape);
    prob[i] = Math.max(weak ? shape : 0, Math.min(skin * reach, 1), (1 - ramp(0.35, 0.7, d)) * 0.9);
  }
  const seen = new Uint8Array(N), stack = [];
  for (const a of arms) followArm(a, body, face, prob);
  for (let i = 0; i < N; i++) if (near[i] < 0.7) { seen[i] = 1; stack.push(i); }
  while (stack.length) {
    const i = stack.pop(), x = i % MW;
    const go = (j) => { if (!seen[j] && prob[j] > 0.3) { seen[j] = 1; stack.push(j); } };
    if (x > 0) go(i - 1); if (x < MW - 1) go(i + 1); if (i >= MW) go(i - MW); if (i < N - MW) go(i + MW);
  }
  for (let i = 0; i < N; i++) if (seen[i]) out[i] = Math.min(255, prob[i] * 255);
  return { mask: out, weak };
}

function process(bitmap, t, mirror) {
  const W = bitmap.width, H = bitmap.height;
  if (!full || full.width !== W || full.height !== H) {
    full = new OffscreenCanvas(W, H); fctx = full.getContext('2d', { alpha: false });
  }
  fctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? W : 0, 0);
  fctx.drawImage(bitmap, 0, 0); bitmap.close();
  t = Math.max(t, lastT + 1); lastT = t;
  const a = performance.now();
  const marks = hands.detectForVideo(full, t).landmarks;
  const b = performance.now();
  let res = { mask: new Uint8Array(MW * MH), weak: false };
  if (marks.length) {                  // nothing to cut out when no hand is visible
    sctx.drawImage(full, 0, 0, MW, MH);
    seg.segmentForVideo(small, t, (r) => {
      const M = r.confidenceMasks, pickLayer = (i) => M[i].getAsFloat32Array();
      res = buildMask({ [BODY_SKIN]: pickLayer(BODY_SKIN), [FACE_SKIN]: pickLayer(FACE_SKIN), [OTHERS]: pickLayer(OTHERS) }, marks, W / H);
    });
  }
  const c = performance.now();
  const frame = full.transferToImageBitmap();
  postMessage({ type: 'result', frame, mask: res.mask, weak: res.weak, MW, MH,
    marks: marks.map((L) => L.map((p) => [p.x, p.y, p.z])), handMs: b - a, segMs: c - b },
  [frame, res.mask.buffer]);
}

onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') init().catch((err) => postMessage({ type: 'error', message: String(err && err.message || err) }));
  else if (m.type === 'frame') {
    try { process(m.bitmap, m.t, m.mirror); }
    catch (err) { postMessage({ type: 'error', message: String(err && err.message || err) }); }
  }
};
