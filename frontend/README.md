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

Run this command from the repository root in Cloud Shell:

```bash
bash deploy/firebase-hosting.sh
```

The script reads the URL of the existing `research-board-api` service in the
`cs4750-final` Google Cloud project. It builds the frontend with that API URL
and deploys the static files to the `cs4750-final-45123` Firebase project. Set
`VITE_API_BASE_URL` before running the script to use a different API URL.

Open `https://cs4750-final-45123.web.app/#login` and use **Create an account**
to test signup and login. The Cloud Run database account needs `SELECT` and
`INSERT` on `Users` plus `INSERT` on `Student` for those two operations.
Accounts seeded with plaintext passwords need a password reset before they
can sign in.

For another web host, serve `dist/` and either set `VITE_API_BASE_URL` or
forward `/api` requests to FastAPI with the `/api` prefix stripped.

## API usage

- **Browse Postings** uses `GET /postings`.
- **Research Labs** uses `GET /labs` and `GET /labs/{lab_id}`.

Search, filters and sorting operate on the returned posting data. The frontend
uses hash navigation for static hosting.

Account and application screens need a signed-in identity from the backend.
