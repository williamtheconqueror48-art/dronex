// DRONEX — OCR via Tesseract.js (runs in the browser, no server, no AI
// geolocation, no generative model — plain text recognition for overlays,
// HUD text and on-screen telemetry in keyframes).

import { createWorker } from 'tesseract.js';
import type { Worker } from 'tesseract.js';

let workerPromise: Promise<Worker> | null = null;

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('eng');
  }
  return workerPromise;
}

export interface OcrResult {
  text: string;
  /** 0..1 */
  confidence: number;
}

/**
 * Recognise text in a keyframe. `image` is a data/object URL, an
 * HTMLCanvasElement or an HTMLImageElement.
 */
export async function ocrImage(
  image: string | HTMLCanvasElement | HTMLImageElement,
): Promise<OcrResult> {
  const worker = await getWorker();
  const { data } = await worker.recognize(image as never);
  return {
    text: (data.text ?? '').trim(),
    confidence: Math.max(0, Math.min(1, (data.confidence ?? 0) / 100)),
  };
}
