#!/usr/bin/env bash
set -euo pipefail

# Build SSH Studio for macOS Apple Silicon (Wails v2).
# Must be run on macOS.

cd "$(dirname "$0")/.."

OUT_DIR="dist/darwin-arm64"
mkdir -p "$OUT_DIR"

echo "Building darwin/arm64 with Wails ..."
wails build \
  -clean \
  -platform darwin/arm64 \
  -ldflags="-s -w"

cp -R "build/bin/SSH Studio.app" "$OUT_DIR/" 2>/dev/null || cp -R build/bin/*.app "$OUT_DIR/"
echo "Done: $OUT_DIR/"
