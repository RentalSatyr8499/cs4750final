import os

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from itsdangerous import BadData, URLSafeTimedSerializer

bearer = HTTPBearer(auto_error=False)
SESSION_SECONDS = 60 * 60


def session_signer():
    key = os.getenv("SESSION_SIGNING_KEY")
    if key:
        return URLSafeTimedSerializer(key, salt="research-board-session")


def require_user_session(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    signer = session_signer()
    if not signer:
        raise HTTPException(503, "Sessions are not available on this server yet.")
    if not credentials:
        raise HTTPException(401, "Sign in again.", headers={"WWW-Authenticate": "Bearer"})
    try:
        identity = signer.loads(credentials.credentials, max_age=SESSION_SECONDS)
    except BadData as error:
        raise HTTPException(401, "Sign in again.", headers={"WWW-Authenticate": "Bearer"}) from error
    return identity


def require_student_session(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    signer = session_signer()
    if not signer:
        raise HTTPException(503, "Applications are not available on this server yet.")
    if not credentials:
        raise HTTPException(401, "Sign in again to apply.", headers={"WWW-Authenticate": "Bearer"})
    try:
        identity = signer.loads(credentials.credentials, max_age=SESSION_SECONDS)
    except BadData as error:
        raise HTTPException(401, "Sign in again to apply.", headers={"WWW-Authenticate": "Bearer"}) from error
    if identity["role"] != "student":
        raise HTTPException(403, "Only students can apply.")
    return identity["user_id"]
