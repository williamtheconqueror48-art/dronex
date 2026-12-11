#!/usr/bin/env python3
"""Provision the Bonded-Leader Neon Postgres database and apply schema.sql.

Steps:
  1. Find (or create) the "bonded-leader" Neon project.
  2. Fetch a connection URI via the Neon API (kept in memory only, never logged).
  3. Apply schema.sql with psycopg and verify the four tables exist.

Usage:
    neon-setup.py [--project-name bonded-leader] [--schema PATH]

Auth: uses the stored custom.neon connector via authd surrogates.
Only talks to console.neon.tech.
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.request
import urllib.error

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/templates/skill/bin")
from dynamic_credentials import (
    add_surrogate_to_request,
    read_json_response,
    DynamicCredentialError,
)

CRED = "custom.neon"
HOSTS = ["console.neon.tech"]
API = "https://console.neon.tech/api/v2"


def api(method: str, path: str, payload: dict | None = None) -> dict:
    req = urllib.request.Request(API + path, method=method)
    if payload is not None:
        req = urllib.request.Request(
            API + path, data=json.dumps(payload).encode(), method=method
        )
        req.add_header("Content-Type", "application/json")
    req.add_header("Accept", "application/json")
    req.add_header("User-Agent", "bonded-leader-setup/1.0")
    add_surrogate_to_request(req, CRED, allowed_hosts=HOSTS)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            if resp.status == 204:
                return {}
            return read_json_response(resp)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")[:600]
        raise DynamicCredentialError(f"Neon {method} {path} -> {e.code}: {body}")


def find_or_create_project(name: str) -> dict:
    projects = api("GET", "/projects").get("projects", [])
    for p in projects:
        if p.get("name") == name:
            print(f"project exists: {name} ({p['id']})")
            return p
    created = api("POST", "/projects", {"project": {"name": name}})
    p = created["project"]
    print(f"project created: {name} ({p['id']})")
    return p


def connection_uri(project_id: str) -> str:
    import urllib.parse

    branches = api("GET", f"/projects/{project_id}/branches").get("branches", [])
    branch = next((b for b in branches if b.get("default")), branches[0])
    branch_id = branch["id"]
    roles = api("GET", f"/projects/{project_id}/branches/{branch_id}/roles").get("roles", [])
    dbs = api("GET", f"/projects/{project_id}/branches/{branch_id}/databases").get("databases", [])
    role_name = roles[0]["name"]
    db_name = next((d["name"] for d in dbs if d["name"] == "neondb"), dbs[0]["name"])
    query = urllib.parse.urlencode({
        "branch_id": branch_id,
        "database_name": db_name,
        "role_name": role_name,
    })
    res = api("GET", f"/projects/{project_id}/connection_uri?{query}")
    return res["uri"]


def apply_schema(uri: str, schema_path: str) -> None:
    import json as _json
    import subprocess

    with open(schema_path, "r", encoding="utf-8") as f:
        schema_sql = f.read()
    # NOTE (dronex adaptation): the shared neon-exec.js legacy mode hardcodes
    # its table check to another project's four tables, so it would return []
    # for this schema. Same binary, same stdin-pipe URI pattern — but the
    # parameterized "actions" mode, with an explicit verification query for
    # OUR seven tables. Auth/project logic below is unchanged.
    # Strip full-line -- comments BEFORE splitting: schema.sql's header
    # comment contains a semicolon ("document; everything else ..."), and a
    # naive split on ';' turns the comment tail into a bogus statement.
    # (All comments in schema.sql / seed.sql are full-line.)
    no_comments = "\n".join(
        line for line in schema_sql.splitlines()
        if not line.strip().startswith("--")
    )
    statements = [s.strip() for s in no_comments.split(";")]
    statements = [s for s in statements if s]
    actions = [{"sql": s, "returns": "none"} for s in statements]
    actions.append({
        "sql": "SELECT tablename FROM pg_tables WHERE schemaname='public' "
               "AND tablename IN ('cases','detections','identifications','drone_models',"
               "'geolocations','flight_logs','radius_analyses') ORDER BY tablename",
        "returns": "rows",
    })
    payload = _json.dumps({"uri": uri, "actions": actions})
    proc = subprocess.run(
        ["node", "/home/hatch/workspace/custom-connectors/custom.legacy-neon/bin/neon-exec.js"],
        input=payload.encode(),
        capture_output=True,
        timeout=180,
    )
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", errors="replace")[:400]
        raise DynamicCredentialError(f"schema apply failed: {err}")
    result = _json.loads(proc.stdout.decode())
    tables = sorted(r["tablename"] for r in result["results"][-1])
    print(f"tables verified: {', '.join(tables)}")
    assert tables == ["cases", "detections", "drone_models", "flight_logs", "geolocations", "identifications", "radius_analyses"], \
        "schema incomplete"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--project-name", default="bonded-leader")
    ap.add_argument("--schema", default=None)
    args = ap.parse_args()
    schema_path = args.schema or "/home/hatch/workspace/bonded-leader/schema.sql"

    project = find_or_create_project(args.project_name)
    uri = connection_uri(project["id"])
    apply_schema(uri, schema_path)
    print(f"Neon database ready for project {args.project_name}")


if __name__ == "__main__":
    main()
