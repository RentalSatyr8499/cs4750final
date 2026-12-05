from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse

from . import applications, research, users

app = FastAPI()

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
API_PATHS = {"api", "users", "students", "labs", "postings", "health"}


def frontend_index():
    index_file = FRONTEND_DIST / "index.html"
    if not index_file.is_file():
        raise HTTPException(
            status_code=503,
            detail="Frontend build not found. Run `npm ci` and `npm run build` in the frontend directory."
        )
    return FileResponse(index_file)


@app.get("/")
def home():
    return frontend_index()


@app.get("/health")
def health():
    return {"status": "ok"}

app.include_router(users.router)
app.include_router(research.router)
app.include_router(applications.router)

app.include_router(users.router, prefix="/api")
app.include_router(research.router, prefix="/api")
app.include_router(applications.router, prefix="/api")


@app.get("/{full_path:path}")
def serve_frontend(full_path: str):
    if full_path.split("/", 1)[0] in API_PATHS:
        raise HTTPException(status_code=404, detail="Not Found")

    dist_dir = FRONTEND_DIST.resolve()
    requested_file = (dist_dir / full_path).resolve()
    try:
        requested_file.relative_to(dist_dir)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not Found")

    if requested_file.is_file():
        return FileResponse(requested_file)

    if full_path.split("/", 1)[0] == "assets" or Path(full_path).suffix:
        raise HTTPException(status_code=404, detail="Not Found")

    return frontend_index()
