// DRONEX — keyframe extraction via ffmpeg.wasm (runs in the browser).
// Scene-change detection first (ffmpeg `select` filter on the scene
// score), fixed-interval sampling as the fallback. Capped at 16 frames:
// the point is a small set of frames worth a human look, not the whole video.

import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import type { Keyframe } from './types';

export const MAX_KEYFRAMES = 16;
const SCENE_THRESHOLD = 0.35;

// @ffmpeg/core pinned so the CDN URLs below stay valid.
const CORE_VERSION = '0.12.10';
const CORE_BASE = `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${CORE_VERSION}/dist/esm`;

let ffmpegPromise: Promise<FFmpeg> | null = null;

async function getFFmpeg(): Promise<FFmpeg> {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      const ff = new FFmpeg();
      await ff.load({
        coreURL: `${CORE_BASE}/ffmpeg-core.js`,
        wasmURL: `${CORE_BASE}/ffmpeg-core.wasm`,
      });
      return ff;
    })().catch((err: unknown) => {
      ffmpegPromise = null;
      throw new Error(
        `Could not load ffmpeg.wasm: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }
  return ffmpegPromise;
}

function videoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.onloadedmetadata = () => {
      const d = Number.isFinite(v.duration) ? v.duration : 0;
      URL.revokeObjectURL(url);
      resolve(d);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    v.src = url;
  });
}

function imageSize(blobUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = blobUrl;
  });
}

function evenSpread<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  const out: T[] = [];
  for (let i = 0; i < max; i++) {
    out.push(items[Math.floor((i * items.length) / max)]);
  }
  return out;
}

/**
 * Extract up to `maxFrames` (default 16, hard cap 16) keyframes from a
 * video file. Scene-change frames first; if the video has too few scene
 * changes, evenly-spaced frames across the duration. Each frame is a
 * real frame from the uploaded file, returned as a blob URL.
 */
export async function extractKeyframes(
  videoFile: File,
  maxFrames = MAX_KEYFRAMES,
): Promise<Keyframe[]> {
  const cap = Math.max(1, Math.min(maxFrames, MAX_KEYFRAMES));
  const ff = await getFFmpeg();
  const inputName = 'input_video';
  await ff.writeFile(inputName, await fetchFile(videoFile));

  // --- Pass 1: scene-change detection -------------------------------------
  // showinfo logs one line per selected frame with its pts_time; the
  // output frames come out in the same order, so the two lists pair up.
  const ptsTimes: number[] = [];
  const onLog = ({ message }: { message: string }) => {
    const m = /pts_time:([0-9.]+)/.exec(message);
    if (m) ptsTimes.push(parseFloat(m[1]));
  };
  ff.on('log', onLog);
  let frames: Keyframe[] = [];
  try {
    await ff.exec([
      '-nostdin',
      '-i',
      inputName,
      '-vf',
      `select='gt(scene,${SCENE_THRESHOLD})',showinfo`,
      '-vsync',
      'vfr',
      'scene_%03d.jpg',
    ]);
    const jobs: { index: number; timestamp_s: number; file: string }[] = [];
    for (let i = 1; i <= ptsTimes.length; i++) {
      jobs.push({ index: i - 1, timestamp_s: ptsTimes[i - 1], file: `scene_${String(i).padStart(3, '0')}.jpg` });
    }
    const picked = evenSpread(jobs, cap);
    for (const j of picked) {
      try {
        const data = await ff.readFile(j.file);
        const blob = new Blob([data as BlobPart], { type: 'image/jpeg' });
        const blobUrl = URL.createObjectURL(blob);
        const { width, height } = await imageSize(blobUrl);
        frames.push({ index: j.index, timestamp_s: Math.round(j.timestamp_s * 100) / 100, blobUrl, width, height });
      } catch {
        // A listed frame that cannot be read is skipped, not invented.
      }
    }
  } catch {
    frames = [];
  } finally {
    ff.off('log', onLog);
  }

  // --- Pass 2: fixed-interval fallback ------------------------------------
  // Fewer than 2 scene frames means the scene detector found nothing
  // useful (static shot, very short clip) — sample evenly instead.
  if (frames.length < 2) {
    frames.forEach((f) => URL.revokeObjectURL(f.blobUrl));
    frames = [];
    const duration = await videoDuration(videoFile);
    const count = duration > 0 ? cap : 1;
    const fps = duration > 0 ? Math.max(0.05, count / duration) : 1;
    try {
      await ff.exec([
        '-nostdin',
        '-i',
        inputName,
        '-vf',
        `fps=${fps.toFixed(4)}`,
        'fixed_%03d.jpg',
      ]);
      for (let i = 1; i <= count; i++) {
        try {
          const data = await ff.readFile(`fixed_${String(i).padStart(3, '0')}.jpg`);
          const blob = new Blob([data as BlobPart], { type: 'image/jpeg' });
          const blobUrl = URL.createObjectURL(blob);
          const { width, height } = await imageSize(blobUrl);
          const t = duration > 0 ? (duration * (i - 1)) / count : 0;
          frames.push({ index: i - 1, timestamp_s: Math.round(t * 100) / 100, blobUrl, width, height });
        } catch {
          break;
        }
      }
    } catch {
      // Leave frames empty; the caller reports "no keyframes extracted".
    }
  }

  try {
    await ff.deleteFile(inputName);
  } catch {
    // Best effort cleanup only.
  }
  return frames;
}
