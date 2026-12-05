from fastapi import FastAPI

from . import applications, research, users

app = FastAPI()


@app.get("/")
def home():
    return {"message": "Backend is running!"}


@app.get("/health")
def health():
    return {"status": "ok"}

app.include_router(users.router)
app.include_router(research.router)
app.include_router(applications.router)

app.include_router(users.router, prefix="/api")
app.include_router(research.router, prefix="/api")
app.include_router(applications.router, prefix="/api")
