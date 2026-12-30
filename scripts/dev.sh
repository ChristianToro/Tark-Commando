#!/usr/bin/env bash
# Builds the game, then serves it at the printed address.
set -euo pipefail
cd "$(dirname "$0")/.."
scripts/build.sh
exec node scripts/serve.mjs
