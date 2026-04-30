#!/usr/bin/env bash
set -euo pipefail

# Build SSH Studio for Linux x64 (Wails v2).
# Requires: Go, Node.js + npm, wails CLI, GTK3 + WebKit2GTK 4.x dev packages,
# pkg-config and a working C toolchain (CGO is mandatory on Linux for Wails).

cd "$(dirname "$0")/.."

OUT_DIR="dist/linux-x64"
mkdir -p "$OUT_DIR"

# Manual cleanup (mirrors Windows script) — `wails build -clean` has been
# unreliable on locked filesystems; doing it ourselves keeps behavior uniform.
for i in 1 2 3 4 5; do
  rm -rf build/bin 2>/dev/null && break
  echo "build/bin locked, retry $i/5 ..."
  sleep 2
done

echo "Building linux/amd64 with Wails ..."
wails build \
  -platform linux/amd64 \
  -ldflags="-s -w"

cp "build/bin/ssh-studio" "$OUT_DIR/ssh-studio"
chmod +x "$OUT_DIR/ssh-studio"
echo "Done: $OUT_DIR/ssh-studio"
