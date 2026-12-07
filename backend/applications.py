import base64
from datetime import date, datetime

from fastapi import APIRouter, Body, Depends, HTTPException
from pydantic import BaseModel, Field

from .database import execute, fetch_all, fetch_one
from .session import require_student_session, require_user_session

router = APIRouter()
submission_router = APIRouter()
student_router = APIRouter()
MAX_RESUME_BYTES = 2 * 1024 * 1024
# Statuses faculty can set. "withdrawn" is also valid in the database but only a student can set it.
APPLICATION_STATUSES = ("submitted", "under_review", "interview", "accepted", "rejected")
# Once faculty accept or reject, the student can no longer withdraw.
WITHDRAWABLE_STATUSES = ("submitted", "under_review", "interview")


class StatusUpdate(BaseModel):
    status: str


class PostingStatusUpdate(BaseModel):
    post_status: str


class ResumeSubmission(BaseModel):
    resume: str = Field(min_length=1, max_length=4 * ((MAX_RESUME_BYTES + 2) // 3))


@submission_router.post("/postings/{posting_id}/applications", status_code=201)
def submit_application(posting_id: int, data: ResumeSubmission, user_id: int = Depends(require_student_session)):
    try:
        resume = base64.b64decode(data.resume, validate=True)
    except ValueError as error:
        raise HTTPException(422, "Choose a valid PDF resume.") from error
    if len(resume) > MAX_RESUME_BYTES or not resume.startswith(b"%PDF-"):
        raise HTTPException(422, "Choose a PDF resume no larger than 2 MB.")

    return save_application(posting_id, user_id, resume, "submitted")


@router.post("/postings/{posting_id}/applications", status_code=201)
def apply_to_posting(posting_id: int, data: dict = Body(...)):
    user_id = data.get("user_id")

    if not user_id:
        raise HTTPException(status_code=422, detail="user_id is required.")

    try:
        resume = base64.b64decode(data.get("resume") or "", validate=True)
    except (TypeError, ValueError) as error:
        raise HTTPException(422, "Resume must be valid Base64.") from error

    status = data.get("status", "submitted")
    if not isinstance(status, str) or len(status) > 15:
        raise HTTPException(422, "Invalid application status.")

    return save_application(posting_id, user_id, resume, status)


def save_application(posting_id, user_id, resume, status):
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


@router.get("/users/{user_id}/applications")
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
            a.post_id AS posting_id,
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


@student_router.get("/my-applications")
def get_my_applications(identity: dict = Depends(require_user_session)):
    if identity.get("role") != "student":
        raise HTTPException(status_code=403, detail="Student accounts only.")
    return fetch_all(
        """
        SELECT
            a.post_id,
            a.application_timestamp,
            a.status,
            p.post_title AS title,
            p.term,
            p.compensation_type AS compensation,
            p.deadline,
            p.post_status,
            u.user_name AS owner_name,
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
            ) AS lab_name
        FROM `Application` a
        JOIN `Post` p ON p.post_id = a.post_id
        LEFT JOIN `Users` u ON u.user_id = p.user_id
        WHERE a.user_id = %s
        ORDER BY a.application_timestamp DESC
        """,
        (identity["user_id"],)
    )


@student_router.post("/my-applications/{posting_id}/withdraw")
def withdraw_application(posting_id: int, identity: dict = Depends(require_user_session)):
    if identity.get("role") != "student":
        raise HTTPException(status_code=403, detail="Student accounts only.")
    user_id = identity["user_id"]
    application = fetch_one(
        "SELECT status FROM `Application` WHERE post_id = %s AND user_id = %s LIMIT 1",
        (posting_id, user_id)
    )
    if not application:
        raise HTTPException(status_code=404, detail="Application not found.")
    if application["status"] not in WITHDRAWABLE_STATUSES:
        raise HTTPException(status_code=409, detail="This application can no longer be withdrawn.")
    execute(
        """
        UPDATE `Application` SET status = 'withdrawn'
        WHERE post_id = %s AND user_id = %s AND status IN (%s, %s, %s)
        """,
        (posting_id, user_id, *WITHDRAWABLE_STATUSES)
    )
    return {"post_id": posting_id, "status": "withdrawn"}


faculty_router = APIRouter()


def faculty_user(identity):
    if identity.get("role") != "faculty":
        raise HTTPException(status_code=403, detail="Faculty accounts only.")
    return identity["user_id"]


def owned_posting(posting_id, user_id):
    posting = fetch_one(
        "SELECT post_id FROM `Post` WHERE post_id = %s AND user_id = %s",
        (posting_id, user_id)
    )
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found.")
    return posting


@faculty_router.get("/my-postings")
def get_faculty_postings(identity: dict = Depends(require_user_session)):
    user_id = faculty_user(identity)
    return fetch_all(
        """
        SELECT
            p.post_id,
            p.post_title AS title,
            p.term,
            p.compensation_type AS compensation,
            p.deadline,
            p.post_status,
            p.post_timestamp,
            (SELECT COUNT(*) FROM `Application` a WHERE a.post_id = p.post_id) AS applicant_count
        FROM `Post` p
        WHERE p.user_id = %s
        ORDER BY p.post_timestamp DESC
        """,
        (user_id,)
    )


@faculty_router.get("/my-postings/{posting_id}/applications")
def get_posting_applications(posting_id: int, identity: dict = Depends(require_user_session)):
    user_id = faculty_user(identity)
    owned_posting(posting_id, user_id)
    return fetch_all(
        """
        SELECT
            a.user_id,
            a.post_id,
            a.application_timestamp,
            a.status,
            u.user_name,
            u.user_email AS email,
            s.major,
            s.year,
            s.bio
        FROM `Application` a
        JOIN `Users` u ON u.user_id = a.user_id
        LEFT JOIN `Student` s ON s.user_id = a.user_id
        WHERE a.post_id = %s
        ORDER BY a.application_timestamp DESC
        """,
        (posting_id,)
    )


@faculty_router.get("/my-postings/{posting_id}/applications/{student_id}/profile")
def get_applicant_profile(posting_id: int, student_id: int, identity: dict = Depends(require_user_session)):
    user_id = faculty_user(identity)
    owned_posting(posting_id, user_id)
    profile = fetch_one(
        """
        SELECT u.user_id, u.user_name, u.user_email AS email,
               s.degree_level, s.year, s.major, s.gpa,
               s.weekly_availability, s.bio
        FROM `Application` a
        JOIN `Users` u ON u.user_id = a.user_id
        JOIN `Student` s ON s.user_id = u.user_id
        WHERE a.post_id = %s AND a.user_id = %s AND LOWER(u.role) = 'student'
        ORDER BY a.application_timestamp DESC
        LIMIT 1
        """,
        (posting_id, student_id)
    )
    if not profile:
        raise HTTPException(status_code=404, detail="Applicant profile not found.")
    skills = fetch_all(
        "SELECT skill_name FROM `Student_Skill` WHERE user_id = %s ORDER BY skill_name",
        (student_id,)
    )
    profile["skills"] = [skill["skill_name"] for skill in skills]
    profile["availability"] = profile.pop("weekly_availability")
    profile["id"] = profile["user_id"]
    return profile


@faculty_router.get("/my-postings/{posting_id}/applications/{student_id}/resume")
def get_application_resume(posting_id: int, student_id: int, identity: dict = Depends(require_user_session)):
    user_id = faculty_user(identity)
    owned_posting(posting_id, user_id)
    application = fetch_one(
        """
        SELECT a.resume
        FROM `Application` a
        WHERE a.post_id = %s AND a.user_id = %s
        ORDER BY a.application_timestamp DESC
        LIMIT 1
        """,
        (posting_id, student_id)
    )
    if not application or application.get("resume") is None:
        raise HTTPException(status_code=404, detail="Resume not found.")
    return {"resume": base64.b64encode(application["resume"]).decode("ascii")}


@faculty_router.patch("/my-postings/{posting_id}/applications/{student_id}")
def update_application_status(posting_id: int, student_id: int, data: StatusUpdate,
                              identity: dict = Depends(require_user_session)):
    user_id = faculty_user(identity)
    owned_posting(posting_id, user_id)
    status = data.status.strip().lower().replace(" ", "_")
    if status not in APPLICATION_STATUSES:
        raise HTTPException(422, "Status must be one of: " + ", ".join(APPLICATION_STATUSES) + ".")
    application = fetch_one(
        "SELECT user_id, status FROM `Application` WHERE post_id = %s AND user_id = %s LIMIT 1",
        (posting_id, student_id)
    )
    if not application:
        raise HTTPException(status_code=404, detail="Application not found.")
    if application["status"] == "withdrawn":
        raise HTTPException(status_code=409, detail="The student withdrew this application.")
    execute(
        "UPDATE `Application` SET status = %s WHERE post_id = %s AND user_id = %s",
        (status, posting_id, student_id)
    )
    return fetch_one(
        """
        SELECT user_id, post_id, application_timestamp, status
        FROM `Application`
        WHERE post_id = %s AND user_id = %s
        ORDER BY application_timestamp DESC
        LIMIT 1
        """,
        (posting_id, student_id)
    )


@faculty_router.patch("/my-postings/{posting_id}")
def update_posting_status(posting_id: int, data: PostingStatusUpdate,
                          identity: dict = Depends(require_user_session)):
    user_id = faculty_user(identity)
    owned_posting(posting_id, user_id)
    post_status = data.post_status.strip().lower()
    if post_status not in ("active", "inactive"):
        raise HTTPException(422, "Posting status must be active or inactive.")
    if post_status == "active":
        posting = fetch_one("SELECT deadline FROM `Post` WHERE post_id = %s", (posting_id,))
        deadline = posting["deadline"]
        if isinstance(deadline, datetime):
            deadline = deadline.date()
        if deadline and deadline < date.today():
            raise HTTPException(422, "The deadline has passed, so this posting can't be reopened.")
    execute(
        "UPDATE `Post` SET post_status = %s WHERE post_id = %s AND user_id = %s",
        (post_status, posting_id, user_id)
    )
    return {"post_id": posting_id, "post_status": post_status}
