#!/usr/bin/env bash
# The Mac contract stays tolerant: an unknown control degrades to .unsupported, an unknown kind to text.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
cp apps/mac/tools/unknown-control-check.swift "$tmp/main.swift"
swiftc -o "$tmp/check" "$tmp/main.swift" $(find apps/mac/Sources/Contract -name '*.swift') 2>&1 | grep -E "error" || true
"$tmp/check" packages/contracts/fixtures/ui-unknown-control.json
