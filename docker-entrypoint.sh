#!/bin/sh
set -eu

cleanup() {
  if [ -n "${APP_PID:-}" ]; then
    kill -TERM "$APP_PID" 2>/dev/null || true
  fi
  if [ -n "${NGINX_PID:-}" ]; then
    kill -TERM "$NGINX_PID" 2>/dev/null || true
  fi
}

nginx -g 'daemon off;' &
NGINX_PID=$!
trap cleanup INT TERM

if [ "$(id -u)" -eq 0 ]; then
  mkdir -p /data
  chown -R node:node /data 2>/dev/null || true
  gosu node "$@" &
else
  "$@" &
fi
APP_PID=$!

set +e
wait "$APP_PID"
status=$?
set -e

cleanup
wait "$NGINX_PID" 2>/dev/null || true
exit "$status"
