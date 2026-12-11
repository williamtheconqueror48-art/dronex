// DRONEX — FollowTheMoney export for a case.
// Plain JSON in the FtM entity shape ({id, schema, properties}); no FtM
// library dependency. Every entity carries claim_strength — the same
// discipline as the rest of DRONEX: a detection is INFERENCE (model
// output), a radius is a bound, a geolocation carries its own strength.

import type { Case, ClaimStrength } from './types';

interface FtmEntity {
  id: string;
  schema: string;
  properties: Record<string, unknown[]>;
  claim_strength: ClaimStrength;
}

function detectionStrength(confidence: number): ClaimStrength {
  // A model detection is an inference whatever its confidence; the
  // confidence number is shown alongside, never folded into a stronger word.
  void confidence;
  return 'INFERENCE';
}

export function caseToFtm(c: Case): object {
  const entities: FtmEntity[] = [];

  entities.push({
    id: `video-${c.id}`,
    schema: 'Video',
    properties: {
      name: [c.title],
      fileName: [c.source_video_name],
      sha256: c.video_sha256 ? [c.video_sha256] : [],
      inputQualityScore: [c.input_quality_score],
      status: [c.status],
      claim_strength: [c.video_sha256 ? 'CONFIRMED' : 'REPORTED'],
    },
    claim_strength: c.video_sha256 ? 'CONFIRMED' : 'REPORTED',
  });

  const modelByDetection = new Map(c.identifications.map((i) => [i.detection_id, i]));
  for (const d of c.detections) {
    const ident = modelByDetection.get(d.id);
    entities.push({
      id: `detection-${d.id}`,
      schema: 'Detection',
      properties: {
        name: [`Detection ${d.id} @ ${d.timestamp_s}s (keyframe ${d.keyframe_index})`],
        verdict: [d.verdict],
        confidence: [d.confidence],
        bbox: [JSON.stringify(d.bbox)],
        keyframeIndex: [d.keyframe_index],
        timestampS: [d.timestamp_s],
        identifiedModel: ident ? [ident.model_id] : [],
        identificationMethod: ident ? [ident.method] : [],
        identificationConfidence: ident ? [ident.confidence] : [],
        identificationSource: ident && ident.source_url ? [ident.source_url] : [],
        claim_strength: [detectionStrength(d.confidence)],
      },
      claim_strength: detectionStrength(d.confidence),
    });
  }

  if (c.geolocation && c.geolocation.latitude !== null && c.geolocation.longitude !== null) {
    entities.push({
      id: `capture-${c.id}`,
      schema: 'Location',
      properties: {
        name: [`Capture location for case ${c.id}`],
        latitude: [String(c.geolocation.latitude)],
        longitude: [String(c.geolocation.longitude)],
        method: [c.geolocation.method],
        confidence: [c.geolocation.confidence],
        evidence: [c.geolocation.evidence],
        claim_strength: [c.geolocation.claim_strength],
      },
      claim_strength: c.geolocation.claim_strength,
    });
  }

  if (c.radius) {
    const oneWay = Number.isFinite(c.radius.one_way_km) ? c.radius.one_way_km : null;
    const ret = Number.isFinite(c.radius.return_km) ? c.radius.return_km : null;
    entities.push({
      id: `radius-${c.id}`,
      schema: 'Flight',
      properties: {
        name: [
          oneWay !== null
            ? `Origin radius — one-way ${oneWay} km, return ${ret} km`
            : 'Origin radius — range NOT ESTABLISHED',
        ],
        captureLatitude: [String(c.radius.capture_lat)],
        captureLongitude: [String(c.radius.capture_lon)],
        modelId: [c.radius.model_id],
        oneWayKm: oneWay !== null ? [oneWay] : [],
        returnKm: ret !== null ? [ret] : [],
        note: ['Radius is a bound on the launch area, not a pinpoint location.'],
        claim_strength: [c.radius.claim_strength],
      },
      claim_strength: c.radius.claim_strength,
    });
  }

  if (c.flight_log && typeof c.flight_log === 'object') {
    const fl = c.flight_log as {
      home?: { lat: number; lon: number } | null;
      recordCount?: number;
      model_hint?: string | null;
    };
    entities.push({
      id: `flightlog-${c.id}`,
      schema: 'Flight',
      properties: {
        name: [`Flight log for case ${c.id}`],
        homeLatitude: fl.home ? [String(fl.home.lat)] : [],
        homeLongitude: fl.home ? [String(fl.home.lon)] : [],
        recordCount: typeof fl.recordCount === 'number' ? [fl.recordCount] : [],
        modelHint: fl.model_hint ? [fl.model_hint] : [],
        claim_strength: ['REPORTED'],
      },
      claim_strength: 'REPORTED',
    });
  }

  return {
    $schema: 'https://followthemoney.tech/explorer/#schema',
    generated_by: 'DRONEX 0.1.0 (server /ftm endpoint)',
    generated_at: new Date().toISOString(),
    case: { id: c.id, title: c.title, created_at: c.created_at },
    entities,
  };
}
