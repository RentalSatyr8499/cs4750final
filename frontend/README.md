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

## Firebase deployment

Run these commands from the repository root in Cloud Shell. Firebase Hosting
forwards `/api/*` to `research-board-api` in `us-east4`. The Cloud Run database
user needs read access for browsing and login, plus `INSERT` on `Users` and
`Student` for signup.

Build and deploy Hosting from the repository root:

```bash
bash deploy/backend-cloud-run.sh
npm --prefix frontend ci
VITE_API_BASE_URL= npm --prefix frontend run build
firebase deploy --only hosting --project cs4750-final
```

Check that `https://cs4750-final.web.app/api/health` returns `{"status":"ok"}`.
Then open `https://cs4750-final.web.app/#login` and use **Create an account**
to test signup and login. Accounts seeded with plaintext passwords need a
password reset before they can sign in.

For another web host, serve `dist/` and either set `VITE_API_BASE_URL` or
forward `/api` requests to FastAPI with the `/api` prefix stripped.

## API usage

- **Browse Postings** uses `GET /postings`.
- **Research Labs** uses `GET /labs` and `GET /labs/{lab_id}`.

Search, filters and sorting operate on the returned posting data. The frontend
uses hash navigation for static hosting.

Account and application screens need a signed-in identity from the backend.
