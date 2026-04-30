#!/usr/bin/env bash
set -euo pipefail

# Build SSH Studio for Linux x64 (Wails v2).
# Requires: Go, Node.js + npm, wails CLI, GTK3 + WebKit2GTK 4.x dev packages,
# pkg-config and a working C toolchain (CGO is mandatory on Linux for Wails).

cd "$(dirname "$0")/.."

OUT_DIR="dist/linux-x64"
mkdir -p "$OUT_DIR"

echo "Building linux/amd64 with Wails ..."
wails build \
  -clean \
  -platform linux/amd64 \
  -ldflags="-s -w"

cp "build/bin/ssh-studio" "$OUT_DIR/ssh-studio"
chmod +x "$OUT_DIR/ssh-studio"
echo "Done: $OUT_DIR/ssh-studio"
