from datetime import date
from typing import Literal

from fastapi import APIRouter, Body, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .database import execute, fetch_all, fetch_one
from .users import authenticate_user
from .session import require_user_session

router = APIRouter()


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


@router.get("/faculty/{user_id}")
def faculty_profile(user_id: int):
    rows = fetch_all(
        """
        SELECT u.user_name AS name, u.user_email AS email,
               l.lab_id AS id, l.lab_name AS lab_name,
               l.research_topic AS topic
        FROM `Users` u
        JOIN `Faculty` f ON f.user_id = u.user_id
        LEFT JOIN `Leads` ld ON ld.user_id = u.user_id
        LEFT JOIN `Lab` l ON l.lab_id = ld.lab_id
        WHERE u.user_id = %s
        ORDER BY l.lab_name, l.lab_id
        """,
        (user_id,),
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Faculty profile not found")
    departments = fetch_all(
        """
        SELECT d.department_name
        FROM `Works_for` w
        JOIN `Department` d ON d.department_id = w.department_id
        WHERE w.user_id = %s
        ORDER BY d.department_name, d.department_id
        """,
        (user_id,),
    )
    lab_departments = []
    if not departments:
        lab_departments = fetch_all(
            """
            SELECT DISTINCT d.department_name
            FROM `Leads` ld
            JOIN `Hosts` h ON h.lab_id = ld.lab_id
            JOIN `Department` d ON d.department_id = h.department_id
            WHERE ld.user_id = %s
            ORDER BY d.department_name
            """,
            (user_id,),
        )
    publication = fetch_one(
        """
        SELECT p.publication_title AS title, p.year_published AS year, p.doi
        FROM `Authors` a
        JOIN `Publication` p ON p.publication_id = a.publication_id
        WHERE a.user_id = %s
        ORDER BY p.year_published DESC, p.publication_id DESC
        LIMIT 1
        """,
        (user_id,),
    )
    return {
        "departments": [row["department_name"] for row in departments],
        "lab_departments": [row["department_name"] for row in lab_departments],
        "latest_publication": publication,
        "name": rows[0]["name"],
        "email": rows[0]["email"],
        "labs": [
            {"id": row["id"], "name": row["lab_name"], "topic": row["topic"]}
            for row in rows if row["id"] is not None
        ],
    }


@router.get("/labs")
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


@router.get("/labs/{lab_id}")
def read_lab(lab_id: int):
    labs = get_labs()
    lab = next(
        (item for item in labs if item["lab_id"] == lab_id),
        None
    )

    if not lab:
        raise HTTPException(status_code=404, detail="Lab not found.")

    return lab


@router.get("/postings")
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


class PostingInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1)
    description: str = Field(min_length=1)
    term: str = Field(min_length=1)
    compensation_type: Literal["paid", "credit"]
    weekly_hours: int = Field(ge=1, le=168)
    deadline: date
    prerequisites: str = ""


@router.post("/postings", status_code=201)
def create_posting(data: dict = Body(...)):
    user = authenticate_user(data.get("email"), data.get("password"))
    if user["role"] != "faculty":
        raise HTTPException(status_code=403, detail="Only faculty can create postings.")

    try:
        posting = PostingInput.model_validate(data)
    except ValidationError:
        raise HTTPException(status_code=422, detail="Check the posting fields and try again.") from None
    if posting.deadline < date.today():
        raise HTTPException(status_code=422, detail="Deadline cannot be in the past")

    posting_id = execute(
        """
        INSERT INTO `Post` (
            user_id, post_title, description, term, compensation_type,
            weekly_hours, deadline, prerequisites, post_status, post_timestamp
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'active', CURRENT_TIMESTAMP)
        """,
        (
            user["user_id"], posting.title, posting.description, posting.term,
            posting.compensation_type, posting.weekly_hours, posting.deadline, posting.prerequisites,
        ),
    )
    return {"id": posting_id}


@router.get("/postings/{posting_id}")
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


@router.get("/saved-postings")
def list_saved_postings(identity: dict = Depends(require_user_session)):
    if identity.get("role") not in ("student", "faculty"):
        raise HTTPException(status_code=403, detail="Student and faculty accounts only.")

    saved = fetch_all(
        "SELECT post_id FROM `Saved_Posting` WHERE user_id = %s",
        (identity["user_id"],)
    )
    saved_ids = {row["post_id"] for row in saved}
    return [posting for posting in get_postings() if posting["post_id"] in saved_ids]


@router.post("/saved-postings/{posting_id}", status_code=201)
def save_posting(posting_id: int, identity: dict = Depends(require_user_session)):
    if identity.get("role") not in ("student", "faculty"):
        raise HTTPException(status_code=403, detail="Student and faculty accounts only.")

    posting = fetch_one(
        "SELECT post_id FROM `Post` WHERE post_id = %s",
        (posting_id,)
    )
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found.")

    execute(
        "INSERT INTO `Saved_Posting` (user_id, post_id) VALUES (%s, %s)",
        (identity["user_id"], posting_id),
        ignore_duplicate=True,
    )
    return {"post_id": posting_id, "saved": True}


@router.delete("/saved-postings/{posting_id}")
def unsave_posting(posting_id: int, identity: dict = Depends(require_user_session)):
    if identity.get("role") not in ("student", "faculty"):
        raise HTTPException(status_code=403, detail="Student and faculty accounts only.")

    execute(
        "DELETE FROM `Saved_Posting` WHERE user_id = %s AND post_id = %s",
        (identity["user_id"], posting_id)
    )
    return {"post_id": posting_id, "saved": False}
