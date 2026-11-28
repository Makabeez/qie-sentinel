#!/usr/bin/env bash
# Drives site/create/create.js against real V37 contracts on a local chain-1990 Anvil (no mainnet, no keys).
set -euo pipefail
cd "$(dirname "$0")/../.."
bash scripts/e2e/anvil-setup.sh
TMP=$(mktemp -d); cp site/create/create.js "$TMP/create.mjs"
node scripts/e2e/create-page.e2e.mjs http://127.0.0.1:8599 "$TMP/create.mjs" | grep -E "^ok|FAIL"
pkill anvil || true
