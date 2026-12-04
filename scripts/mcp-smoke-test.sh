#!/usr/bin/env bash
# Run on the VPS with deploy .env sourced; navigates a page via remote Playwright MCP.
set -euo pipefail
DEPLOY_DIR="${JACK_DEPLOY_DIR:-/opt/jack-browser-mcp/repo/deploy}"
cd "$DEPLOY_DIR"
set -a
# shellcheck source=/dev/null
source .env
set +a

session_api_url="https://${JACK_VNC_HOST}/session-api/sessions"
session_api_status=$(curl -sS -o /dev/null -w '%{http_code}' "$session_api_url")
if [[ "$session_api_status" != "401" ]]; then
  echo "session-api without token: expected HTTP 401, got ${session_api_status} (${session_api_url})" >&2
  exit 1
fi
echo "session-api unauthenticated: 401 OK"

python3 - <<'PY'
import json
import os
import sys
import urllib.request

base = f"https://{os.environ['JACK_MCP_HOST']}/mcp/{os.environ['MCP_PATH_SECRET']}"
headers_base = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
}

def parse_mcp_body(body: str):
    for line in body.splitlines():
        if line.startswith("data: "):
            return json.loads(line[6:])
    body = body.strip()
    if body:
        return json.loads(body)
    return None

def post(payload, session=None):
    headers = dict(headers_base)
    if session:
        headers["mcp-session-id"] = session
    data = json.dumps(payload).encode()
    req = urllib.request.Request(base, data=data, headers=headers, method="POST")
    with urllib.request.urlopen(req) as resp:
        sid = resp.headers.get("mcp-session-id")
        body = resp.read().decode()
    return sid, body

sid, init_body = post({
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
        "protocolVersion": "2024-11-05",
        "capabilities": {},
        "clientInfo": {"name": "smoke", "version": "1"},
    },
})
assert sid, "missing mcp-session-id"
print("session", sid)

post({"jsonrpc": "2.0", "method": "notifications/initialized", "params": {}}, session=sid)

_, nav_body = post({
    "jsonrpc": "2.0",
    "id": 2,
    "method": "tools/call",
    "params": {
        "name": "browser_navigate",
        "arguments": {"url": "https://example.com/?jack_smoke=1"},
    },
}, session=sid)
print(nav_body[:1200])

nav = parse_mcp_body(nav_body)
if nav is None:
    print("smoke: could not parse MCP navigate response", file=sys.stderr)
    sys.exit(1)
result = nav.get("result") or {}
if result.get("isError"):
    text = ""
    for part in result.get("content") or []:
        if part.get("type") == "text":
            text += part.get("text", "")
    print("smoke: browser_navigate failed:", text or result, file=sys.stderr)
    sys.exit(1)
PY

found=$(docker exec jack-browser-desktop curl -fsS http://127.0.0.1:9222/json/list | python3 -c "
import json,sys
tabs=json.load(sys.stdin)
found=False
for t in tabs:
    if 'example.com' in t.get('url',''):
        print('CDP tab:', t['url'])
        found=True
if not found:
    sys.exit(1)
")
echo "$found"