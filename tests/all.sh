#!/usr/bin/env bash
set -uo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

LOG_DIR="$(mktemp -d "${TMPDIR:-/tmp}/cs4750-tests.XXXXXX")"
PYTHON_BIN="${PYTHON:-}"

if [[ -z "$PYTHON_BIN" ]]; then
    if [[ -x "$ROOT_DIR/.venv/bin/python" ]]; then
        PYTHON_BIN="$ROOT_DIR/.venv/bin/python"
    else
        PYTHON_BIN=python3
    fi
fi

failed=0

run_check() {
    local name="$1"
    local log="$2"
    shift 2

    printf '\n== %s ==\n' "$name"

    "$@" >"$log" 2>&1
    local result=$?

    if [[ $result -eq 0 ]]; then
        printf 'PASS\n'
        if [[ "$name" == "Frontend" ]]; then
            grep -E 'Test Files|Tests ' "$log" | tail -n 2 | sed 's/^/  /'
        elif [[ "$name" == "Python unit tests" ]]; then
            grep -E '^Ran [0-9]+ tests?' "$log" | tail -n 1 | sed 's/^/  /'
        else
            printf '\n'
        fi
    else
        failed=1
        printf 'FAIL (exit %s)\n' "$result"
        grep -E '(^ FAIL|^ERROR:|^FAIL:|AssertionError|Error:|TypeError:|SyntaxError:|Test Files|Tests |Ran [0-9]+ tests?)' "$log" | tail -n 30 | sed 's/^/  /' || true
        printf '  Last output lines:\n'
        tail -n 25 "$log" | sed 's/^/    /'
        printf '  Full log: %s\n' "$log"
    fi
}

run_check "Frontend" "$LOG_DIR/frontend.log" \
    npm --prefix frontend test -- --reporter=dot

run_check "Python unit tests" "$LOG_DIR/python.log" \
    "$PYTHON_BIN" -m unittest discover -s tests -p 'test_*.py' -v

if [[ "${RUN_API_INTEGRATION:-0}" == "1" ]]; then
    run_check "Python API integration tests" "$LOG_DIR/api-integration.log" \
        "$PYTHON_BIN" tests/test_api.py
else
    printf '\n== Python API integration tests ==\n'
    printf 'SKIP (set RUN_API_INTEGRATION=1 to run tests/test_api.py)\n'
    printf '  Requires a running backend at http://127.0.0.1:8000 and a test database.\n'
    printf '  This suite creates a test user and submits an application.\n'
fi

printf '\n== Summary ==\n'
if [[ $failed -eq 0 ]]; then
    printf 'All executed test suites passed.\n'
else
    printf 'One or more test suites failed. Search the logs above for the failing test and traceback.\n'
fi
printf 'Full logs: %s\n' "$LOG_DIR"

exit "$failed"
