#!/usr/bin/env sh
set -eu
DISPLAY="${DISPLAY:-:1}"
export DISPLAY
deadline="${WAIT_X_DISPLAY_SECS:-30}"
i=0
while [ "$i" -lt "$deadline" ]; do
  if xdpyinfo -display "$DISPLAY" >/dev/null 2>&1; then
    exec "$@"
  fi
  i=$((i + 1))
  sleep 1
done
echo "wait-for-x-display: display $DISPLAY not ready after ${deadline}s" >&2
exit 1