# AgriMitra Backend API (FastAPI + SQLite)

Lightweight sync server for the offline-first AgriMitra PWA.

## Endpoints
- `GET /health` — Server + SQLite status
- `POST /api/sync-scans` — Idempotently stores queued offline scans from IndexedDB
- `GET /api/scans` — Lists synced scans stored in SQLite
- `GET /api/alerts?district=Pune` — Returns hyper-local district outbreak alerts
- `POST /api/gemini-fallback` — Optional server-side Gemini proxy (keeps `GEMINI_API_KEY` secret)

## Run locally
```bash
cd api
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Interactive API docs: `http://127.0.0.1:8000/docs`
