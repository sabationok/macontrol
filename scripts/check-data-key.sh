#!/usr/bin/env bash
# Mac side of the shared DataRequest key vectors (the TS side: packages/contracts/test/data-key.test.ts).
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
cp apps/mac/tools/data-key-check.swift "$tmp/main.swift"
swiftc -o "$tmp/check" "$tmp/main.swift" apps/mac/Sources/Contract/Shared/JSONValue.swift \
  apps/mac/Sources/Contract/Shared/UiDataSpec.swift apps/mac/Sources/Store/DataRequest.swift
"$tmp/check" packages/contracts/fixtures/data-request-key.json
