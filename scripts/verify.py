#!/usr/bin/env python3
"""Runs the real page in Chrome with a video file as the webcam. Usage: verify.py CAMERA.mjpeg [OUTDIR]"""
import functools, http.server, json, pathlib, socketserver, sys, threading
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
CAM = pathlib.Path(sys.argv[1]).resolve()
OUT = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "verification"
OUT.mkdir(parents=True, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript", ".wasm": "application/wasm"}
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Q, directory=str(ROOT)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors, external, report = [], [], {}
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--use-gl=angle", "--use-angle=metal", "--ignore-gpu-blocklist",
        "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", f"--use-file-for-fake-video-capture={CAM}"])
    pg = b.new_page(viewport={"width": 1280, "height": 720})
    pg.on("pageerror", lambda e: errors.append("PAGE " + str(e)))
    pg.on("console", lambda m: errors.append("CONSOLE " + m.text) if m.type == "error" else None)
    pg.on("request", lambda r: external.append(r.url) if not r.url.startswith(("http://127.0.0.1", "blob:", "data:")) else None)
    pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html")
    pg.screenshot(path=str(OUT / "0_start.png"))
    pg.click("#go")
    try:
        pg.wait_for_function("()=>window.__MIDAS__.state.ready||window.__MIDAS__.state.error", timeout=60000)
        report["start_error"] = pg.evaluate("window.__MIDAS__.state.error||null")
        pg.wait_for_function("()=>window.__MIDAS__.state.hits>30", timeout=40000)
        for i, name in enumerate(["glass", "silk", "bismuth", "silicon", "ice", "fire"]):
            pg.keyboard.press(str(i + 1)); pg.wait_for_timeout(1500)
            pg.wait_for_function("()=>window.__MIDAS__.state.hands>0", timeout=15000)
            pg.mouse.move(480, 180); pg.wait_for_timeout(2300)
            pg.wait_for_function("()=>window.__MIDAS__.state.hands>0", timeout=15000)
            pg.screenshot(path=str(OUT / f"{i+1}_{name}.png"))
            report[name] = pg.evaluate("({fps:__MIDAS__.state.fps,detections:__MIDAS__.state.det,handMs:Math.round(__MIDAS__.state.handMs),segMs:Math.round(__MIDAS__.state.segMs),hands:__MIDAS__.state.hands,weak:__MIDAS__.state.weak,mat:__MIDAS__.state.mat})")
    except Exception as e:
        errors.append("TEST " + str(e)[:300]); pg.screenshot(path=str(OUT / "fail.png"))
        report["status"] = pg.evaluate("document.getElementById('status').textContent")
    b.close()
report["errors"] = errors; report["external_requests"] = external
(OUT / "report.json").write_text(json.dumps(report, indent=1, ensure_ascii=False)); print(json.dumps(report, indent=1, ensure_ascii=False))
