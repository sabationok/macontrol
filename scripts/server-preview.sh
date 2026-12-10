#!/bin/bash
# Сервер stage preview (owner, 2026-12-09): той самий сервер MaControl, але з мок-воркером замість справжнього
# (apps/agent/preview/mock-worker.mjs) і окремо від dev у всьому: свої порти, база, ключі, сокет і папка
# ~/Library/Application Support/MaControl/preview. Без Telegram-бота, сховища Vercel, webhooxy, Envify і Tailscale.
# Працює поруч із dev-сервером і аппкою, нічого в них не чіпає. Його читає Web UI прев'ю (`pnpm dev:web:preview`).
#   scripts/server-preview.sh          зібрати сервер і запустити
#   scripts/server-preview.sh nobuild  запустити вже зібраний
set -euo pipefail
cd "$(dirname "$0")/.."
DIR="$HOME/Library/Application Support/MaControl/preview"
# Порти з env (раннер Deploy Hub дає `PORT` — туди він веде hostname, і це HTTP, з якого читає Web UI). Без раннера —
# свої порти прев'ю 47810–47812.
HTTP_PORT="${PORT:-47811}"
PORT="${MACONTROL_PREVIEW_AGENT_PORT:-47810}"
TAILNET_PORT="${MACONTROL_PREVIEW_TAILNET_PORT:-47812}"
mkdir -p "$DIR"
# Головний токен сервера прев'ю: свій, створюється раз. Його бере лише сервер Web UI прев'ю (проксі), не браузер.
if [ ! -f "$DIR/agent.env" ]; then
  (umask 077; echo "MACONTROL_AGENT_TOKEN=$(openssl rand -hex 24)" > "$DIR/agent.env")
fi
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Порт $PORT зайнятий: сервер прев'ю вже запущений."
  exit 1
fi
[ "${1:-}" = nobuild ] || pnpm --filter @macontrol/agent build
chmod +x apps/agent/preview/mock-worker.mjs
# Чисте оточення: жоден ключ dev (Telegram, Upstash, webhooxy) з терміналу сюди не потрапляє.
exec env -i HOME="$HOME" PATH="$PATH" USER="${USER:-}" TMPDIR="${TMPDIR:-/tmp}" \
  MACONTROL_STAGE=preview \
  MACONTROL_STANDALONE=1 \
  MACONTROL_WORKER="$PWD/apps/agent/preview/mock-worker.mjs" \
  MACONTROL_AGENT_ENV="$DIR/agent.env" \
  MACONTROL_SECRETS_ENV="$DIR/secrets.env" \
  MACONTROL_RELAY_ENV="$DIR/relay.env" \
  MACONTROL_TELEGRAM_ENV="$DIR/telegram.env" \
  MACONTROL_ENVIFY_ENV="$DIR/envify.env" \
  MACONTROL_AGENT_PORT="$PORT" \
  MACONTROL_AGENT_HTTP_PORT="$HTTP_PORT" \
  MACONTROL_AGENT_TAILNET_PORT="$TAILNET_PORT" \
  MACONTROL_DB="$DIR/preview.db" \
  MACONTROL_TLS_DIR="$DIR/tls" \
  MACONTROL_APP_SOCKET="$DIR/server.sock" \
  MACONTROL_SERVER_INFO="$DIR/server.json" \
  MACONTROL_WEB_PUBLISHED_DIR="$DIR/web" \
  MACONTROL_STATS_REDIS_PREFIX=macontrol-preview-agent \
  node apps/agent/dist/agent.cjs
