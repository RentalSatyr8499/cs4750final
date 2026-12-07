# UVA Research Board

**UVA Research Board** is a full-stack platform that makes undergraduate research opportunities easier to find and manage. It connects UVA students with faculty-led research labs, replacing the scattered process of cold emails and word-of-mouth recruiting with searchable postings and a structured application workflow.

![React](https://img.shields.io/badge/React-19-087ea4?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-646cff?logo=vite&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?logo=mysql&logoColor=white)
![Google Cloud](https://img.shields.io/badge/Google_Cloud-4285F4?logo=googlecloud&logoColor=white)

## What It Does

### Students
- Create an account and build a research profile
- Search postings by keyword, department, topic, term, compensation, or faculty member
- Review lab details, project expectations, deadlines, prerequisites, and weekly hours
- Submit applications and track their status
- Upload a resume PDF for faculty review

### Faculty
- Create and manage research postings
- View applicants and resume submissions
- Accept or reject applications
- Maintain a faculty profile and list of lab affiliations

### Public Browsing
- Browse active research postings without signing in
- Explore research labs and faculty profiles
- Search and filter opportunities with a responsive React interface

## Architecture

```text
┌─────────────────────────┐
│ React + Vite Frontend   │
│ Vite proxy / Firebase   │
└────────────┬────────────┘
             │ /api
             ▼
┌─────────────────────────┐       ┌──────────────────────┐
│ FastAPI Application API │──────▶│ Cloud SQL / MySQL    │
│ auth, profiles, apps    │       │ research_board       │
└─────────────────────────┘       └──────────────────────┘
             │
             │ /browse-api
             ▼
┌─────────────────────────┐
│ FastAPI Public Browse API│
│ postings, labs, faculty │
└─────────────────────────┘
```

The deployed frontend is served by **Firebase Hosting**. Authenticated operations run through the `research-board-api` Cloud Run service, while public browsing is isolated in the read-only `research-board-browse` service.

## Tech Stack

| Area | Technology |
|---|---|
| Frontend | React 19, Vite 7, React Testing Library, Vitest |
| Backend | Python, FastAPI, Uvicorn |
| Database | MySQL via Cloud SQL or a local Cloud SQL proxy |
| Authentication | PBKDF2-SHA256 passwords and signed bearer sessions |
| Hosting | Firebase Hosting and Google Cloud Run |
| Testing | Vitest, React Testing Library, Python `unittest` |

## Repository Layout

```text
.
├── frontend/          React application and browser-side API client
├── backend/           FastAPI services, models, and database helpers
├── deploy/            Local startup and Google Cloud/Firebase deployment scripts
├── tests/             Frontend-adjacent Python and API integration tests
├── firebase.json      Hosting routes and Cloud Run rewrites
└── README.md
```

## Prerequisites

- Python 3.12
- Node.js 22.12+ or 24+
- MySQL/Cloud SQL access
- Google Cloud CLI and Firebase CLI for cloud deployment
- Cloud SQL Auth Proxy for the provided local/startup workflow

## Local Development

### 1. Configure the database

Create a `.env` file in the repository root:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=9470
DB_NAME=research_board
DB_USER=your_database_user
DB_PASSWORD=your_database_password
SESSION_SIGNING_KEY=a_long_random_development_secret
```

`deploy/start.sh` starts a Cloud SQL Auth Proxy on port `9470`, but it expects the project-specific Cloud SQL instance and requires `cloud-sql-proxy` plus the Google Cloud credentials needed to access it.

For a direct local MySQL instance, set `DB_HOST`, `DB_PORT`, and `DB_USER` in `.env` instead.

### 2. Start the application API

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt

SESSION_SIGNING_KEY=a_long_random_development_secret \
uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

The API documentation will be available at `http://127.0.0.1:8000/docs`.

### 3. Start the public browse API

In a second terminal:

```bash
source .venv/bin/activate
uvicorn backend.browse:app --reload --host 127.0.0.1 --port 8001
```

### 4. Start the frontend

In a third terminal:

```bash
npm --prefix frontend ci
npm --prefix frontend run dev
```

Vite proxies `/api` to port `8000` and `/browse-api` to port `8001`. Open the URL printed by Vite.

To use a different backend address:

```bash
BACKEND_PROXY_TARGET=http://127.0.0.1:9000 \
BACKEND_BROWSE_PROXY_TARGET=http://127.0.0.1:9001 \
npm --prefix frontend run dev
```

## Testing

Run all standard frontend and Python unit tests:

```bash
bash tests/all.sh
```

Run individual suites:

```bash
npm --prefix frontend test
.venv/bin/python -m unittest discover -s tests -p 'test_*.py' -v
npm --prefix frontend run build
```

The live API integration suite requires a running backend and test database:

```bash
RUN_API_INTEGRATION=1 bash tests/all.sh
```

`tests/test_api.py` creates a test account and exercises live API behavior against `http://127.0.0.1:8000`.

## Cloud Deployment

Both Cloud Run APIs expose faculty profiles. Apply these additional read permissions once as a database administrator before deploying the faculty research fields.

```sql
GRANT SELECT (user_id, department_id) ON research_board.Works_for TO 'research_app'@'%', 'research_browse'@'%';
GRANT SELECT (user_id, publication_id) ON research_board.Authors TO 'research_app'@'%', 'research_browse'@'%';
GRANT SELECT (publication_id, publication_title, year_published, doi) ON research_board.Publication TO 'research_app'@'%', 'research_browse'@'%';
```

The repository includes scripts for provisioning and deploying the project to the `cs4750-final` Google Cloud project.

```bash
gcloud auth login
gcloud config set project cs4750-final
firebase login

bash deploy/setup.sh
bash deploy/deploy-all.sh
```

`deploy-all.sh`:

1. Builds the React frontend.
2. Deploys a candidate revision of the authenticated API to Cloud Run.
3. Checks health, database access, routes, and session configuration.
4. Promotes the verified revision to production.
5. Deploys the public browse API.
6. Deploys the frontend to Firebase Hosting.

The lower-level scripts are also available:

```bash
bash deploy/backend-cloud-run.sh
bash deploy/browse-cloud-run.sh
firebase deploy --only hosting --project cs4750-final
```

## API Overview

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/login` | Sign in and receive a bearer session |
| `POST` | `/users` | Create a student account |
| `GET` | `/labs` | List research labs |
| `GET` | `/labs/{lab_id}` | Get lab details |
| `GET` | `/faculty/{user_id}` | Get a faculty profile |
| `GET` | `/postings` | List active postings |
| `POST` | `/postings/{posting_id}/applications` | Submit an application |
| `GET` | `/student-profile` | Get the signed-in student's profile |
| `PUT` | `/student-profile` | Update the signed-in student's profile |
| `GET` | `/faculty-profile` | Get the signed-in faculty profile |
| `PUT` | `/faculty-profile` | Update the signed-in faculty profile |

Full interactive API documentation is generated by FastAPI at `/docs` in local and development environments.

## Security and Configuration Notes

- Database credentials should come from environment variables or Secret Manager, never from source control.
- Use a separate, least-privileged database account for the public browse service.
- `SESSION_SIGNING_KEY` must be persistent across deployments or existing sessions will become invalid.
- Seeded accounts containing plaintext passwords must have their passwords reset before signing in.
- The public browse and authenticated application services intentionally have separate deployment boundaries.

## Related Documentation

- [Backend notes](backend/README.md)
- [Frontend and Firebase notes](frontend/README.md)
