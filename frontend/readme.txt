Frontend: React + Vite
======================
Requires Node 22.12+ (22.x), or Node 24+ and npm.

From the frontend directory:
  npm install
  npm test
  npm run dev

Open the URL printed by Vite (normally http://localhost:5173/).
The old postings.html and Python source-file server are replaced by Vite.

API configuration
-----------------
Copy .env.example to .env.local to use the existing localhost:5000 API
assumption during development. The backend is not implemented here.
Without an override, API requests use ./api relative to the page URL.

Before a portal build, set VITE_API_BASE_URL to the actual deployed backend
base URL, then run npm run build. Environment changes require rebuilding.
Use a same-origin API when possible. A different origin requires backend
CORS configuration. No credentials or secrets belong in VITE_ variables.

The current GET /postings contract is a JSON array with a nonempty title
string per posting; description is optional. Confirm this with the backend
team. The existing helper's REST routes are assumptions, not evidence that
the portal PHP backend implements them. PHP endpoints may require changes
in api.js once agreed. Do not deploy pointing to localhost.

Tests
-----
npm test runs Vitest + React Testing Library in jsdom.
npm run test:watch keeps tests running during development.
Write a failing behavior test, implement the behavior, then rerun tests.
Tests cover loading, populated, empty, malformed and error responses,
retry, safe text rendering, and deployment-relative API requests.

Build and portal deployment
---------------------------
  npm test
  npm run build
  npm run preview

Vite generates dist/index.html and dist/assets/. Relative asset paths allow
hosting in a public_html subfolder without assuming a computing ID.
Upload the CONTENTS of dist/ to an app folder inside existing public_html,
for example public_html/cs4750/. Open:
  https://www.cs.virginia.edu/~YOUR_ID/cs4750/

Build locally; Node is not required to serve the generated static files.
Cloning React source alone into public_html does not build the application.
Keep the source checkout outside public_html; publish only dist contents.
No routes beyond the landing page are implemented. Future client routes
must account for static hosting (e.g. hash routing without server rewrites).
A frontend shell can load without a backend, but postings cannot.

Course hosting instructions:
https://www.cs.virginia.edu/~up3f/cs4750/supplement/php-deployment-CS.html
