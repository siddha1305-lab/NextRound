from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI
from fastapi.staticfiles import StaticFiles

from app.db import init_db
from app.routers import debriefs, drills, extraction, skills


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="NextRound API", lifespan=lifespan)

api = APIRouter(prefix="/api")


@api.get("/health")
def health() -> dict:
    return {"status": "ok"}


app.include_router(api)
app.include_router(debriefs.router)
app.include_router(extraction.router)
app.include_router(skills.router)
app.include_router(drills.router)

# In production the Docker build copies the built React app here; FastAPI serves
# it directly so the whole app is one container/one process (see plan's stack decision).
STATIC_DIR = Path(__file__).parent / "static"
if STATIC_DIR.exists():
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
