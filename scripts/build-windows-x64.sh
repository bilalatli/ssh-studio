#!/usr/bin/env bash
set -euo pipefail

# Build SSH Studio for Windows x64 (Wails v2).
# Requires: Go toolchain, Node.js + npm, wails CLI, WebView2 SDK on the build host.

cd "$(dirname "$0")/.."

OUT_DIR="dist/windows-x64"
mkdir -p "$OUT_DIR"

# Wails' own `-clean` flag races with Windows file locks (Defender / Explorer
# preview / antivirus) and fails with `unlinkat ... build\bin: ... used by
# another process`. Do the cleanup ourselves with retries instead.
for i in 1 2 3 4 5; do
  rm -rf build/bin 2>/dev/null && break
  echo "build/bin locked, retry $i/5 ..."
  sleep 2
done

echo "Building windows/amd64 with Wails ..."
wails build \
  -platform windows/amd64 \
  -ldflags="-s -w" \
  -webview2 embed

cp "build/bin/ssh-studio.exe" "$OUT_DIR/ssh-studio.exe"
echo "Done: $OUT_DIR/ssh-studio.exe"
