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
npm run build
```

Serve `dist/` from your web host. Configure that host to forward `/api`
requests to FastAPI, stripping the `/api` prefix.

For an API on a separate origin, set `VITE_API_BASE_URL` before building and
configure CORS on the API server for the frontend origin. The frontend build
contains only public configuration.

For Firebase Hosting, export `VITE_API_BASE_URL` with the HTTPS URL of the API
that serves `POST /login`. Hosting's predeploy hook checks the login route and
its CORS response before rebuilding `frontend/dist`. The default origin is
`https://cs4750-final-45123.web.app`. Set `HOSTING_ORIGIN` when targeting a
different origin and allow that origin in the backend CORS configuration.
The check sends an empty request, so a successful check confirms routing and
CORS only. Verify real sign-in on a test environment before releasing.

## API usage

- **Browse Postings** uses `GET /postings`.
- **Research Labs** uses `GET /labs` and `GET /labs/{lab_id}`.

Search, filters and sorting operate on the returned posting data. The frontend
uses hash navigation for static hosting.

Account and application screens need a signed-in identity from the backend.
