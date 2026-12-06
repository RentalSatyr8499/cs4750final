from fastapi import FastAPI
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
app.include_router(research.router)
app.include_router(research.router, prefix="/browse-api")


@app.get("/health")
def health():
    return {"status": "ok"}
