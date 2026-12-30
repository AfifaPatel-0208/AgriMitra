"""AgriMitra FastAPI + SQLite backend.

Provides:
- POST /api/sync-scans       Idempotent sync endpoint for offline IndexedDB queues
- GET  /api/scans            Inspect synced scans stored in SQLite
- GET  /api/alerts           Hyper-local district outbreak alerts
- POST /api/gemini-fallback  Rate-limited, cached, circuit-broken Gemini proxy
"""

from __future__ import annotations

import asyncio
import os
import random
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from database import count_scans, get_alerts, init_db, list_scans, upsert_scans
from resilience import CircuitBreaker, CooldownTracker, SlidingWindowRateLimiter, TTLCache


def _load_local_env() -> None:
    """Zero-dependency loader for api/.env (never overrides existing env vars)."""
    env_path = Path(__file__).resolve().parent / ".env"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_local_env()

# Tuneable limits for protecting the Gemini API key under 100+ simultaneous users
PER_IP_RPM = int(os.getenv("RATE_LIMIT_PER_MINUTE", "10"))
GLOBAL_RPM = int(os.getenv("GLOBAL_RPM_LIMIT", "60"))
PER_IP_COOLDOWN_SECONDS = float(os.getenv("PER_IP_COOLDOWN_SECONDS", "5.0"))
API_KEY_COOLDOWN_SECONDS = float(os.getenv("API_KEY_COOLDOWN_SECONDS", "1.0"))
MAX_CONCURRENT_GEMINI = int(os.getenv("MAX_CONCURRENT_GEMINI", "10"))
QUEUE_WAIT_SECONDS = float(os.getenv("QUEUE_WAIT_SECONDS", "8.0"))
CACHE_TTL_SECONDS = float(os.getenv("CACHE_TTL_SECONDS", "600"))
MAX_RETRIES = int(os.getenv("GEMINI_MAX_RETRIES", "2"))

ip_limiter = SlidingWindowRateLimiter(max_requests=PER_IP_RPM, window_seconds=60.0)
global_limiter = SlidingWindowRateLimiter(max_requests=GLOBAL_RPM, window_seconds=60.0)
ip_cooldown = CooldownTracker(cooldown_seconds=PER_IP_COOLDOWN_SECONDS)
key_cooldown = CooldownTracker(cooldown_seconds=API_KEY_COOLDOWN_SECONDS)
response_cache = TTLCache(max_items=500, ttl_seconds=CACHE_TTL_SECONDS)
circuit_breaker = CircuitBreaker(failure_threshold=5, reset_timeout=30.0)
gemini_semaphore = asyncio.Semaphore(MAX_CONCURRENT_GEMINI)

_http_client: httpx.AsyncClient | None = None
_in_flight = 0
_in_flight_lock = asyncio.Lock()


@asynccontextmanager
async def lifespan(_: FastAPI):
    global _http_client
    init_db()
    _http_client = httpx.AsyncClient(
        timeout=httpx.Timeout(30.0, connect=5.0),
        limits=httpx.Limits(max_connections=30, max_keepalive_connections=15),
    )
    yield
    if _http_client is not None:
        await _http_client.aclose()
        _http_client = None


app = FastAPI(
    title="AgriMitra Sync & Advisory API",
    version="0.2.0",
    description=(
        "Lightweight FastAPI + SQLite backend for offline-first scan sync, "
        "regional alerts, and a rate-limited/cached Gemini fallback proxy."
    ),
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


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "database": "sqlite",
        "totalSyncedScans": count_scans(),
        "geminiConfigured": bool(os.getenv("GEMINI_API_KEY")),
        "geminiModel": os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
        "protection": {
            "perIpRpm": PER_IP_RPM,
            "globalRpm": GLOBAL_RPM,
            "perIpCooldownSeconds": PER_IP_COOLDOWN_SECONDS,
            "apiKeyCooldownSeconds": API_KEY_COOLDOWN_SECONDS,
            "maxConcurrent": MAX_CONCURRENT_GEMINI,
            "inFlight": _in_flight,
            "cacheEntries": response_cache.size(),
            "circuitBreaker": circuit_breaker.status(),
        },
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
async def gemini_fallback(payload: GeminiRequest, request: Request) -> dict[str, Any]:
    global _in_flight

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="GEMINI_API_KEY is not configured on the backend server.",
        )

    # 1) Serve repeated identical questions from TTL cache (0 API calls, instant)
    cache_key = TTLCache.make_key(payload.crop, payload.diagnosis, payload.regionLabel, payload.question)
    cached = await response_cache.get(cache_key)
    if cached is not None:
        return {**cached, "cached": True}

    # 2) Per-IP cooldown (prevents rapid double-tap / spam) + sliding-window RPM
    ip = _client_ip(request)
    cool_ip, wait_ip = await ip_cooldown.check_and_mark(ip)
    if not cool_ip:
        raise HTTPException(
            status_code=429,
            detail=f"Cooling down — please wait {wait_ip}s before asking again.",
            headers={"Retry-After": str(wait_ip)},
        )

    allowed_ip, retry_ip = await ip_limiter.allow(ip)
    if not allowed_ip:
        raise HTTPException(
            status_code=429,
            detail=f"Too many requests from your device. Please wait {retry_ip}s or use your saved offline plan.",
            headers={"Retry-After": str(retry_ip)},
        )

    # 3) Global API key cooldown + RPM budget across 100+ simultaneous users
    cool_key, wait_key = await key_cooldown.check_and_mark("gemini_key")
    if not cool_key:
        await asyncio.sleep(min(wait_key, API_KEY_COOLDOWN_SECONDS))

    allowed_global, retry_global = await global_limiter.allow("global")
    if not allowed_global:
        raise HTTPException(
            status_code=429,
            detail=f"AI advisor is busy right now. Please retry in {retry_global}s; your offline KB plan remains available.",
            headers={"Retry-After": str(retry_global)},
        )

    # 4) Fail fast when circuit breaker is open
    if await circuit_breaker.is_open():
        raise HTTPException(
            status_code=503,
            detail="AI advisor is temporarily cooling down after upstream errors. Please use your verified offline KB plan.",
            headers={"Retry-After": "30"},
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

    model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    prompt = "\n".join(context_parts)
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"

    # 5) Bound simultaneous in-flight Gemini calls using a semaphore + wait timeout
    try:
        await asyncio.wait_for(gemini_semaphore.acquire(), timeout=QUEUE_WAIT_SECONDS)
    except asyncio.TimeoutError:
        raise HTTPException(
            status_code=429,
            detail="Too many simultaneous AI requests. Please retry in a few seconds; offline KB remains ready.",
            headers={"Retry-After": "5"},
        )

    client = _http_client
    try:
        if client is None:
            raise HTTPException(status_code=503, detail="HTTP client not initialized.")

        async with _in_flight_lock:
            _in_flight += 1

        # 6) Exponential backoff + jitter on transient 429/5xx responses
        last_status = 502
        for attempt in range(MAX_RETRIES + 1):
            try:
                resp = await client.post(
                    url,
                    json={"contents": [{"parts": [{"text": prompt}]}]},
                )
            except httpx.HTTPError:
                last_status = 502
                if attempt < MAX_RETRIES:
                    await asyncio.sleep((0.6 * (2 ** attempt)) + random.uniform(0.0, 0.3))
                    continue
                await circuit_breaker.record_failure()
                raise HTTPException(
                    status_code=502,
                    detail="Upstream Gemini connection failed. Please retry or use your offline KB plan.",
                )

            if resp.status_code == 200:
                await circuit_breaker.record_success()
                data = resp.json()
                text = (
                    data.get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "No response returned.")
                )
                result = {"answer": text, "model": model, "source": "gemini-proxy"}
                await response_cache.set(cache_key, result)
                return {**result, "cached": False}

            last_status = resp.status_code
            if resp.status_code in {429, 500, 502, 503, 504} and attempt < MAX_RETRIES:
                retry_after = resp.headers.get("retry-after")
                delay = float(retry_after) if (retry_after and retry_after.isdigit()) else (0.8 * (2 ** attempt))
                await asyncio.sleep(min(delay, 4.0) + random.uniform(0.0, 0.3))
                continue

            break

        await circuit_breaker.record_failure()
        raise HTTPException(
            status_code=429 if last_status == 429 else 502,
            detail="Upstream Gemini service is rate-limited or unavailable. Please use your offline KB plan.",
        )
    finally:
        async with _in_flight_lock:
            _in_flight = max(0, _in_flight - 1)
        gemini_semaphore.release()
