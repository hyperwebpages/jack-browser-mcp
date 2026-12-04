#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${VNC_PASSWORD:-}" ]]; then
  echo "VNC_PASSWORD is required" >&2
  exit 1
fi

x11vnc -storepasswd "${VNC_PASSWORD}" /etc/vnc.passwd
chmod 600 /etc/vnc.passwd

PROFILE_DIR="${CHROME_USER_DATA_DIR:-/data/profile}"
mkdir -p "${PROFILE_DIR}"
rm -f "${PROFILE_DIR}/SingletonLock" "${PROFILE_DIR}/SingletonCookie" "${PROFILE_DIR}/SingletonSocket" 2>/dev/null || true

# Phone layout: X display is device pixels; CSS viewport ≈ display / CHROME_DEVICE_SCALE_FACTOR.
# Default 1000×2000 @ 2× → ~500×1000 CSS (above Chromium's ~500px min window width).
export XVFB_WIDTH="${XVFB_WIDTH:-1000}"
export XVFB_HEIGHT="${XVFB_HEIGHT:-2000}"
export XVFB_DEPTH="${XVFB_DEPTH:-24}"
export CHROME_DEVICE_SCALE_FACTOR="${CHROME_DEVICE_SCALE_FACTOR:-2}"
# Chromium --window-size is in logical px; outer X11 size ≈ window-size × device-scale-factor.
_scale="${CHROME_DEVICE_SCALE_FACTOR%.*}"
_scale="${_scale:-2}"
if [[ -z "${CHROME_WINDOW_WIDTH:-}" ]]; then
  export CHROME_WINDOW_WIDTH="$(( XVFB_WIDTH / _scale ))"
else
  export CHROME_WINDOW_WIDTH
fi
if [[ -z "${CHROME_WINDOW_HEIGHT:-}" ]]; then
  export CHROME_WINDOW_HEIGHT="$(( XVFB_HEIGHT / _scale ))"
else
  export CHROME_WINDOW_HEIGHT
fi
export NOVNC_WEB_DIR="${NOVNC_WEB_DIR:-/opt/novnc-www}" # pragma: allowlist secret

mkdir -p "${HOME}/.fluxbox"
cp -f /etc/jack-browser/fluxbox/apps "${HOME}/.fluxbox/apps"

python3 /usr/local/bin/apply-profile-prefs.py "${PROFILE_DIR}"

TEMPLATE=/etc/supervisor/conf.d/supervisord.conf.template
OUT=/etc/supervisor/conf.d/supervisord.conf
# pragma: allowlist secret
envsubst '$XVFB_WIDTH $XVFB_HEIGHT $XVFB_DEPTH $CHROME_WINDOW_WIDTH $CHROME_WINDOW_HEIGHT $CHROME_DEVICE_SCALE_FACTOR $NOVNC_WEB_DIR' \
  < "${TEMPLATE}" > "${OUT}" # pragma: allowlist secret

echo "Display ${XVFB_WIDTH}x${XVFB_HEIGHT}x${XVFB_DEPTH}, Chromium window ${CHROME_WINDOW_WIDTH}x${CHROME_WINDOW_HEIGHT} @${CHROME_DEVICE_SCALE_FACTOR}x"

exec "$@"
