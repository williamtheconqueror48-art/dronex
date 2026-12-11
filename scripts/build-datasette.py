#!/usr/bin/env python3
"""DRONEX — build a SQLite snapshot for Datasette.

Reads db/schema.sql (as documentation of the shape; the SQLite DDL below
mirrors it), data/drone_models.json, and data/cases/*.json if present, and
writes db/dronex-datasette.db. Stdlib only — no extra packages.
Datasette can then serve it:  datasette serve db/dronex-datasette.db

Usage:  python3 scripts/build-datasette.py [--out db/dronex-datasette.db]
"""
import argparse
import json
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

SQLITE_DDL = """
CREATE TABLE IF NOT EXISTS drone_models (
  id TEXT PRIMARY KEY, make TEXT NOT NULL, model TEXT NOT NULL,
  manufacturer TEXT NOT NULL DEFAULT '', country_of_origin TEXT NOT NULL DEFAULT '',
  max_range_km REAL, max_flight_time_min REAL, max_speed_kmh REAL,
  control_link_km REAL, payload_kg REAL,
  source_url TEXT NOT NULL DEFAULT '', source_dataset TEXT NOT NULL DEFAULT '',
  license TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, source_video_name TEXT NOT NULL DEFAULT '',
  video_sha256 TEXT NOT NULL DEFAULT '', input_quality_score INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open', notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS detections (
  id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id),
  keyframe_index INTEGER NOT NULL, timestamp_s REAL NOT NULL,
  bbox TEXT NOT NULL, confidence REAL NOT NULL, verdict TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS identifications (
  detection_id TEXT NOT NULL, case_id TEXT NOT NULL REFERENCES cases(id),
  model_id TEXT NOT NULL, method TEXT NOT NULL, confidence REAL NOT NULL,
  claim_strength TEXT NOT NULL, source_url TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (detection_id, model_id)
);
CREATE TABLE IF NOT EXISTS geolocations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, case_id TEXT NOT NULL REFERENCES cases(id),
  method TEXT NOT NULL, latitude REAL, longitude REAL, confidence REAL NOT NULL,
  claim_strength TEXT NOT NULL, evidence TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS radius_analyses (
  id INTEGER PRIMARY KEY AUTOINCREMENT, case_id TEXT NOT NULL REFERENCES cases(id),
  capture_lat REAL NOT NULL, capture_lon REAL NOT NULL, model_id TEXT NOT NULL,
  one_way_km REAL, return_km REAL, claim_strength TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS flight_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, case_id TEXT NOT NULL REFERENCES cases(id),
  data TEXT NOT NULL
);
"""


def load_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:  # corrupt file: skip, don't fail the build
        print(f"warning: skipping {path}: {exc}", file=sys.stderr)
        return None


def main() -> int:
    ap = argparse.ArgumentParser(description="Build the DRONEX Datasette snapshot.")
    ap.add_argument("--out", default=str(ROOT / "db" / "dronex-datasette.db"))
    args = ap.parse_args()
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.exists():
        out.unlink()

    schema = ROOT / "db" / "schema.sql"
    if not schema.exists():
        print(f"error: {schema} missing", file=sys.stderr)
        return 1

    con = sqlite3.connect(out)
    try:
        con.executescript(SQLITE_DDL)

        models_path = ROOT / "data" / "drone_models.json"
        models = load_json(models_path)
        n_models = 0
        if isinstance(models, list):
            for m in models:
                con.execute(
                    "INSERT OR REPLACE INTO drone_models VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        m.get("id"), m.get("make"), m.get("model"), m.get("manufacturer"),
                        m.get("country_of_origin"), m.get("max_range_km"),
                        m.get("max_flight_time_min"), m.get("max_speed_kmh"),
                        m.get("control_link_km"), m.get("payload_kg"),
                        m.get("source_url", ""), m.get("source_dataset", ""),
                        m.get("license", ""),
                    ),
                )
                n_models += 1

        cases_dir = ROOT / "data" / "cases"
        n_cases = n_det = n_ident = n_geo = n_rad = n_fl = 0
        if cases_dir.is_dir():
            for f in sorted(cases_dir.glob("*.json")):
                c = load_json(f)
                if not isinstance(c, dict) or "id" not in c:
                    continue
                con.execute(
                    "INSERT OR REPLACE INTO cases VALUES (?,?,?,?,?,?,?,?)",
                    (
                        c.get("id"), c.get("title", ""), c.get("source_video_name", ""),
                        c.get("video_sha256", ""), c.get("input_quality_score", 0),
                        c.get("status", "open"), c.get("notes", ""), c.get("created_at", ""),
                    ),
                )
                n_cases += 1
                for d in c.get("detections") or []:
                    con.execute(
                        "INSERT OR REPLACE INTO detections VALUES (?,?,?,?,?,?,?)",
                        (
                            d.get("id"), c["id"], d.get("keyframe_index"),
                            d.get("timestamp_s"), json.dumps(d.get("bbox")),
                            d.get("confidence"), d.get("verdict"),
                        ),
                    )
                    n_det += 1
                for i in c.get("identifications") or []:
                    con.execute(
                        "INSERT OR REPLACE INTO identifications VALUES (?,?,?,?,?,?,?)",
                        (
                            i.get("detection_id"), c["id"], i.get("model_id"),
                            i.get("method"), i.get("confidence"),
                            i.get("claim_strength"), i.get("source_url", ""),
                        ),
                    )
                    n_ident += 1
                g = c.get("geolocation")
                if isinstance(g, dict):
                    con.execute(
                        "INSERT INTO geolocations (case_id, method, latitude, longitude, confidence, claim_strength, evidence) VALUES (?,?,?,?,?,?,?)",
                        (
                            c["id"], g.get("method"), g.get("latitude"), g.get("longitude"),
                            g.get("confidence"), g.get("claim_strength"), g.get("evidence", ""),
                        ),
                    )
                    n_geo += 1
                r = c.get("radius")
                if isinstance(r, dict):
                    con.execute(
                        "INSERT INTO radius_analyses (case_id, capture_lat, capture_lon, model_id, one_way_km, return_km, claim_strength) VALUES (?,?,?,?,?,?,?)",
                        (
                            c["id"], r.get("capture_lat"), r.get("capture_lon"),
                            r.get("model_id"), r.get("one_way_km"), r.get("return_km"),
                            r.get("claim_strength"),
                        ),
                    )
                    n_rad += 1
                fl = c.get("flight_log")
                if isinstance(fl, dict):
                    con.execute(
                        "INSERT INTO flight_logs (case_id, data) VALUES (?,?)",
                        (c["id"], json.dumps(fl)),
                    )
                    n_fl += 1
        con.commit()
    finally:
        con.close()

    print(f"wrote {out}")
    print(
        f"models={n_models} cases={n_cases} detections={n_det} "
        f"identifications={n_ident} geolocations={n_geo} radius={n_rad} flight_logs={n_fl}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
