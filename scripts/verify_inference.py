#!/usr/bin/env python3
"""DRONEX — verify the exported ONNX model on real frames.

Runs the INT8 model (onnxruntime, CPU) over frames. The deployed model
ships as public/models/dronex-yolov11x-int8.onnx.part00..part03; this
script reassembles those parts into .build/ when needed.
extracted from a test video and prints detections + timing. This mirrors
what lib/detection.ts does in the browser (letterbox 640, NCHW /255,
single-class score channel, confidence >= 0.3, NMS IoU 0.45).

Usage (from the repo root):
    PYTHONPATH=/home/hatch/.local/lib/python3.12/site-packages \\
        python3 scripts/verify_inference.py [.build/frames] [--conf 0.3]

Default frame dir is the set extracted from the Wikimedia Commons test
clip (Quadcopter (drone).webm, CC BY, Mikael Maffei) — see ML_NOTES.md.
"""
import argparse
import sys
import time
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / ".build" / "dronex-yolov11x-int8.onnx"
INPUT_SIZE = 640


def sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))


def letterbox(img):
    h, w = img.shape[:2]
    scale = min(INPUT_SIZE / w, INPUT_SIZE / h)
    nw, nh = int(round(w * scale)), int(round(h * scale))
    resized = cv2.resize(img, (nw, nh))
    canvas = np.full((INPUT_SIZE, INPUT_SIZE, 3), 114, dtype=np.uint8)
    pad_x, pad_y = (INPUT_SIZE - nw) // 2, (INPUT_SIZE - nh) // 2
    canvas[pad_y:pad_y + nh, pad_x:pad_x + nw] = resized
    tensor = canvas[:, :, ::-1].transpose(2, 0, 1)[None].astype(np.float32) / 255.0
    return tensor, scale, pad_x, pad_y, w, h


def nms(boxes, iou_thresh=0.45):
    order = sorted(range(len(boxes)), key=lambda i: -boxes[i][4])
    keep = []
    for i in order:
        x1, y1, w1, h1, _ = boxes[i]
        keep_ok = True
        for j in keep:
            x2, y2, w2, h2, _ = boxes[j]
            ix1, iy1 = max(x1, x2), max(y1, y2)
            ix2, iy2 = min(x1 + w1, x2 + w2), min(y1 + h1, y2 + h2)
            inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
            union = w1 * h1 + w2 * h2 - inter
            if union > 0 and inter / union >= iou_thresh:
                keep_ok = False
                break
        if keep_ok:
            keep.append(i)
    return [boxes[i] for i in keep]


def run_frame(sess, input_name, img, conf_thresh):
    tensor, scale, pad_x, pad_y, w, h = letterbox(img)
    out = sess.run(None, {input_name: tensor})[0]
    # This single-class export is (1, 5, N): [x, y, w, h, class-score],
    # with the score already a probability. Some exports add objectness
    # as a sixth channel with logit scores; support both.
    if out.ndim == 3 and out.shape[1] in (5, 6):
        rows = out[0].T
    elif out.ndim == 3 and out.shape[2] in (5, 6):
        rows = out[0]
    else:
        raise ValueError(f"unexpected output shape {out.shape}")
    boxes = []
    for row in rows:
        cx, cy, bw, bh = row[:4]
        if len(row) == 6:
            score = float(sigmoid(row[4]) * sigmoid(row[5]))
        else:
            score = float(max(0.0, min(1.0, row[4])))
        if score < conf_thresh:
            continue
        x = (cx - bw / 2 - pad_x) / scale / w
        y = (cy - bh / 2 - pad_y) / scale / h
        boxes.append([max(0.0, min(1.0, x)), max(0.0, min(1.0, y)),
                      max(0.0, bw / scale / w), max(0.0, bh / scale / h), score])
    return nms(boxes)


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify the DRONEX ONNX model on test frames.")
    ap.add_argument("frames", nargs="?", default=str(ROOT / ".build" / "frames"))
    ap.add_argument("--conf", type=float, default=0.3)
    ap.add_argument("--limit", type=int, default=0, help="max frames to run (0 = all)")
    args = ap.parse_args()

    if not MODEL.exists():
        parts = sorted((ROOT / "public" / "models").glob("dronex-yolov11x-int8.onnx.part*"))
        if not parts:
            print(f"model not found: {MODEL} — run scripts/export_onnx.py first")
            return 1
        MODEL.parent.mkdir(parents=True, exist_ok=True)
        MODEL.write_bytes(b"".join(part.read_bytes() for part in parts))
        print(f"reassembled {len(parts)} model parts into {MODEL}")
    frames = sorted(Path(args.frames).glob("*.jpg"))
    if not frames:
        print(f"no frames in {args.frames}")
        return 1
    if args.limit:
        frames = frames[: args.limit]

    sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
    input_name = sess.get_inputs()[0].name
    print(f"model: {MODEL} ({MODEL.stat().st_size / (1024*1024):.1f} MB)")
    print(f"frames: {len(frames)}  conf>={args.conf}")

    total_ms = 0.0
    hit_frames = 0
    total_boxes = 0
    for f in frames:
        img = cv2.imread(str(f))
        if img is None:
            print(f"{f.name}: unreadable")
            continue
        t0 = time.perf_counter()
        boxes = run_frame(sess, input_name, img, args.conf)
        dt_ms = (time.perf_counter() - t0) * 1000
        total_ms += dt_ms
        if boxes:
            hit_frames += 1
            total_boxes += len(boxes)
            desc = ", ".join(f"conf={b[4]:.2f} box=({b[0]:.2f},{b[1]:.2f},{b[2]:.2f},{b[3]:.2f})" for b in boxes)
            print(f"{f.name}: {len(boxes)} drone(s) [{desc}] ({dt_ms:.0f} ms)")
    n = len(frames)
    print(f"---\nframes with detections: {hit_frames}/{n}  total boxes: {total_boxes}")
    print(f"mean inference time: {total_ms / n:.1f} ms/frame (CPU, onnxruntime)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
