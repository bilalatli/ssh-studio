#!/usr/bin/env bash
set -euo pipefail

# Build SSH Studio for macOS Intel (Wails v2).
# Must be run on macOS — Wails uses native Cocoa/WebKit bindings.

cd "$(dirname "$0")/.."

OUT_DIR="dist/darwin-amd64"
mkdir -p "$OUT_DIR"

echo "Building darwin/amd64 with Wails ..."
wails build \
  -clean \
  -platform darwin/amd64 \
  -ldflags="-s -w"

cp -R "build/bin/SSH Studio.app" "$OUT_DIR/" 2>/dev/null || cp -R build/bin/*.app "$OUT_DIR/"
echo "Done: $OUT_DIR/"
