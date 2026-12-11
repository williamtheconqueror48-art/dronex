# public/models — DRONEX detection model

This folder holds the INT8 dynamic-quantized ONNX export of the
HuggingFace `doguilmak/Drone-Detection-YOLOv11x` weights (YOLOv11x,
single class "drone", MIT licence), split into four parts:

- `dronex-yolov11x-int8.onnx.part00`
- `dronex-yolov11x-int8.onnx.part01`
- `dronex-yolov11x-int8.onnx.part02`
- `dronex-yolov11x-int8.onnx.part03`

The browser fetches the parts in parallel, concatenates them in order,
and creates the ONNX session from the reassembled bytes. Total size is
57,613,531 bytes; reassembled sha256 is
`26bd57842a784c1744b31fcb5adece36d644ad0756846095b418050c7e132dbc`.

**Status (2026-12-11): exported and verified.** The source weights
(`.build/best.pt`, 114,382,930 bytes, sha256
`8762f0759ddab1cdcf5a39fe95ff8ef676e90d0f4406394ce75ff50bb25aca4a`)
were verified against the recorded release hash before export. The FP16
export was 108.7 MB, above GitHub's 100 MB per-file limit and Vercel
Hobby's 100 MB static-upload limit, so the INT8 model is shipped. The
single INT8 file was rejected by the GitHub Git Data API blob endpoint
as too large to process, so it is split into 16 MiB parts.

Verification of the shipped INT8 model on the 65 extracted test frames
at confidence threshold 0.30 and NMS IoU threshold 0.45 produced
detections in 16 frames (16 boxes total), with confidence ranging from
0.3190 to 0.7719. The FP16 export produced detections in 14 frames,
confidence 0.3025 to 0.7788.

Reproduce the export and verification with:

```sh
PYTHONPATH=/home/hatch/.local/lib/python3.12/site-packages \
  python3 scripts/export_onnx.py
PYTHONPATH=/home/hatch/.local/lib/python3.12/site-packages \
  python3 scripts/verify_inference.py
```
