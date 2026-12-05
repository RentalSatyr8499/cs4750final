# Frontend: React + Vite

From the `frontend` directory:

```bash
npm ci
npm test
npm run dev
```

Start the FastAPI backend separately using the deployment instructions. The
Vite development server forwards `/api` requests to `http://127.0.0.1:8000`
by default. If the backend is running at another address, set
`BACKEND_PROXY_TARGET` in the shell before starting Vite. Open the URL that
Vite prints.

## Deployment

```bash
VITE_API_BASE_URL="https://YOUR_CLOUD_RUN_URL" npm run build
```

Deploy the full backend, including the login endpoint, from the project root:

```bash
bash deploy/login-cloud-run.sh
```

Set `VITE_API_BASE_URL` to the URL printed by the script when building the
frontend. The script configures the backend to accept browser requests from the
Firebase Hosting origins listed in `backend/main.py`. Deploy `dist/` to Firebase
Hosting after building.

## API usage

- **Browse Postings** uses `GET /postings`.
- **Research Labs** uses `GET /labs` and `GET /labs/{lab_id}`.

Search, filters and sorting operate on the returned posting data. The frontend
uses hash navigation for static hosting.

Account and application screens need a signed-in identity from the backend.