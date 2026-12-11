// DRONEX — detector client. Inference runs on the SERVER
// (POST /api/detect, onnxruntime-node); this file only sends the
// selected keyframe image and returns the boxes. The browser does not
// download the 57.6 MB model and does not run WASM inference — that
// crashed phone browsers (tab OOM/kill). The video itself stays on the
// device; only the one selected keyframe is sent, and nothing is
// stored server-side unless the user saves a case.

import type { Detection } from './types';

export interface DetectRemoteOptions {
  keyframeIndex?: number;
  timestampS?: number;
}

interface DetectResponse {
  detections?: Detection[];
  error?: string;
}

/**
 * Send one keyframe (blob URL or data URL) to /api/detect and return
 * normalised boxes with verdict 'drone'. An empty array means no
 * detection above the 0.30 threshold on this frame — not proof no
 * drone is present.
 */
export async function detectDronesRemote(
  imageUrl: string,
  opts: DetectRemoteOptions = {},
): Promise<Detection[]> {
  const blobRes = await fetch(imageUrl);
  if (!blobRes.ok) throw new Error('Could not read the selected keyframe image.');
  const blob = await blobRes.blob();

  const form = new FormData();
  form.append('image', blob, 'keyframe.jpg');
  form.append('keyframe_index', String(opts.keyframeIndex ?? 0));
  form.append('timestamp_s', String(opts.timestampS ?? 0));

  let res: Response;
  try {
    res = await fetch('/api/detect', { method: 'POST', body: form });
  } catch {
    throw new Error(
      'Could not reach the DRONEX server for detection. Check the connection and run the detector again.',
    );
  }
  const data = (await res.json().catch(() => ({}))) as DetectResponse;
  if (!res.ok) {
    throw new Error(data.error ?? `Detector request failed (HTTP ${res.status}).`);
  }
  if (!Array.isArray(data.detections)) {
    throw new Error('Detector returned an unexpected response (no detections array).');
  }
  return data.detections;
}
