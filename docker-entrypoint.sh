#!/bin/sh
set -eu

if [ "$(id -u)" -eq 0 ]; then
  mkdir -p /data
  chown -R node:node /data 2>/dev/null || true
  exec gosu node "$@"
fi

exec "$@"
