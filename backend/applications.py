import base64

from fastapi import APIRouter, Body, Depends, HTTPException
from pydantic import BaseModel, Field

from .database import execute, fetch_all, fetch_one
from .session import require_student_session

router = APIRouter()
submission_router = APIRouter()
MAX_RESUME_BYTES = 2 * 1024 * 1024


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
