from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import research

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://cs4750-final.web.app",
        "https://cs4750-final.firebaseapp.com",
        "https://cs4750-final-45123.web.app",
        "https://cs4750-final-45123.firebaseapp.com",
    ],
    allow_methods=["GET"],
    allow_headers=["Content-Type"],
)

browse_router = APIRouter()
browse_router.add_api_route("/postings", research.list_postings, methods=["GET"])
browse_router.add_api_route("/labs", research.list_labs, methods=["GET"])
browse_router.add_api_route("/labs/{lab_id}", research.read_lab, methods=["GET"])
browse_router.add_api_route("/faculty/{user_id}", research.faculty_profile, methods=["GET"])

app.include_router(browse_router)
app.include_router(browse_router, prefix="/browse-api")


@app.get("/health")
def health():
    return {"status": "ok"}
