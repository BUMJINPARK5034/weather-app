"""SQLite persistence layer for weather and official open-data feeds."""

from __future__ import annotations

import json
import os
import sqlite3
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
SEED_SNAPSHOT_PATH = DATA_DIR / "snapshot.json"
IS_SERVERLESS = bool(os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"))
DB_PATH = Path("/tmp/weather.db") if IS_SERVERLESS else (DATA_DIR / "weather.db")
SNAPSHOT_PATH = Path("/tmp/snapshot.json") if IS_SERVERLESS else SEED_SNAPSHOT_PATH

SCHEMA_SQL = """
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    source TEXT NOT NULL DEFAULT 'preset',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_locations_coords ON locations (lat, lon);

CREATE TABLE IF NOT EXISTS weather_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_id INTEGER NOT NULL,
    fetched_at TEXT NOT NULL,
    temperature_c REAL,
    apparent_c REAL,
    humidity INTEGER,
    wind_speed REAL,
    pressure REAL,
    cloud_cover INTEGER,
    weather_code INTEGER,
    is_day INTEGER,
    precipitation REAL,
    pm10 REAL,
    pm25 REAL,
    ozone REAL,
    weather_json TEXT NOT NULL,
    air_json TEXT,
    FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_weather_loc_time
    ON weather_snapshots (location_id, fetched_at DESC);

CREATE TABLE IF NOT EXISTS earthquakes (
    id TEXT PRIMARY KEY,
    place TEXT NOT NULL,
    magnitude REAL NOT NULL,
    depth_km REAL,
    event_time TEXT NOT NULL,
    url TEXT,
    lat REAL,
    lon REAL,
    fetched_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_eq_time ON earthquakes (event_time DESC);

CREATE TABLE IF NOT EXISTS exchange_rates (
    base_currency TEXT NOT NULL,
    target_currency TEXT NOT NULL,
    rate REAL NOT NULL,
    rate_date TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    PRIMARY KEY (base_currency, target_currency, rate_date)
);

CREATE TABLE IF NOT EXISTS space_weather (
    time_tag TEXT PRIMARY KEY,
    kp_index REAL NOT NULL,
    a_running REAL,
    station_count INTEGER,
    fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ingest_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    status TEXT NOT NULL,
    records_saved INTEGER NOT NULL DEFAULT 0,
    detail TEXT,
    ran_at TEXT NOT NULL
);
"""


def get_connection(db_path: Path = DB_PATH) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=15)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: Path = DB_PATH) -> None:
    with get_connection(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
        count = conn.execute("SELECT COUNT(*) FROM weather_snapshots").fetchone()[0]
        if count == 0 and SEED_SNAPSHOT_PATH.exists():
            _seed_from_snapshot(conn, SEED_SNAPSHOT_PATH)
            conn.commit()


def _seed_from_snapshot(conn: sqlite3.Connection, seed_path: Path) -> None:
    try:
        payload = json.loads(seed_path.read_text(encoding="utf-8"))
    except Exception:
        return

    generated_at = payload.get("generated_at") or ""
    for loc in payload.get("locations", []):
        name = loc.get("name") or "Unknown"
        lat = loc.get("lat")
        lon = loc.get("lon")
        source = loc.get("source") or "station"
        fetched_at = loc.get("fetched_at") or generated_at
        weather_data = loc.get("weather")
        air_data = loc.get("air")
        if lat is None or lon is None or not weather_data:
            continue
        loc_id = find_or_create_location(conn, name, float(lat), float(lon), source, fetched_at)
        save_weather_snapshot(conn, loc_id, fetched_at, weather_data, air_data)

    for eq in payload.get("earthquakes", []):
        if not eq.get("id"):
            continue
        conn.execute(
            """
            INSERT OR IGNORE INTO earthquakes
                (id, place, magnitude, depth_km, event_time, url, lat, lon, fetched_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                eq["id"],
                eq.get("place") or "Unknown",
                float(eq.get("magnitude") or 0),
                eq.get("depth_km"),
                eq.get("event_time") or generated_at,
                eq.get("url"),
                eq.get("lat"),
                eq.get("lon"),
                eq.get("fetched_at") or generated_at,
            ),
        )

    for rate in payload.get("exchange_rates", []):
        conn.execute(
            """
            INSERT OR IGNORE INTO exchange_rates
                (base_currency, target_currency, rate, rate_date, fetched_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                rate.get("base_currency") or "USD",
                rate["target_currency"],
                float(rate["rate"]),
                rate["rate_date"],
                rate.get("fetched_at") or generated_at,
            ),
        )

    for sw in payload.get("space_weather", []):
        conn.execute(
            """
            INSERT OR IGNORE INTO space_weather
                (time_tag, kp_index, a_running, station_count, fetched_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                sw["time_tag"],
                float(sw["kp_index"]),
                sw.get("a_running"),
                sw.get("station_count"),
                sw.get("fetched_at") or generated_at,
            ),
        )

    for run in payload.get("ingest_runs", []):
        log_ingest_run(
            conn,
            run.get("source") or "snapshot-seed",
            run.get("status") or "ok",
            int(run.get("records_saved") or 0),
            run.get("detail") or "seeded from snapshot.json",
            run.get("ran_at") or generated_at,
        )


def find_or_create_location(
    conn: sqlite3.Connection,
    name: str,
    lat: float,
    lon: float,
    source: str,
    now_iso: str,
) -> int:
    # Match locations within ~2km (0.02 deg)
    row = conn.execute(
        """
        SELECT id, name FROM locations
        WHERE ABS(lat - ?) < 0.02 AND ABS(lon - ?) < 0.02
        ORDER BY updated_at DESC
        LIMIT 1
        """,
        (lat, lon),
    ).fetchone()

    if row:
        new_name = name if name and not name.startswith("위도 ") else row["name"]
        conn.execute(
            "UPDATE locations SET name = ?, source = ?, updated_at = ? WHERE id = ?",
            (new_name, source, now_iso, row["id"]),
        )
        return int(row["id"])

    cur = conn.execute(
        """
        INSERT INTO locations (name, lat, lon, source, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (name, lat, lon, source, now_iso, now_iso),
    )
    return int(cur.lastrowid)


def save_weather_snapshot(
    conn: sqlite3.Connection,
    location_id: int,
    fetched_at: str,
    weather_data: dict[str, Any],
    air_data: dict[str, Any] | None,
) -> int:
    current = weather_data.get("current", {})
    air_cur = (air_data or {}).get("current", {})
    cur = conn.execute(
        """
        INSERT INTO weather_snapshots (
            location_id, fetched_at, temperature_c, apparent_c, humidity,
            wind_speed, pressure, cloud_cover, weather_code, is_day,
            precipitation, pm10, pm25, ozone, weather_json, air_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            location_id,
            fetched_at,
            current.get("temperature_2m"),
            current.get("apparent_temperature"),
            current.get("relative_humidity_2m"),
            current.get("wind_speed_10m"),
            current.get("surface_pressure"),
            current.get("cloud_cover"),
            current.get("weather_code"),
            current.get("is_day"),
            current.get("precipitation"),
            air_cur.get("pm10"),
            air_cur.get("pm2_5"),
            air_cur.get("ozone"),
            json.dumps(weather_data, ensure_ascii=False),
            json.dumps(air_data, ensure_ascii=False) if air_data else None,
        ),
    )
    return int(cur.lastrowid)


def log_ingest_run(
    conn: sqlite3.Connection,
    source: str,
    status: str,
    records_saved: int,
    detail: str,
    ran_at: str,
) -> None:
    conn.execute(
        """
        INSERT INTO ingest_runs (source, status, records_saved, detail, ran_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (source, status, records_saved, detail, ran_at),
    )
