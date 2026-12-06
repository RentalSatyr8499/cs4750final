import base64

from fastapi import APIRouter, Depends, HTTPException

from .database import fetch_all, fetch_one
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


@router.get("/faculty/me/postings/applications")
def get_faculty_postings(identity: dict = Depends(require_user_session)):
    user_id = identity["user_id"]
    faculty = fetch_one(
        "SELECT user_id, role FROM `Users` WHERE user_id = %s",
        (user_id,)
    )

    if not faculty:
        raise HTTPException(status_code=404, detail="Faculty user not found.")

    if (faculty.get("role") or "").lower() != "faculty":
        raise HTTPException(status_code=403, detail="Only faculty members can view posting applications.")

    rows = fetch_all(
        """
        SELECT
            p.post_id,
            p.post_title AS title,
            p.term,
            p.deadline,
            a.user_id AS applicant_id,
            a.application_timestamp,
            a.status,
            a.resume,
            student.user_name AS student_name,
            student.user_email AS student_email
        FROM `Post` p
        LEFT JOIN `Application` a ON a.post_id = p.post_id
        LEFT JOIN `Users` student ON student.user_id = a.user_id
        WHERE p.user_id = %s
        ORDER BY p.post_timestamp DESC, a.application_timestamp DESC
        """,
        (user_id,)
    )

    postings = {}
    for row in rows:
        post_id = row["post_id"]
        if post_id not in postings:
            postings[post_id] = {
                "post_id": post_id,
                "title": row["title"],
                "term": row["term"],
                "deadline": row["deadline"],
                "applications": []
            }

        if row["applicant_id"] is not None:
            resume = row["resume"]
            postings[post_id]["applications"].append({
                "user_id": row["applicant_id"],
                "student_name": row["student_name"],
                "student_email": row["student_email"],
                "application_timestamp": row["application_timestamp"],
                "status": row["status"],
                "resume": base64.b64encode(bytes(resume)).decode("ascii") if resume else None
            })

    return list(postings.values())
