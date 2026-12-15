#!/bin/bash
# Web UI на раннері Deploy Hub: перший аргумент `build` (команда збірки раннера) або `start` (команда старту).
# Збірка окремо від старту, бо health check старту чекає порт лише 30 с. Stage береться з env інстанса
# (`DEPLOYHUB_ENVIRONMENT`). dev і preview — збірка і `next start`, не `next dev`.
set -euo pipefail
cd "$(dirname "$0")"
MODE="${1:-}"
case "$MODE" in build|start) ;; *) echo "Використання: web-runner.sh build|start" >&2; exit 1 ;; esac
case "${DEPLOYHUB_ENVIRONMENT:-}" in
  dev) exec ./web-dev.sh "$MODE" ;;
  preview) exec ./web-preview-build.sh "$MODE" ;;
  *) echo "Web UI на раннері: stage «${DEPLOYHUB_ENVIRONMENT:-}» не підтримано (dev, preview)." >&2; exit 1 ;;
esac
