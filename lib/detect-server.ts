// DRONEX — drone detection on the SERVER via onnxruntime-node.
//
// Why server-side: the previous build ran YOLOv11x in the browser via
// onnxruntime-web WASM. On a phone that crashed the tab (57.6 MB model
// download + ~115 MB of JS buffers + a 194 GFLOP single-threaded WASM
// forward pass = OOM / tab kill). Inference now runs in POST /api/detect;
// the browser sends only the selected keyframe image and renders the
// returned boxes. The video itself never leaves the device, and nothing
// is stored server-side unless the user saves a case.
//
// Model: YOLOv11x, single class "drone", INT8 ONNX split as
// public/models/dronex-yolov11x-int8.onnx.part00..part03 (split for the
// GitHub Git Data API blob limit; reassembled here on the server).
// Thresholds and box semantics are unchanged from the browser build:
// confidence 0.30, NMS IoU 0.45, letterbox 640x640 grey-114, normalised
// bbox x/y/w/h in 0..1, verdict 'drone'.
// No generative AI, no RF/SDR, no live interception anywhere in this file.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import * as ort from 'onnxruntime-node';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import type { Detection } from './types';

export const CONFIDENCE_THRESHOLD = 0.3;
export const NMS_IOU_THRESHOLD = 0.45;
export const INPUT_SIZE = 640;

const MODEL_PART_FILES = [0, 1, 2, 3].map(
  (i) => `dronex-yolov11x-int8.onnx.part${String(i).padStart(2, '0')}`,
);

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;

// Cache the session across warm serverless invocations.
const globalCache = globalThis as unknown as {
  __dronexSession?: Promise<ort.InferenceSession>;
  __dronexModelLoadMs?: number;
};

async function readModelBytes(origin: string | null): Promise<Buffer> {
  // Primary: the parts ship in public/models/ and are traced into the
  // function bundle (outputFileTracingIncludes in next.config.ts), so
  // they are readable from the filesystem at runtime.
  try {
    const parts = await Promise.all(
      MODEL_PART_FILES.map((f) =>
        fs.readFile(path.join(process.cwd(), 'public', 'models', f)),
      ),
    );
    return Buffer.concat(parts);
  } catch (fsErr) {
    // Fallback: fetch the parts from this deployment's own static URLs.
    if (!origin) throw fsErr;
    const parts = await Promise.all(
      MODEL_PART_FILES.map(async (f) => {
        const res = await fetch(`${origin}/models/${f}`);
        if (!res.ok) throw new Error(`/models/${f} returned HTTP ${res.status}`);
        return Buffer.from(await res.arrayBuffer());
      }),
    );
    return Buffer.concat(parts);
  }
}

function loadSession(origin: string | null): Promise<ort.InferenceSession> {
  if (!globalCache.__dronexSession) {
    const started = Date.now();
    globalCache.__dronexSession = (async () => {
      const model = await readModelBytes(origin);
      const session = await ort.InferenceSession.create(model, {
        executionProviders: ['cpu'],
        graphOptimizationLevel: 'all',
        executionMode: 'sequential',
        intraOpNumThreads: 4,
        interOpNumThreads: 1,
      });
      globalCache.__dronexModelLoadMs = Date.now() - started;
      return session;
    })().catch((err: unknown) => {
      globalCache.__dronexSession = undefined;
      throw new Error(
        `Could not load the DRONEX detection model on the server: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    });
  }
  return globalCache.__dronexSession;
}

interface DecodedImage {
  width: number;
  height: number;
  /** RGBA pixels, row-major. */
  data: Uint8Array;
}

function decodeImage(buf: Buffer): DecodedImage {
  if (buf.length === 0) throw new Error('Empty image upload.');
  if (buf.length > MAX_IMAGE_BYTES) {
    throw new Error(
      `Image is ${(buf.length / 1024 / 1024).toFixed(1)} MB; the detector accepts at most ${MAX_IMAGE_BYTES / 1024 / 1024} MB per keyframe.`,
    );
  }
  let decoded: DecodedImage;
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    const img = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true });
    decoded = { width: img.width, height: img.height, data: img.data };
  } else if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    const png = PNG.sync.read(buf);
    decoded = { width: png.width, height: png.height, data: new Uint8Array(png.data) };
  } else {
    throw new Error('Unsupported image format. Send a JPEG or PNG keyframe.');
  }
  if (!decoded.width || !decoded.height || decoded.width * decoded.height > MAX_PIXELS) {
    throw new Error(
      `Image dimensions ${decoded.width}x${decoded.height} are outside the supported range.`,
    );
  }
  return decoded;
}

interface Letterboxed {
  data: Float32Array;
  scale: number;
  padX: number;
  padY: number;
  srcW: number;
  srcH: number;
}

/** Resize with YOLO letterbox (aspect preserved, grey-114 padding) and
 *  build the NCHW float32 tensor the model expects. Bilinear sampling,
 *  matching the geometry the browser canvas version used. */
function letterbox(src: DecodedImage): Letterboxed {
  const { width: srcW, height: srcH, data: px } = src;
  const scale = Math.min(INPUT_SIZE / srcW, INPUT_SIZE / srcH);
  const w = Math.round(srcW * scale);
  const h = Math.round(srcH * scale);
  const padX = Math.floor((INPUT_SIZE - w) / 2);
  const padY = Math.floor((INPUT_SIZE - h) / 2);
  const data = new Float32Array(3 * INPUT_SIZE * INPUT_SIZE);
  const plane = INPUT_SIZE * INPUT_SIZE;
  // Grey 114 padding everywhere first.
  data.fill(114 / 255);
  for (let y = 0; y < h; y++) {
    const srcY = Math.min(srcH - 1, Math.max(0, (y + 0.5) / scale - 0.5));
    const y0 = Math.floor(srcY);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const fy = srcY - y0;
    const rowOut = (y + padY) * INPUT_SIZE + padX;
    for (let x = 0; x < w; x++) {
      const srcX = Math.min(srcW - 1, Math.max(0, (x + 0.5) / scale - 0.5));
      const x0 = Math.floor(srcX);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const fx = srcX - x0;
      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;
      const o = rowOut + x;
      for (let c = 0; c < 3; c++) {
        const top = px[i00 + c] * (1 - fx) + px[i10 + c] * fx;
        const bottom = px[i01 + c] * (1 - fx) + px[i11 + c] * fx;
        data[c * plane + o] = (top * (1 - fy) + bottom * fy) / 255;
      }
    }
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
 * objectness channel as (1, 6, 8400), where both score channels are
 * logits; support that shape too rather than assuming one exporter.
 * (Logic carried over unchanged from the browser build.)
 */
function parseOutput(
  data: Float32Array,
  dims: readonly number[],
  lb: Letterboxed,
): RawBox[] {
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

export interface ServerDetectOptions {
  keyframeIndex?: number;
  timestampS?: number;
  /** Deployment origin, used only as a fallback to fetch model parts. */
  origin?: string | null;
}

export interface ServerDetectResult {
  detections: Detection[];
  timing: {
    model_load_ms: number | null;
    decode_ms: number;
    inference_ms: number;
    total_ms: number;
  };
  image: { width: number; height: number };
}

/**
 * Run the drone detector on one keyframe image, server-side. Returns
 * normalised boxes with verdict 'drone' (the model has one class). An
 * empty array means no detection above threshold on this frame — not
 * proof no drone is present. Nothing is stored.
 */
export async function detectOnServer(
  imageBuffer: Buffer,
  opts: ServerDetectOptions = {},
): Promise<ServerDetectResult> {
  const totalStarted = Date.now();
  const wasWarm = Boolean(globalCache.__dronexSession);
  const session = await loadSession(opts.origin ?? null);

  const decodeStarted = Date.now();
  const decoded = decodeImage(imageBuffer);
  const lb = letterbox(decoded);
  const decodeMs = Date.now() - decodeStarted;

  const inferenceStarted = Date.now();
  const inputName = session.inputNames[0];
  const tensor = new ort.Tensor('float32', lb.data, [1, 3, INPUT_SIZE, INPUT_SIZE]);
  const results = await session.run({ [inputName]: tensor });
  const output = results[session.outputNames[0]];
  const inferenceMs = Date.now() - inferenceStarted;

  const boxes = nms(
    parseOutput(output.data as Float32Array, output.dims, lb),
  );
  const keyframeIndex = opts.keyframeIndex ?? 0;
  const timestampS = opts.timestampS ?? 0;
  const detections: Detection[] = boxes.map((b, i) => ({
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

  return {
    detections,
    timing: {
      model_load_ms: wasWarm ? 0 : (globalCache.__dronexModelLoadMs ?? null),
      decode_ms: decodeMs,
      inference_ms: inferenceMs,
      total_ms: Date.now() - totalStarted,
    },
    image: { width: decoded.width, height: decoded.height },
  };
}

/** Load (and cache) the inference session without running detection.
 *  The page fires this on load so the first RUN DETECTOR click does not
 *  pay the cold-start cost (native runtime + 57.6 MB model load). */
export async function warmDetector(origin: string | null): Promise<number> {
  const started = Date.now();
  await loadSession(origin);
  return Date.now() - started;
}
