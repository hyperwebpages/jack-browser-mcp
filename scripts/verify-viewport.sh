#!/usr/bin/env bash
# Run on the VPS: CDP viewport metrics; geometry via xdotool; MCP smoke.
set -euo pipefail
DEPLOY_DIR="${JACK_DEPLOY_DIR:-/opt/jack-browser-mcp/repo/deploy}"
cd "$DEPLOY_DIR"
set -a
# shellcheck source=/dev/null
source .env
set +a

VNC_HOST="${JACK_VNC_HOST}"

echo "=== xdpyinfo ==="
docker exec jack-browser-desktop bash -c 'DISPLAY=:1 xdpyinfo 2>/dev/null | grep dimensions'

echo "=== Chromium window (xdotool) ==="
docker exec jack-browser-desktop bash -c '
  DISPLAY=:1
  wid=$(xdotool search --onlyvisible --name " - Chromium" 2>/dev/null | head -1)
  if [[ -z "$wid" ]]; then
    wid=$(xdotool search --name "about:blank - Chromium" 2>/dev/null | head -1)
  fi
  if [[ -n "$wid" ]]; then
    echo "window id=$wid"
    xdotool getwindowgeometry --shell "$wid"
    xdotool getwindowgeometry "$wid"
  else
    echo "no chromium window found" >&2
    exit 1
  fi
'

echo "=== noVNC HTTP ==="
for path in / /phone.html /watch.html; do
  code=$(curl -sS -o /dev/null -w '%{http_code}' "https://${VNC_HOST}${path}")
  echo "${path} -> ${code}"
done

echo "=== viewport via CDP ==="
docker exec jack-browser-desktop python3 - <<'PY'
import json
import subprocess
import sys
import urllib.request

try:
    import websocket  # type: ignore
except ImportError:
    subprocess.check_call(
        [sys.executable, "-m", "pip", "install", "-q", "websocket-client"]
    )
    import websocket  # type: ignore

tabs = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json/list"))
page = next(
    t
    for t in tabs
    if t.get("type") == "page" and "devtools://" not in t.get("url", "")
)
ws_url = page["webSocketDebuggerUrl"]
conn = websocket.create_connection(ws_url, suppress_origin=True, timeout=10)

msg_id = 1

def cdp(method, params=None):
    global msg_id
    payload = {"id": msg_id, "method": method, "params": params or {}}
    msg_id += 1
    conn.send(json.dumps(payload))
    while True:
        resp = json.loads(conn.recv())
        if resp.get("id") == payload["id"]:
            return resp

cdp("Runtime.enable")
result = cdp(
    "Runtime.evaluate",
    {
        "expression": (
            "JSON.stringify({"
            "innerWidth: window.innerWidth,"
            "innerHeight: window.innerHeight,"
            "devicePixelRatio: window.devicePixelRatio"
            "})"
        ),
        "returnByValue": True,
    },
)
val = json.loads(result["result"]["result"]["value"])
print("viewport", val)
conn.close()
ok = val.get("innerWidth") == 500 and val.get("devicePixelRatio") == 2
print("viewport_ok", ok)
sys.exit(0 if ok else 1)
PY

echo "=== mcp smoke ==="
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "${SCRIPT_DIR}/mcp-smoke-test.sh"
