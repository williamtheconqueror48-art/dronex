-- DRONEX — Neon (Postgres) schema.
-- Tables mirror lib/types.ts. JSONB is used for bbox (detections) and for
-- the parsed flight-log document; everything else is a plain column so it
-- stays queryable. Claim strength is a checked text value on every
-- analytical table. No row here is ever a guess: unknown numerics are NULL.
-- Do NOT run neon-setup.py against this file unadapted (its table assertion
-- is hardcoded to another project); the deploy agent adapts it.

CREATE TABLE IF NOT EXISTS drone_models (
  id TEXT PRIMARY KEY,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  manufacturer TEXT NOT NULL DEFAULT '',
  country_of_origin TEXT NOT NULL DEFAULT '',
  max_range_km DOUBLE PRECISION,
  max_flight_time_min DOUBLE PRECISION,
  max_speed_kmh DOUBLE PRECISION,
  control_link_km DOUBLE PRECISION,
  payload_kg DOUBLE PRECISION,
  source_url TEXT NOT NULL DEFAULT '',
  source_dataset TEXT NOT NULL DEFAULT '',
  license TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_drone_models_make ON drone_models (make);
CREATE INDEX IF NOT EXISTS idx_drone_models_model ON drone_models (model);

CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  source_video_name TEXT NOT NULL DEFAULT '',
  video_sha256 TEXT NOT NULL DEFAULT '',
  input_quality_score INTEGER NOT NULL DEFAULT 0 CHECK (input_quality_score BETWEEN 0 AND 100),
  status TEXT NOT NULL DEFAULT 'open',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cases_created ON cases (created_at DESC);

CREATE TABLE IF NOT EXISTS detections (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases (id) ON DELETE CASCADE,
  keyframe_index INTEGER NOT NULL,
  timestamp_s DOUBLE PRECISION NOT NULL,
  -- Normalised bbox {x, y, w, h}, 0..1, relative to the source frame.
  bbox JSONB NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  verdict TEXT NOT NULL CHECK (verdict IN ('drone', 'likely_bird', 'likely_aircraft', 'not_a_drone', 'unknown')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_detections_case ON detections (case_id, keyframe_index);

CREATE TABLE IF NOT EXISTS identifications (
  detection_id TEXT NOT NULL REFERENCES detections (id) ON DELETE CASCADE,
  case_id TEXT NOT NULL REFERENCES cases (id) ON DELETE CASCADE,
  model_id TEXT NOT NULL REFERENCES drone_models (id),
  method TEXT NOT NULL CHECK (method IN ('local_db', 'reverse_search', 'manual', 'flight_log')),
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  claim_strength TEXT NOT NULL CHECK (claim_strength IN ('CONFIRMED', 'REPORTED', 'INFERENCE', 'NOT ESTABLISHED')),
  source_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (detection_id, model_id)
);
CREATE INDEX IF NOT EXISTS idx_identifications_case ON identifications (case_id);

CREATE TABLE IF NOT EXISTS geolocations (
  id SERIAL PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases (id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('exif', 'shadow', 'landmark', 'ai_hypothesis', 'none')),
  latitude DOUBLE PRECISION CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180),
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  claim_strength TEXT NOT NULL CHECK (claim_strength IN ('CONFIRMED', 'REPORTED', 'INFERENCE', 'NOT ESTABLISHED')),
  evidence TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_geolocations_case ON geolocations (case_id);

CREATE TABLE IF NOT EXISTS radius_analyses (
  id SERIAL PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases (id) ON DELETE CASCADE,
  capture_lat DOUBLE PRECISION NOT NULL CHECK (capture_lat BETWEEN -90 AND 90),
  capture_lon DOUBLE PRECISION NOT NULL CHECK (capture_lon BETWEEN -180 AND 180),
  model_id TEXT NOT NULL REFERENCES drone_models (id),
  -- A radius is a bound, not a pinpoint. NULL means NOT ESTABLISHED.
  one_way_km DOUBLE PRECISION,
  return_km DOUBLE PRECISION,
  claim_strength TEXT NOT NULL CHECK (claim_strength IN ('CONFIRMED', 'REPORTED', 'INFERENCE', 'NOT ESTABLISHED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_radius_case ON radius_analyses (case_id);

CREATE TABLE IF NOT EXISTS flight_logs (
  id SERIAL PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases (id) ON DELETE CASCADE,
  -- Parsed flight-log document: { home: {lat, lon} | null,
  -- path: [{lat, lon, alt_m, timestamp_s}], model_hint, recordCount }.
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_flight_logs_case ON flight_logs (case_id);
