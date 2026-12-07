import hashlib
import hmac
import re
import secrets
import uuid

from fastapi import APIRouter, Body, Depends, HTTPException
from mysql.connector import Error

from .database import connect_db, fetch_all, fetch_one
from .session import require_user_session, session_signer

router = APIRouter()
login_router = APIRouter()
student_router = APIRouter()
faculty_router = APIRouter()

PASSWORD_ITERATIONS = 600000

# Sign-up is limited to UVA addresses: one local part, exactly @virginia.edu.
UVA_EMAIL = re.compile(r"[a-z0-9._%+-]+@virginia\.edu")


def pbkdf2(password, salt):
    return hashlib.pbkdf2_hmac(
        "sha256",
        password.encode(),
        bytes.fromhex(salt),
        PASSWORD_ITERATIONS
    ).hex()


def hash_password(password):
    salt = secrets.token_hex(16)
    return f"pbkdf2_sha256${salt}${pbkdf2(password, salt)}"


def verify_password(password, stored):
    """Checks a password against a stored 'pbkdf2_sha256$salt$hash' string.

    Anything not in that format (for example a plaintext seed password)
    never matches.
    """
    try:
        scheme, salt, expected = stored.split("$")
        if scheme != "pbkdf2_sha256":
            return False
        actual = pbkdf2(password, salt)
    except (AttributeError, ValueError):
        return False

    # Constant-time comparison so response timing doesn't leak the hash.
    return hmac.compare_digest(actual, expected)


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


@router.get("/users/{user_id}")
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


@login_router.post("/login")
def login(data: dict = Body(...)):
    email = data.get("email", data.get("user_email"))
    user = authenticate_user(email, data.get("password"))
    signer = session_signer()
    if signer:
        token = signer.dumps({"user_id": user["user_id"], "role": user["role"].lower()})
        return {"user": user, "token": token}
    return user


def authenticate_user(email, password):
    if not isinstance(email, str) or not email.strip() \
            or not isinstance(password, str) or not password:
        raise HTTPException(
            status_code=422,
            detail="Email and password are required."
        )

    user = fetch_one(
        """
        SELECT user_id, user_email, computing_id, user_name, role, password
        FROM `Users`
        WHERE user_email = %s
        """,
        (email.strip(),)
    )

    # Same response for an unknown email and a wrong password, so the
    # endpoint can't be used to find out which emails have accounts.
    if not user or not verify_password(password, user["password"]):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password."
        )

    user["email"] = user["user_email"]
    return public_user(user)


@router.post("/users", status_code=201)
def create_user(data: dict = Body(...)):
    email = data.get("email", data.get("user_email"))
    password = data.get("password")
    role = str(data.get("role", "student")).lower()
    if role not in ("student", "faculty"):
        raise HTTPException(status_code=422, detail="Role must be student or faculty.")

    if not email or not password:
        raise HTTPException(
            status_code=422,
            detail="Email and password are required."
        )

    if not isinstance(email, str) or len(email) > 100:
        raise HTTPException(status_code=422, detail="Invalid email.")

    email = email.strip().lower()
    if not UVA_EMAIL.fullmatch(email):
        raise HTTPException(status_code=422, detail="Use your @virginia.edu email address.")

    if not isinstance(password, str) or not password:
        raise HTTPException(status_code=422, detail="Invalid password.")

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

        if role == "student":
            cursor.execute(
                "INSERT INTO `Student` (user_id) VALUES (%s)",
                (user_id,)
            )
        else:
            cursor.execute(
                "INSERT INTO `Faculty` (user_id, faculty_openalex_id) VALUES (%s, NULL)",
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


def create_student(data: dict = Body(...)):
    return create_user({
        "email": data.get("email", data.get("user_email")),
        "password": data.get("password"),
        "user_name": data.get("user_name"),
        "computing_id": data.get("computing_id"),
        "role": data.get("role", "student"),
    })


def authenticated_student(identity):
    if identity.get("role") != "student":
        raise HTTPException(status_code=403, detail="Student accounts only.")
    return identity["user_id"]


@student_router.get("/student-profile")
def read_own_student_profile(identity: dict = Depends(require_user_session)):
    return get_student_profile(authenticated_student(identity))


@student_router.put("/student-profile")
def update_own_student_profile(
    data: dict = Body(...),
    identity: dict = Depends(require_user_session)
):
    user_id = authenticated_student(identity)
    profile = data.get("profile")
    if not isinstance(profile, dict):
        raise HTTPException(status_code=422, detail="Profile fields are required.")

    editable = ("degree_level", "year", "major", "gpa", "weekly_availability", "bio", "skills")
    return update_student_profile(user_id, {key: profile[key] for key in editable if key in profile})

@router.get("/students/{user_id}")
def read_student_profile(user_id: int):
    return get_student_profile(user_id)


@router.put("/students/{user_id}")
def update_student_profile(user_id: int, data: dict = Body(...)):
    user = fetch_one(
        "SELECT user_id, role FROM `Users` WHERE user_id = %s",
        (user_id,)
    )

    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    if (user["role"] or "").lower() != "student":
        raise HTTPException(status_code=403, detail="Only students have a student profile.")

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

    degree_level = updates.get("degree_level")
    if degree_level is not None and degree_level not in ("undergraduate", "graduate"):
        raise HTTPException(
            status_code=422,
            detail="Degree level must be Undergraduate or Graduate."
        )

    year = updates.get("year")
    if year is not None and (isinstance(year, bool) or not isinstance(year, int) or year < 1):
        raise HTTPException(status_code=422, detail="Year must be a positive whole number.")

    gpa = updates.get("gpa")
    if gpa is not None and (
        isinstance(gpa, bool) or not isinstance(gpa, (int, float)) or not 0 <= gpa <= 4
    ):
        raise HTTPException(status_code=422, detail="GPA must be between 0 and 4.")

    availability = updates.get("weekly_availability")
    if availability is not None and (
        isinstance(availability, bool) or not isinstance(availability, int)
        or not 1 <= availability <= 168
    ):
        raise HTTPException(
            status_code=422,
            detail="Weekly availability must be a whole number from 1 to 168."
        )

    major = updates.get("major")
    if major is not None and (not isinstance(major, str) or len(major) > 100):
        raise HTTPException(status_code=422, detail="Major must be 100 characters or fewer.")

    bio = updates.get("bio")
    if bio is not None and not isinstance(bio, str):
        raise HTTPException(status_code=422, detail="Bio must be text.")

    skills = data.get("skills")
    if "skills" in data and (
        not isinstance(skills, list)
        or not all(isinstance(skill, str) and 0 < len(skill.strip()) <= 50 for skill in skills)
    ):
        raise HTTPException(
            status_code=422,
            detail="Each skill must contain 1 to 50 non-whitespace characters."
        )

    connection = connect_db()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.execute(
            """
            INSERT INTO `Student` (user_id) VALUES (%s)
            ON DUPLICATE KEY UPDATE user_id = user_id
            """,
            (user_id,),
        )
        if updates:
            assignments = ", ".join(f"`{key}` = %s" for key in updates)
            cursor.execute(
                f"UPDATE `Student` SET {assignments} WHERE user_id = %s",
                (*updates.values(), user_id),
            )
        if skills is not None:
            cursor.execute("DELETE FROM `Student_Skill` WHERE user_id = %s", (user_id,))
            if skills:
                cursor.executemany(
                    "INSERT INTO `Student_Skill` (user_id, skill_name) VALUES (%s, %s)",
                    [(user_id, skill) for skill in dict.fromkeys(skills)],
                )
        connection.commit()
    except Error:
        connection.rollback()
        raise HTTPException(status_code=500, detail="Could not update student profile.")
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()

    return get_student_profile(user_id)

def authenticated_faculty(identity):
    if identity.get("role") != "faculty":
        raise HTTPException(status_code=403, detail="Faculty accounts only.")
    return identity["user_id"]


def get_faculty_profile(user_id):
    profile = fetch_one(
        """
        SELECT u.user_id, u.user_name AS name, u.user_email AS email
        FROM `Users` u
        JOIN `Faculty` f ON f.user_id = u.user_id
        WHERE u.user_id = %s
        """,
        (user_id,)
    )
    if not profile:
        raise HTTPException(status_code=404, detail="Faculty profile not found.")
    return profile


@faculty_router.get("/faculty-profile")
def read_own_faculty_profile(identity: dict = Depends(require_user_session)):
    return get_faculty_profile(authenticated_faculty(identity))


@faculty_router.put("/faculty-profile")
def update_own_faculty_profile(
    data: dict = Body(...),
    identity: dict = Depends(require_user_session)
):
    user_id = authenticated_faculty(identity)
    profile = data.get("profile")
    if not isinstance(profile, dict):
        raise HTTPException(status_code=422, detail="Profile fields are required.")

    name = profile.get("name")
    email = profile.get("email")
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 100:
        raise HTTPException(status_code=422, detail="Enter a name of 1 to 100 characters.")
    if not isinstance(email, str) or not email.strip() or len(email.strip()) > 100 or "@" not in email:
        raise HTTPException(status_code=422, detail="Enter a valid email address.")

    name = name.strip()
    email = email.strip()
    existing = fetch_one(
        "SELECT user_id FROM `Users` WHERE user_email = %s AND user_id <> %s",
        (email, user_id)
    )
    if existing:
        raise HTTPException(status_code=409, detail="That email address is already in use.")

    connection = connect_db()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.execute(
            "UPDATE `Users` SET user_name = %s, user_email = %s WHERE user_id = %s",
            (name, email, user_id)
        )
        connection.commit()
    except Error as error:
        connection.rollback()
        if error.errno == 1062:
            raise HTTPException(status_code=409, detail="That email address is already in use.")
        raise HTTPException(status_code=500, detail="Could not update faculty profile.")
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()

    return get_faculty_profile(user_id)
