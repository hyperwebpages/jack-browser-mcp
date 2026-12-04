#!/usr/bin/env python3
"""Smoke test: session viewer API requires Bearer token (401 otherwise)."""
from __future__ import annotations

import json
import os
import sys
import threading
import urllib.error
import urllib.request
from http.server import HTTPServer
from pathlib import Path

os.environ.setdefault("SESSION_API_TOKEN", "test-session-api-token-32chars")

sys.path.insert(0, str(Path(__file__).resolve().parent))
import session_viewer_api as api  # noqa: E402

TEST_TOKEN = api.SESSION_API_TOKEN


def run_checks() -> None:
    server = HTTPServer(("127.0.0.1", 0), api.Handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        base = f"http://127.0.0.1:{port}/session-api/sessions"
        try:
            urllib.request.urlopen(base, timeout=3)
            print("FAIL: expected 401 without token", file=sys.stderr)
            sys.exit(1)
        except urllib.error.HTTPError as e:
            if e.code != 401:
                print(f"FAIL: expected 401, got {e.code}", file=sys.stderr)
                sys.exit(1)

        req = urllib.request.Request(
            base,
            headers={"Authorization": f"Bearer {TEST_TOKEN}"},
        )
        try:
            urllib.request.urlopen(req, timeout=3)
        except urllib.error.HTTPError as e:
            if e.code == 401:
                print("FAIL: authorized request was rejected", file=sys.stderr)
                sys.exit(1)

        print(json.dumps({"ok": True, "test": "session_viewer_api_auth"}))
    finally:
        server.shutdown()
        thread.join(timeout=2)


if __name__ == "__main__":
    run_checks()