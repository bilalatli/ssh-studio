#!/usr/bin/env bash
set -euo pipefail

# Build SSH Studio Windows NSIS installer (Wails v2).
# Requires: Go, Node.js + npm, wails CLI, WebView2 SDK, and `makensis` on PATH
# (install via `choco install nsis` or https://nsis.sourceforge.io/Download).

cd "$(dirname "$0")/.."

OUT_DIR="dist/windows-x64"
mkdir -p "$OUT_DIR"

# Manual cleanup (see build-windows-x64.sh) — `-clean` races with Windows locks.
for i in 1 2 3 4 5; do
  rm -rf build/bin 2>/dev/null && break
  echo "build/bin locked, retry $i/5 ..."
  sleep 2
done

echo "Building windows/amd64 NSIS installer with Wails ..."
wails build \
  -platform windows/amd64 \
  -ldflags="-s -w" \
  -webview2 embed \
  -nsis

cp build/bin/*-installer.exe "$OUT_DIR/"
echo "Done: $OUT_DIR/"
ls -1 "$OUT_DIR"/*-installer.exe