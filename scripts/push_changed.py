#!/usr/bin/env python3
"""Push only named files to williamtheconqueror48-art/dronex@main.

The full gh-push.py re-uploads every blob, including the four model
parts, on each run. This incremental variant reuses the current tree
and uploads only the files named on the command line.

Usage:
    PYTHONPATH=/opt/muse/skills/custom-connector-setup/bin \
        python3 scripts/push_changed.py "message" postcss.config.mjs
"""
import base64
import json
import sys
import urllib.request
from pathlib import Path

from dynamic_credentials import add_surrogate_to_request, read_json_response

ROOT = Path(__file__).resolve().parent.parent
REPO = "williamtheconqueror48-art/dronex"


def api(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        f"https://api.github.com{path}", data=data, method=method
    )
    req.add_header("User-Agent", "dronex-push/1.0")
    req.add_header("Accept", "application/vnd.github+json")
    if data:
        req.add_header("Content-Type", "application/json")
    add_surrogate_to_request(req, "custom.github", allowed_hosts=["api.github.com"])
    with urllib.request.urlopen(req, timeout=120) as resp:
        return read_json_response(resp)


def main() -> int:
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    message, paths = sys.argv[1], sys.argv[2:]
    ref = api("GET", f"/repos/{REPO}/git/ref/heads/main")
    parent = ref["object"]["sha"]
    commit = api("GET", f"/repos/{REPO}/git/commits/{parent}")
    tree_entries = []
    for rel in paths:
        if not (ROOT / rel).exists():
            # Missing locally = delete from the tree (sha: null).
            tree_entries.append(
                {"path": rel, "mode": "100644", "type": "blob", "sha": None}
            )
            print(f"delete {rel}")
            continue
        data = (ROOT / rel).read_bytes()
        blob = api(
            "POST",
            f"/repos/{REPO}/git/blobs",
            {"content": base64.b64encode(data).decode(), "encoding": "base64"},
        )
        tree_entries.append(
            {"path": rel, "mode": "100644", "type": "blob", "sha": blob["sha"]}
        )
        print(f"blob {rel} {len(data)} bytes")
    tree = api(
        "POST",
        f"/repos/{REPO}/git/trees",
        {"base_tree": commit["tree"]["sha"], "tree": tree_entries},
    )
    new_commit = api(
        "POST",
        f"/repos/{REPO}/git/commits",
        {"message": message, "tree": tree["sha"], "parents": [parent]},
    )
    api(
        "PATCH",
        f"/repos/{REPO}/git/refs/heads/main",
        {"sha": new_commit["sha"]},
    )
    print(f"pushed {new_commit['sha'][:7]} to {REPO}@main")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
