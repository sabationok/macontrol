#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../apps/web"
export STAGE=preview NEXT_PUBLIC_STAGE=preview NEXT_DIST_DIR=.next-preview
pnpm run build
exec pnpm exec next start -H 127.0.0.1 -p "${PORT:-3219}"
