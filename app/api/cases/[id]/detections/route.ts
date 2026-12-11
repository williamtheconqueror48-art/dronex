// POST /api/cases/[id]/detections — append detections to a case.
// Body: { detections: Detection[] }. Detections are de-duplicated by id;
// the response is the updated CaseRecord.

import { NextRequest, NextResponse } from 'next/server';
import { getStore, toCaseRecord } from '@/lib/store';
import type { Detection } from '@/lib/types';

function isDetection(d: unknown): d is Detection {
  if (!d || typeof d !== 'object') return false;
  const o = d as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.keyframe_index === 'number' &&
    typeof o.timestamp_s === 'number' &&
    !!o.bbox &&
    typeof o.bbox === 'object' &&
    typeof o.confidence === 'number' &&
    typeof o.verdict === 'string'
  );
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const store = await getStore();
  const c = await store.getCase(id);
  if (!c) return NextResponse.json({ error: `No case with id ${id}.` }, { status: 404 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }
  const incoming = (body as { detections?: unknown }).detections;
  if (!Array.isArray(incoming) || !incoming.every(isDetection)) {
    return NextResponse.json(
      { error: 'Body must be { detections: Detection[] }.' },
      { status: 400 },
    );
  }
  const seen = new Set(c.detections.map((d) => d.id));
  for (const d of incoming as Detection[]) {
    if (!seen.has(d.id)) {
      c.detections.push(d);
      seen.add(d.id);
    }
  }
  const saved = await store.updateCase(c);
  return NextResponse.json(toCaseRecord(saved));
}
