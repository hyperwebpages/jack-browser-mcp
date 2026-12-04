#!/bin/sh
set -eu

RUN_AS="${JACK_RUN_AS:-node}"
PROFILES_DIR="${LOGIN_PROFILES_DIR:-/data/login-profiles}"

mkdir -p "${PROFILES_DIR}"

if [ "$(id -u)" = 0 ]; then
  chown -R "${RUN_AS}:${RUN_AS}" "${PROFILES_DIR}"
  if [ "$#" -eq 0 ]; then
    exit 0
  fi
  exec setpriv --reuid="${RUN_AS}" --regid="${RUN_AS}" --init-groups -- "$@"
fi

exec "$@"