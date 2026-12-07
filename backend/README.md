# Backend

The public API accepts student applications when `SESSION_SIGNING_KEY` is
configured. After signing in again, a student can submit a PDF of up to 2 MB
from the posting preview. The server uses the signed session to choose the
student and saves new submissions with status `submitted`.

For Cloud Run, set `SESSION_SIGNING_KEY_SECRET` to a Secret Manager secret
containing a randomly generated key, and set `DB_USER_SECRET` and
`DB_PASSWORD_SECRET` to credentials for the application API. Its database
account needs the existing login, signup and browse privileges plus `INSERT`
on `Application(user_id, post_id, resume, status)` and `SELECT` on
`Application(user_id, post_id, application_timestamp, status, resume)`, plus the applicant fields in `Users(user_id, user_name, user_email)` and `Student(user_id, major, year, bio)`, plus `UPDATE` on `Application(status)` so faculty can record decisions and `UPDATE` on `Post(post_status)` so they can close and reopen postings. The faculty review endpoints use the signed session to restrict postings and resumes to their owner. Use a separate
account from the public browse service. Verify the closed-posting and duplicate
application triggers before enabling submissions.

FastAPI service for users, student profiles, research labs, postings, and
applications. The ASGI entry point is `backend.main:app`. Database settings
are loaded from environment variables (or `.env`): `DB_HOST`, `DB_PORT`,
`DB_NAME`, `DB_USER`, and `DB_PASSWORD`.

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

- `hash_password(password)` — creates a salted PBKDF2-SHA256 password hash, stored as `pbkdf2_sha256$<salt>$<hash>`.
- `verify_password(password, stored)` — checks a password against a stored hash in constant time; non-hashed (plaintext) values never match.
- `login(data)` — `POST /login`; takes `email` and `password`, returns the public user, or 401 for an unknown email or wrong password.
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
- `get_my_applications()` — `GET /my-applications`; lists the signed-in student's applications with posting, lab, and status.
- `withdraw_application(posting_id)` — `POST /my-applications/{posting_id}/withdraw`; lets the signed-in student withdraw their own application while it is `submitted`, `under_review`, or `interview`.
- `update_application_status(posting_id, student_id, data)` — `PATCH /my-postings/{posting_id}/applications/{student_id}`; lets the posting's faculty owner set the status to `submitted`, `under_review`, `interview`, `accepted`, or `rejected`; withdrawn applications can't be changed.
- `update_posting_status(posting_id, data)` — `PATCH /my-postings/{posting_id}`; lets the posting's faculty owner close it (`inactive`) or reopen it (`active`) if the deadline hasn't passed.
