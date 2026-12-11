#!/usr/bin/env python3
"""Set DATABASE_URL on the Vercel `dronex` project from the Neon URI.

The Neon URI is fetched via the stored custom.neon credential and held in
memory only; it is sent to api.vercel.com as the env-var value over HTTPS
and never printed, logged, or written to disk. Auth to Vercel uses the
stored custom.vercel credential via authd surrogates (same pattern as
vercel-deploy.py). Creates the project (GitHub-linked when the Vercel
GitHub App allows it, framework nextjs) if it does not exist yet, so the
env var is in place before the first deploy.
"""
from __future__ import annotations

import importlib.util
import json
import sys
import urllib.request
import urllib.error

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/templates/skill/bin")
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import (
    add_surrogate_to_request,
    read_json_response,
    DynamicCredentialError,
)

CRED = "custom.vercel"
HOSTS = ["api.vercel.com"]
API = "https://api.vercel.com"

SPEC = importlib.util.spec_from_file_location(
    "neon_setup_dronex", "/home/hatch/workspace/dronex/scripts/neon-setup-dronex.py"
)
neon_mod = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(neon_mod)


def api(method: str, path: str, payload: dict | None = None) -> dict:
    req = urllib.request.Request(API + path, method=method)
    if payload is not None:
        req = urllib.request.Request(
            API + path, data=json.dumps(payload).encode(), method=method
        )
        req.add_header("Content-Type", "application/json")
    req.add_header("Accept", "application/json")
    req.add_header("User-Agent", "dronex-deploy/1.0")
    add_surrogate_to_request(req, CRED, allowed_hosts=HOSTS)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            if resp.status == 204:
                return {}
            return read_json_response(resp)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")[:600]
        raise DynamicCredentialError(f"Vercel {method} {path} -> {e.code}: {body}")


def ensure_project(name: str) -> dict:
    try:
        p = api("GET", f"/v10/projects/{name}")
        print(f"project exists: {name} ({p['id']})")
        return p
    except DynamicCredentialError as e:
        if "404" not in str(e):
            raise
    try:
        p = api("POST", "/v10/projects", {
            "name": name,
            "framework": "nextjs",
            "gitRepository": {
                "type": "github",
                "repo": "williamtheconqueror48-art/dronex",
            },
        })
        print(f"project created with GitHub link: {name} ({p['id']})")
        return p
    except DynamicCredentialError as e:
        print(f"git link failed ({str(e)[:120]}); creating unlinked project")
    p = api("POST", "/v10/projects", {"name": name, "framework": "nextjs"})
    print(f"project created: {name} ({p['id']})")
    return p


def set_env(project_id: str, key: str, value: str) -> None:
    existing = api("GET", f"/v10/projects/{project_id}/env").get("envs", [])
    for env in existing:
        if env.get("key") == key:
            api("DELETE", f"/v10/projects/{project_id}/env/{env['id']}")
            print(f"removed existing {key} (id {env['id']})")
    api("POST", f"/v10/projects/{project_id}/env", {
        "key": key,
        "value": value,
        "type": "encrypted",
        "target": ["production", "preview", "development"],
    })
    print(f"env var {key} set on project {project_id} (all targets)")


def main() -> None:
    project = neon_mod.find_or_create_project("dronex")
    uri = neon_mod.connection_uri(project["id"])
    print(f"Neon URI obtained (length {len(uri)} chars; not printed)")
    vproject = ensure_project("dronex")
    set_env(vproject["id"], "DATABASE_URL", uri)
    print("DATABASE_URL set on Vercel project dronex")


if __name__ == "__main__":
    main()
