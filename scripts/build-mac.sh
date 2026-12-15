#!/bin/bash
# Builds the Mac app into apps/mac/build/MaControl__Dev.app (shown by macOS as "MaControl"; the stage is the icon badge).
# The file name has no spaces or brackets. Install as /Applications/MaControl__Dev.app.
# Dev by default; RELEASE=1 for MaControl.app, "MaControl". BUNDLE_ID overrides the bundle id (see ID below).
# BIN_ONLY=1 builds only the binary apps/mac/build/render/MaControl for offscreen snapshots (scripts/parity.sh).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/apps/mac/Sources"
OUT="$ROOT/apps/mac/build"
EXE="MaControl"
# Ids (owner, 2026-11-27): the server side owns dev.vitalii.macontrol[.dev] — it is the worker bundle
# MaControl Worker.app, which holds the Bluetooth and Location grants. What is the app's own says "app":
# dev.vitalii.macontrol.app[.dev].
SERVER_ID="dev.vitalii.macontrol"; ID="${BUNDLE_ID:-$SERVER_ID.app}"; NAME="MaControl"; FILE="MaControl"
[ "${RELEASE:-0}" = "1" ] || { SERVER_ID="$SERVER_ID.dev"; ID="${BUNDLE_ID:-$ID.dev}"; FILE="MaControl__Dev"; }
# Dev passport for the dev indicator (~/projects/dev-indicator-kit): version of the `macontrol` package, git of this
# checkout, build time. Stage dev; the server (agent-dev or bundled) is not known at build time, so no extra row.
KIT="${DEV_INDICATOR_KIT:-$HOME/projects/dev-indicator-kit}"
passport() {
  (cd "$ROOT" && STAGE=dev node "$KIT/scripts/gen-dev-build.mjs" --out "$1" --project-id macontrol \
    --name MaControl --variant "Dev" --package "$ROOT/apps/app/package.json" >/dev/null)
}
# Two steps: the vendored lib first, as its own module `Umbra` (a static library plus its .swiftmodule), then the app
# against it. The app sees Umbra only through Sources/Ui/Umbra.swift (`@_exported import Umbra` + the aliases).
UMBRA="$SRC/Vendor/Umbra"; MOD="$OUT/umbra-module"
umbra_module() {
  rm -rf "$MOD"; mkdir -p "$MOD"
  find "$UMBRA" -name '*.swift' -print0 | xargs -0 swiftc -swift-version 5 -O -parse-as-library \
    -target arm64-apple-macos14 -module-name Umbra -emit-module -emit-module-path "$MOD/Umbra.swiftmodule" \
    -emit-library -static -o "$MOD/libUmbra.a"
}
app_swiftc() {
  find "$SRC" -name '*.swift' -not -path "$UMBRA/*" -print0 | xargs -0 swiftc -swift-version 5 -O -parse-as-library \
    -target arm64-apple-macos14 -module-name MaControl -I "$MOD" -L "$MOD" -lUmbra "$@"
}
if [ "${BIN_ONLY:-0}" = "1" ]; then
  mkdir -p "$OUT/render"
  umbra_module
  app_swiftc -o "$OUT/render/$EXE"
  passport "$OUT/render/dev-build.json"
  echo "$OUT/render/$EXE"; exit 0
fi
# Stage (as scripts/build.sh): MACONTROL_STAGE dev | preview | production; RELEASE=1 means production.
STAGE="${MACONTROL_STAGE:-dev}"; [ "${RELEASE:-0}" = "1" ] && STAGE="${MACONTROL_STAGE:-production}"
# The app carries its own server: the worker bundle Contents/Library/Helpers/MaControlWorker.app
# (scripts/build-worker.sh; it owns the Bluetooth and Location grants) and
# Contents/Resources/agent/{agent.cjs,web,build-info.json} (as scripts/build-agent.sh). WEB_OUT is the static
# Web UI to bundle. Not given (owner, 2026-12-15): `scripts/agent-dev.sh web` rebuilds the agent and apps/web/out and
# updates the static web the dev server shares, so the app bundles exactly the web the owner reviews. STAGE=production
# has no agent-dev folder: apps/web/out is always rebuilt with build:local. An explicit WEB_OUT is bundled as is.
WEB_OUT_GIVEN="${WEB_OUT:+1}"
WEB_OUT="${WEB_OUT:-$ROOT/apps/web/out}"
server_parts() {
  (cd "$ROOT" && WORKER_ID="$SERVER_ID" bash scripts/build-worker.sh >/dev/null)
  if [ "${SKIP_AGENT_BUILD:-0}" != "1" ] && { [ -n "$WEB_OUT_GIVEN" ] || [ "$STAGE" = "production" ]; }; then
    (cd "$ROOT" && pnpm install --frozen-lockfile >/dev/null && pnpm --filter @macontrol/agent build >/dev/null)
  fi
  if [ -z "$WEB_OUT_GIVEN" ]; then
    if [ "$STAGE" = "production" ]; then
      (cd "$ROOT" && pnpm --filter @macontrol/web build:local >/dev/null)
    else
      (cd "$ROOT" && bash scripts/agent-dev.sh web >/dev/null)
    fi
  fi
}
APP="$OUT/$FILE.app"
server_parts
rm -rf "$APP"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/agent" "$APP/Contents/Library/Helpers"
umbra_module
app_swiftc -o "$APP/Contents/MacOS/$EXE"
ditto "$ROOT/apps/worker/build/MaControlWorker.app" "$APP/Contents/Library/Helpers/MaControlWorker.app"
cp "$ROOT/apps/agent/dist/agent.cjs" "$APP/Contents/Resources/agent/agent.cjs"
cp -R "$WEB_OUT" "$APP/Contents/Resources/agent/web"
(cd "$ROOT" && node scripts/build-info.mjs "$APP/Contents/Resources/agent/build-info.json" >/dev/null)
if [ "$STAGE" = "production" ]; then
  cp "$ROOT/apps/mac/Resources/AppIcon.icns" "$APP/Contents/Resources/AppIcon.icns"
else
  (cd "$ROOT" && swift apps/mac/tools/stage-icon.swift apps/mac/Resources/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns" "$STAGE")
fi
# Label in Finder / Launchpad / Dock (owner, 2026-11-28): always «MaControl». A build that is not production is told
# apart only by the stage badge on the icon (stage-icon.swift above) and the «Інфо» lines of the Dock menu. Finder shows
# the file name unless the bundle has a localized display name, so it goes to InfoPlist.strings; Info.plist keeps
# CFBundleDisplayName = the file name, otherwise macOS takes the app as renamed and shows the file name.
VERSION="$(node -p "require('$ROOT/apps/app/package.json').version")"
LABEL="$NAME"
for lang in en uk; do
  mkdir -p "$APP/Contents/Resources/$lang.lproj"
  printf '"CFBundleDisplayName" = "%s";\n"CFBundleName" = "%s";\n' "$LABEL" "$NAME" > "$APP/Contents/Resources/$lang.lproj/InfoPlist.strings"
done
# The worker's own texts (build-worker.sh) repeated here: the worker lives inside this bundle, and TCC (macOS 27)
# looks for the usage string in the outer app too. Without it the worker aborts on «Надати…» for Bluetooth
# (crash 2026-11-30: "must contain an NSBluetoothAlwaysUsageDescription key"). Keep both texts in sync.
PRIVACY_LOC="macOS показує назву мережі Wi-Fi лише з дозволом геолокації. За нею MaControl знає, чи Mac у довіреній мережі. Координати не зберігаються."
PRIVACY_BT="MaControl стежить за сигналом вашого iPhone чи Apple Watch і блокує Mac, коли ви відходите (модуль «Поруч»)."
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>$ID</string>
  <key>CFBundleName</key><string>$NAME</string>
  <key>CFBundleDisplayName</key><string>$FILE</string>
  <key>LSHasLocalizedDisplayName</key><true/>
  <key>CFBundleExecutable</key><string>$EXE</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>MCStage</key><string>$STAGE</string>
  <key>NSLocationUsageDescription</key><string>$PRIVACY_LOC</string>
  <key>NSLocationWhenInUseUsageDescription</key><string>$PRIVACY_LOC</string>
  <key>NSBluetoothAlwaysUsageDescription</key><string>$PRIVACY_BT</string>
</dict></plist>
PLIST
passport "$APP/Contents/Resources/dev-build.json"
# Ad-hoc. Inside out: the worker bundle is signed by build-worker.sh (ditto keeps it), then the app around it.
codesign --force --sign - "$APP" >/dev/null
echo "$APP"
