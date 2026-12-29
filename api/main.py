"""AgriMitra FastAPI + SQLite backend.

Provides:
- POST /api/sync-scans       Idempotent sync endpoint for offline IndexedDB queues
- GET  /api/scans            Inspect synced scans stored in SQLite
- GET  /api/alerts           Hyper-local district outbreak alerts
- POST /api/gemini-fallback  Optional server-side Gemini proxy (keeps API key secret)
"""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from database import count_scans, get_alerts, init_db, list_scans, upsert_scans


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="AgriMitra Sync & Advisory API",
    version="0.1.0",
    description="Lightweight FastAPI + SQLite backend for offline-first scan sync, regional alerts, and Gemini fallback.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Tighten to deployed PWA origin in production
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class NutrientNote(BaseModel):
    deficiency: str
    detail: str


class ScanPayload(BaseModel):
    id: str
    createdAt: str
    crop: str
    diagnosis: str
    treatmentId: str | None = None
    confidence: float = Field(ge=0.0, le=1.0)
    isUnclear: bool = False
    nutrientNote: NutrientNote | None = None
    regionLabel: str
    thumbKey: str | None = None
    inferenceSource: str = "demo-preview"


class SyncRequest(BaseModel):
    scans: list[ScanPayload]


class GeminiRequest(BaseModel):
    question: str = Field(min_length=2, max_length=1000)
    crop: str | None = None
    diagnosis: str | None = None
    regionLabel: str | None = None


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "database": "sqlite",
        "totalSyncedScans": count_scans(),
        "geminiConfigured": bool(os.getenv("GEMINI_API_KEY")),
    }


@app.post("/api/sync-scans")
def sync_scans(payload: SyncRequest) -> dict[str, Any]:
    raw_records = [s.model_dump() for s in payload.scans]
    synced_count = upsert_scans(raw_records)
    return {
        "syncedCount": synced_count,
        "syncedAt": datetime.now(timezone.utc).isoformat(),
        "totalStored": count_scans(),
    }


@app.get("/api/scans")
def get_scans(limit: int = Query(default=50, ge=1, le=200)) -> dict[str, Any]:
    rows = list_scans(limit=limit)
    return {"count": len(rows), "scans": rows}


@app.get("/api/alerts")
def alerts(district: str | None = Query(default=None)) -> dict[str, Any]:
    items = get_alerts(district=district)
    return {"district": district, "count": len(items), "alerts": items}


@app.post("/api/gemini-fallback")
async def gemini_fallback(payload: GeminiRequest) -> dict[str, Any]:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="GEMINI_API_KEY is not configured on the backend server.",
        )

    context_parts = [
        "You are AgriMitra, an agricultural assistant for Indian farmers.",
        "Give concise, practical, safety-first advice and always advise consulting local KVK/agri-officers for severe outbreaks.",
    ]
    if payload.crop:
        context_parts.append(f"Crop: {payload.crop}")
    if payload.diagnosis:
        context_parts.append(f"Offline model diagnosis: {payload.diagnosis}")
    if payload.regionLabel:
        context_parts.append(f"Region: {payload.regionLabel}")
    context_parts.append(f"Farmer question: {payload.question}")

    prompt = "\n".join(context_parts)
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            url,
            json={"contents": [{"parts": [{"text": prompt}]}]},
        )

    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Upstream Gemini request failed.")

    data = resp.json()
    text = (
        data.get("candidates", [{}])[0]
        .get("content", {})
        .get("parts", [{}])[0]
        .get("text", "No response returned.")
    )
    return {"answer": text, "source": "gemini-proxy"}
