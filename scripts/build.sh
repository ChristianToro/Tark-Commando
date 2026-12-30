#!/usr/bin/env bash
# Builds the browser game into build/site and the native replay tool into build/replay.
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/env.sh
rm -rf build/site
mkdir -p build/site
cp web/* build/site/
blood build tc.wasm.root --emit cdylib --target wasm32-unknown-unknown -o build/site/game.wasm &
wasm=$!
blood build tc_replay.main -o build/replay &
native=$!
status=0
wait "$wasm" || status=1
wait "$native" || status=1
exit "$status"
