# DRONEX — ML notes (backend)

## Model in use: YOLOv11x drone detector

- **Weights:** HuggingFace `doguilmak/Drone-Detection-YOLOv11x`, file
  `weight/best.pt` — MIT licence. Trained on 1,012 train / 347 val images,
  single class `drone`. Reported: mAP50 0.905, mAP50-95 0.546, precision
  0.922, recall 0.831.
- **Local copy:** `.build/best.pt` — 114,382,930 bytes, HTTP 200 from
  `https://huggingface.co/doguilmak/Drone-Detection-YOLOv11x/resolve/main/weight/best.pt`,
  sha256 `8762f0759ddab1cdcf5a39fe95ff8ef676e90d0f4406394ce75ff50bb25aca4a`.
- **Exported model:** INT8 dynamic-quantized ONNX, opset 13, for
  onnxruntime-web, 57,613,531 bytes, shipped as
  `public/models/dronex-yolov11x-int8.onnx.part00` to `.part03` and
  reassembled in the browser. INT8 sha256
  `26bd57842a784c1744b31fcb5adece36d644ad0756846095b418050c7e132dbc`.
  The FP16 export was 108.7 MB, above GitHub's 100 MB per-file limit and
  Vercel Hobby's 100 MB static-upload limit. The single 57 MB INT8 file
  was also rejected by the GitHub Git Data API blob endpoint, so it is
  split into 16 MiB parts.

## ONNX export + inference verification — done 2026-12-11

After explicit approval to load the hash-verified weights file and to
proceed with the finish sequence, `scripts/export_onnx.py` exported the
model successfully. The single-class export shape is `(1, 5, 8400)`:
`[x, y, w, h, class-score]`, with the class score already in probability
form. `lib/detection.ts` and `scripts/verify_inference.py` were corrected
to parse that shape (while retaining support for six-channel exports).

Verification with ONNX Runtime on CPU over the 65 extracted test frames,
using the app's 0.30 confidence threshold and 0.45 NMS IoU threshold,
produced detections in **14 of 65 frames** for FP16 (14 boxes total),
with confidence ranging from **0.3025 to 0.7788**. The shipped INT8
model produced detections in **16 of 65 frames** (16 boxes total), with
confidence ranging from **0.3190 to 0.7719**. INT8 CPU inference was
slow on this VM, about 9 seconds per frame with two intra-op threads;
browser speed will depend on the user's device.

## Test video (ready, frames extracted)

- **Clip:** Wikimedia Commons `File:Quadcopter (drone).webm` — a video OF
  a quadcopter flying (the drone is the visible subject, which is what
  the detector needs), 64.9 s, 1920×1080 VP9, CC BY, author Mikael
  Maffei / Sounds of Changes, recorded 29 May 2018.
  Transcoded 1080p URL:
  `https://upload.wikimedia.org/wikipedia/commons/transcoded/6/60/Quadcopter_%28drone%29.webm/Quadcopter_%28drone%29.webm.1080p.vp9.webm`
  (29,273,731 bytes downloaded; a Pexels clip was not needed — the
  Commons file is direct, licensed, and shows the aircraft itself, while
  most "drone footage" clips are shot *from* a drone and show no aircraft).
- **Frames:** `.build/test-quadcopter.webm` + `.build/frames/frame_001.jpg`
  …`frame_065.jpg` (1 fps, 1280 px wide, extracted with ffmpeg 8.1.2).
  `scripts/verify_inference.py` runs the ONNX model over these frames.

## Environment notes

- ffmpeg 8.1.2 present. torch 2.15.0+cpu, torchvision, onnxruntime 1.32,
  opencv-python 5.1.0.95 + opencv-python-headless 4.11.0.86, numpy, Pillow
  were already installed in `~/.local`.
- ultralytics **8.4.233** installed 2026-12-11 (`pip install --user
  --break-system-packages`; plain `--user` fails here — the VM sets
  `PYTHONNOUSERSITE=1`, which disables user site-packages for pip, so the
  install needs `env -u PYTHONNOUSERSITE`, and `--break-system-packages`
  for the PEP 668 externally-managed guard). CLIs live at
  `/home/hatch/.local/bin` (not on PATH); call Python tools with
  `PYTHONPATH=/home/hatch/.local/lib/python3.12/site-packages`.
- `/tmp` is a 512 MB tmpfs — build artefacts live in `.build/`, not `/tmp`.

## Evaluation: YOLOv12-BoT-SORT-ReID as a possible upgrade — DO NOT SWITCH

Repo: `wish44165/YOLOv12-BoT-SORT-ReID` (Yu-Hsi Chen, arXiv:2503.17237,
CVPR 2025 workshops), **AGPL-3.0**. No AGPL code was copied.

- **3rd place: confirmed, with the scope attached.** Repo news, 12 Jun
  2025: "🥉 3rd Place Award in The 4th Anti-UAV Workshop & Challenge
  Track 3" — Track 3 is multi-object tracking. (The paper's earlier
  leaderboard numbers — 19th/14th/5th across Tracks 1/2/3 — are a
  different phase; the award is Track 3.)
- **Weights freely downloadable: yes.** `SOT_yolov12l.pt` and
  `MOT_yolov12n.pt` are linked from the README Models table (Hugging
  Face) and also committed under `BoT-SORT/yolov12/weights/v1/`; the
  FastReID weights are on Hugging Face too.
- **Reported metrics:** SOT_yolov12l AP50-95 67.2 @ 640 px, 26.3 M params;
  MOT_yolov12n AP50-95 68.5 @ 1600 px, 2.6 M params.
- **Why not to switch:**
  1. **Wrong domain.** It is trained on the Anti-UAV *thermal-infrared*
     dataset (200 videos, 151,384 frames, tiny UAVs against cloud/tree/
     building backgrounds). DRONEX detects drones in RGB daylight video.
     There is no RGB benchmark showing it beats the YOLOv11x RGB model
     (mAP50 0.905) on our task; thermal AP numbers are not comparable.
  2. **It solves a different problem.** The value-add is *tracking*
     (BoT-SORT + ReID: keeping an identity across frames). DRONEX's
     MVP detects per keyframe; it has no tracking requirement.
  3. **AGPL-3.0.** Adopting its code would put copyleft obligations on
     the deployed service. The current model is MIT.
- **Verdict:** stay with YOLOv11x. If multi-frame track continuity is
  ever wanted, evaluate it as a separate, reimplemented tracking module
  (not a code copy) and benchmark it on RGB drone video first.
