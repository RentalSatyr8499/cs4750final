
#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

PROJECT="cs4750-final"
REGION="us-east4"
SERVICE="research-board-api"
INSTANCE="$PROJECT:$REGION:cs4750-instance"

SESSION_SECRET="research-board-session-signing-key"
DB_USER_SECRET="research-app-db-user"
DB_PASSWORD_SECRET="research-app-db-password"
BROWSE_DB_USER_SECRET="research-browse-db-user"
BROWSE_DB_PASSWORD_SECRET="research-browse-db-password"

CANDIDATE_TAG="release-candidate"

echo "========================================"
echo "Deploying Research Board application"
echo "========================================"

for command in gcloud curl python3 node npm firebase; do
    if ! command -v "$command" >/dev/null 2>&1; then
        echo "ERROR: $command is not installed."
        exit 1
    fi
done

echo ""
echo "Checking Node.js version..."

node -e '
const [major, minor] = process.versions.node.split(".").map(Number);
if (!((major === 22 && minor >= 12) || major >= 24)) {
    console.error("ERROR: Frontend requires Node.js 22.12+ or 24+.");
    process.exit(1);
}
'

echo ""
echo "Building frontend..."

npm ci --prefix frontend
npm run build --prefix frontend

if [[ ! -s frontend/dist/index.html ]]; then
    echo "ERROR: Frontend build did not produce frontend/dist/index.html."
    exit 1
fi

echo "Frontend build completed."

echo ""
echo "1. Checking required secrets..."

for secret in "$SESSION_SECRET" "$DB_USER_SECRET" "$DB_PASSWORD_SECRET" "$BROWSE_DB_USER_SECRET" "$BROWSE_DB_PASSWORD_SECRET"; do
    if ! gcloud secrets describe "$secret" --project="$PROJECT" >/dev/null 2>&1; then
        echo "ERROR: Required secret $secret does not exist."
        echo "Run bash deploy/setup.sh first."
        exit 1
    fi
done

echo ""
echo "2. Resolving Cloud Run service account..."

PROJECT_NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"

RUNTIME_SA="$(gcloud run services describe "$SERVICE" \
    --project="$PROJECT" \
    --region="$REGION" \
    --format='value(spec.template.spec.serviceAccountName)' 2>/dev/null || true)"

if [[ -z "$RUNTIME_SA" ]]; then
    RUNTIME_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
fi

echo "Using: $RUNTIME_SA"

echo ""
echo "3. Preparing backend source..."

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/source/backend"

cp backend/{main,database,research,users,applications,session}.py "$WORK/source/backend/"
cp backend/requirements.txt "$WORK/source/"

cat > "$WORK/source/Dockerfile" <<'DOCKER'
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend backend
CMD ["sh", "-c", "exec python -m uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
DOCKER

cat > "$WORK/runtime.yaml" <<EOF
DB_NAME: research_board
DB_SOCKET: /cloudsql/$INSTANCE
PUBLIC_API_ONLY: "true"
EOF

SECRET_BINDINGS="DB_USER=$DB_USER_SECRET:latest,DB_PASSWORD=$DB_PASSWORD_SECRET:latest,SESSION_SIGNING_KEY=$SESSION_SECRET:latest"

echo ""
echo "4. Deploying candidate revision..."

gcloud run deploy "$SERVICE" \
    --source="$WORK/source" \
    --project="$PROJECT" \
    --region="$REGION" \
    --execution-environment=gen2 \
    --add-cloudsql-instances="$INSTANCE" \
    --env-vars-file="$WORK/runtime.yaml" \
    --update-secrets="$SECRET_BINDINGS" \
    --service-account="$RUNTIME_SA" \
    --allow-unauthenticated \
    --no-traffic \
    --tag="$CANDIDATE_TAG" \
    --quiet

echo ""
echo "5. Retrieving candidate revision URL..."

SERVICE_JSON="$(gcloud run services describe "$SERVICE" \
    --project="$PROJECT" \
    --region="$REGION" \
    --format=json)"

CANDIDATE_INFO="$(printf '%s' "$SERVICE_JSON" | python3 -c '
import json, sys
service = json.load(sys.stdin)
for entry in service.get("status", {}).get("traffic", []):
    if entry.get("tag") == "release-candidate":
        print(entry.get("revisionName", ""))
        print(entry.get("url", ""))
        break
')"

REVISION="$(printf '%s\n' "$CANDIDATE_INFO" | sed -n '1p')"
CANDIDATE_URL="$(printf '%s\n' "$CANDIDATE_INFO" | sed -n '2p')"

if [[ -z "$REVISION" || -z "$CANDIDATE_URL" ]]; then
    echo "ERROR: Could not find the candidate revision."
    exit 1
fi

echo "Candidate revision: $REVISION"
echo "Candidate URL: $CANDIDATE_URL"

echo ""
echo "6. Checking candidate health..."

curl --fail --silent --show-error \
    "$CANDIDATE_URL/api/health"

echo ""

echo ""
echo "7. Checking database connectivity..."

curl --fail --silent --show-error \
    "$CANDIDATE_URL/api/postings" \
    -o "$WORK/postings.json"

python3 - "$WORK/postings.json" <<'PY'
import json
import sys

with open(sys.argv[1]) as f:
    postings = json.load(f)

assert isinstance(postings, list), "Postings endpoint did not return a list"
print(f"Verified database access. Retrieved {len(postings)} postings.")
PY

echo ""
echo "8. Checking expected API routes..."

curl --fail --silent --show-error \
    "$CANDIDATE_URL/openapi.json" \
    -o "$WORK/openapi.json"

python3 - "$WORK/openapi.json" <<'PY'
import json
import sys

with open(sys.argv[1]) as f:
    paths = json.load(f)["paths"]

required = [
    "/faculty/{user_id}",
    "/student-profile",
    "/postings/{posting_id}/applications",
]

missing = [path for path in required if path not in paths]

if missing:
    raise SystemExit(f"Missing expected API routes: {missing}")

print("Verified expected API routes:")
for path in required:
    print(f"  {path}")
PY

echo ""
echo "9. Checking session signing configuration..."

SESSION_STATUS="$(curl --silent --show-error \
    --output "$WORK/session-response.json" \
    --write-out '%{http_code}' \
    "$CANDIDATE_URL/api/student-profile")"

if [[ "$SESSION_STATUS" != "401" ]]; then
    echo "ERROR: Expected HTTP 401 from unauthenticated profile request."
    echo "Received HTTP $SESSION_STATUS."
    cat "$WORK/session-response.json"
    exit 1
fi

echo "Session signing is configured. Unauthenticated requests are rejected."

echo ""
echo "10. Promoting verified revision to production..."

gcloud run services update-traffic "$SERVICE" \
    --project="$PROJECT" \
    --region="$REGION" \
    --to-revisions="$REVISION=100" \
    --quiet

echo ""
echo "11. Verifying production traffic..."

gcloud run services describe "$SERVICE" \
    --project="$PROJECT" \
    --region="$REGION" \
    --format="yaml(status.traffic)"

echo ""
echo "========================================"
echo "Backend deployment successful!"
echo "========================================"
echo "Revision: $REVISION"
echo "Candidate URL: $CANDIDATE_URL"
echo "Production URL: $(gcloud run services describe "$SERVICE" --project="$PROJECT" --region="$REGION" --format='value(status.url)')"

echo ""
echo "12. Deploying public browse API..."

bash deploy/browse-cloud-run.sh

echo ""
echo "13. Deploying frontend to Firebase Hosting..."

firebase deploy --only hosting --project "$PROJECT" --non-interactive

echo ""
echo "========================================"
echo "Full application deployment successful!"
echo "========================================"
echo "Backend: $SERVICE"
echo "Public browse API: research-board-browse"
echo "Frontend: Firebase Hosting"
