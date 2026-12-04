FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    curl \
    fluxbox \
    novnc \
    supervisor \
    websockify \
    x11vnc \
    xvfb \
    xterm \
    dbus-x11 \
    fonts-liberation \
    fonts-noto-color-emoji \
    ca-certificates \
    socat \
    gettext-base \
    xdotool \
    x11-utils \
    python3-websocket \
    && rm -rf /var/lib/apt/lists/*

# noVNC >= 1.3 (bookworm ships 1.3.0) — overlay landing pages and mobile viewport on vnc.html
COPY novnc-www/ /tmp/novnc-www/
RUN mkdir -p /opt/novnc-www \
    && cp -a /usr/share/novnc/. /opt/novnc-www/ \
    && cp -a /tmp/novnc-www/. /opt/novnc-www/ \
    && python3 - <<'PY'
from pathlib import Path
p = Path("/opt/novnc-www/vnc.html")
text = p.read_text(encoding="utf-8")
meta = (
    '    <meta name="viewport" '
    'content="width=device-width, initial-scale=1, maximum-scale=5, user-scalable=yes">\n'
)
session_js = (
    '    <script src="session-api-token.js"></script>\n'
    '    <script src="sessions-widget.js" defer></script>\n'
)
if "maximum-scale=5" not in text:
    text = text.replace("<head>", "<head>\n" + meta, 1)
if "session-api-token.js" not in text:
    if "sessions-widget.js" in text:
        text = text.replace(
            '    <script src="sessions-widget.js" defer></script>\n',
            session_js,
            1,
        )
    else:
        text = text.replace("</head>", session_js + "</head>", 1)
p.write_text(text, encoding="utf-8")
PY

COPY fluxbox/apps /etc/jack-browser/fluxbox/apps
COPY apply-profile-prefs.py /usr/local/bin/apply-profile-prefs.py
COPY session_viewer_api.py /usr/local/bin/session_viewer_api.py
RUN chmod +x /usr/local/bin/session_viewer_api.py
COPY supervisord.conf.template /etc/supervisor/conf.d/supervisord.conf.template
COPY wait-for-x-display.sh /usr/local/bin/wait-for-x-display.sh
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh /usr/local/bin/apply-profile-prefs.py /usr/local/bin/wait-for-x-display.sh

ENV XVFB_WIDTH=1000 \
    XVFB_HEIGHT=2000 \
    XVFB_DEPTH=24 \
    CHROME_DEVICE_SCALE_FACTOR=2 \
    NOVNC_WEB_DIR=/opt/novnc-www # pragma: allowlist secret

EXPOSE 6080 8765 8931 9222

ENTRYPOINT ["/entrypoint.sh"]
CMD ["/usr/bin/supervisord", "-n", "-c", "/etc/supervisor/conf.d/supervisord.conf"]
