// POST /api/cases/[id]/geolocation — set a case's geolocation.
// Body: a Geolocation object. Only EXIF / shadow / landmark / none are
// accepted; method 'ai_hypothesis' is rejected (AI geolocation is not offered).

import { NextRequest, NextResponse } from 'next/server';
import { getStore, toCaseRecord } from '@/lib/store';
import type { Geolocation } from '@/lib/types';

const METHODS = ['exif', 'shadow', 'landmark', 'none'] as const;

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
  const g = body as Geolocation;
  if (!g || typeof g !== 'object' || !(METHODS as readonly string[]).includes(g.method)) {
    return NextResponse.json(
      { error: "Geolocation method must be one of 'exif', 'shadow', 'landmark', 'none'. AI geolocation is not offered." },
      { status: 400 },
    );
  }
  if (typeof g.confidence !== 'number' || typeof g.claim_strength !== 'string') {
    return NextResponse.json(
      { error: 'Geolocation needs a numeric confidence and a claim_strength.' },
      { status: 400 },
    );
  }
  c.geolocation = {
    method: g.method,
    latitude: typeof g.latitude === 'number' ? g.latitude : null,
    longitude: typeof g.longitude === 'number' ? g.longitude : null,
    confidence: g.confidence,
    claim_strength: g.claim_strength,
    evidence: typeof g.evidence === 'string' ? g.evidence : '',
  };
  const saved = await store.updateCase(c);
  return NextResponse.json(toCaseRecord(saved));
}
