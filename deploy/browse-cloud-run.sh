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

# Use the same database login as the working local server. Keep it outside the build context.
.venv/bin/python - "$work/runtime.yaml" "$instance" <<'PYTHON'
import json
import sys
from dotenv import dotenv_values

settings = dotenv_values(".env")
if not all(settings.get(key) for key in ("DB_USER", "DB_PASSWORD")):
    sys.exit("Set DB_USER and DB_PASSWORD in the repo root .env first.")
with open(sys.argv[1], "w", encoding="utf-8") as output:
    for key in ("DB_NAME", "DB_USER", "DB_PASSWORD"):
        if settings.get(key):
            print(f"{key}: {json.dumps(settings[key])}", file=output)
    print(f"DB_SOCKET: /cloudsql/{sys.argv[2]}", file=output)
PYTHON

gcloud run deploy "$service" --source="$work/source" --project="$project" \
    --region="$region" --execution-environment=gen2 --add-cloudsql-instances="$instance" \
    --env-vars-file="$work/runtime.yaml" --allow-unauthenticated

url=$(gcloud run services describe "$service" --project="$project" --region="$region" --format='value(status.url)')
curl --fail --silent --show-error "$url/postings" | python3 -c 'import json, sys; rows = json.load(sys.stdin); assert isinstance(rows, list); print(f"Verified {len(rows)} postings")'
echo "Backend URL: $url"
