#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

: "${PROJECT_ID:?Set PROJECT_ID to the existing team Google Cloud project}"
: "${CLOUD_SQL_INSTANCE:?Set CLOUD_SQL_INSTANCE to project:region:instance}"
: "${DB_NAME:?Set DB_NAME to the existing MySQL database name}"
: "${DB_USER_SECRET:?Set DB_USER_SECRET to the database-user Secret Manager secret name}"
: "${DB_PASSWORD_SECRET:?Set DB_PASSWORD_SECRET to the database-password Secret Manager secret name}"
: "${RUNTIME_SERVICE_ACCOUNT:?Set RUNTIME_SERVICE_ACCOUNT to the backend service account email}"

command -v gcloud >/dev/null || { echo "gcloud is required; run this from Cloud Shell." >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 is required." >&2; exit 1; }

# Use the same service and region configured in the Firebase rewrite.
SERVICE="$(python3 -c 'import json; print(json.load(open("firebase.json"))["hosting"]["rewrites"][0]["run"]["serviceId"])')"
REGION="$(python3 -c 'import json; print(json.load(open("firebase.json"))["hosting"]["rewrites"][0]["run"]["region"])')"

# Initial deployment is private. Public invocation is a separate rollout step
# after the team has integrated and checked application authentication.
gcloud run deploy "$SERVICE" \
    --project="$PROJECT_ID" \
    --region="$REGION" \
    --source=. \
    --service-account="$RUNTIME_SERVICE_ACCOUNT" \
    --add-cloudsql-instances="$CLOUD_SQL_INSTANCE" \
    --update-env-vars="CLOUD_SQL_CONNECTION_NAME=$CLOUD_SQL_INSTANCE,DB_NAME=$DB_NAME" \
    --update-secrets="DB_USER=$DB_USER_SECRET:latest,DB_PASSWORD=$DB_PASSWORD_SECRET:latest" \
    --max-instances=2 \
    --no-allow-unauthenticated \
    --quiet
