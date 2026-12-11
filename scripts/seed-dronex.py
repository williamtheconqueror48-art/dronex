#!/usr/bin/env python3
"""Seed the DRONEX Neon database with the 38 drone models (data/seed.sql).

Reuses find_or_create_project / connection_uri from neon-setup-dronex.py
(same stored custom.neon credential via authd surrogates). The URI is held
in memory only and passed to neon-exec.js over a stdin pipe — never printed,
logged, or persisted.

Statement splitting accumulates lines until a line ends with ';': seed.sql
contains semicolons inside string literals (e.g. "2020-05-29; live page
bot-gated"), so a naive split on ';' would corrupt INSERTs.
"""
from __future__ import annotations

import importlib.util
import json
import subprocess
import sys

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/templates/skill/bin")
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")

SPEC = importlib.util.spec_from_file_location(
    "neon_setup_dronex", "/home/hatch/workspace/dronex/scripts/neon-setup-dronex.py"
)
mod = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(mod)

NEON_EXEC = "/home/hatch/workspace/custom-connectors/custom.legacy-neon/bin/neon-exec.js"


def split_statements(sql: str) -> list[str]:
    stmts, buf = [], []
    for line in sql.splitlines():
        if line.strip().startswith("--"):
            continue
        buf.append(line)
        if line.rstrip().endswith(";"):
            stmt = "\n".join(buf).strip()
            if stmt:
                stmts.append(stmt)
            buf = []
    tail = "\n".join(buf).strip()
    if tail:
        stmts.append(tail)
    return stmts


def main() -> None:
    with open("/home/hatch/workspace/dronex/data/seed.sql", encoding="utf-8") as f:
        seed_sql = f.read()
    statements = split_statements(seed_sql)
    print(f"seed statements: {len(statements)}")

    project = mod.find_or_create_project("dronex")
    uri = mod.connection_uri(project["id"])
    actions = [{"sql": s, "returns": "none"} for s in statements]
    actions.append({
        "sql": "SELECT COUNT(*) AS n FROM drone_models",
        "returns": "rows",
    })
    payload = json.dumps({"uri": uri, "actions": actions})
    proc = subprocess.run(
        ["node", NEON_EXEC], input=payload.encode(),
        capture_output=True, timeout=180,
    )
    if proc.returncode != 0:
        print("seed failed:", proc.stderr.decode("utf-8", errors="replace")[:400],
              file=sys.stderr)
        raise SystemExit(1)
    result = json.loads(proc.stdout.decode())
    count = int(result["results"][-1][0]["n"])
    print(f"drone_models rows: {count}")
    assert count == 38, f"expected 38 models, got {count}"
    print("Neon seed complete: 38 drone models")


if __name__ == "__main__":
    main()
