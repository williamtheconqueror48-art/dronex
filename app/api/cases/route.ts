// GET /api/cases — list cases (newest first).
// POST /api/cases — save a case. Accepts the UI's CaseRecord shape (what
// the frontend POSTs) or the canonical Case shape; returns a CaseRecord
// plus the canonical provenance fields.

import { NextRequest, NextResponse } from 'next/server';
import { fromCaseRecord, getStore, toCaseRecord } from '@/lib/store';

export async function GET() {
  const store = await getStore();
  const cases = await store.listCases();
  return NextResponse.json(cases.map(toCaseRecord));
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }
  if (!body || typeof body.title !== 'string' || !body.title.trim()) {
    return NextResponse.json({ error: 'A case needs a title.' }, { status: 400 });
  }
  const store = await getStore();
  const c = fromCaseRecord(body);
  // A client-supplied id that already exists is an update, not a duplicate.
  const existing = await store.getCase(c.id);
  const saved = existing ? await store.updateCase(c) : await store.createCase(c);
  const rec = toCaseRecord(saved);
  return NextResponse.json({
    ...rec,
    source_video_name: saved.source_video_name,
    video_sha256: saved.video_sha256,
    input_quality_score: saved.input_quality_score,
    status: saved.status,
    flight_log: saved.flight_log ?? null,
  });
}
