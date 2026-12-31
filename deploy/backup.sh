#!/usr/bin/env bash
set -euo pipefail
umask 077

ROOT="${GUFFIN_ROOT:-/srv/guffin}"
TARGET="${GUFFIN_BACKUPS:-/var/backups/guffin}"
KEEP_DAYS="${GUFFIN_KEEP_DAYS:-14}"

url="${DATABASE_URL:-$(sed -n 's/^DATABASE_URL=//p' "$ROOT/backend/.env" | tail -n 1 | tr -d "\"'")}"
stamp="$(date -u +%Y-%m-%dT%H%M%SZ)"
draft="$(mktemp -d "$TARGET/.draft.XXXXXX")"
trap 'rm -rf "$draft"' EXIT

pg_dump --format=custom --compress=zstd:3 --file="$draft/database.dump" "$url"
pg_restore --list "$draft/database.dump" >/dev/null
tar -czf "$draft/media.tar.gz" -C "$ROOT/backend" .media

mv "$draft/database.dump" "$TARGET/$stamp.dump"
mv "$draft/media.tar.gz" "$TARGET/$stamp.media.tar.gz"

find "$TARGET" -maxdepth 1 -type f \( -name '*.dump' -o -name '*.media.tar.gz' \) -mtime "+$KEEP_DAYS" -delete
echo "Saved $TARGET/$stamp.dump"
