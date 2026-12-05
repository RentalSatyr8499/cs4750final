# Backend

FastAPI service for users, student profiles, research labs, postings, and
applications. The ASGI entry point is `backend.main:app`. Database settings
are loaded from environment variables (or `.env`): `DB_HOST`, `DB_PORT`,
`DB_NAME`, `DB_USER`, and `DB_PASSWORD`.

## Database service credentials

The backend rejects `DB_USER=root`. Use a restricted MySQL service user;
the Google runtime service account is a separate identity and does not
determine MySQL privileges.

The public `backend.browse:app` service only exposes research reads. Its
`research_browse` MySQL user has `SELECT` on `Lab`, `Hosts`, `Department`,
`Leads`, and `Post`, plus column-level `SELECT (user_id, user_name)` on
`Users` in `research_board`. It has no write, schema, or grant privileges.
Use a separately scoped database user for future authenticated write flows.

The browse deployment uses `research-browse@cs4750-final.iam.gserviceaccount.com`
with Cloud SQL Client and access to the two `research-browse-db-*` secrets.
Do not give it access to administrator/root secrets. The shared root account
is reserved for administration and was not changed during this migration.

Deploy the browse API with secret references, never a root `.env`:

```bash
RUNTIME_SERVICE_ACCOUNT=research-browse@cs4750-final.iam.gserviceaccount.com \
DB_USER_SECRET=research-browse-db-user \
DB_PASSWORD_SECRET=research-browse-db-password \
bash deploy/browse-cloud-run.sh
```

This updates only `research-board-browse`; Firebase Hosting configuration
and its separate-origin frontend API setting are preserved.

Run isolated checks (mocked cloud/database calls, no real database writes):

```bash
python -m pip install -r backend/requirements-dev.txt
python -m unittest discover -s tests -p 'test_browse*.py' -v
```

`tests/test_api.py` is a live integration suite that writes database records;
do not run it against the shared database as an offline check. Credentials
previously committed to Git still need coordinated rotation and removal.

## Files and methods

### `main.py`

Creates the FastAPI app and registers the domain routers.

- `home()` — `GET /`; backend status message.
- `health()` — `GET /health`; health-check status.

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
