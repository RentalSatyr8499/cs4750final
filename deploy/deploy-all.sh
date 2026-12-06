
#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

PROJECT="cs4750-final"

echo "========================================"
echo "Deploying Research Board"
echo "========================================"

for command in gcloud firebase npm node; do
    if ! command -v "$command" >/dev/null 2>&1; then
        echo "ERROR: $command is not installed."
        exit 1
    fi
done

echo ""
echo "Checking Google Cloud project..."

gcloud config set project "$PROJECT"

echo ""
echo "========================================"
echo "1. Deploying backend to Cloud Run"
echo "========================================"

bash deploy/backend-cloud-run.sh

echo ""
echo "========================================"
echo "2. Building frontend"
echo "========================================"

cd "$ROOT_DIR/frontend"

if [ -f package-lock.json ]; then
    npm ci
else
    npm install
fi

npm run build

echo ""
echo "========================================"
echo "3. Deploying frontend to Firebase"
echo "========================================"

cd "$ROOT_DIR"

firebase deploy --only hosting --project "$PROJECT"

echo ""
echo "========================================"
echo "Deployment complete!"
echo "========================================"
echo "Frontend: https://cs4750-final.web.app"
echo "Backend:  research-board-api (Cloud Run)"
