# Backend

FastAPI service for users, student profiles, research labs, postings, and
applications. The ASGI entry point is `backend.main:app`. Database settings
are loaded from environment variables (or `.env`): `DB_HOST`, `DB_PORT`,
`DB_NAME`, `DB_USER`, and `DB_PASSWORD`. On Cloud Run, set
`CLOUD_SQL_CONNECTION_NAME` to the attached `project:region:instance`; the
connector then uses `/cloudsql/<connection-name>`. Leave it unset for the
existing local TCP proxy.

## Files and methods

### `main.py`

Creates the FastAPI app and registers the domain routers at both their original
paths and `/api`-prefixed paths for same-origin frontend requests.

- `home()` — `GET /`; serves the built React frontend, or returns a setup error
  when `frontend/dist/index.html` is missing.
- `health()` — `GET /health`; health-check status.
- `/` serves the built `index.html`; the frontend uses hash navigation.
  Existing static files are served directly. Unknown files and API paths
  return 404; API errors never fall back to HTML.

Build the frontend with `npm ci` and `npm run build` from `frontend/`. The
deployment script performs this build before starting FastAPI, which serves
both the frontend and API from port 8000.

### `database.py`

Loads database configuration and provides shared MySQL access.

- `connect_db()` — opens a configured database connection.
- `fetch_all(query, params)` — executes a query and returns all rows as dictionaries.
- `fetch_one(query, params)` — returns the first matching row, or `None`.
- `execute(query, params)` — executes and commits a write; returns its last row ID.

### `users.py`

Handles user accounts and student profiles.

- `hash_password(password)` — creates a salted PBKDF2-SHA256 password hash.
- `public_user(user)` — removes the password field and adds the public `id` alias.
- `get_student_profile(user_id)` — retrieves a profile and its skills.
- `get_user(user_id)` — `GET /users/{user_id}`; retrieves a public user.
- `create_user(data)` — `POST /users`; validates and creates a user and, for students, a profile.
- `read_student_profile(user_id)` — `GET /students/{user_id}`; retrieves a student profile.
- `update_student_profile(user_id, data)` — `PUT /students/{user_id}`; updates profile fields and skills.

### `research.py`

Queries research labs and postings, including optional filters.

- `get_labs(filters)` — retrieves labs filtered by department, topic, or PI.
- `get_postings(filters)` — retrieves postings filtered by term, compensation, department, or topic.
- `list_labs(...)` — `GET /labs`; lists and filters labs.
- `read_lab(lab_id)` — `GET /labs/{lab_id}`; retrieves one lab.
- `list_postings(...)` — `GET /postings`; lists and filters postings.
- `read_posting(posting_id)` — `GET /postings/{posting_id}`; retrieves one posting.

### `applications.py`

Handles posting applications.

- `apply_to_posting(posting_id, data)` — `POST /postings/{posting_id}/applications`; validates and creates an application.
- `get_applications(user_id)` — `GET /users/{user_id}/applications`; lists a user's applications.