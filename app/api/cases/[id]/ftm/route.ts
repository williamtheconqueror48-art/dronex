// GET /api/cases/[id]/ftm — FollowTheMoney JSON export for a case.
// Every entity carries claim_strength (see lib/ftm.ts).

import { NextRequest, NextResponse } from 'next/server';
import { getStore } from '@/lib/store';
import { caseToFtm } from '@/lib/ftm';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const store = await getStore();
  const c = await store.getCase(id);
  if (!c) return NextResponse.json({ error: `No case with id ${id}.` }, { status: 404 });
  return NextResponse.json(caseToFtm(c));
}
