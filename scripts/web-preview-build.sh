#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../apps/web"
export STAGE=preview NEXT_PUBLIC_STAGE=preview NEXT_DIST_DIR=.next-preview
# Режим: build (лише збірка), start (лише next start), без аргументу — збірка і старт (запуск вручну).
case "${1:-all}" in
  build) pnpm run build ;;
  start) exec pnpm exec next start -H 127.0.0.1 -p "${PORT:-3219}" ;;
  all) pnpm run build; exec pnpm exec next start -H 127.0.0.1 -p "${PORT:-3219}" ;;
  *) echo "Режим: build | start (без аргументу — обидва)." >&2; exit 1 ;;
esac
