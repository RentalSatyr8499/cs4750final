#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

project=cs4750-final
region=us-east4
service=research-board-login
instance="$project:$region:cs4750-instance"

for command in gcloud curl python3; do
    if ! command -v "$command" >/dev/null 2>&1; then
        echo "ERROR: $command is required to deploy the login backend." >&2
        exit 1
    fi
done

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/source/backend"
cp backend/*.py "$work/source/backend/"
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
EOF

gcloud run deploy "$service" --source="$work/source" --project="$project" \
    --region="$region" --execution-environment=gen2 --add-cloudsql-instances="$instance" \
    --env-vars-file="$work/runtime.yaml" \
    --update-secrets=DB_USER=research-browse-db-user:1,DB_PASSWORD=research-browse-db-password:1 \
    --allow-unauthenticated

url=$(gcloud run services describe "$service" --project="$project" --region="$region" --format='value(status.url)')

curl --fail --silent --show-error "$url/health" | \
    python3 -c 'import json, sys; data = json.load(sys.stdin); assert data.get("status") == "ok"; print("Verified backend health")'
curl --fail --silent --show-error "$url/openapi.json" | \
    python3 -c 'import json, sys; paths = json.load(sys.stdin)["paths"]; assert "/login" in paths; assert "/users" in paths; print("Verified login and user routes")'
curl --fail --silent --show-error "$url/postings" | \
    python3 -c 'import json, sys; rows = json.load(sys.stdin); assert isinstance(rows, list); print(f"Verified {len(rows)} postings")'

echo "Login-capable backend URL: $url"
echo "Build the frontend with: (cd frontend && VITE_API_BASE_URL=\"$url\" npm run build)"
echo "Then deploy frontend/dist to Firebase Hosting."
