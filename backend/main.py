from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import applications, research, users

app = FastAPI()

# The Firebase-hosted frontend calls this API from a different origin.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://cs4750-final.web.app",
        "https://cs4750-final.firebaseapp.com",
        "https://cs4750-final-45123.web.app",
        "https://cs4750-final-45123.firebaseapp.com",
    ],
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.get("/")
def home():
    return {"message": "Backend is running!"}


@app.get("/health")
def health():
    return {"status": "ok"}

app.include_router(users.router)
app.include_router(research.router)
app.include_router(applications.router)
