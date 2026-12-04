# Security policy

Jack runs a real Chromium browser on your infrastructure with network access and optional saved login state. Treat it like production credentials infrastructure.

## Reporting vulnerabilities

Email **security@aiworklabs.co.uk** with:

- A description of the issue and impact
- Steps to reproduce
- Any suggested fix (optional)

We aim to acknowledge reports within a few business days. Please do not disclose issues publicly until we have had a chance to respond.

## Secrets and configuration

- **`deploy/.env`** holds `VNC_PASSWORD`, `MCP_PATH_SECRET`, and `SESSION_API_TOKEN`. Never commit it. Use `deploy/.env.example` as a template and generate strong values (e.g. `openssl rand -base64 32`).
- **MCP URL** — Anyone with `https://<MCP_HOST>/mcp/<MCP_PATH_SECRET>` can invoke browser tools. Rotate `MCP_PATH_SECRET` if it leaks and restart `mcp-gate`.
- **Session API** — The phone session picker calls `/session-api/*` with `SESSION_API_TOKEN`. Prefer opening the viewer once with `?session_token=` so the token lives in `localStorage`, not in bookmarked URLs long term.
- **Deploy keys** — `scripts/ssh-vps.sh` expects `VPS_SSH_*` environment variables locally; private keys must never be committed (`scripts/.vps_key` is gitignored).

## Login profiles and browser data

- **Saved profiles** (`login-profiles` Docker volume) contain Playwright `storageState` JSON (cookies and local storage). Back them up encrypted; restrict volume/filesystem permissions.
- **Chrome profile** (`chrome-profile` volume) is the default noVNC session’s full user data dir. Same rules apply.
- Do not copy production profile or vault directories into this git repository.

## Network exposure

- **Always put the noVNC viewer and MCP endpoints behind HTTPS** (the included Traefik labels assume TLS termination).
- **Protect the viewer** — noVNC only requires `VNC_PASSWORD`, which is weaker than full auth. Put the VNC host behind a VPN, IP allowlist, or an identity-aware reverse proxy where possible.
- **MCP gate** — The path secret is the primary access control for Claude connectors; use a long random value (32+ characters).
- **Egress** — The browser can reach any site the host network allows. Run on an isolated VPS and firewall egress if you need tight bounds.

## Dependency updates

Keep Docker base images, Node dependencies (`npm audit`), and Chromium (via Playwright) updated on a schedule you control.