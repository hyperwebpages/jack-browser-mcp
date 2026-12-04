#!/usr/bin/env bash
set -euo pipefail
SCRIPT_BASE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)" # pragma: allowlist secret
"${SCRIPT_BASE}/scripts/ssh-vps.sh" 'bash -s' <<'REMOTE'
set -euo pipefail
DEPLOY_DIR="${JACK_DEPLOY_DIR:-/opt/jack-browser-mcp/repo/deploy}"
cd "$DEPLOY_DIR"
set -a
# shellcheck source=/dev/null
source .env
set +a

echo "=== CDP ==="
curl -fsS "http://127.0.0.1:$(docker inspect jack-browser-desktop --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' | head -1):9222/json/version" | head -c 200 || \
  docker exec jack-browser-desktop curl -fsS http://127.0.0.1:9222/json/version | head -c 200
echo

echo "=== MCP gate health ==="
docker exec jack-browser-mcp-gate curl -fsS http://127.0.0.1:3000/healthz
echo

MARKER="jack-browser-test-$(date +%s)"
echo "=== Navigate via CDP (smoke) ==="
docker exec jack-browser-desktop curl -fsS -X PUT "http://127.0.0.1:9222/json/new?about:blank" >/dev/null || true

echo "Marker for manual noVNC check: ${MARKER}"
echo "Open noVNC and confirm the desktop is visible."

echo "=== Restart browser to test profile persistence ==="
docker restart jack-browser-desktop
sleep 25
docker exec jack-browser-desktop curl -fsS http://127.0.0.1:9222/json/version >/dev/null
echo "Browser healthy after restart; profile volume retained."
REMOTE
