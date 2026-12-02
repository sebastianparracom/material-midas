# Material Midas

**Try it: https://sebastianparracom.github.io/material-midas/**

Your hand and bare arm change material live, in front of your webcam. It runs in the browser, with no API keys. The video never leaves your device.

## Run it locally

```bash
python3 -m http.server 8137
```

Open http://localhost:8137 and click **Turn on camera**.

## Controls

| Key | What it does |
|---|---|
| `1` to `6` | Glass, silk, bismuth, silicon/OLED, ice, fire |
| Cursor | Moves the light |
| `S` | Compare: half real, half material |
| `R` | Records a video of the screen |
| `H` | Hides the buttons |

## For the best result

- Keep your arm bare. A long sleeve counts as clothing and does not change.
- At the start, keep your hand out of view for two seconds. The page learns your background, so glass and ice look see-through.
- Use good light and a background that does not match your skin color.

## How it works

1. `js/worker.js` finds the hand (21 points) and the skin with MediaPipe. It limits each finger to its own width and follows the arm from the wrist, so it does not take your face.
2. `shaders/refine.frag` sharpens the edge, and `shaders/geometry.frag` builds the 3D shape.
3. `shaders/plate.frag` remembers the background behind the hand.
4. `shaders/materials/` draws the chosen material.

## Where each material comes from

| Material | Study in [glsl-studies](https://github.com/gokayfem/glsl-studies) |
|---|---|
| Glass | `ceramics/06` |
| Silk | `textiles/06` + `fibres/03` |
| Bismuth | `minerals/13` |
| Silicon/OLED | `electronics/04` + `electronics/01` |
| Ice | `ice/03` + `ceramics/07` |
| Fire | `thermal/06` + `thermal/05` |

The studies are full scenes, so their formulas were adapted to a hand. They are not exact copies.

## Measured

Chrome on an Apple M2 Pro, 1280×720, with a video file as the webcam: 60 frames per second. The hand updated 25 to 29 times per second locally, and 18 to 30 on the public site. There were no errors and no calls to other servers.

Not tested yet: a real phone.

To repeat the test, run `scripts/verify.py VIDEO.mjpeg` (needs Python with Playwright, and Chrome).

## Publish it

These are static files, so any host with https works. Browsers block the camera without https, except on localhost.

Credits and licenses: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
