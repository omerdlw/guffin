#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

export SITE_URL=https://guffin.fun
export SEED_LOGIN=0
export HOST=127.0.0.1
export BACKEND_URL=http://127.0.0.1:4100

docker start guffin-pg >/dev/null
npm run build

trap 'kill 0' EXIT
PORT=4100 npm run start -w backend &
PORT=3100 npm run start -w frontend &

if [ "${1:-}" != "--local" ]; then
  cloudflared tunnel info guffin >/dev/null 2>&1 || cloudflared tunnel create guffin
  cloudflared tunnel route dns --overwrite-dns guffin guffin.fun
  caffeinate -ims cloudflared tunnel run --url http://127.0.0.1:3100 guffin
else
  wait
fi
