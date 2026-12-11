// DRONEX — geolocation routes: EXIF, shadow geometry, landmark.
// AI geolocation is NOT implemented by design (see aiGeolocation stub
// below): a model guessing coordinates from pixels is not evidence.
// Only three routes exist: recorded GPS (EXIF), sun geometry (shadow),
// and a human-supplied landmark match backed by a source URL.

import exifr from 'exifr';
import type { Geolocation } from './types';

/** AI geolocation is deliberately disabled. Never flip this to true
 *  without an explicit decision recorded in the case notes. */
export const AI_GEOLOCATION_ENABLED = false;

export function emptyGeolocation(): Geolocation {
  return {
    method: 'none',
    latitude: null,
    longitude: null,
    confidence: 0,
    claim_strength: 'NOT ESTABLISHED',
    evidence:
      'No geolocation route has run yet. EXIF, shadow and landmark are the only routes; AI geolocation is not offered.',
  };
}

// ---------------------------------------------------------------------------
// EXIF — GPS tags recorded by the capturing device. The strongest route:
// the coordinates are a recorded fact, not an inference.
// ---------------------------------------------------------------------------
export async function extractExifLocation(file: File | Blob): Promise<Geolocation> {
  try {
    const gps = await exifr.gps(file);
    if (gps && Number.isFinite(gps.latitude) && Number.isFinite(gps.longitude)) {
      return {
        method: 'exif',
        latitude: gps.latitude,
        longitude: gps.longitude,
        confidence: 0.95,
        claim_strength: 'CONFIRMED',
        evidence: `GPS coordinates read from EXIF tags in the source file: ${gps.latitude.toFixed(6)}, ${gps.longitude.toFixed(6)}. Recorded by the capturing device; verify the file is the original, not a re-encode (re-encodes commonly strip EXIF).`,
      };
    }
  } catch (err) {
    return {
      method: 'none',
      latitude: null,
      longitude: null,
      confidence: 0,
      claim_strength: 'NOT ESTABLISHED',
      evidence: `EXIF read failed: ${err instanceof Error ? err.message : String(err)}. No GPS tags recovered.`,
    };
  }
  return {
    method: 'none',
    latitude: null,
    longitude: null,
    confidence: 0,
    claim_strength: 'NOT ESTABLISHED',
    evidence:
      'No GPS tags found in EXIF. Absence of tags proves nothing — the file may be a re-encode, a screen recording, or from a device with location off.',
  };
}

// ---------------------------------------------------------------------------
// SHADOW — solar-position geometry. Given a shadow's length and the height
// of the object casting it, plus the date and time, the sun's altitude is
// fixed — and that constrains latitude to a band (two solutions: the sun
// geometry is symmetric about the solar noon meridian). This is real math,
// not a guess, and the output is a BAND, never a pinpoint. Longitude
// cannot be derived from one shadow and stays null.
// ---------------------------------------------------------------------------
export interface ShadowInput {
  /** Shadow length in metres, measured in the frame. */
  shadowLengthM: number;
  /** Height of the object casting the shadow, in metres. */
  objectHeightM: number;
  /** Capture date, YYYY-MM-DD. */
  date: string;
  /** Capture time in UTC, HH:MM (24h). */
  timeUtc: string;
  /** Capture longitude if known (from EXIF or landmark); refines the hour angle. */
  longitude?: number;
}

export interface ShadowEstimate {
  latitudeBand: [number, number] | null;
  solarAltitudeDeg: number;
  declinationDeg: number;
  /** The one or two latitudes consistent with the geometry. */
  solutions: number[];
  note: string;
}

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

function dayOfYear(dateStr: string): number {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  return Math.floor((d.getTime() - start) / 86400000);
}

export function estimateLatitudeFromShadow(input: ShadowInput): ShadowEstimate {
  const { shadowLengthM, objectHeightM, date, timeUtc, longitude } = input;
  const solarAltitudeDeg = Math.atan2(objectHeightM, shadowLengthM) * DEG;

  const n = dayOfYear(date);
  // Cooper's approximation for solar declination.
  const declinationDeg = -23.44 * Math.cos(((2 * Math.PI) / 365) * (n + 10));

  const [hh, mm] = timeUtc.split(':').map(Number);
  const utcHours = (hh || 0) + (mm || 0) / 60;
  // Solar time corrects UTC by longitude (15 deg per hour).
  const solarHours = utcHours + (longitude ?? 0) / 15;
  const hourAngleDeg = 15 * (solarHours - 12);

  // sin(alpha) = sin(phi) sin(delta) + cos(phi) cos(delta) cos(H)
  // => A sin(phi) + B cos(phi) = C, solved as R sin(phi + psi) = C.
  const A = Math.sin(declinationDeg * RAD);
  const B = Math.cos(declinationDeg * RAD) * Math.cos(hourAngleDeg * RAD);
  const C = Math.sin(solarAltitudeDeg * RAD);
  const R = Math.hypot(A, B);
  const psi = Math.atan2(B, A);

  if (Math.abs(C) > R) {
    return {
      latitudeBand: null,
      solarAltitudeDeg,
      declinationDeg,
      solutions: [],
      note: 'No latitude satisfies this shadow geometry for the given date/time — one of the inputs (shadow length, object height, date, time) is wrong.',
    };
  }
  const base = Math.asin(Math.max(-1, Math.min(1, C / R))) * DEG;
  const candidates = [base - psi * DEG, 180 - base - psi * DEG]
    .map((v) => ((v + 90) % 360 + 360) % 360 - 90)
    .filter((v) => v >= -90 && v <= 90);
  const solutions = [...new Set(candidates.map((v) => Math.round(v * 100) / 100))];
  const latitudeBand: [number, number] | null =
    solutions.length > 0 ? [Math.min(...solutions), Math.max(...solutions)] : null;

  return {
    latitudeBand,
    solarAltitudeDeg: Math.round(solarAltitudeDeg * 100) / 100,
    declinationDeg: Math.round(declinationDeg * 100) / 100,
    solutions,
    note:
      solutions.length > 1
        ? 'Two latitudes fit the geometry (sun-path symmetry); the band spans both. A second shadow, a known landmark, or a tighter time is needed to narrow it.'
        : 'One latitude fits the geometry for the given date/time.',
  };
}

export function shadowToGeolocation(input: ShadowInput): Geolocation {
  const est = estimateLatitudeFromShadow(input);
  if (!est.latitudeBand) {
    return {
      method: 'none',
      latitude: null,
      longitude: null,
      confidence: 0,
      claim_strength: 'NOT ESTABLISHED',
      evidence: `Shadow analysis: ${est.note}`,
    };
  }
  const [lo, hi] = est.latitudeBand;
  const mid = Math.round(((lo + hi) / 2) * 10000) / 10000;
  const width = hi - lo;
  // Wide band = weak evidence. Cap confidence at 0.5; a single-shadow
  // estimate never rises above INFERENCE.
  const confidence = Math.max(0.1, Math.min(0.5, 0.5 - width / 180));
  return {
    method: 'shadow',
    latitude: mid,
    longitude: null,
    confidence: Math.round(confidence * 100) / 100,
    claim_strength: 'INFERENCE',
    evidence:
      `Shadow geometry: object ${input.objectHeightM} m casts a ${input.shadowLengthM} m shadow on ${input.date} at ${input.timeUtc} UTC ` +
      `(solar altitude ${est.solarAltitudeDeg} deg, declination ${est.declinationDeg} deg). Consistent latitude band ${lo} to ${hi} (solutions: ${est.solutions.join(', ')}); ` +
      `midpoint ${mid} shown, longitude NOT derivable from a single shadow. ${est.note}`,
  };
}

// ---------------------------------------------------------------------------
// LANDMARK — a human analyst matched a visible landmark to a map. Only
// valid when a source URL is supplied; without one there is no landmark
// geolocation, only an unrecorded assertion.
// ---------------------------------------------------------------------------
export function landmarkGeolocation(
  latitude: number,
  longitude: number,
  sourceUrl: string,
  evidence: string,
): Geolocation {
  if (!sourceUrl || !sourceUrl.trim()) {
    return {
      method: 'none',
      latitude: null,
      longitude: null,
      confidence: 0,
      claim_strength: 'NOT ESTABLISHED',
      evidence:
        'Landmark match claimed without a source URL. A landmark geolocation requires the map/photo source it was matched against.',
    };
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return {
      method: 'none',
      latitude: null,
      longitude: null,
      confidence: 0,
      claim_strength: 'NOT ESTABLISHED',
      evidence: 'Landmark coordinates out of range; nothing recorded.',
    };
  }
  return {
    method: 'landmark',
    latitude,
    longitude,
    confidence: 0.6,
    claim_strength: 'REPORTED',
    evidence: `${evidence} Source: ${sourceUrl}`,
  };
}

// ---------------------------------------------------------------------------
// AI GEOLOCATION — STUB, intentionally unimplemented.
// A model guessing coordinates from pixels is not evidence and DRONEX
// does not offer it. This stub exists so a caller can see the route is
// refused by design, not missing by accident.
// ---------------------------------------------------------------------------
export function aiGeolocation(): Geolocation {
  return {
    method: 'none',
    latitude: null,
    longitude: null,
    confidence: 0,
    claim_strength: 'NOT ESTABLISHED',
    evidence:
      'AI geolocation is disabled by design (AI_GEOLOCATION_ENABLED=false). Use EXIF, shadow geometry, or a sourced landmark match.',
  };
}
