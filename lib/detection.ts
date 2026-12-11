// DRONEX — drone detection in the browser via onnxruntime-web.
// Model: YOLOv11x, single class "drone", exported to ONNX and dynamically quantized to INT8 —
// public/models/dronex-yolov11x-int8.onnx.part00..part03 (split for the
// GitHub Git Data API blob limit; reassembled in the browser below).
// Detection is from video frames only.
// No generative AI, no RF/SDR, no live interception anywhere in this file.

import * as ort from 'onnxruntime-web';
import type { Detection } from './types';

export const MODEL_PART_URLS = [
  '/models/dronex-yolov11x-int8.onnx.part00',
  '/models/dronex-yolov11x-int8.onnx.part01',
  '/models/dronex-yolov11x-int8.onnx.part02',
  '/models/dronex-yolov11x-int8.onnx.part03',
];
export const MODEL_URL = MODEL_PART_URLS.join(', ');
export const CONFIDENCE_THRESHOLD = 0.3;
export const NMS_IOU_THRESHOLD = 0.45;
export const INPUT_SIZE = 640;

// onnxruntime-web ships its .wasm binaries separately; pin the CDN copy to
// the installed onnxruntime-web version (package.json: 1.31.1 exact — keep
// this constant in sync when the dependency is bumped). If the deploy
// serves the wasm files locally instead, point wasmPaths at that folder.
const ORT_WASM_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';

let sessionPromise: Promise<ort.InferenceSession> | null = null;

/** Load (and cache) the ONNX session. Throws a plain-English error when
 *  the model file is absent — e.g. before the export step has run. */
export async function loadModel(): Promise<ort.InferenceSession> {
  if (!sessionPromise) {
    ort.env.wasm.wasmPaths = ORT_WASM_CDN;
    sessionPromise = (async () => {
      const parts = await Promise.all(
        MODEL_PART_URLS.map(async (url) => {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`${url} returned HTTP ${res.status}`);
          return new Uint8Array(await res.arrayBuffer());
        }),
      );
      const model = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
      let offset = 0;
      for (const part of parts) {
        model.set(part, offset);
        offset += part.length;
      }
      return ort.InferenceSession.create(model, {
        executionProviders: ['wasm'],
      });
    })().catch((err: unknown) => {
      sessionPromise = null;
      throw new Error(
        `Could not load the DRONEX detection model (${MODEL_URL}): ${
          err instanceof Error ? err.message : String(err)
        }. The ONNX export step (scripts/export_onnx.py) may not have run yet.`,
      );
    });
  }
  return sessionPromise;
}

type ImageSource = ImageData | HTMLCanvasElement | HTMLImageElement | string;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image: ${src.slice(0, 120)}`));
    img.src = src;
  });
}

interface Letterboxed {
  /** Float32 NCHW tensor, values 0..1. */
  data: Float32Array;
  /** Scale applied to the source image, and padding, to undo at the end. */
  scale: number;
  padX: number;
  padY: number;
  srcW: number;
  srcH: number;
}

/** Resize with YOLO letterbox (aspect preserved, grey padding) and build
 *  the NCHW tensor the model expects. */
function letterbox(source: HTMLCanvasElement | HTMLImageElement | ImageData): Letterboxed {
  const srcW = source.width;
  const srcH = source.height;
  const canvas = document.createElement('canvas');
  canvas.width = INPUT_SIZE;
  canvas.height = INPUT_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  ctx.fillStyle = 'rgb(114,114,114)';
  ctx.fillRect(0, 0, INPUT_SIZE, INPUT_SIZE);
  const scale = Math.min(INPUT_SIZE / srcW, INPUT_SIZE / srcH);
  const w = Math.round(srcW * scale);
  const h = Math.round(srcH * scale);
  const padX = Math.floor((INPUT_SIZE - w) / 2);
  const padY = Math.floor((INPUT_SIZE - h) / 2);
  ctx.drawImage(source as CanvasImageSource, padX, padY, w, h);
  const img = ctx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE);
  const data = new Float32Array(3 * INPUT_SIZE * INPUT_SIZE);
  const px = img.data;
  for (let i = 0; i < INPUT_SIZE * INPUT_SIZE; i++) {
    data[i] = px[i * 4] / 255;
    data[INPUT_SIZE * INPUT_SIZE + i] = px[i * 4 + 1] / 255;
    data[2 * INPUT_SIZE * INPUT_SIZE + i] = px[i * 4 + 2] / 255;
  }
  return { data, scale, padX, padY, srcW, srcH };
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

interface RawBox {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
}

/**
 * Parse the raw YOLOv11 ONNX output. This single-class Ultralytics export
 * emits [x, y, w, h, class-score] per anchor as (1, 5, 8400), with the
 * class score already in probability form. Some other exports include an
 * objectness channel as (1, 6, 8400), where both score channels are logits;
 * support that shape too rather than assuming one exporter version.
 */
function parseOutput(output: ort.Tensor, lb: Letterboxed): RawBox[] {
  const data = output.data as Float32Array;
  const dims = output.dims;
  // Normalise to (rows, cols) where each row is one anchor.
  let rows = 0;
  let cols = 0;
  let transposed = false;
  if (dims.length === 3 && (dims[1] === 5 || dims[1] === 6)) {
    rows = dims[2];
    cols = dims[1];
    transposed = true;
  } else if (dims.length === 3 && (dims[2] === 5 || dims[2] === 6)) {
    rows = dims[1];
    cols = dims[2];
  } else if (dims.length === 2 && (dims[1] === 5 || dims[1] === 6)) {
    rows = dims[0];
    cols = dims[1];
  } else {
    throw new Error(`Unexpected model output shape: [${dims.join(', ')}]`);
  }
  const get = (r: number, c: number): number =>
    transposed ? data[c * rows + r] : data[r * cols + c];

  const boxes: RawBox[] = [];
  for (let r = 0; r < rows; r++) {
    const score =
      cols === 6
        ? sigmoid(get(r, 4)) * sigmoid(get(r, 5))
        : Math.max(0, Math.min(1, get(r, 4)));
    if (score < CONFIDENCE_THRESHOLD) continue;
    const cx = get(r, 0);
    const cy = get(r, 1);
    const w = get(r, 2);
    const h = get(r, 3);
    // Undo letterbox into source-pixel coordinates, then normalise 0..1.
    const x0 = (cx - w / 2 - lb.padX) / lb.scale / lb.srcW;
    const y0 = (cy - h / 2 - lb.padY) / lb.scale / lb.srcH;
    const bw = w / lb.scale / lb.srcW;
    const bh = h / lb.scale / lb.srcH;
    boxes.push({
      x: Math.max(0, Math.min(1, x0)),
      y: Math.max(0, Math.min(1, y0)),
      w: Math.max(0, Math.min(1 - Math.max(0, x0), bw)),
      h: Math.max(0, Math.min(1 - Math.max(0, y0), bh)),
      score,
    });
  }
  return boxes;
}

function iou(a: RawBox, b: RawBox): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union <= 0 ? 0 : inter / union;
}

function nms(boxes: RawBox[]): RawBox[] {
  const sorted = [...boxes].sort((a, b) => b.score - a.score);
  const kept: RawBox[] = [];
  for (const b of sorted) {
    if (kept.every((k) => iou(k, b) < NMS_IOU_THRESHOLD)) kept.push(b);
  }
  return kept;
}

export interface DetectOptions {
  keyframeIndex?: number;
  timestampS?: number;
}

/**
 * Run the drone detector on one frame. `image` is an ImageData, a canvas,
 * an <img>, or a URL / data URL. Returns normalised boxes with verdict
 * 'drone' (the model has one class). An empty array means no detection
 * above threshold on this frame — not proof no drone is present.
 */
export async function detectDrones(
  image: ImageSource,
  opts: DetectOptions = {},
): Promise<Detection[]> {
  const session = await loadModel();
  let source: HTMLCanvasElement | HTMLImageElement | ImageData;
  if (typeof image === 'string') {
    source = await loadImage(image);
  } else if (image instanceof ImageData) {
    source = image;
  } else {
    source = image;
  }
  const lb = letterbox(source);
  const inputName = session.inputNames[0];
  const tensor = new ort.Tensor('float32', lb.data, [1, 3, INPUT_SIZE, INPUT_SIZE]);
  const feeds: Record<string, ort.Tensor> = { [inputName]: tensor };
  const results = await session.run(feeds);
  const output = results[session.outputNames[0]];
  const boxes = nms(parseOutput(output, lb));
  const keyframeIndex = opts.keyframeIndex ?? 0;
  const timestampS = opts.timestampS ?? 0;
  return boxes.map((b, i) => ({
    id: `det_${keyframeIndex}_${i}`,
    keyframe_index: keyframeIndex,
    timestamp_s: timestampS,
    bbox: {
      x: Math.round(b.x * 10000) / 10000,
      y: Math.round(b.y * 10000) / 10000,
      w: Math.round(b.w * 10000) / 10000,
      h: Math.round(b.h * 10000) / 10000,
    },
    confidence: Math.round(b.score * 10000) / 10000,
    verdict: 'drone',
  }));
}
