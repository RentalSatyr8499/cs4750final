#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

project=cs4750-final
region=us-east4
service=research-board-api
instance="$project:$region:cs4750-instance"

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/source/backend"
cp backend/{main,database,research,users,applications,session}.py "$work/source/backend/"
cp backend/requirements.txt "$work/source/"
cat > "$work/source/Dockerfile" <<'DOCKER'
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend backend
CMD ["sh", "-c", "exec python -m uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
DOCKER

cat > "$work/runtime.yaml" <<EOF
DB_NAME: research_board
DB_SOCKET: /cloudsql/$instance
PUBLIC_API_ONLY: "true"
EOF

db_secrets="DB_USER=${DB_USER_SECRET:-research-browse-db-user}:1,DB_PASSWORD=${DB_PASSWORD_SECRET:-research-browse-db-password}:1"
if [[ -n "${SESSION_SIGNING_KEY_SECRET:-}" ]]; then
    : "${DB_USER_SECRET:?Use an application database account when enabling submissions}"
    : "${DB_PASSWORD_SECRET:?Set the application database password secret}"
    if [[ "$DB_USER_SECRET" == research-browse-db-user || "$DB_PASSWORD_SECRET" == research-browse-db-password ]]; then
        echo 'Use application database secrets to enable submissions.' >&2
        exit 1
    fi
    db_secrets+=",SESSION_SIGNING_KEY=$SESSION_SIGNING_KEY_SECRET:1"
fi

gcloud run deploy "$service" --source="$work/source" --project="$project" \
    --region="$region" --execution-environment=gen2 --add-cloudsql-instances="$instance" \
    --env-vars-file="$work/runtime.yaml" \
    --update-secrets="$db_secrets" \
    --allow-unauthenticated

url=$(gcloud run services describe "$service" --project="$project" --region="$region" --format='value(status.url)')
curl --fail --silent --show-error "$url/api/postings" | python3 -c 'import json, sys; rows = json.load(sys.stdin); assert isinstance(rows, list); print(f"Verified {len(rows)} postings")'

login_status=$(curl --silent --show-error --output "$work/login-response.json" --write-out '%{http_code}' \
    --header 'Content-Type: application/json' \
    --data '{"email":"cloud-run-probe@example.invalid","password":"deployment-check"}' \
    "$url/api/login")
if [[ "$login_status" != 401 ]]; then
    echo "Expected HTTP 401 from the login check, received $login_status." >&2
    exit 1
fi

echo "Backend URL: $url"
