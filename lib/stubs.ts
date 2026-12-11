// DRONEX — fallback implementations for the frontend.
//
// The REAL implementations now live in lib/ (backend agent) and the UI
// wires to them directly:
//   detection       -> POST /api/detect    (YOLOv11x via onnxruntime-node, server-side)
//   extractKeyframes-> lib/keyframes.ts   (ffmpeg.wasm, scene-change first)
//   originRadius    -> lib/radius.ts      (range, or speed x endurance)
//   lookupModel     -> lib/specs.ts      (data/drone_models.json)
//   parseFlightLog  -> lib/flightlog.ts  (DJI / Litchi CSV)
//   ocrImage        -> lib/ocr.ts        (Tesseract.js)
//   geolocation     -> lib/geolocate.ts  (EXIF / shadow / landmark)
//   emptyGeolocation-> lib/geolocate.ts
//
// This file keeps ONE honest fallback — canvas frame grabs for keyframes —
// used only if ffmpeg.wasm fails to load at runtime. Everything else here
// is gone: do not add new stubs, wire the real module.

import type { Keyframe } from "./types";

// ---------------------------------------------------------------------------
// extractKeyframesFallback(videoFile, maxFrames?) -> Keyframe[]
// FALLBACK ONLY. Seeks a <video> element and grabs frames via canvas —
// real frames from the uploaded file, nothing synthesized. Used when
// lib/keyframes.ts (ffmpeg.wasm) cannot load.
// ---------------------------------------------------------------------------
export async function extractKeyframesFallback(
  videoFile: File,
  maxFrames = 12,
): Promise<Keyframe[]> {
  const url = URL.createObjectURL(videoFile);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error("Could not load video metadata"));
  });
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  const count = Math.max(1, Math.min(maxFrames, 12));
  const frames: Keyframe[] = [];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    URL.revokeObjectURL(url);
    return [];
  }
  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 360;
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : (duration * i) / (count - 1);
    await new Promise<void>((resolve) => {
      const onSeek = () => {
        video.removeEventListener("seeked", onSeek);
        resolve();
      };
      video.addEventListener("seeked", onSeek);
      video.currentTime = Math.min(t, Math.max(0, duration - 0.05));
    });
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blobUrl = canvas.toDataURL("image/jpeg", 0.85);
    frames.push({
      index: i,
      timestamp_s: Math.round(t * 100) / 100,
      blobUrl,
      width: canvas.width,
      height: canvas.height,
    });
  }
  URL.revokeObjectURL(url);
  return frames;
}
