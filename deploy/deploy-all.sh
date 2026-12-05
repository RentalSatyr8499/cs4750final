#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

PROJECT="cs4750-final"
REGION="us-east4"

echo "Deploying login backend..."
bash deploy/login-cloud-run.sh

echo "Deploying browse backend..."
bash deploy/browse-cloud-run.sh

echo "Getting login backend URL..."
LOGIN_URL=$(gcloud run services describe research-board-login \
    --project="$PROJECT" \
    --region="$REGION" \
    --format='value(status.url)')

echo "Building frontend..."
cd frontend
npm ci
VITE_API_BASE_URL="$LOGIN_URL" npm run build

cd "$ROOT_DIR"

echo "Deploying Firebase Hosting..."
firebase deploy --only hosting

echo "Deployment complete!"