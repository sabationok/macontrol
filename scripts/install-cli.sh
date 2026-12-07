#!/bin/bash
# Кладе команду `macontrol` у ~/.local/bin: посилання на воркер установленої аппки (mc-worker), щоб з терміналу
# працювали `macontrol stop | status | help` (apps/worker/Cli). Аргумент — інший шлях до mc-worker (напр. збірка
# apps/worker/build). Без sudo. Прибирає scripts/uninstall.sh.
set -euo pipefail
HELPER="Contents/Library/Helpers/MaControlWorker.app/Contents/MacOS/mc-worker"
TARGET="${1:-}"
if [ -z "$TARGET" ]; then
  for APP in /Applications/MaControl__Dev.app /Applications/MaControl.app; do
    [ -x "$APP/$HELPER" ] && { TARGET="$APP/$HELPER"; break; }
  done
fi
[ -n "$TARGET" ] && [ -x "$TARGET" ] || { echo "Не знайшов mc-worker: встанови аппку або передай шлях." >&2; exit 1; }
mkdir -p "$HOME/.local/bin"
ln -sfn "$TARGET" "$HOME/.local/bin/macontrol"
echo "macontrol → $TARGET"
case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) echo "Додай ~/.local/bin у PATH." ;; esac
