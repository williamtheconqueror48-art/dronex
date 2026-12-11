// POST /api/detect — run the YOLOv11x drone detector on ONE keyframe,
// server-side (onnxruntime-node, CPU). The browser sends only the
// selected keyframe image; the video never leaves the device and the
// image is not stored. Returns normalised boxes in the same shape the
// UI already consumes.
//
// Accepts either:
//   multipart/form-data: image (JPEG/PNG file), keyframe_index, timestamp_s
//   application/json:    { image_base64, keyframe_index, timestamp_s }
//
// Inference moved server-side because in-browser WASM inference of
// YOLOv11x crashed phone browsers (tab OOM/kill). See lib/detect-server.ts.

import { NextRequest, NextResponse } from 'next/server';
import { detectOnServer, warmDetector } from '@/lib/detect-server';

export const runtime = 'nodejs';
// Cold start loads the 57.6 MB INT8 model; CPU inference on a 194 GFLOP
// model takes seconds. 60s is the Vercel Hobby ceiling.
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

function num(value: unknown, fallback: number): number {
  const n = typeof value === 'string' ? Number(value) : (value as number);
  return Number.isFinite(n) ? n : fallback;
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') ?? '';
    let imageBuffer: Buffer;
    let keyframeIndex = 0;
    let timestampS = 0;

    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('image');
      if (!(file instanceof Blob)) {
        return NextResponse.json(
          { error: 'Send the keyframe as multipart field "image" (JPEG or PNG).' },
          { status: 400 },
        );
      }
      imageBuffer = Buffer.from(await file.arrayBuffer());
      keyframeIndex = num(form.get('keyframe_index'), 0);
      timestampS = num(form.get('timestamp_s'), 0);
    } else if (contentType.includes('application/json')) {
      const body = (await req.json()) as {
        image_base64?: unknown;
        keyframe_index?: unknown;
        timestamp_s?: unknown;
      };
      if (typeof body.image_base64 !== 'string' || body.image_base64.length === 0) {
        return NextResponse.json(
          { error: 'Send { image_base64, keyframe_index, timestamp_s }.' },
          { status: 400 },
        );
      }
      const base64 = body.image_base64.replace(/^data:[^;]+;base64,/, '');
      imageBuffer = Buffer.from(base64, 'base64');
      keyframeIndex = num(body.keyframe_index, 0);
      timestampS = num(body.timestamp_s, 0);
    } else {
      return NextResponse.json(
        { error: 'Use multipart/form-data (field "image") or JSON { image_base64 }.' },
        { status: 415 },
      );
    }

    const result = await detectOnServer(imageBuffer, {
      keyframeIndex,
      timestampS,
      origin: req.nextUrl.origin,
    });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Client-caused problems (bad/oversized/unsupported image) are 400;
    // everything else is a server fault. No stack traces to the client.
    const isClientError =
      /empty|unsupported|at most|dimensions|no such|returned HTTP/i.test(message) &&
      !/could not load/i.test(message);
    return NextResponse.json(
      { error: `Detector failed: ${message}` },
      { status: isClientError ? 400 : 500 },
    );
  }
}

// GET /api/detect — warm the serverless function (load the model session)
// so the first detection click is not a cold start. No image, no storage.
export async function GET(req: NextRequest) {
  try {
    const warmMs = await warmDetector(req.nextUrl.origin);
    return NextResponse.json({ warm: true, warm_ms: warmMs });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ warm: false, error: message }, { status: 500 });
  }
}
