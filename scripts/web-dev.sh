#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../apps/web"
export STAGE=dev NEXT_PUBLIC_STAGE=dev NEXT_DIST_DIR=.next-dev
export STORE_PROVIDER=redis REDIS_URL="${REDIS_URL:-redis://127.0.0.1:6379}" REDIS_PREFIX="${REDIS_PREFIX:-macontrol-web-dev:}"
pnpm run build
exec pnpm exec next start -H 127.0.0.1 -p "${PORT:-3218}"
