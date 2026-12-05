Cloud deployment: unified React/FastAPI + Firebase Hosting + Cloud SQL
===================================================================
Run commands from the repository root in an authenticated Cloud Shell.

The root Dockerfile combines the api branch's React build and FastAPI
server. A single Cloud Run service can serve the frontend and API. Firebase
Hosting is retained as an additional frontend entry point; its original
static output and SPA fallback remain, with an /api rewrite before them.
Nothing in this setup removes or automatically redeploys the existing site.
This configuration has not been deployed to a live cloud project yet.

Destinations
------------
The proposed Cloud Run destination in firebase.json is research-api in
us-east4, matching the region of the SQL instance in deploy/start.sh.
Confirm existing services/sites before deployment; update firebase.json if
the team already uses a different service. cloud-run.sh reads that same
service/region so its deployment target and Hosting rewrite stay aligned.
Use --project explicitly with Firebase; no project alias is guessed here.

1. Review and verify the current source
--------------------------------------
Synchronize with live main, integrate the deployment changes, then run:
  npm ci --prefix frontend
  npm test --prefix frontend
  npm run build --prefix frontend
  python3 -m venv .venv
  .venv/bin/python -m pip install -r backend/requirements-dev.txt
  PYTHONDONTWRITEBYTECODE=1 .venv/bin/python -m unittest discover -s tests -p 'test_*deploy*.py' -v
  docker build -t cs4750-unified:check .
  docker run --rm --name cs4750-unified-check -p 127.0.0.1:8087:8080 cs4750-unified:check

These tests mock the database and cloud CLI. tests/test_api.py is a separate
live integration script that writes records: run it only against a database
explicitly approved for that test.

2. Confirm the Google Cloud resources
-------------------------------------
  gcloud auth list
  gcloud projects list
  gcloud run services list --project=PROJECT_ID
  gcloud sql instances list --project=PROJECT_ID
  firebase projects:list
  firebase hosting:sites:list --project=PROJECT_ID

If firebase is unavailable, install the Firebase CLI using its official
instructions. Use the existing team project and database. Project owners
must enable the required Cloud Run, Cloud Build, Artifact Registry, Cloud
SQL Admin and Secret Manager APIs, and grant the deployer the necessary
build/deploy permissions. Source deployment uses Cloud Build; do not guess
which build identity your project uses.

3. Prepare the backend runtime identity and database secrets
-----------------------------------------------------------
Use a dedicated service account with Cloud SQL Client access and Secret
Manager Secret Accessor access to only the database credential secrets.
Create/reuse secrets for DB_USER and DB_PASSWORD in Secret Manager. Enter
secret values in the cloud console or via stdin, never in Git or this file.
Confirm DB_NAME with the database owner.

Set these non-secret references in Cloud Shell (replace placeholders):
  export PROJECT_ID=your-team-project
  export CLOUD_SQL_INSTANCE=project:region:instance
  export DB_NAME=your-existing-database
  export DB_USER_SECRET=your-db-user-secret-name
  export DB_PASSWORD_SECRET=your-db-password-secret-name
  export RUNTIME_SERVICE_ACCOUNT=your-api-account@your-team-project.iam.gserviceaccount.com

The attached Cloud SQL socket expects a supported Cloud SQL connection
configuration. For a private-IP-only instance, configure network access
(e.g. Direct VPC egress) before using this path. Confirm its IP/CA settings
with the cloud owner rather than changing the database network blindly.

4. Deploy and check the private backend
---------------------------------------
  bash deploy/cloud-run.sh
  gcloud run services proxy research-api --region=us-east4 --project="$PROJECT_ID" --port=8080

In another Cloud Shell terminal, check:
  curl --fail http://127.0.0.1:8080/api/health
  curl --fail http://127.0.0.1:8080/api/postings
  curl --fail http://127.0.0.1:8080/api/labs

Health proves the app starts; postings/labs also check the database path.
The script sets CLOUD_SQL_CONNECTION_NAME to the attached instance, using
the api branch's database connection setting. No standalone TCP proxy is
required inside the Cloud Run container.
Do not paste result records or credentials into public logs/chat.

The Docker entrypoint listens on 0.0.0.0:$PORT. Docker/GCloud ignore files
exclude .env and local dependencies. Existing root API routes and local
TCP database connections remain supported. Production also serves /api
aliases because Firebase forwards that prefix unchanged.

5. Public rollout gate
-----------------------
The current backend accepts user IDs without verifying a signed-in session.
Before public rollout, integrate the team's chosen identity mechanism,
verify tokens server-side, derive the acting user from that identity, and
enforce student/faculty/ownership permissions. Firebase Hosting by itself
does not implement Firebase Authentication or protect these API routes.

cloud-run.sh deliberately deploys a PRIVATE service. Firebase cannot call
this service anonymously yet. Agree and test application authorization
before granting public invocation or deploying Hosting against it. Do not
work around this by exposing the current write/profile routes publicly.

6. Deploy the frontend after the API is ready for public use
-----------------------------------------------------------
Build with the same-origin API path, ignoring any local URL override:
  npm run build --prefix frontend
  firebase hosting:channel:deploy integration --project="$PROJECT_ID"

Verify the preview, then publish:
  firebase deploy --only hosting --project="$PROJECT_ID"

firebase.json publishes frontend/dist only. Its /api/** Cloud Run rewrite
comes before the SPA fallback. API handlers must retain the /api prefix;
the Vite proxy's prefix stripping runs only in local development.

Preview channels use the configured backend and database too. Use approved
test accounts/data. Validate browser requests, database-backed postings/labs,
refresh/hash navigation, authentication, authorization, and application
workflows before declaring deployment complete. Health alone is insufficient.

Official references
--------------------
https://firebase.google.com/docs/hosting/cloud-run
https://cloud.google.com/run/docs/quickstarts/build-and-deploy/deploy-python-fastapi-service
https://cloud.google.com/sql/docs/mysql/connect-run
