#!/usr/bin/env bash
set -euo pipefail

SCRIPT_BASE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)" # pragma: allowlist secret
JACK_INSTALL_DIR="${JACK_INSTALL_DIR:-/opt/jack-browser-mcp}"
SSH="${SCRIPT_BASE}/scripts/ssh-vps.sh"

if [[ -z "${VPS_SSH_HOST:-}" || -z "${VPS_SSH_USER:-}" || -z "${VPS_SSH_PRIVATE_KEY:-}" ]]; then # pragma: allowlist secret
  echo "Set SSH deploy env vars (host, user, private key) for scripts/ssh-vps.sh." >&2
  echo "Optional: passphrase, DNS_BASE_DOMAIN, JACK_INSTALL_DIR." >&2
  exit 1
fi

"${SSH}" 'bash -s' < "${SCRIPT_BASE}/scripts/setup-swap.sh"

"${SSH}" "mkdir -p ${JACK_INSTALL_DIR}/repo ${JACK_INSTALL_DIR}/data"

tar -C "${SCRIPT_BASE}" -czf - \
  --exclude .git \
  --exclude node_modules \
  --exclude deploy/.env \
  --exclude scripts/.vps_key \
  --exclude scripts/.vps_askpass \
  . | "${SSH}" "tar -xzf - -C ${JACK_INSTALL_DIR}/repo"

"${SSH}" "bash -s" <<REMOTE
set -euo pipefail
JACK_INSTALL_DIR="${JACK_INSTALL_DIR}"
cd "\$JACK_INSTALL_DIR/repo/deploy"
ENV_FILE=.env
EXAMPLE=.env.example

if [[ ! -f "\$ENV_FILE" ]] || grep -q 'example.com' "\$ENV_FILE" 2>/dev/null || grep -q 'change-me' "\$ENV_FILE" 2>/dev/null; then
  DNS_BASE_DOMAIN="${DNS_BASE_DOMAIN:-}"
  if [[ -z "\$DNS_BASE_DOMAIN" ]]; then
    echo "Set DNS_BASE_DOMAIN (e.g. example.com) before first deploy to generate .env hostnames." >&2
    exit 1
  fi
  python3 - <<PY
import secrets
from pathlib import Path

suffix = """${DNS_BASE_DOMAIN}""".strip().lstrip(".")
if not suffix or "." not in suffix:
    raise SystemExit("DNS_BASE_DOMAIN must be a domain like example.com")

vnc_host = f"viewer.{suffix}"
mcp_host = f"mcp.{suffix}"
vnc_pw = secrets.token_urlsafe(24)
mcp_secret = secrets.token_urlsafe(48)
session_token = secrets.token_urlsafe(24)
text = f"""# Generated on first deploy — keep on server only
JACK_VNC_HOST={vnc_host}
JACK_MCP_HOST={mcp_host}
VNC_PASSWORD={vnc_pw}
MCP_PATH_SECRET={mcp_secret}
SESSION_API_TOKEN={session_token}
"""
path = Path(".env")
path.write_text(text)
path.chmod(0o600)
print("Created", path)
PY
fi

if ! grep -q '^SESSION_API_TOKEN=' "\$ENV_FILE" 2>/dev/null; then
  python3 - <<'PY'
import secrets
from pathlib import Path
path = Path(".env")
line = f"SESSION_API_TOKEN={secrets.token_urlsafe(24)}\n"
with path.open("a") as f:
    f.write(line)
print("Appended SESSION_API_TOKEN to", path)
PY
fi

TRAEFIK_DYNAMIC="${TRAEFIK_DYNAMIC_DIR:-/docker/traefik/dynamic}"
install -d "\$TRAEFIK_DYNAMIC"
install -m 644 "\$JACK_INSTALL_DIR/repo/deploy/traefik-jack-browser-mcp.yml" "\$TRAEFIK_DYNAMIC/jack-browser-mcp.yml"

if [[ -f "\$JACK_INSTALL_DIR/repo/deploy/systemd/jack-browser.service" ]]; then
  sed "s|/opt/jack-browser-mcp|\$JACK_INSTALL_DIR|g" "\$JACK_INSTALL_DIR/repo/deploy/systemd/jack-browser.service" \
    | install -m 644 /dev/stdin /etc/systemd/system/jack-browser.service
  systemctl daemon-reload
  systemctl enable jack-browser.service
fi

docker compose build --pull
docker compose up -d

export JACK_INSTALL_DIR
python3 - <<'PY'
import os
from pathlib import Path
env = dict(line.strip().split("=", 1) for line in Path(".env").read_text().splitlines() if "=" in line and not line.startswith("#"))
host = env["JACK_MCP_HOST"]
secret = env["MCP_PATH_SECRET"]
mcp_dir = Path(os.environ["JACK_INSTALL_DIR"])
mcp_dir.mkdir(parents=True, exist_ok=True)
out = mcp_dir / ".mcp-url"
out.write_text(f"https://{host}/mcp/{secret}\n")
out.chmod(0o600)
print("Wrote", out)
PY

docker compose ps
REMOTE

echo "Deploy finished."