# Frontend: React + Vite

From the `frontend` directory:

```bash
npm ci
npm test
npm run dev
```

Start the FastAPI backend separately using the deployment instructions. The
Vite development server forwards `/api` requests to `http://127.0.0.1:8000`
by default, preserving the `/api` prefix. If the backend is running at another address, set
`BACKEND_PROXY_TARGET` in the shell before starting Vite. Open the URL that
Vite prints.

## Deployment

The multi-stage root `Dockerfile` builds React and packages `frontend/dist/`
with FastAPI. FastAPI serves the HTML, assets, and `/api` from the same
origin. Vite is needed for development/building, not as a production server.

Firebase Hosting remains supported by `firebase.json`. It publishes
`frontend/dist/` and can forward `/api/**` to the configured Cloud Run
service, before the existing HTML fallback. No live Hosting deployment is
performed by building the container. See `deploy/cloud-readme.txt` for
private testing and the public rollout prerequisites.

For the current same-origin API client, `frontend/api.js` uses `/api`.
Both the Vite development proxy and a production reverse proxy must retain
that prefix. For local unified testing, run `npm run build` here and then
start FastAPI from the repository root. `bash deploy/start.sh` additionally
starts the team's local Cloud SQL Auth Proxy.

## API usage

- **Browse Postings** uses `GET /api/postings`.
- **Research Labs** uses `GET /api/labs` and `GET /api/labs/{lab_id}`.

Search, filters and sorting operate on the returned posting data. The frontend
uses hash navigation for static hosting.

Account and application screens need a signed-in identity from the backend.