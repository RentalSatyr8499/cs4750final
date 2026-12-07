import os

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import applications, research, users

app = FastAPI()
api = APIRouter()

public_api_only = os.getenv("PUBLIC_API_ONLY") == "true"
if public_api_only:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "https://cs4750-final.web.app",
            "https://cs4750-final.firebaseapp.com",
            "https://cs4750-final-45123.web.app",
            "https://cs4750-final-45123.firebaseapp.com",
        ],
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Content-Type", "Authorization"],
    )


@app.get("/")
def home():
    return {"message": "Backend is running!"}


@api.get("/health")
def health():
    return {"status": "ok"}


api.include_router(research.router)
api.include_router(users.login_router)
api.include_router(users.student_router)
if public_api_only:
    api.add_api_route("/users", users.create_student, methods=["POST"], status_code=201)
    api.include_router(users.faculty_router)
    api.include_router(applications.submission_router)
    api.include_router(applications.faculty_router)
    api.include_router(applications.student_router)
else:
    api.include_router(users.router)
    api.include_router(users.faculty_router)
    api.include_router(applications.router)
    api.include_router(applications.faculty_router)
    api.include_router(applications.student_router)

app.include_router(api)
if public_api_only:
    app.include_router(api, prefix="/api", include_in_schema=False)
