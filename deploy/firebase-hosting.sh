#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

api_url="${VITE_API_BASE_URL:-}"
if [[ -z "$api_url" ]]; then
    api_url=$(gcloud run services describe research-board-api \
        --project=cs4750-final --region=us-east4 --format='value(status.url)')
fi

if [[ "$api_url" != https://* ]]; then
    echo "Expected an HTTPS URL for the existing Cloud Run API." >&2
    exit 1
fi

npm --prefix frontend ci
VITE_API_BASE_URL="$api_url" npm --prefix frontend run build
firebase deploy --only hosting --project cs4750-final-45123
