// DRONEX — case store (SERVER ONLY — uses node:fs; never import from
// client components).
//
// Two backends behind one interface:
//   - JSON store (default): one file per case under data/cases/<id>.json.
//   - Neon Postgres (when DATABASE_URL is set): the tables in db/schema.sql.
// The swap is this file alone; routes call getStore() and nothing else.
//
// Canonical stored shape is the backend `Case` plus the UI's working
// fields (video_name, notes, model snapshot) so a round-trip through the
// API loses nothing the UI sent. API routes convert to/from CaseRecord.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type {
  Case,
  CaseRecord,
  Detection,
  DroneModel,
  Geolocation,
  Identification,
  RadiusAnalysis,
} from './types';
import { getModel } from './specs';

export type StoredCase = Case & {
  video_name?: string | null;
  notes?: string;
  model?: DroneModel | null;
};

export interface CaseStore {
  kind: 'json' | 'neon';
  listCases(): Promise<StoredCase[]>;
  getCase(id: string): Promise<StoredCase | null>;
  createCase(c: StoredCase): Promise<StoredCase>;
  updateCase(c: StoredCase): Promise<StoredCase>;
}

const CASES_DIR = path.join(process.cwd(), 'data', 'cases');

function newId(): string {
  return `case-${randomUUID()}`;
}

export function blankCase(title: string): StoredCase {
  return {
    id: newId(),
    title,
    source_video_name: '',
    video_sha256: '',
    input_quality_score: 0,
    status: 'open',
    created_at: new Date().toISOString(),
    detections: [],
    identifications: [],
    video_name: null,
    notes: '',
    model: null,
  };
}

// ---------------------------------------------------------------------------
// JSON store
// ---------------------------------------------------------------------------
class JsonStore implements CaseStore {
  kind: 'json' = 'json';

  private file(id: string): string {
    return path.join(CASES_DIR, `${id}.json`);
  }

  async listCases(): Promise<StoredCase[]> {
    try {
      await fs.mkdir(CASES_DIR, { recursive: true });
      const files = (await fs.readdir(CASES_DIR)).filter((f) => f.endsWith('.json')).sort();
      const out: StoredCase[] = [];
      for (const f of files) {
        try {
          out.push(JSON.parse(await fs.readFile(path.join(CASES_DIR, f), 'utf8')) as StoredCase);
        } catch {
          // A corrupt case file is skipped, not fatal to the list.
        }
      }
      return out.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    } catch {
      return [];
    }
  }

  async getCase(id: string): Promise<StoredCase | null> {
    try {
      return JSON.parse(await fs.readFile(this.file(id), 'utf8')) as StoredCase;
    } catch {
      return null;
    }
  }

  async createCase(c: StoredCase): Promise<StoredCase> {
    await fs.mkdir(CASES_DIR, { recursive: true });
    await fs.writeFile(this.file(c.id), JSON.stringify(c, null, 2), 'utf8');
    return c;
  }

  async updateCase(c: StoredCase): Promise<StoredCase> {
    await fs.mkdir(CASES_DIR, { recursive: true });
    await fs.writeFile(this.file(c.id), JSON.stringify(c, null, 2), 'utf8');
    return c;
  }
}

// ---------------------------------------------------------------------------
// Neon store (used only when DATABASE_URL is set)
// ---------------------------------------------------------------------------
class NeonStore implements CaseStore {
  kind: 'neon' = 'neon';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private sql: any;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(sql: any) {
    this.sql = sql;
  }

  private rowToCase(row: Record<string, unknown>): StoredCase {
    return {
      id: String(row.id),
      title: String(row.title ?? ''),
      source_video_name: String(row.source_video_name ?? ''),
      video_sha256: String(row.video_sha256 ?? ''),
      input_quality_score: Number(row.input_quality_score ?? 0),
      status: String(row.status ?? 'open'),
      created_at:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at ?? new Date().toISOString()),
      detections: (row.detections as Detection[]) ?? [],
      identifications: (row.identifications as Identification[]) ?? [],
      geolocation: (row.geolocation as Geolocation | undefined) ?? undefined,
      radius: (row.radius as RadiusAnalysis | undefined) ?? undefined,
      // flight_logs stores the parsed log under a `data` JSONB column;
      // row_to_json wraps it, so unwrap here.
      flight_log:
        row.flight_log && typeof row.flight_log === 'object' && 'data' in (row.flight_log as Record<string, unknown>)
          ? ((row.flight_log as Record<string, unknown>).data as object)
          : ((row.flight_log as object | undefined) ?? undefined),
      video_name: (row.source_video_name as string | null) ?? null,
      notes: String(row.notes ?? ''),
      model: null,
    };
  }

  async listCases(): Promise<StoredCase[]> {
    const rows = await this.sql`
      SELECT c.*, COALESCE(
        (SELECT json_agg(d.*) FROM detections d WHERE d.case_id = c.id), '[]'::json) AS detections,
        COALESCE(
        (SELECT json_agg(i.*) FROM identifications i WHERE i.case_id = c.id), '[]'::json) AS identifications,
        (SELECT row_to_json(g) FROM geolocations g WHERE g.case_id = c.id LIMIT 1) AS geolocation,
        (SELECT row_to_json(r) FROM radius_analyses r WHERE r.case_id = c.id LIMIT 1) AS radius,
        (SELECT row_to_json(f) FROM flight_logs f WHERE f.case_id = c.id LIMIT 1) AS flight_log
      FROM cases c ORDER BY c.created_at DESC`;
    return rows.map((r: Record<string, unknown>) => this.rowToCase(r));
  }

  async getCase(id: string): Promise<StoredCase | null> {
    const rows = await this.sql`SELECT * FROM cases WHERE id = ${id} LIMIT 1`;
    if (rows.length === 0) return null;
    const c = this.rowToCase(rows[0] as Record<string, unknown>);
    c.detections = (await this.sql`SELECT * FROM detections WHERE case_id = ${id} ORDER BY keyframe_index, id`) as Detection[];
    c.identifications = (await this.sql`SELECT * FROM identifications WHERE case_id = ${id}`) as Identification[];
    const geo = await this.sql`SELECT * FROM geolocations WHERE case_id = ${id} LIMIT 1`;
    if (geo.length > 0) c.geolocation = geo[0] as Geolocation;
    const rad = await this.sql`SELECT * FROM radius_analyses WHERE case_id = ${id} LIMIT 1`;
    if (rad.length > 0) c.radius = rad[0] as RadiusAnalysis;
    const fl = await this.sql`SELECT * FROM flight_logs WHERE case_id = ${id} LIMIT 1`;
    if (fl.length > 0) {
      const row = fl[0] as Record<string, unknown>;
      c.flight_log = (row.data as object | undefined) ?? (row as object);
    }
    return c;
  }

  async createCase(c: StoredCase): Promise<StoredCase> {
    await this.sql`
      INSERT INTO cases (id, title, source_video_name, video_sha256, input_quality_score, status, created_at, notes)
      VALUES (${c.id}, ${c.title}, ${c.source_video_name}, ${c.video_sha256}, ${c.input_quality_score}, ${c.status}, ${c.created_at}, ${c.notes ?? ''})
      ON CONFLICT (id) DO NOTHING`;
    return this.updateCase(c);
  }

  async updateCase(c: StoredCase): Promise<StoredCase> {
    await this.sql`
      UPDATE cases SET title = ${c.title}, source_video_name = ${c.source_video_name},
        video_sha256 = ${c.video_sha256}, input_quality_score = ${c.input_quality_score},
        status = ${c.status}, notes = ${c.notes ?? ''} WHERE id = ${c.id}`;
    await this.sql`DELETE FROM detections WHERE case_id = ${c.id}`;
    for (const d of c.detections) {
      await this.sql`
        INSERT INTO detections (id, case_id, keyframe_index, timestamp_s, bbox, confidence, verdict)
        VALUES (${d.id}, ${c.id}, ${d.keyframe_index}, ${d.timestamp_s}, ${JSON.stringify(d.bbox)}::jsonb, ${d.confidence}, ${d.verdict})`;
    }
    await this.sql`DELETE FROM identifications WHERE case_id = ${c.id}`;
    for (const i of c.identifications) {
      await this.sql`
        INSERT INTO identifications (detection_id, case_id, model_id, method, confidence, claim_strength, source_url)
        VALUES (${i.detection_id}, ${c.id}, ${i.model_id}, ${i.method}, ${i.confidence}, ${i.claim_strength}, ${i.source_url})`;
    }
    await this.sql`DELETE FROM geolocations WHERE case_id = ${c.id}`;
    if (c.geolocation) {
      const g = c.geolocation;
      await this.sql`
        INSERT INTO geolocations (case_id, method, latitude, longitude, confidence, claim_strength, evidence)
        VALUES (${c.id}, ${g.method}, ${g.latitude}, ${g.longitude}, ${g.confidence}, ${g.claim_strength}, ${g.evidence})`;
    }
    await this.sql`DELETE FROM radius_analyses WHERE case_id = ${c.id}`;
    if (c.radius) {
      const r = c.radius;
      await this.sql`
        INSERT INTO radius_analyses (case_id, capture_lat, capture_lon, model_id, one_way_km, return_km, claim_strength)
        VALUES (${c.id}, ${r.capture_lat}, ${r.capture_lon}, ${r.model_id}, ${r.one_way_km}, ${r.return_km}, ${r.claim_strength})`;
    }
    await this.sql`DELETE FROM flight_logs WHERE case_id = ${c.id}`;
    if (c.flight_log) {
      await this.sql`
        INSERT INTO flight_logs (case_id, data) VALUES (${c.id}, ${JSON.stringify(c.flight_log)}::jsonb)`;
    }
    return c;
  }
}

let storePromise: Promise<CaseStore> | null = null;

/** The one-file swap point: DATABASE_URL set -> Neon, else local JSON. */
export function getStore(): Promise<CaseStore> {
  if (!storePromise) {
    storePromise = (async (): Promise<CaseStore> => {
      if (process.env.DATABASE_URL) {
        const { neon } = await import('@neondatabase/serverless');
        return new NeonStore(neon(process.env.DATABASE_URL));
      }
      return new JsonStore();
    })();
  }
  return storePromise;
}

// ---------------------------------------------------------------------------
// Conversion between the canonical Case and the UI's CaseRecord.
// ---------------------------------------------------------------------------
export function toCaseRecord(c: StoredCase): CaseRecord {
  const model =
    c.model ??
    (c.identifications.length > 0 ? (getModel(c.identifications[0].model_id) ?? null) : null);
  return {
    id: c.id,
    title: c.title,
    created_at: c.created_at,
    video_name: c.video_name ?? c.source_video_name ?? null,
    detections: c.detections,
    identifications: c.identifications,
    geolocation: c.geolocation ?? null,
    radius: c.radius ?? null,
    model,
    notes: c.notes ?? '',
  };
}

/** Build a canonical stored case from a UI CaseRecord POST body. */
export function fromCaseRecord(body: Record<string, unknown>): StoredCase {
  const rec = body as unknown as CaseRecord & {
    source_video_name?: string;
    video_sha256?: string;
    input_quality_score?: number;
    status?: string;
    flight_log?: object;
  };
  const c = blankCase(String(rec.title ?? 'Untitled case'));
  if (typeof rec.id === 'string' && rec.id) c.id = rec.id;
  if (typeof rec.created_at === 'string' && rec.created_at) c.created_at = rec.created_at;
  c.source_video_name = rec.source_video_name ?? rec.video_name ?? '';
  c.video_name = rec.video_name ?? c.source_video_name ?? null;
  c.video_sha256 = rec.video_sha256 ?? '';
  c.input_quality_score =
    typeof rec.input_quality_score === 'number' ? rec.input_quality_score : 0;
  c.status = rec.status ?? 'open';
  c.detections = Array.isArray(rec.detections) ? rec.detections : [];
  c.identifications = Array.isArray(rec.identifications) ? rec.identifications : [];
  if (rec.geolocation) c.geolocation = rec.geolocation;
  if (rec.radius) c.radius = rec.radius;
  if (rec.flight_log) c.flight_log = rec.flight_log;
  if (typeof rec.notes === 'string') c.notes = rec.notes;
  if (rec.model) c.model = rec.model;
  return c;
}
