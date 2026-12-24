#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
cp apps/mac/tools/condition-check.swift "$tmp/main.swift"
swiftc -module-cache-path "$tmp/modules" -o "$tmp/check" "$tmp/main.swift" \
  apps/mac/Sources/Contract/Shared/JSONValue.swift apps/mac/Sources/Contract/Nodes/UiCondition.swift \
  apps/mac/Sources/Store/NodeConditions.swift
"$tmp/check" packages/contracts/fixtures/conditions.json
