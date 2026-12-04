
#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY="$ROOT/deploy"
BACKEND="$ROOT/backend"

ENV="$HOME/.conda/envs/api"
PIDFILE="$DEPLOY/server.pid"
LOGFILE="$DEPLOY/server.log"

HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-8000}"
APP_MODULE="${APP_MODULE:-main:app}"

if [ ! -x "$ENV/bin/python" ]; then
    echo "Error: API environment not found. Run deploy/setup.sh first."
    exit 1
fi

if [ -f "$PIDFILE" ]; then
    PID=$(cat "$PIDFILE")

    if kill -0 "$PID" 2>/dev/null; then
        echo "Server already running (PID $PID)."
        exit 0
    fi

    rm -f "$PIDFILE"
fi

cd "$BACKEND"

echo "Starting backend server..."

nohup "$ENV/bin/python" -m uvicorn "$APP_MODULE" \
    --host "$HOST" \
    --port "$PORT" \
    >> "$LOGFILE" 2>&1 &

PID=$!
echo "$PID" > "$PIDFILE"

sleep 2

if kill -0 "$PID" 2>/dev/null; then
    echo "Server started successfully."
    echo "PID: $PID"
    echo "Address: $HOST:$PORT"
    echo "Logs: $LOGFILE"
else
    echo "Server failed to start. Check $LOGFILE."
    rm -f "$PIDFILE"
    exit 1
fi
