#!/bin/bash
# Старт Web UI на раннері Deploy Hub: команда старту одна на сервіс `web`, тож stage береться з env інстанса
# (`DEPLOYHUB_ENVIRONMENT`). dev і preview — збірка і `next start`, не `next dev`.
set -euo pipefail
cd "$(dirname "$0")"
case "${DEPLOYHUB_ENVIRONMENT:-}" in
  dev) exec ./web-dev.sh ;;
  preview) exec ./web-preview-build.sh ;;
  *) echo "Web UI на раннері: stage «${DEPLOYHUB_ENVIRONMENT:-}» не підтримано (dev, preview)." >&2; exit 1 ;;
esac
