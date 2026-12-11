#!/usr/bin/env python3
"""DRONEX — export the YOLOv11x drone weights to browser ONNX (INT8).

Source weights: HuggingFace doguilmak/Drone-Detection-YOLOv11x,
file weight/best.pt (MIT, single class 'drone', mAP50 0.905).
Local copy: .build/best.pt (sha256 8762f0759ddab1cdcf5a39fe95ff8ef676e90d0f4406394ce75ff50bb25aca4a).

Output: public/models/dronex-yolov11x-int8.onnx.part00..part03

The FP16 export is 108.7 MiB, above GitHub's 100 MB per-file limit and
Vercel Hobby's 100 MB static-upload limit. The deployed model is therefore
exported as FP32 ONNX first, then dynamically quantized to INT8 (about
55 MB). Dynamic quantization must start from FP32: quantizing the FP16
graph directly produces an invalid DynamicQuantizeLinear node. The INT8
file is then split into 16 MiB parts because the GitHub Git Data API
rejects a 57 MB blob as too large to process; the browser reassembles
the parts before creating the ONNX session.

Run from the repo root (ultralytics + onnx + onnxslim + onnxruntime):
    PYTHONPATH=/home/hatch/.local/lib/python3.12/site-packages \
        python3 scripts/export_onnx.py

NOTE: this script loads a .pt weights file. Torch .pt files are pickle
based, so loading one can execute code embedded in the file. Run it only
after confirming the file above is the genuine HuggingFace release
(compare the sha256 printed here with the one recorded in ML_NOTES.md).
"""
import hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEIGHTS = ROOT / ".build" / "best.pt"
OUT = ROOT / ".build" / "dronex-yolov11x-int8.onnx"
PART_DIR = ROOT / "public" / "models"
PART_SIZE = 16 * 1024 * 1024
EXPECTED_SHA256 = "8762f0759ddab1cdcf5a39fe95ff8ef676e90d0f4406394ce75ff50bb25aca4a"


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    if not WEIGHTS.exists():
        print(f"weights not found: {WEIGHTS}")
        print("download: https://huggingface.co/doguilmak/Drone-Detection-YOLOv11x/resolve/main/weight/best.pt")
        return 1
    digest = sha256(WEIGHTS)
    print(f"weights sha256: {digest}")
    if digest != EXPECTED_SHA256:
        print("WARNING: sha256 does not match the recorded release hash — stop and verify provenance.")
        return 1

    from ultralytics import YOLO
    from onnxruntime.quantization import QuantType, quantize_dynamic

    model = YOLO(str(WEIGHTS))
    print(f"loaded: names={model.names} task={model.task}")
    exported = Path(model.export(format="onnx", half=False, opset=13, simplify=True))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    try:
        quantize_dynamic(
            model_input=str(exported),
            model_output=str(OUT),
            weight_type=QuantType.QInt8,
        )
    finally:
        # The FP32 intermediate is ~217 MB and is not a deliverable.
        exported.unlink(missing_ok=True)
    size_mb = OUT.stat().st_size / (1024 * 1024)
    print(f"exported INT8: {OUT} ({size_mb:.1f} MB)")
    for old in PART_DIR.glob("dronex-yolov11x-int8.onnx.part*"):
        old.unlink()
    data = OUT.read_bytes()
    for i in range(0, len(data), PART_SIZE):
        part = PART_DIR / f"dronex-yolov11x-int8.onnx.part{i // PART_SIZE:02d}"
        part.write_bytes(data[i : i + PART_SIZE])
        print(f"part: {part} ({part.stat().st_size} bytes)")
    print("TRADE-OFF: INT8 roughly halves the deployed file so it fits "
          "GitHub and Vercel Hobby limits, at some accuracy and CPU-speed "
          "cost. Re-verify on the test frames with scripts/verify_inference.py.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
