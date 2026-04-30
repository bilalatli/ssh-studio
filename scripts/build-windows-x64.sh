#!/usr/bin/env bash
set -euo pipefail

# Build SSH Studio for Windows x64 (Wails v2).
# Requires: Go toolchain, Node.js + npm, wails CLI, WebView2 SDK on the build host.

cd "$(dirname "$0")/.."

OUT_DIR="dist/windows-x64"
mkdir -p "$OUT_DIR"

echo "Building windows/amd64 with Wails ..."
wails build \
  -clean \
  -platform windows/amd64 \
  -ldflags="-s -w" \
  -webview2 embed

cp "build/bin/ssh-studio.exe" "$OUT_DIR/ssh-studio.exe"
echo "Done: $OUT_DIR/ssh-studio.exe"
