import os
import uuid
import base64
import hashlib
import secrets

import mysql.connector
from mysql.connector import Error
from fastapi import FastAPI, HTTPException, Body
from dotenv import load_dotenv

load_dotenv()

app = FastAPI()

DB_HOST = os.getenv("DB_HOST", "127.0.0.1")
DB_PORT = int(os.getenv("DB_PORT", "9470"))
DB_NAME = os.getenv("DB_NAME", "research_board")
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")

app = FastAPI()

DB_HOST = os.getenv("DB_HOST", "127.0.0.1")
DB_PORT = int(os.getenv("DB_PORT", "9470"))
DB_NAME = os.getenv("DB_NAME", "research_board")
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")


def connect_db():
    if not DB_USER or not DB_PASSWORD:
        raise HTTPException(
            status_code=503,
            detail="Database credentials are not configured."
        )

    try:
        return mysql.connector.connect(
            host=DB_HOST,
            port=DB_PORT,
            database=DB_NAME,
            user=DB_USER,
            password=DB_PASSWORD,
            connection_timeout=5
        )
    except Error:
        raise HTTPException(
            status_code=503,
            detail="Could not connect to the database."
        )


def fetch_all(query, params=()):
    connection = connect_db()

    try:
        cursor = connection.cursor(dictionary=True)
        cursor.execute(query, params)
        return cursor.fetchall()
    except Error:
        raise HTTPException(status_code=500, detail="Database query failed.")
    finally:
        cursor.close()
        connection.close()


def fetch_one(query, params=()):
    results = fetch_all(query, params)
    return results[0] if results else None


def execute(query, params=()):
    connection = connect_db()

    try:
        cursor = connection.cursor()
        cursor.execute(query, params)
        connection.commit()

        return cursor.lastrowid

    except Error as error:
        connection.rollback()

        if error.errno == 1062:
            raise HTTPException(status_code=409, detail="Resource already exists.")

        raise HTTPException(status_code=500, detail="Database operation failed.")

    finally:
        cursor.close()
        connection.close()


def hash_password(password):
    salt = secrets.token_hex(16)
    hashed = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode(),
        bytes.fromhex(salt),
        600000
    )

    return f"pbkdf2_sha256${salt}${hashed.hex()}"


def public_user(user):
    if not user:
        return None

    user.pop("password", None)
    user["id"] = user["user_id"]
    return user


def get_student_profile(user_id):
    profile = fetch_one(
        """
        SELECT user_id, degree_level, year, major, gpa,
               weekly_availability, bio, resume_url
        FROM `Student`
        WHERE user_id = %s
        """,
        (user_id,)
    )

    if not profile:
        raise HTTPException(status_code=404, detail="Student profile not found.")

    skills = fetch_all(
        """
        SELECT skill_name
        FROM `Student_Skill`
        WHERE user_id = %s
        """,
        (user_id,)
    )

    profile["skills"] = [skill["skill_name"] for skill in skills]
    profile["availability"] = profile["weekly_availability"]
    profile["id"] = profile["user_id"]

    return profile


def get_labs(filters=None):
    filters = filters or {}

    query = """
        SELECT
            l.lab_id,
            l.lab_id AS id,
            l.lab_name,
            l.lab_name AS name,
            l.location,
            l.research_topic,
            l.research_topic AS topic,
            l.description,
            l.website,

            (
                SELECT d.department_name
                FROM `Hosts` h
                JOIN `Department` d
                    ON h.department_id = d.department_id
                WHERE h.lab_id = l.lab_id
                LIMIT 1
            ) AS department,

            (
                SELECT u.user_name
                FROM `Leads` ld
                JOIN `Users` u ON ld.user_id = u.user_id
                WHERE ld.lab_id = l.lab_id
                LIMIT 1
            ) AS pi

        FROM `Lab` l
        WHERE 1=1
    """

    params = []

    department = filters.get("department")
    topic = filters.get("topic")
    pi = filters.get("pi", filters.get("PI"))

    if department:
        query += """
            AND EXISTS (
                SELECT 1
                FROM `Hosts` h
                JOIN `Department` d
                    ON h.department_id = d.department_id
                WHERE h.lab_id = l.lab_id
                AND d.department_name LIKE %s
            )
        """
        params.append(f"%{department}%")

    if topic:
        query += " AND l.research_topic LIKE %s"
        params.append(f"%{topic}%")

    if pi:
        query += """
            AND EXISTS (
                SELECT 1
                FROM `Leads` ld
                JOIN `Users` u ON ld.user_id = u.user_id
                WHERE ld.lab_id = l.lab_id
                AND u.user_name LIKE %s
            )
        """
        params.append(f"%{pi}%")

    query += " ORDER BY l.lab_name"

    return fetch_all(query, tuple(params))


def get_postings(filters=None):
    filters = filters or {}

    query = """
        SELECT
            p.post_id,
            p.post_id AS id,
            p.post_title,
            p.post_title AS title,
            p.user_id,
            p.term,
            p.compensation_type,
            p.compensation_type AS compensation,
            p.weekly_hours,
            p.deadline,
            p.post_timestamp,
            p.description,
            p.prerequisites,
            p.post_status,

            (
                SELECT d.department_name
                FROM `Leads` ld
                JOIN `Hosts` h ON ld.lab_id = h.lab_id
                JOIN `Department` d
                    ON h.department_id = d.department_id
                WHERE ld.user_id = p.user_id
                LIMIT 1
            ) AS department,

            (
                SELECT l.research_topic
                FROM `Leads` ld
                JOIN `Lab` l ON ld.lab_id = l.lab_id
                WHERE ld.user_id = p.user_id
                LIMIT 1
            ) AS topic,

            (
                SELECT l.lab_id
                FROM `Leads` ld
                JOIN `Lab` l ON ld.lab_id = l.lab_id
                WHERE ld.user_id = p.user_id
                LIMIT 1
            ) AS lab_id,

            (
                SELECT l.lab_name
                FROM `Leads` ld
                JOIN `Lab` l ON ld.lab_id = l.lab_id
                WHERE ld.user_id = p.user_id
                LIMIT 1
            ) AS lab_name,

            (
                SELECT u.user_name
                FROM `Users` u
                WHERE u.user_id = p.user_id
            ) AS owner_name

        FROM `Post` p
        WHERE 1=1
    """

    params = []

    term = filters.get("term")
    compensation = filters.get("compensation", filters.get("compensation_type"))
    department = filters.get("department")
    topic = filters.get("topic")

    if term:
        query += " AND p.term = %s"
        params.append(term)

    if compensation:
        query += " AND p.compensation_type = %s"
        params.append(compensation)

    if department:
        query += """
            AND EXISTS (
                SELECT 1
                FROM `Leads` ld
                JOIN `Hosts` h ON ld.lab_id = h.lab_id
                JOIN `Department` d
                    ON h.department_id = d.department_id
                WHERE ld.user_id = p.user_id
                AND d.department_name LIKE %s
            )
        """
        params.append(f"%{department}%")

    if topic:
        query += """
            AND EXISTS (
                SELECT 1
                FROM `Leads` ld
                JOIN `Lab` l ON ld.lab_id = l.lab_id
                WHERE ld.user_id = p.user_id
                AND l.research_topic LIKE %s
            )
        """
        params.append(f"%{topic}%")

    query += " ORDER BY p.post_timestamp DESC"

    return fetch_all(query, tuple(params))


@app.get("/")
def home():
    return {"message": "Backend is running!"}


@app.get("/health")
def health():
    return {"status": "ok"}


# -----------------------------------------------------------------------------
# Users
# -----------------------------------------------------------------------------


@app.get("/users/{user_id}")
def get_user(user_id: int):
    user = fetch_one(
        """
        SELECT user_id, user_email, computing_id, user_name, role
        FROM `Users`
        WHERE user_id = %s
        """,
        (user_id,)
    )

    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    user["email"] = user["user_email"]
    return public_user(user)


@app.post("/users", status_code=201)
def create_user(data: dict = Body(...)):
    email = data.get("email", data.get("user_email"))
    password = data.get("password")
    role = data.get("role", "student")

    if not email or not password:
        raise HTTPException(
            status_code=422,
            detail="Email and password are required."
        )

    if not isinstance(email, str) or len(email) > 100:
        raise HTTPException(status_code=422, detail="Invalid email.")

    if not isinstance(password, str) or not password:
        raise HTTPException(status_code=422, detail="Invalid password.")

    if not isinstance(role, str) or len(role) > 10:
        raise HTTPException(status_code=422, detail="Invalid role.")

    computing_id = data.get("computing_id") or f"u{uuid.uuid4().hex[:9]}"
    user_name = data.get("user_name") or email.split("@")[0]

    if len(computing_id) > 10 or len(user_name) > 100:
        raise HTTPException(status_code=422, detail="Invalid user information.")

    connection = connect_db()

    try:
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            INSERT INTO `Users`
                (password, role, user_email, computing_id, user_name)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (
                hash_password(password),
                role,
                email,
                computing_id,
                user_name
            )
        )

        user_id = cursor.lastrowid

        if role.lower() == "student":
            cursor.execute(
                "INSERT INTO `Student` (user_id) VALUES (%s)",
                (user_id,)
            )

        connection.commit()

        return {
            "id": user_id,
            "user_id": user_id,
            "email": email,
            "user_email": email,
            "computing_id": computing_id,
            "user_name": user_name,
            "role": role
        }

    except Error as error:
        connection.rollback()

        if error.errno == 1062:
            raise HTTPException(status_code=409, detail="Email or computing ID already exists.")

        raise HTTPException(status_code=500, detail="Could not create user.")

    finally:
        cursor.close()
        connection.close()


# -----------------------------------------------------------------------------
# Student Profiles
# -----------------------------------------------------------------------------


@app.get("/students/{user_id}")
def read_student_profile(user_id: int):
    return get_student_profile(user_id)


@app.put("/students/{user_id}")
def update_student_profile(user_id: int, data: dict = Body(...)):
    user = fetch_one(
        "SELECT user_id FROM `Users` WHERE user_id = %s",
        (user_id,)
    )

    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    profile = fetch_one(
        "SELECT user_id FROM `Student` WHERE user_id = %s",
        (user_id,)
    )

    if not profile:
        execute(
            "INSERT INTO `Student` (user_id) VALUES (%s)",
            (user_id,)
        )

    fields = {
        "degree_level": "degree_level",
        "year": "year",
        "major": "major",
        "gpa": "gpa",
        "weekly_availability": "weekly_availability",
        "availability": "weekly_availability",
        "bio": "bio",
        "resume_url": "resume_url"
    }

    updates = {}
    for key, column in fields.items():
        if key in data:
            updates[column] = data[key]

    if updates:
        assignments = ", ".join(f"`{key}` = %s" for key in updates)
        values = list(updates.values()) + [user_id]

        execute(
            f"UPDATE `Student` SET {assignments} WHERE user_id = %s",
            tuple(values)
        )

    if "skills" in data:
        skills = data["skills"]

        if not isinstance(skills, list) or not all(
            isinstance(skill, str) and 0 < len(skill) <= 50
            for skill in skills
        ):
            raise HTTPException(status_code=422, detail="Invalid skills list.")

        connection = connect_db()

        try:
            cursor = connection.cursor()

            cursor.execute(
                "DELETE FROM `Student_Skill` WHERE user_id = %s",
                (user_id,)
            )

            for skill in set(skills):
                cursor.execute(
                    """
                    INSERT INTO `Student_Skill` (user_id, skill_name)
                    VALUES (%s, %s)
                    """,
                    (user_id, skill)
                )

            connection.commit()

        except Error:
            connection.rollback()
            raise HTTPException(status_code=500, detail="Could not update skills.")

        finally:
            cursor.close()
            connection.close()

    return get_student_profile(user_id)


# -----------------------------------------------------------------------------
# Research Labs
# -----------------------------------------------------------------------------


@app.get("/labs")
def list_labs(
    department: str = None,
    topic: str = None,
    pi: str = None,
    PI: str = None
):
    return get_labs({
        "department": department,
        "topic": topic,
        "pi": pi or PI
    })


@app.get("/labs/{lab_id}")
def read_lab(lab_id: int):
    labs = get_labs()
    lab = next(
        (item for item in labs if item["lab_id"] == lab_id),
        None
    )

    if not lab:
        raise HTTPException(status_code=404, detail="Lab not found.")

    return lab


# -----------------------------------------------------------------------------
# Research Postings
# -----------------------------------------------------------------------------


@app.get("/postings")
def list_postings(
    department: str = None,
    topic: str = None,
    term: str = None,
    compensation: str = None,
    compensation_type: str = None
):
    return get_postings({
        "department": department,
        "topic": topic,
        "term": term,
        "compensation": compensation or compensation_type
    })


@app.get("/postings/{posting_id}")
def read_posting(posting_id: int):
    posting = fetch_one(
        "SELECT post_id FROM `Post` WHERE post_id = %s",
        (posting_id,)
    )

    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found.")

    results = get_postings()
    return next(
        item for item in results if item["post_id"] == posting_id
    )


# -----------------------------------------------------------------------------
# Applications
# -----------------------------------------------------------------------------


@app.post("/postings/{posting_id}/applications", status_code=201)
def apply_to_posting(posting_id: int, data: dict = Body(...)):
    user_id = data.get("user_id")

    if not user_id:
        raise HTTPException(status_code=422, detail="user_id is required.")

    user = fetch_one(
        "SELECT user_id FROM `Users` WHERE user_id = %s",
        (user_id,)
    )

    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    posting = fetch_one(
        "SELECT post_id FROM `Post` WHERE post_id = %s",
        (posting_id,)
    )

    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found.")

    resume = data.get("resume", "")

    if resume:
        try:
            resume = base64.b64decode(resume, validate=True)
        except Exception:
            raise HTTPException(status_code=422, detail="Resume must be valid Base64.")
    else:
        resume = b""

    status = data.get("status", "submitted")

    if not isinstance(status, str) or len(status) > 15:
        raise HTTPException(status_code=422, detail="Invalid application status.")

    execute(
        """
        INSERT INTO `Application`
            (user_id, post_id, resume, status)
        VALUES (%s, %s, %s, %s)
        """,
        (user_id, posting_id, resume, status)
    )

    application = fetch_one(
        """
        SELECT user_id, post_id, application_timestamp, status
        FROM `Application`
        WHERE user_id = %s AND post_id = %s
        ORDER BY application_timestamp DESC
        LIMIT 1
        """,
        (user_id, posting_id)
    )

    return application


@app.get("/users/{user_id}/applications")
def get_applications(user_id: int):
    user = fetch_one(
        "SELECT user_id FROM `Users` WHERE user_id = %s",
        (user_id,)
    )

    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    return fetch_all(
        """
        SELECT
            a.user_id,
            a.post_id,
            a.application_timestamp,
            a.status,
            p.post_title,
            p.term,
            p.compensation_type,
            p.deadline
        FROM `Application` a
        JOIN `Post` p ON a.post_id = p.post_id
        WHERE a.user_id = %s
        ORDER BY a.application_timestamp DESC
        """,
        (user_id,)
    )
