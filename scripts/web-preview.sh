#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../apps/web"
exec env STAGE=preview NEXT_PUBLIC_STAGE=preview \
  pnpm exec next dev -p "${PORT:-3219}"
