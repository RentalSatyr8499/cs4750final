import base64
import hashlib
import hmac
import json
import os
import time

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

bearer = HTTPBearer(auto_error=False)
SESSION_SECONDS = 60 * 60 * 12


def session_key():
    key = os.getenv("SESSION_SIGNING_KEY")
    if not key:
        raise HTTPException(status_code=503, detail="Session signing key is not configured.")
    return key.encode("utf-8")


def create_session_token(user):
    key = os.getenv("SESSION_SIGNING_KEY")
    if not key:
        return None

    payload = {
        "user_id": int(user["user_id"]),
        "role": str(user["role"]).lower(),
        "exp": int(time.time()) + SESSION_SECONDS
    }
    encoded = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode("utf-8")
    ).decode("ascii").rstrip("=")
    signature = hmac.new(key.encode("utf-8"), encoded.encode("ascii"), hashlib.sha256).digest()
    signed = base64.urlsafe_b64encode(signature).decode("ascii").rstrip("=")
    return encoded + "." + signed


def require_user_session(credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="A valid bearer session is required.")

    key = session_key()
    try:
        encoded, supplied_signature = credentials.credentials.split(".", 1)
        expected_signature = hmac.new(
            key, encoded.encode("ascii"), hashlib.sha256
        ).digest()
        supplied = base64.urlsafe_b64decode(
            supplied_signature + "=" * (-len(supplied_signature) % 4)
        )
        if not hmac.compare_digest(expected_signature, supplied):
            raise ValueError("Invalid signature")

        payload = json.loads(base64.urlsafe_b64decode(
            encoded + "=" * (-len(encoded) % 4)
        ))
        if not isinstance(payload.get("user_id"), int) or payload.get("exp", 0) < int(time.time()):
            raise ValueError("Expired or invalid session")
    except (ValueError, TypeError, json.JSONDecodeError, UnicodeDecodeError):
        raise HTTPException(status_code=401, detail="Invalid or expired session.")

    return payload
