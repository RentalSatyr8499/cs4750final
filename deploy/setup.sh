
#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

PROJECT="cs4750-final"
REGION="us-east4"
SERVICE="research-board-api"

SESSION_SECRET="research-board-session-signing-key"
DB_USER_SECRET="research-app-db-user"
DB_PASSWORD_SECRET="research-app-db-password"

echo "========================================"
echo "Setting up Research Board"
echo "========================================"

for command in python3 gcloud; do
    if ! command -v "$command" >/dev/null 2>&1; then
        echo "ERROR: $command is not installed."
        exit 1
    fi
done

echo ""
echo "1. Setting up Python environment..."

if [ ! -d .venv ]; then
    python3 -m venv .venv
fi

.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r backend/requirements.txt
.venv/bin/python -m pip install python-dotenv

echo ""
echo "2. Configuring Google Cloud..."

gcloud config set project "$PROJECT" --quiet

echo ""
echo "3. Checking database secrets..."

for secret in "$DB_USER_SECRET" "$DB_PASSWORD_SECRET"; do
    if ! gcloud secrets describe "$secret" --project="$PROJECT" >/dev/null 2>&1; then
        echo "ERROR: Required secret $secret does not exist."
        exit 1
    fi
done

echo ""
echo "4. Checking session signing key..."

if ! gcloud secrets describe "$SESSION_SECRET" --project="$PROJECT" >/dev/null 2>&1; then
    echo "Creating session signing key..."

    SECRET_FILE="$(mktemp)"
    trap 'rm -f "$SECRET_FILE"' EXIT
    chmod 600 "$SECRET_FILE"

    python3 -c 'import secrets; print(secrets.token_urlsafe(48))' > "$SECRET_FILE"

    gcloud secrets create "$SESSION_SECRET" \
        --project="$PROJECT" \
        --replication-policy=automatic \
        --data-file="$SECRET_FILE"

    rm -f "$SECRET_FILE"
    trap - EXIT
else
    echo "Session signing key already exists. Keeping existing key."
fi

echo ""
echo "5. Configuring Cloud Run service account..."

PROJECT_NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"

RUNTIME_SA="$(gcloud run services describe "$SERVICE" \
    --project="$PROJECT" \
    --region="$REGION" \
    --format='value(spec.template.spec.serviceAccountName)' 2>/dev/null || true)"

if [[ -z "$RUNTIME_SA" ]]; then
    RUNTIME_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
fi

echo "Cloud Run service account: $RUNTIME_SA"

echo ""
echo "6. Granting Secret Manager access..."

for secret in "$SESSION_SECRET" "$DB_USER_SECRET" "$DB_PASSWORD_SECRET"; do
    gcloud secrets add-iam-policy-binding "$secret" \
        --project="$PROJECT" \
        --member="serviceAccount:$RUNTIME_SA" \
        --role="roles/secretmanager.secretAccessor" \
        --quiet
done

echo ""
echo "========================================"
echo "Setup complete!"
echo "========================================"
echo "Python environment: $ROOT_DIR/.venv"
echo "Session secret: configured"
echo "Database secrets: configured"
echo "Cloud Run service account: $RUNTIME_SA"
echo ""
echo "Run deployment with:"
echo "bash deploy/deploy-all.sh"
