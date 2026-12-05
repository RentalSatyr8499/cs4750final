Frontend: React + Vite
======================

From the frontend directory:

  npm ci
  npm test
  npm run dev

Run FastAPI separately from the project root, with backend dependencies
installed and database environment configured:

  .venv/bin/uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000

The Vite development server forwards /api requests to http://127.0.0.1:8000 by
default, preserving the /api prefix. Set BACKEND_PROXY_TARGET in the shell
before starting Vite if the backend is running at another address. Open the URL
that Vite prints.

Deployment
----------

Run from the project root (or pass the script path from another directory):

  bash deploy/start.sh

The script installs frontend dependencies from package-lock.json, builds the
React app, starts the Cloud SQL Auth Proxy, and runs FastAPI on 0.0.0.0:8000.
FastAPI serves both the frontend and /api endpoints from the same origin. The
script requires Python, Node.js, npm, the Cloud SQL Auth Proxy, and timeout.

Browse Postings uses GET /api/postings. Research Labs uses GET /api/labs and
GET /api/labs/{lab_id}. Search, filters and sorting operate on the returned
posting data. The frontend uses hash navigation.

Account and application screens need a signed-in identity from the backend.
