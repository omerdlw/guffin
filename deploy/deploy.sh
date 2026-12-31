#!/usr/bin/env bash
set -euo pipefail

ROOT="${GUFFIN_ROOT:-/srv/guffin}"
[ "$(id -u)" = 0 ] || { echo "Run this with sudo." >&2; exit 1; }
cd "$ROOT"

as_guffin() { runuser -u guffin -- env HOME="$ROOT" "$@"; }

as_guffin git pull --ff-only
as_guffin npm ci
as_guffin npm run build
systemctl start guffin-backup.service
as_guffin npm run db:migrate -w backend
systemctl restart guffin-backend guffin-frontend

for address in 127.0.0.1:4000/health 127.0.0.1:3000/robots.txt; do
  curl --fail --silent --show-error --output /dev/null \
    --retry 20 --retry-delay 1 --retry-all-errors "http://$address"
done
echo "Guffin is running $(as_guffin git rev-parse --short HEAD)"
