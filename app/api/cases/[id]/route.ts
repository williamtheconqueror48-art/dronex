// GET /api/cases/[id] — one case (CaseRecord + canonical provenance fields).

import { NextRequest, NextResponse } from 'next/server';
import { getStore, toCaseRecord } from '@/lib/store';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const store = await getStore();
  const c = await store.getCase(id);
  if (!c) return NextResponse.json({ error: `No case with id ${id}.` }, { status: 404 });
  const rec = toCaseRecord(c);
  return NextResponse.json({
    ...rec,
    source_video_name: c.source_video_name,
    video_sha256: c.video_sha256,
    input_quality_score: c.input_quality_score,
    status: c.status,
    flight_log: c.flight_log ?? null,
  });
}
