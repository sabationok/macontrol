#!/bin/bash
# Повністю прибирає MaControl (і стару Awake.app). Налаштування Telegram лишаються, якщо не передати --purge.
set -uo pipefail

pkill -x MaControl 2>/dev/null
pkill -x Awake 2>/dev/null
pkill -f '(MaControl|Awake).app/Contents/Resources/awake' 2>/dev/null
# Сон назад і правила sudoers mc-* — однією дією через системний діалог адміністратора, без sudo в терміналі.
RULES="/etc/sudoers.d/mc-sleepControl /etc/sudoers.d/mc-thermalRead"
/usr/bin/osascript -e "do shell script \"/usr/bin/pmset -a disablesleep 0; /bin/rm -f $RULES\" with prompt \"MaControl видаляє свої правила sudoers.\" with administrator privileges" ||
  echo "Скасовано: сон і правила sudoers не змінено."

rm -rf /Applications/MaControl.app /Applications/Awake.app
[ -L "$HOME/.local/bin/awake" ] || [ -f "$HOME/.local/bin/awake" ] && rm -f "$HOME/.local/bin/awake"
# Команда `macontrol` (scripts/install-cli.sh) — посилання на воркер видаленої аппки.
[ -L "$HOME/.local/bin/macontrol" ] && rm -f "$HOME/.local/bin/macontrol"

if [ "${1:-}" = "--purge" ]; then
  rm -rf "$HOME/.config/awake"
  # прибрати рядок PATH, доданий install.sh
  sed -i '' '/# awake та інші локальні скрипти/d; /export PATH="\$HOME\/.local\/bin:\$PATH"/d' "$HOME/.zshrc"
fi

pmset -g | grep -i sleepdisabled
echo "MaControl видалено."
