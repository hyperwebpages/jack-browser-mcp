#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KEY_FILE="${SCRIPT_DIR}/.vps_key"
PASS_FILE="${SCRIPT_DIR}/.vps_askpass"

cleanup() {
  rm -f "$KEY_FILE" "$PASS_FILE"
}
trap cleanup EXIT

# Reformat single-line key to PEM if needed
printf '%s\n' "$VPS_SSH_PRIVATE_KEY" | sed 's/\\n/\n/g' > "$KEY_FILE"
chmod 600 "$KEY_FILE"

printf '#!/bin/sh\necho "$VPS_SSH_PASSPHRASE"\n' > "$PASS_FILE"
chmod 700 "$PASS_FILE"
export SSH_ASKPASS="$PASS_FILE"
export SSH_ASKPASS_REQUIRE=force
export DISPLAY=:0

exec ssh -o StrictHostKeyChecking=accept-new -i "$KEY_FILE" "${VPS_SSH_USER}@${VPS_SSH_HOST}" "$@" # pragma: allowlist secret
