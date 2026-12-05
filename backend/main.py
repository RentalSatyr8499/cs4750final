from fastapi import FastAPI

from . import applications, research, users

app = FastAPI()


@app.get("/")
def home():
    return {"message": "Backend is running!"}


@app.get("/health")
@app.get("/api/health", include_in_schema=False)
def health():
    return {"status": "ok"}

app.include_router(users.router)
app.include_router(research.router)
app.include_router(applications.router)

# Firebase Hosting preserves /api when forwarding to Cloud Run.
# Keep the original routes for the existing Vite proxy and local API clients.
app.include_router(users.router, prefix="/api")
app.include_router(research.router, prefix="/api")
app.include_router(applications.router, prefix="/api")
