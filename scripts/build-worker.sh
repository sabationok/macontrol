#!/bin/bash
# Збирає build/MaControlWorker.app («MaControl Worker»): воркер на чистому Swift, якого запускає сервер.
# Єдиний, хто звертається до macOS. Системні сервіси лежать у apps/worker/System: аппка їх не викликає.
# Це фоновий бандл (LSUIElement, без іконки в Dock): macOS видає дозволи Bluetooth і геолокації (назва Wi-Fi)
# лише бандлу з Info.plist, тож дозволи належать воркеру, а не аппці й не терміналу.
# Бінарник: build/MaControlWorker.app/Contents/MacOS/mc-worker (MACONTROL_WORKER для pnpm server:dev).
# З терміналу: `mc-worker stop | status | help` (apps/worker/Cli); посилання `macontrol` кладе scripts/install-cli.sh.
# WORKER_ID перевизначає bundle id; build-mac.sh кладе бандл у MaControl.app/Contents/Library/Helpers/.
set -euo pipefail
cd "$(dirname "$0")/../apps/worker"
# Серверний id (власник, 2026-11-27): воркер тримає дозволи Bluetooth і геолокації. Аппка — …macontrol.app.dev.
WORKER_ID="${WORKER_ID:-dev.vitalii.macontrol.dev}"
# Версія воркера одна: package.json пакета @macontrol/worker; workerVersion у main.swift мусить їй дорівнювати.
VERSION="$(node -p "require('./package.json').version")"
if ! grep -q "^let workerVersion = \"$VERSION\"" main.swift; then
  echo "workerVersion у main.swift не дорівнює $VERSION з apps/worker/package.json" >&2
  exit 1
fi
APP="build/MaControlWorker.app"
rm -rf "$APP" build/mc-worker
mkdir -p "$APP/Contents/MacOS/plugins"
swiftc -swift-version 5 -O \
  -target arm64-apple-macos14 \
  -framework IOKit -framework CoreAudio -framework AudioToolbox -framework CoreWLAN -framework CoreGraphics \
  -framework LocalAuthentication -framework CoreLocation -framework CoreBluetooth -framework Network -framework SystemConfiguration \
  main.swift \
  WorkerLog.swift \
  PluginKit/JSONLines.swift \
  PluginSupervisor.swift \
  PluginKit/GuardSocket.swift \
  GuardSupervisor.swift \
  SudoersRules.swift \
  System/AppPermission.swift \
  System/Shell.swift \
  System/PrivacyAccess.swift \
  System/Responsibility.swift \
  System/PowerService.swift \
  System/PowerStatus.swift \
  System/ClamshellService.swift \
  System/DisplayService.swift \
  System/LockService.swift \
  System/SoundService.swift \
  System/BrightnessService.swift \
  System/WifiService.swift \
  System/BluetoothScanner.swift \
  System/ShortcutService.swift \
  System/ProcessCatalog.swift \
  System/TrafficService.swift \
  System/TrafficZoneClassifier.swift \
  System/CpuService.swift \
  System/NetworkPath.swift \
  Plugins/Guard/GuardModels.swift \
  PluginKit/GuardLeaseModels.swift \
  Plugins/Guard/GuardStore.swift \
  WorkerHandover.swift \
  Cli/StopRequest.swift \
  Cli/WorkerCli.swift \
  -o "$APP/Contents/MacOS/mc-worker"
swiftc -swift-version 5 -O \
  -target arm64-apple-macos14 \
  PluginKit/JSONLines.swift \
  System/ProcessCatalog.swift \
  Plugins/Memory/ProcessGroups.swift \
  Plugins/Memory/MemoryService.swift \
  Plugins/Memory/main.swift \
  -o "$APP/Contents/MacOS/plugins/mc-memory"
swiftc -swift-version 5 -O \
  -target arm64-apple-macos14 \
  -framework IOKit -framework CoreGraphics -framework CoreAudio -framework AudioToolbox \
  PluginKit/JSONLines.swift \
  PluginKit/GuardSocket.swift \
  WorkerHandover.swift \
  WorkerLog.swift \
  Cli/StopRequest.swift \
  System/Shell.swift \
  System/PowerService.swift \
  System/PowerStatus.swift \
  System/ClamshellService.swift \
  System/DisplayService.swift \
  System/LockService.swift \
  System/ShortcutService.swift \
  System/SoundService.swift \
  System/MediaService.swift \
  PluginKit/GuardLeaseModels.swift \
  Plugins/Guard/*.swift \
  -o "$APP/Contents/MacOS/plugins/mc-guard"
for SESSION_PLUGIN in Awake Sleeper; do
  PLUGIN_ID="$(printf '%s' "$SESSION_PLUGIN" | tr '[:upper:]' '[:lower:]')"
  swiftc -swift-version 5 -O \
    -target arm64-apple-macos14 \
    -framework IOKit -framework CoreGraphics -framework CoreAudio -framework AudioToolbox \
    PluginKit/JSONLines.swift \
    PluginKit/GuardLeaseModels.swift \
    Plugins/Guard/GuardModels.swift \
    System/Shell.swift \
    System/PowerService.swift \
    System/PowerStatus.swift \
    System/ClamshellService.swift \
    System/DisplayService.swift \
    System/SoundService.swift \
    Plugins/Sessions/*.swift \
    "Plugins/$SESSION_PLUGIN/"*.swift \
    -o "$APP/Contents/MacOS/plugins/mc-$PLUGIN_ID"
  codesign --force --sign - "$APP/Contents/MacOS/plugins/mc-$PLUGIN_ID" >/dev/null
done
codesign --force --sign - "$APP/Contents/MacOS/plugins/mc-guard" >/dev/null
codesign --force --sign - "$APP/Contents/MacOS/plugins/mc-memory" >/dev/null
LOC="macOS показує назву мережі Wi-Fi лише з дозволом геолокації. MaControl використовує її для обліку трафіку. Координати не зберігаються."
BT="MaControl стежить за сигналом вашого iPhone чи Apple Watch і блокує Mac, коли ви відходите (модуль «Поруч»)."
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>$WORKER_ID</string>
  <key>CFBundleName</key><string>MaControl Worker</string>
  <key>CFBundleDisplayName</key><string>MaControl Worker</string>
  <key>CFBundleExecutable</key><string>mc-worker</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>LSUIElement</key><true/>
  <key>NSLocationUsageDescription</key><string>$LOC</string>
  <key>NSLocationWhenInUseUsageDescription</key><string>$LOC</string>
  <key>NSBluetoothAlwaysUsageDescription</key><string>$BT</string>
</dict></plist>
PLIST
codesign --force --sign - "$APP" >/dev/null
codesign --verify --deep --strict "$APP"
echo "Зібрано: $APP"
