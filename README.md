# DRONEX — drone-intelligence console

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

An integrated drone-intelligence dashboard. Video in, evidence out:
upload a video, extract keyframes, detect the drone, identify the make and
model against a sourced spec database, geolocate the capture, and draw an
**origin radius** — a bound on where the drone could have launched from,
never a pinpoint.

No generative AI anywhere in the analysis. No SDR, RF, or interception of
any kind. Public sources only. Every claim carries a claim-strength label
and a source; unknown numbers stay `null`, never guessed.

## Workflow

1. **Video in** — upload a video (or a DJI / Litchi flight log). The video
   hash (SHA-256) is recorded with the case for chain of custody.
2. **Keyframes** — ffmpeg.wasm extracts scene-change keyframes in the
   browser (canvas fallback if ffmpeg fails to load). Nothing is uploaded
   to a server for this step.
3. **Detection** — YOLOv11x (single class: `drone`) runs server-side via
   onnxruntime-node (`POST /api/detect`). Only the selected keyframe is
   sent to the server; the video stays on the device and nothing is
   stored unless a case is saved. (In-browser WASM inference crashed
   phone browsers, so detection moved to the server.) Each detection
   records a normalised bounding box,
   confidence, timestamp, and a verdict (`drone`, `likely_bird`,
   `likely_aircraft`, `not_a_drone`, `unknown`).
4. **Identification** — a detection is matched to a model in the local
   database (38 models, sourced spec sheets — see `data/SOURCES.md`),
   by reverse image search, or manually. Every identification carries a
   method and a claim-strength label.
5. **Geolocation** — capture location from EXIF, shadow analysis, or
   landmark matching. AI geolocation is disabled by design.
6. **Origin radius** — around the capture point, the launch bound is
   drawn on a Leaflet map (OpenStreetMap tiles only). See below.

Cases, detections, identifications, geolocations, flight logs and radius
analyses persist to Postgres (Neon) when `DATABASE_URL` is set; without it
the app falls back to a local JSON store and `/api/health` reports
`database_url_set: false`.

## Origin-radius math — a bound, not a pinpoint

A radius is never a location. It says the launch point lies somewhere
inside the circle, nothing more.

- **One-way range R** — the furthest the aircraft can fly from its launch
  point. Taken from the published max range when known; otherwise the
  straight-line upper bound `speed × endurance` (real range is lower —
  wind, climb, loiter, reserve — so this is a bound, not a fact).
- **Return range R/2** — half the one-way range: out and back on the same
  energy budget.
- When neither published range nor speed × endurance is available, the
  radius is `null` — **NOT ESTABLISHED**. DRONEX never invents a range.

## Claim strength

Every analytical claim is labelled, and the labels are enforced as
database checks:

| Label | Meaning |
|---|---|
| `CONFIRMED` | Corroborated by primary evidence (e.g. recovered-drone forensics, manufacturer spec sheet) |
| `REPORTED` | Attributed to a named, checkable source |
| `INFERENCE` | Derived by stated reasoning from stated evidence |
| `NOT ESTABLISHED` | Not proven — shown as such, never silently dropped |

## Anti-AI commitments

- **No generative AI in the analysis pipeline or the UI copy.** Detection
  is a deterministic YOLO model; OCR is Tesseract.js; geolocation is
  EXIF / shadow / landmark only.
- **Deterministic, sourced claims.** Every number carries its source;
  every claim carries a label (above).
- **No interception.** No SDR, no RF triangulation, no live-signal work.
  Launch attribution comes from recovered-drone forensics and public
  records only.

## Detector model status

**The detection model is deployed.** The deployed model is the INT8
dynamic-quantized ONNX export, split as
`public/models/dronex-yolov11x-int8.onnx.part00` to `.part03`
(57,613,531 bytes total, opset 13) and reassembled on the server before
the ONNX session is created. The browser never downloads the model. It was exported from the public MIT weights
release on HuggingFace, `doguilmak/Drone-Detection-YOLOv11x`, after the
source file's sha256 was verified as
`8762f0759ddab1cdcf5a39fe95ff8ef676e90d0f4406394ce75ff50bb25aca4a`.
The FP16 export was 108.7 MB, above GitHub's 100 MB per-file limit and
Vercel Hobby's 100 MB static-upload limit, so INT8 is the shipped model.
The four parts are also necessary because the GitHub Git Data API rejects
the single 57 MB INT8 blob as too large to process.

Verification of the shipped INT8 model on 65 frames extracted at 1 fps
from the Wikimedia Commons test clip (`Quadcopter (drone).webm`, CC BY),
at the app's 0.30 confidence threshold and 0.45 NMS IoU threshold,
produced detections in **16 of 65 frames** (16 boxes total), with
confidence ranging from **0.3190 to 0.7719**. The FP16 export produced
detections in 14 of 65 frames, confidence 0.3025 to 0.7788. Frames
without a box above threshold are reported as no detection above
threshold, never as proof that no drone was present.

## Screenshot

![DRONEX console](docs/screenshot.png)

## Run

```sh
npm install
npm run dev      # http://localhost:3000
npm run build    # must pass; also run `npm run typecheck`
```

Build/dev use the webpack builder (`next build --webpack` / `next dev
--webpack`): the default Turbopack builder cannot resolve ffmpeg.wasm's
dynamic `new Worker(new URL(...))` in `@ffmpeg/ffmpeg/dist/esm/classes.js`,
so a Turbopack build fails at that module. This is a toolchain constraint,
not an app bug.

## Stack

Next.js 16 App Router + TypeScript + Tailwind v4. Leaflet map (OSM tiles
only). Postgres via `@neondatabase/serverless`. Dataset: 38 drone models
in `data/drone_models.json`, seeded to Neon from `data/seed.sql`
(`db/schema.sql` — 7 tables: `cases`, `detections`, `identifications`,
`drone_models`, `geolocations`, `flight_logs`, `radius_analyses`).

## API

- `GET /api/health` — liveness: store kind, `database_url_set`, model
  presence, models loaded, case count.
- `GET /api/models?q=&make=` — search the drone model database.
- `GET/POST /api/cases` — case CRUD.

## Design

Dark instrument console: `#000` background, `#0A0A0A` panels, `#F4F1EA`
text, one blood-red accent `#C1121F`, amber `#E8A33D`, ok green `#3FA66A`
sparingly. Monospace data, 2px max border-radius, no gradients, no
glassmorphism, no chatbot, no marketing copy.

## License

MIT — see [LICENSE](LICENSE).
