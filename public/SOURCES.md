# DRONEX — Dataset & Model Sources

Rendered verbatim in the console footer (step 11). Keep this file honest:
a source is listed only if the console actually uses it.

## Detector

- **YOLOv11x — doguilmak** (MIT licence)
  Source: https://github.com/doguilmak/YOLOv11
  Weights live under `public/models/` as four INT8 parts. Detection runs
  on the server (POST /api/detect) via onnxruntime-node (MIT),
  wired by lib/detect-server.ts. The browser never downloads the model:
  only the selected keyframe is sent for detection, the video stays on
  the device, and nothing is stored unless a case is saved.

## Drone specifications

- **Local spec DB**, served by `GET /api/models` (backend agent).
  Every model row carries its own `source_url`, `source_dataset` and
  `license`. A row without a source is shown as such — never backfilled.

## Map

- **OpenStreetMap tiles**, © OpenStreetMap contributors (ODbL).
  Tile endpoint: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`.
  No other tile CDN is used.

## OCR (when wired)

- **Tesseract.js**, Apache-2.0. Output is labelled INFERENCE at best.

## Keyframes (when wired)

- **ffmpeg.wasm**, MIT. Until then the browser canvas fallback in
  lib/stubs.ts extracts real frames from the uploaded file.

## What is NOT used

- No generative AI anywhere in the analysis pipeline.
- No AI geolocation. Routes are EXIF, shadow, landmark — plus
  analyst-entered coordinates.
- No reverse-image search as a primary route. Google Lens / Yandex Images /
  TinEye are a fallback the analyst drives by hand, and any match found
  that way is INFERENCE until a spec source confirms it.
