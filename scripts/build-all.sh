#!/usr/bin/env bash
set -euo pipefail

# Dispatcher — Wails v2 cannot reliably cross-compile because it links against
# native UI toolkits. Each target must be built on its own host OS unless you
# set up `wails-cross` with Docker. This script picks the native target for the
# current OS.

cd "$(dirname "$0")/.."

OS="$(uname -s)"
ARCH="$(uname -m)"

case "$OS" in
  Linux*)
    bash scripts/build-linux-x64.sh ;;
  Darwin*)
    case "$ARCH" in
      arm64) bash scripts/build-darwin-arm64.sh ;;
      *)     bash scripts/build-darwin-amd64.sh ;;
    esac ;;
  MINGW*|MSYS*|CYGWIN*)
    bash scripts/build-windows-x64.sh ;;
  *)
    echo "Unsupported host OS: $OS" >&2
    exit 1 ;;
esac
