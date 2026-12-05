import argparse
import json
import os
from pathlib import Path
import urllib.error
import urllib.request


PROJECT_ROOT = Path(__file__).resolve().parents[1]
FRONTEND_INDEX = PROJECT_ROOT / "frontend" / "dist" / "index.html"


def get_response(base_url, path):
    request = urllib.request.Request(
        f"{base_url.rstrip('/')}{path}",
        headers={"Accept": "*/*"}
    )

    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            return response.status, response.headers.get("Content-Type", ""), response.read()
    except urllib.error.HTTPError as error:
        return error.code, error.headers.get("Content-Type", ""), error.read()


def describe_response(path, response):
    status, content_type, body = response
    print(f"\nGET {path}: HTTP {status}, Content-Type: {content_type or '(missing)'}")
    if body:
        preview = body[:180].decode("utf-8", errors="replace").replace("\n", " ")
        print(f"Body preview: {preview}")


def main():
    parser = argparse.ArgumentParser(
        description="Diagnose FastAPI frontend fallback and API response handling."
    )
    parser.add_argument(
        "--base-url",
        default=os.environ.get("UNIFIED_SERVER_BASE_URL", "http://127.0.0.1:8000"),
        help="Server base URL (default: UNIFIED_SERVER_BASE_URL or http://127.0.0.1:8000)"
    )
    args = parser.parse_args()

    print(f"Target server: {args.base_url}")
    print(f"Local frontend build exists: {FRONTEND_INDEX.is_file()}")
    print("(The local build check describes the server only when targeting this checkout.)")

    try:
        root_response = get_response(args.base_url, "/")
        invalid_response = get_response(args.base_url, "/invalid")
        api_response = get_response(args.base_url, "/api/nonexistent")
    except urllib.error.URLError as error:
        print(f"\nCould not reach the server: {error}")
        return 2

    describe_response("/", root_response)
    describe_response("/invalid", invalid_response)
    describe_response("/api/nonexistent", api_response)

    root_status, root_type, root_body = root_response
    if root_status == 200 and "text/html" in root_type.lower():
        print("\nBuild hypothesis: the server is serving a frontend build.")
    elif root_status == 503 and b"Frontend build not found" in root_body:
        print("\nBuild hypothesis: FastAPI reports that its frontend build is missing.")
    else:
        print("\nBuild hypothesis: root response does not match the expected HTML or missing-build response.")

    invalid_status, invalid_type, invalid_body = invalid_response
    if 200 <= invalid_status < 300 and "text/html" in invalid_type.lower():
        print("Fallback hypothesis: confirmed; /invalid returned successful HTML.")
    elif invalid_status == 404:
        print("Fallback hypothesis: /invalid returned 404 on this server.")
    else:
        print(f"Fallback hypothesis: inconclusive from HTTP {invalid_status}.")

    try:
        json.loads(invalid_body)
        invalid_is_json = True
    except (json.JSONDecodeError, UnicodeDecodeError):
        invalid_is_json = False

    if 200 <= invalid_status < 300 and not invalid_is_json:
        print("Parser hypothesis: reproduced; json.loads on this successful response would fail.")
    else:
        print("Parser hypothesis: not reproduced; /invalid was not a successful non-JSON response.")

    api_status, api_type, _ = api_response
    if api_status == 404 and "json" in api_type.lower():
        print("API guard: unknown /api route returned JSON 404 as expected.")
    else:
        print(f"API guard: unexpected response (HTTP {api_status}, {api_type or 'no content type'}).")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
