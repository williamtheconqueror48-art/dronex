// POST /api/cases/[id]/radius — compute and store the origin radius.
// Body: { model_id: string, capture_lat?: number, capture_lon?: number }.
// Coordinates default to the case's stored geolocation. When the model's
// range cannot be established from published specs (or the speed x
// endurance fallback), the route answers 422 — it never invents a range.

import { NextRequest, NextResponse } from 'next/server';
import { getStore, toCaseRecord } from '@/lib/store';
import { getModel } from '@/lib/specs';
import { originRadius } from '@/lib/radius';
import type { RadiusAnalysis } from '@/lib/types';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const store = await getStore();
  const c = await store.getCase(id);
  if (!c) return NextResponse.json({ error: `No case with id ${id}.` }, { status: 404 });
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }
  const modelId = body.model_id;
  if (typeof modelId !== 'string' || !modelId) {
    return NextResponse.json({ error: 'Body must include model_id.' }, { status: 400 });
  }
  const model = getModel(modelId);
  if (!model) {
    return NextResponse.json({ error: `No drone model with id ${modelId}.` }, { status: 404 });
  }
  const captureLat =
    typeof body.capture_lat === 'number' ? body.capture_lat : c.geolocation?.latitude ?? null;
  const captureLon =
    typeof body.capture_lon === 'number' ? body.capture_lon : c.geolocation?.longitude ?? null;
  if (captureLat === null || captureLon === null) {
    return NextResponse.json(
      { error: 'No capture coordinates: supply capture_lat/capture_lon or set the case geolocation first.' },
      { status: 422 },
    );
  }
  const { oneWayKm, returnKm } = originRadius(model);
  if (oneWayKm === null || returnKm === null) {
    return NextResponse.json(
      {
        error: `Origin radius NOT ESTABLISHED for ${model.make} ${model.model}: no published max range and no speed x endurance fallback. No range invented.`,
      },
      { status: 422 },
    );
  }
  const radius: RadiusAnalysis = {
    capture_lat: captureLat,
    capture_lon: captureLon,
    model_id: model.id,
    one_way_km: Math.round(oneWayKm * 10) / 10,
    return_km: Math.round(returnKm * 10) / 10,
    // Published max range is a manufacturer figure: REPORTED, not CONFIRMED.
    // The speed x endurance fallback is weaker — still REPORTED here, with
    // the derivation recorded in the case notes by the caller.
    claim_strength: 'REPORTED',
  };
  c.radius = radius;
  const saved = await store.updateCase(c);
  return NextResponse.json(toCaseRecord(saved));
}
