"""SQLite database helper for AgriMitra sync and hyper-local alerts."""

from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

API_DIR = Path(__file__).resolve().parent
DB_PATH = API_DIR / "agrimitra.db"
SCHEMA_PATH = API_DIR / "schema.sql"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create tables if missing and seed sample district alerts."""
    with get_connection() as conn:
        conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))

        now = datetime.now(timezone.utc).isoformat()
        seed_alerts = [
            (
                "alert-pune-tomato-eb",
                "Pune",
                "Maharashtra",
                "high",
                "Baramati & Shirur blocks",
                "Tomato",
                "Early Blight spike after morning mist",
                "Scout lower canopy leaves after humid mornings and apply preventive neem or mancozeb spray.",
                now,
            ),
            (
                "alert-pune-grape-dm",
                "Pune",
                "Maharashtra",
                "watch",
                "Junnar & Narayangaon",
                "Grape",
                "Downy Mildew watch",
                "Avoid dusk sprinkler irrigation and inspect tender shoots 2–3 days after fog.",
                now,
            ),
            (
                "alert-nashik-grape-dm",
                "Nashik",
                "Maharashtra",
                "high",
                "Niphad & Dindori",
                "Grape",
                "Downy Mildew risk elevated",
                "High humidity forecast over the next 48 hours; prioritize canopy airflow.",
                now,
            ),
            (
                "alert-lucknow-mango-anth",
                "Lucknow",
                "Uttar Pradesh",
                "seasonal",
                "Malihabad belt",
                "Mango",
                "Anthracnose pre-flowering watch",
                "Prune dead twigs and clear fallen leaf litter before humid morning dew increases.",
                now,
            ),
        ]
        conn.executemany(
            """
            INSERT OR IGNORE INTO alerts
              (id, district, state_name, severity, blocks, crop, title, message, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            seed_alerts,
        )
        conn.commit()


def _extract_district(region_label: str) -> str:
    return region_label.split(",")[0].strip() if region_label else "Unknown"


def upsert_scans(records: list[dict[str, Any]]) -> int:
    """Idempotently store synced scans (safe to retry without duplicates)."""
    if not records:
        return 0
    synced_at = datetime.now(timezone.utc).isoformat()
    rows = []
    for rec in records:
        nutrient = rec.get("nutrientNote") or {}
        region_label = rec.get("regionLabel", "Unknown")
        rows.append(
            (
                rec["id"],
                rec["createdAt"],
                synced_at,
                rec["crop"],
                rec["diagnosis"],
                rec.get("treatmentId"),
                float(rec["confidence"]),
                1 if rec.get("isUnclear") else 0,
                nutrient.get("deficiency"),
                nutrient.get("detail"),
                region_label,
                _extract_district(region_label),
                rec.get("thumbKey"),
                rec.get("inferenceSource", "demo-preview"),
            )
        )

    with get_connection() as conn:
        conn.executemany(
            """
            INSERT INTO scans (
                id, created_at, synced_at, crop, diagnosis, treatment_id,
                confidence, is_unclear, nutrient_deficiency, nutrient_detail,
                region_label, district, thumb_key, inference_source
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                synced_at = excluded.synced_at,
                diagnosis = excluded.diagnosis,
                confidence = excluded.confidence,
                nutrient_deficiency = excluded.nutrient_deficiency,
                nutrient_detail = excluded.nutrient_detail
            """,
            rows,
        )
        conn.commit()
    return len(rows)


def list_scans(limit: int = 50) -> list[dict[str, Any]]:
    with get_connection() as conn:
        cur = conn.execute(
            "SELECT * FROM scans ORDER BY created_at DESC LIMIT ?",
            (limit,),
        )
        return [dict(r) for r in cur.fetchall()]


def count_scans() -> int:
    with get_connection() as conn:
        return int(conn.execute("SELECT COUNT(*) FROM scans").fetchone()[0])


def get_alerts(district: str | None = None) -> list[dict[str, Any]]:
    with get_connection() as conn:
        if district:
            cur = conn.execute(
                "SELECT * FROM alerts WHERE LOWER(district) = LOWER(?) ORDER BY updated_at DESC",
                (district.strip(),),
            )
        else:
            cur = conn.execute("SELECT * FROM alerts ORDER BY updated_at DESC")
        return [dict(r) for r in cur.fetchall()]
