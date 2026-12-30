#!/usr/bin/env bash
# Everything a milestone must pass. Independent steps run together; every step reports, even if
# another fails. Playwright runs last, and its timing test runs alone (see e2e/playwright.config.js).
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/env.sh
mkdir -p build/logs

declare -A pids
start() { local name=$1; shift; "$@" >"build/logs/$name.log" 2>&1 & pids[$name]=$!; }
start check blood check
start lint blood lint
start test blood test
start build scripts/build.sh

failed=0
for name in check lint test build; do
  if wait "${pids[$name]}"; then echo "pass: $name"; else echo "FAIL: $name"; failed=1; fi
  cat "build/logs/$name.log"
done
[ "$failed" = 0 ] || exit 1

[ -d e2e/node_modules ] || (cd e2e && bun install --frozen-lockfile)
cd e2e && node node_modules/@playwright/test/cli.js test "$@"
