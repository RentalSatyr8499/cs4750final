Frontend: React + Vite
======================

From the frontend directory:

  npm ci
  npm test
  npm run dev

Start the FastAPI backend separately using the deployment instructions. The
Vite development server forwards ./api requests to http://127.0.0.1:8000
by default. Set BACKEND_PROXY_TARGET in the shell before starting Vite if the
backend is running at another address. Open the URL that Vite prints.

Deployment
----------

  npm run build

Serve dist/ from your web host. Configure that host to forward ./api requests
to FastAPI, stripping the api prefix. For an API on a separate origin, set
VITE_API_BASE_URL before building and configure CORS on the API server for the
frontend origin. The frontend build contains only public configuration.

Browse Postings uses GET /postings. Research Labs uses GET /labs and
GET /labs/{lab_id}. Search, filters and sorting operate on the returned
posting data. The frontend uses hash navigation for static hosting.

Account and application screens need a signed-in identity from the backend.
