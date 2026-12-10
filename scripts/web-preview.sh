#!/bin/bash
# Web UI stage preview локально (owner, 2026-12-09): `next dev` з STAGE=preview, підключений до сервера прев'ю
# (`pnpm server:preview`) через проксі `/api/server/*`. На раннері Deploy Hub `PORT` і `PREVIEW_SERVER_URL` — з env
# (`${{ server.PRIVATE_URL }}`). Токен береться з його agent.env і живе лише в сервері Next.
set -euo pipefail
cd "$(dirname "$0")/.."
DIR="$HOME/Library/Application Support/MaControl/preview"
TOKEN=$(sed -n 's/^MACONTROL_AGENT_TOKEN=//p' "$DIR/agent.env" 2>/dev/null || true)
[ -n "$TOKEN" ] || echo "Сервера прев'ю ще не було (pnpm server:preview): Web UI піде на знімок dev."
cd apps/web
exec env STAGE=preview NEXT_PUBLIC_STAGE=preview PREVIEW_SERVER_URL="${PREVIEW_SERVER_URL:-http://127.0.0.1:47811}" PREVIEW_SERVER_TOKEN="$TOKEN" \
  pnpm exec next dev -p "${PORT:-3219}"
