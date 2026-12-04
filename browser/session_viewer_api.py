#!/usr/bin/env python3
"""Proxy viewer session list/focus to the multi-session Playwright MCP container."""
from __future__ import annotations

import json
import os
import secrets
import sys
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer


def load_token() -> str:
    token = os.environ.get("SESSION_API_TOKEN", "").strip()
    if len(token) < 16:
        print("SESSION_API_TOKEN must be set (min 16 characters)", file=sys.stderr)
        sys.exit(1)
    return token


SESSION_API_TOKEN = load_token()
UPSTREAM = os.environ.get(
    "SESSION_VIEWER_UPSTREAM", "http://playwright-mcp:8932"
).rstrip("/")


class Handler(BaseHTTPRequestHandler):
    server_version = "jack-session-api/1.0"

    def log_message(self, fmt: str, *args) -> None:
        sys.stderr.write(
            "%s - - [%s] %s\n"
            % (self.address_string(), self.log_date_time_string(), fmt % args)
        )

    def _send_json(self, status: int, body: dict) -> None:
        payload = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _authorized(self) -> bool:
        auth = self.headers.get("Authorization", "")
        if auth.lower().startswith("bearer "):
            provided = auth[7:].strip()
            return secrets.compare_digest(provided, SESSION_API_TOKEN)
        provided = self.headers.get("X-Session-Api-Token", "")
        return bool(provided) and secrets.compare_digest(provided, SESSION_API_TOKEN)

    def _require_auth(self) -> bool:
        if self._authorized():
            return True
        self._send_json(401, {"error": "unauthorized"})
        return False

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header(
            "Access-Control-Allow-Headers",
            "Content-Type, Authorization, X-Session-Api-Token",
        )
        self.end_headers()

    def do_GET(self) -> None:
        if not self._require_auth():
            return
        if self.path.rstrip("/") == "/session-api/sessions":
            self._proxy("GET", f"{UPSTREAM}/viewer/sessions")
            return
        if self.path.rstrip("/") == "/session-api/healthz":
            self._send_json(200, {"ok": True})
            return
        self._send_json(404, {"error": "not found"})

    def do_POST(self) -> None:
        if not self._require_auth():
            return
        prefix = "/session-api/focus/"
        if self.path.startswith(prefix):
            session_id = self.path[len(prefix) :].split("?")[0]
            if not session_id:
                self._send_json(400, {"error": "session id required"})
                return
            from urllib.parse import quote

            self._proxy("POST", f"{UPSTREAM}/viewer/focus/{quote(session_id, safe='')}")
            return
        self._send_json(404, {"error": "not found"})

    def _proxy(self, method: str, url: str) -> None:
        req = urllib.request.Request(url, method=method)
        req.add_header("X-Session-Api-Token", SESSION_API_TOKEN)
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                body = resp.read()
                status = resp.status
        except urllib.error.HTTPError as e:
            body = e.read()
            status = e.code
        except Exception as e:
            self._send_json(502, {"error": f"upstream unavailable: {e}"})
            return
        try:
            parsed = json.loads(body.decode("utf-8"))
        except json.JSONDecodeError:
            self._send_json(502, {"error": "invalid upstream response"})
            return
        self._send_json(status, parsed)


def main() -> None:
    port = int(os.environ.get("SESSION_VIEWER_PORT", "8765"))
    host = os.environ.get("SESSION_VIEWER_BIND", "0.0.0.0")
    httpd = HTTPServer((host, port), Handler)
    print(json.dumps({"event": "session_viewer_api_listening", "port": port}), flush=True)
    httpd.serve_forever()


if __name__ == "__main__":
    main()