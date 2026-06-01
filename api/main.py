from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routers.analyze import router as analyze_router
from services.shade_matcher import ShadeMatcher
from services.skin_analyzer import SkinAnalyzer


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.analyzer = SkinAnalyzer()
    app.state.matcher = ShadeMatcher()
    yield
    app.state.analyzer.close()


app = FastAPI(
    title="Melanin Project API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],          # tighten to your Next.js origin in production
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)

app.include_router(analyze_router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
