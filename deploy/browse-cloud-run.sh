#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

project=${PROJECT_ID:-cs4750-final}
region=${REGION:-us-east4}
service=research-board-browse
instance=${CLOUD_SQL_INSTANCE:-$project:$region:cs4750-instance}
database=${DB_NAME:-research_board}
: "${RUNTIME_SERVICE_ACCOUNT:?Set the dedicated Google runtime service account}"
: "${DB_USER_SECRET:?Set the database service username secret}"
: "${DB_PASSWORD_SECRET:?Set the database service password secret}"

# Check the username without printing it. Never upload a root credential.
gcloud secrets versions access latest --secret="$DB_USER_SECRET" --project="$project" |
    python3 -c 'import sys; user = sys.stdin.read().strip(); sys.exit(0 if user and user.casefold() != "root" else "Configure a restricted database service user instead of root.")'

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/source/backend"
cp backend/{browse,database,research}.py "$work/source/backend/"
cp backend/requirements.txt "$work/source/"
cat > "$work/source/Dockerfile" <<'DOCKER'
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend backend
CMD ["sh", "-c", "exec python -m uvicorn backend.browse:app --host 0.0.0.0 --port ${PORT:-8080}"]
DOCKER

gcloud run deploy "$service" --source="$work/source" --project="$project" \
    --region="$region" --execution-environment=gen2 --add-cloudsql-instances="$instance" \
    --service-account="$RUNTIME_SERVICE_ACCOUNT" \
    --remove-env-vars=DB_USER,DB_PASSWORD \
    --update-env-vars="DB_NAME=$database,DB_SOCKET=/cloudsql/$instance" \
    --update-secrets="DB_USER=$DB_USER_SECRET:latest,DB_PASSWORD=$DB_PASSWORD_SECRET:latest" \
    --max-instances=2 --allow-unauthenticated --quiet

url=$(gcloud run services describe "$service" --project="$project" --region="$region" --format='value(status.url)')
curl --fail --silent --show-error "$url/postings" | python3 -c 'import json, sys; rows = json.load(sys.stdin); assert isinstance(rows, list); print(f"Verified {len(rows)} postings")'
echo "Backend URL: $url"
