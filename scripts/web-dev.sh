#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../apps/web"
export STAGE=dev NEXT_PUBLIC_STAGE=dev NEXT_DIST_DIR=.next-dev
export STORE_PROVIDER=redis REDIS_URL="${REDIS_URL:-redis://127.0.0.1:6379}" REDIS_PREFIX="${REDIS_PREFIX:-macontrol-web-dev:}"
# Режим: build (лише збірка), start (лише next start), без аргументу — збірка і старт (запуск вручну).
case "${1:-all}" in
  build) pnpm run build ;;
  start) exec pnpm exec next start -H 127.0.0.1 -p "${PORT:-3218}" ;;
  all) pnpm run build; exec pnpm exec next start -H 127.0.0.1 -p "${PORT:-3218}" ;;
  *) echo "Режим: build | start (без аргументу — обидва)." >&2; exit 1 ;;
esac
