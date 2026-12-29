-- AgriMitra SQLite schema for synced offline scans & hyper-local outbreak alerts

CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    synced_at TEXT NOT NULL,
    crop TEXT NOT NULL,
    diagnosis TEXT NOT NULL,
    treatment_id TEXT,
    confidence REAL NOT NULL,
    is_unclear INTEGER NOT NULL DEFAULT 0,
    nutrient_deficiency TEXT,
    nutrient_detail TEXT,
    region_label TEXT NOT NULL,
    district TEXT NOT NULL,
    thumb_key TEXT,
    inference_source TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scans_district ON scans(district);
CREATE INDEX IF NOT EXISTS idx_scans_created_at ON scans(created_at DESC);

CREATE TABLE IF NOT EXISTS alerts (
    id TEXT PRIMARY KEY,
    district TEXT NOT NULL,
    state_name TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('high', 'watch', 'seasonal')),
    blocks TEXT NOT NULL,
    crop TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_alerts_district ON alerts(district);
