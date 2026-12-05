#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

node deploy/check-hosting-api.mjs
npm --prefix frontend ci
npm --prefix frontend run build
