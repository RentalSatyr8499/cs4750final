
#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PIDFILE="$ROOT/deploy/server.pid"

if [ ! -f "$PIDFILE" ]; then
    echo "No server PID file found."
    exit 0
fi

PID=$(cat "$PIDFILE")

if ! kill -0 "$PID" 2>/dev/null; then
    echo "Server is not running. Cleaning up stale PID file."
    rm -f "$PIDFILE"
    exit 0
fi

echo "Stopping server (PID $PID)..."

kill -TERM "$PID"

for i in $(seq 1 10); do
    if ! kill -0 "$PID" 2>/dev/null; then
        rm -f "$PIDFILE"
        echo "Server stopped."
        exit 0
    fi
    sleep 1
done

echo "Server did not stop gracefully. Sending SIGKILL."
kill -KILL "$PID" 2>/dev/null || true
rm -f "$PIDFILE"
echo "Server stopped."
