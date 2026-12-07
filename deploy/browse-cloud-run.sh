
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

project=cs4750-final
region=us-east4
service=research-board-browse
instance="$project:$region:cs4750-instance"

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/source/backend"
cp backend/{browse,database,research,users,session}.py "$work/source/backend/"
cp backend/requirements.txt "$work/source/"
cat > "$work/source/Dockerfile" <<'DOCKER'
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend backend
CMD ["sh", "-c", "exec python -m uvicorn backend.browse:app --host 0.0.0.0 --port ${PORT:-8080}"]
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
for route in /postings /browse-api/postings; do
    echo "Checking $route..."
    curl --fail --silent --show-error "$url$route" | python3 -c 'import json, sys; rows = json.load(sys.stdin); assert isinstance(rows, list); print(f"Verified {len(rows)} postings")'
done
echo "Backend URL: $url"
