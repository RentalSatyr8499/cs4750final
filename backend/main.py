from fastapi import FastAPI, Request

from . import applications, research, users

app = FastAPI()


@app.middleware("http")
async def strip_api_prefix(request: Request, call_next):
    """Let the frontend call /api/... both locally (Vite proxy) and in
    production (Firebase Hosting rewrite) while routes stay at /postings etc."""
    path = request.scope["path"]
    if path == "/api" or path.startswith("/api/"):
        request.scope["path"] = path[4:] or "/"
    return await call_next(request)


@app.get("/")
def home():
    return {"message": "Backend is running!"}


@app.get("/health")
def health():
    return {"status": "ok"}


app.include_router(users.router)
app.include_router(research.router)
app.include_router(applications.router)
