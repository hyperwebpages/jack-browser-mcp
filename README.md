# Jack

**Jack** is a self-hosted **cloud browser MCP** for [Claude](https://claude.ai): a persistent Chromium desktop on your VPS, exposed as [Model Context Protocol](https://modelcontextprotocol.io) tools, with a **live phone viewer** so you can watch and interact with the same browser Claude controls.

> **Want Jack set up for your business?** [AI WORKLABS can host it for you and set up the automations you need.](https://aiworklabs.co.uk)

Published by [AI WORKLABS Ltd](https://aiworklabs.co.uk). License: [MIT](LICENSE).

## What you get

- **Cloud Playwright MCP** — Claude drives Chromium via Microsoft’s Playwright MCP (navigate, click, snapshots, PDFs, etc.) over HTTPS.
- **Live phone viewer** — noVNC at your VNC hostname; pinch-zoom, two-finger scroll, optional view-only mode.
- **Multiple isolated sessions** — parallel browser contexts (separate cookies/storage) from one connector.
- **Saved login profiles** — optional named storage states on disk (Docker volume), not in git.

## Architecture

```mermaid
flowchart LR
  subgraph internet
    Phone[Phone browser]
    Claude[Claude custom connector]
  end
  subgraph proxy [HTTPS reverse proxy e.g. Traefik]
    VNC[VNC host]
    MCP[MCP host]
  end
  subgraph compose [Docker Compose]
    B[browser: Xvfb + Chromium + noVNC]
    P[multi-session Playwright MCP via CDP]
    G[mcp-gate path secret]
  end
  Phone --> VNC --> B
  Claude --> MCP --> G --> P --> B
```

| Service | Role |
|---------|------|
| **browser** | Virtual display, Chromium (one process), x11vnc, noVNC, session API proxy |
| **playwright-mcp** | Multi-session MCP attaching to Chromium over CDP |
| **mcp-gate** | Validates `MCP_PATH_SECRET` in the URL path before proxying to Playwright |

Persistent data lives in Docker volumes: `chrome-profile` (default visible session), `login-profiles` (named storage states).

## MCP tools

### Session management (Jack-specific)

| Tool | Description |
|------|-------------|
| `create_session` | New isolated session; optional `label` and `profile` |
| `list_sessions` | Active sessions with URL, status, last activity |
| `save_profile` | Persist cookies/storage to a named profile without closing |
| `close_session` | End a session; optional `save_profile` |
| `switch_viewer_session` | Focus a session tab on the live noVNC display |

All standard **Playwright MCP** browser tools accept an optional `session_id`. Omit it to use the built-in **default** session (the one you see in noVNC).

Typical Playwright tools include `browser_navigate`, `browser_snapshot`, `browser_click`, `browser_type`, `browser_tabs`, `browser_pdf`, and related actions (exact set follows your pinned `@playwright/mcp` version).

## Quick start

### 1. Configure environment

On the server:

```bash
cp deploy/.env.example deploy/.env
# Edit hostnames and generate secrets (see deploy/.env.example)
chmod 600 deploy/.env
```

Generate secrets:

```bash
openssl rand -base64 32   # VNC_PASSWORD, SESSION_API_TOKEN
openssl rand -base64 48   # MCP_PATH_SECRET (32+ characters required)
```

Point DNS at your VPS:

- `JACK_VNC_HOST` — phone viewer
- `JACK_MCP_HOST` — Claude connector

A wildcard `*.yourdomain.com` record works well.

### 2. Run with Docker Compose

Requires an external Docker network with HTTPS (Traefik labels in `deploy/docker-compose.yml` assume `websecure`, `letsencrypt`, and a dynamic transport file `jack-browser-mcp@file` for long MCP streams — see `deploy/traefik-jack-browser-mcp.yml`).

```bash
cd deploy
docker compose up -d --build
```

Optional host boot unit: `deploy/systemd/jack-browser.service` (adjust `WorkingDirectory` if you do not use `/opt/jack-browser-mcp`).

### 3. Connect Claude

Connector URL:

```text
https://<JACK_MCP_HOST>/mcp/<MCP_PATH_SECRET>
```

In Claude → Settings → Connectors → Add custom connector, paste that URL (HTTPS, secret in path).

### 4. Open the viewer on your phone

- Interactive: `https://<JACK_VNC_HOST>/` or `/phone.html`
- View only: `https://<JACK_VNC_HOST>/watch.html`
- Enter `VNC_PASSWORD` when noVNC prompts

**Session picker auth:** load once with  
`https://<JACK_VNC_HOST>/?session_token=<SESSION_API_TOKEN>`  
so the token is stored in `localStorage` (handy for home-screen shortcuts).

## Remote deploy script (optional)

From a machine with SSH access:

```bash
export DNS_BASE_DOMAIN=example.com
# export JACK_INSTALL_DIR=/opt/jack-browser-mcp
# export TRAEFIK_DYNAMIC_DIR=/docker/traefik/dynamic
# Set SSH connection env vars expected by scripts/ssh-vps.sh (host, account, private key, optional passphrase).
./scripts/deploy-to-vps.sh
```

The script rsyncs the repo, generates `.env` on first deploy when `DNS_BASE_DOMAIN` is set, installs the Traefik snippet, and writes `<JACK_INSTALL_DIR>/.mcp-url` with the Claude URL.

## Phone viewer tips

Default display: **1000×2000** device pixels at **2×** scale (CSS viewport ≈ 500×1000). Gestures follow noVNC 1.3+ (tap to click, two-finger scroll, pinch to zoom the remote desktop).

For a desktop-sized view, set in `deploy/.env`:

```bash
XVFB_WIDTH=1280
XVFB_HEIGHT=800
CHROME_DEVICE_SCALE_FACTOR=1
```

Then `docker compose up -d --build`.

## Environment variables

See [`deploy/.env.example`](deploy/.env.example) and [`.env.example`](.env.example). Important groups:

| Group | Examples |
|-------|----------|
| Hostnames | `JACK_VNC_HOST`, `JACK_MCP_HOST` |
| Secrets | `VNC_PASSWORD`, `MCP_PATH_SECRET`, `SESSION_API_TOKEN` |
| Display | `XVFB_*`, `CHROME_DEVICE_SCALE_FACTOR` |
| Sessions | `MAX_CONCURRENT_SESSIONS`, `SESSION_IDLE_TIMEOUT_MS`, `MAX_SESSIONS_PER_DOMAIN`, pacing vars |

## Security

Jack controls a real browser with your network egress.

- Terminate **HTTPS** on both MCP and VNC hostnames.
- Use long random **MCP path secrets** and **session API tokens**; never commit `deploy/.env`.
- The viewer is protected only by **VNC password** — prefer VPN, IP allowlisting, or an authenticated reverse proxy in front of noVNC.
- **Login profiles** and the Chrome data volume contain session data; back them up safely and keep filesystem permissions tight.

Full guidance: [SECURITY.md](SECURITY.md).

## Development and tests

```bash
cd playwright-mcp-multi
npm ci
npx playwright install chromium
npm test
```

Contributing: [CONTRIBUTING.md](CONTRIBUTING.md).

## Smoke test (on server)

With `deploy/.env` configured and the stack running:

```bash
export JACK_DEPLOY_DIR=/path/to/repo/deploy   # default: /opt/jack-browser-mcp/repo/deploy
bash scripts/mcp-smoke-test.sh
```

## Repository layout

| Path | Purpose |
|------|---------|
| `browser/` | Chromium + noVNC container |
| `playwright-mcp-multi/` | Multi-session MCP server |
| `mcp-gate/` | Path-secret HTTP gate |
| `deploy/` | Compose, Traefik snippet, systemd unit |
| `scripts/` | Deploy, smoke tests, optional swap helper |