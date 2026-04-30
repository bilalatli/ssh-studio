#!/usr/bin/env bash
set -euo pipefail

# Build SSH Studio for macOS Intel (Wails v2).
# Must be run on macOS — Wails uses native Cocoa/WebKit bindings.

cd "$(dirname "$0")/.."

OUT_DIR="dist/darwin-amd64"
mkdir -p "$OUT_DIR"

# Manual cleanup (mirrors Windows script) — `wails build -clean` has been
# unreliable on locked filesystems; doing it ourselves keeps behavior uniform.
for i in 1 2 3 4 5; do
  rm -rf build/bin 2>/dev/null && break
  echo "build/bin locked, retry $i/5 ..."
  sleep 2
done

echo "Building darwin/amd64 with Wails ..."
wails build \
  -platform darwin/amd64 \
  -ldflags="-s -w"

cp -R "build/bin/SSH Studio.app" "$OUT_DIR/" 2>/dev/null || cp -R build/bin/*.app "$OUT_DIR/"
echo "Done: $OUT_DIR/"
