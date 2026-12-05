#!/bin/bash

set -e

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

VENV="$ROOT_DIR/.venv"
PROXY_PID=""

cleanup() {
    echo ""
    echo "Shutting down..."

    if [ -n "$PROXY_PID" ]; then
        kill "$PROXY_PID" 2>/dev/null || true
        wait "$PROXY_PID" 2>/dev/null || true
    fi

    echo "Servers stopped."
}

trap cleanup EXIT INT TERM

echo "Starting deployment..."

# -------------------------------------------------------------------
# Required tools
# -------------------------------------------------------------------

echo "Checking required tools..."

if ! command -v python3 >/dev/null 2>&1; then
    echo "ERROR: python3 is not installed."
    exit 1
fi

if ! command -v node >/dev/null 2>&1; then
    echo "ERROR: Node.js is not installed."
    exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
    echo "ERROR: npm is not installed."
    exit 1
fi

# -------------------------------------------------------------------
# Python environment
# -------------------------------------------------------------------

echo "Checking Python environment..."

if [ ! -d "$VENV" ]; then
    echo "Creating virtual environment..."
    python3 -m venv "$VENV"
fi

source "$VENV/bin/activate"

echo "Installing/checking Python dependencies..."
if ! "$VENV/bin/python" -m pip install -q -r backend/requirements.txt; then
    echo "ERROR: Could not install backend Python dependencies."
    exit 1
fi

# -------------------------------------------------------------------
# Frontend build
# -------------------------------------------------------------------

echo "Installing frontend dependencies and building React app..."

if [ ! -f frontend/package-lock.json ]; then
    echo "ERROR: frontend/package-lock.json is required for npm ci."
    exit 1
fi

if ! (cd frontend && npm ci && npm run build); then
    echo "ERROR: Frontend dependency installation or build failed."
    exit 1
fi

# -------------------------------------------------------------------
# Cloud SQL Auth Proxy
# -------------------------------------------------------------------

echo "Checking Cloud SQL Auth Proxy..."

if ! command -v cloud-sql-proxy >/dev/null 2>&1; then
    echo "ERROR: cloud-sql-proxy is not installed."
    echo "Install it before running this script."
    exit 1
fi

if ! command -v timeout >/dev/null 2>&1; then
    echo "ERROR: timeout command is required."
    exit 1
fi

echo "Starting Cloud SQL Auth Proxy..."

cloud-sql-proxy cs4750-final:us-east4:cs4750-instance \
    --port 9470 \
    --enable-builtin-metrics=false \
    > deploy/proxy.log 2>&1 &

PROXY_PID=$!

# -------------------------------------------------------------------
# Wait for database proxy
# -------------------------------------------------------------------

echo "Waiting for database proxy..."

for i in $(seq 1 30); do
    if ! kill -0 "$PROXY_PID" 2>/dev/null; then
        echo "ERROR: Cloud SQL Auth Proxy failed."
        cat deploy/proxy.log
        exit 1
    fi

    if timeout 1 bash -c 'echo > /dev/tcp/127.0.0.1/9470' 2>/dev/null; then
        echo "Database proxy is ready."
        break
    fi

    if [ "$i" -eq 30 ]; then
        echo "ERROR: Database proxy did not start in time."
        cat deploy/proxy.log
        exit 1
    fi

    sleep 1
done

# -------------------------------------------------------------------
# Start FastAPI
# -------------------------------------------------------------------

echo "Starting FastAPI backend..."

echo ""
echo "========================================"
echo "Backend is running!"
echo "App and API: http://localhost:8000"
echo "Proxy: 127.0.0.1:9470"
echo "========================================"
echo ""

"$VENV/bin/uvicorn" backend.main:app \
    --host 0.0.0.0 \
    --port 8000
