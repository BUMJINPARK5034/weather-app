"""Keyless official open-data ingestion service (Open-Meteo, USGS, ECB/Frankfurter, NOAA SWPC)."""

from __future__ import annotations

import json
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from backend.db import (
    DB_PATH,
    SNAPSHOT_PATH,
    find_or_create_location,
    get_connection,
    init_db,
    log_ingest_run,
    save_weather_snapshot,
)

USER_AGENT = "LocationWeatherBackend/1.0 (+https://github.com/BUMJINPARK5034/weather-app)"

DEFAULT_STATIONS = [
    {"name": "서울특별시", "lat": 37.5665, "lon": 126.9780},
    {"name": "부산광역시", "lat": 35.1796, "lon": 129.0756},
    {"name": "제주시", "lat": 33.4996, "lon": 126.5312},
    {"name": "인천광역시", "lat": 37.4563, "lon": 126.7052},
    {"name": "대구광역시", "lat": 35.8714, "lon": 128.6014},
    {"name": "도쿄", "lat": 35.6762, "lon": 139.6503},
]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def fetch_json(url: str, timeout: int = 12) -> Any:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw)


def reverse_geocode_ko(lat: float, lon: float) -> str:
    try:
        url = (
            "https://api.bigdatacloud.net/data/reverse-geocode-client"
            f"?latitude={urllib.parse.quote(str(lat))}"
            f"&longitude={urllib.parse.quote(str(lon))}"
            "&localityLanguage=ko"
        )
        data = fetch_json(url, timeout=8)
        parts = []
        for key in ("principalSubdivision", "city", "locality"):
            val = data.get(key)
            if val and val not in parts:
                parts.append(val)
        if parts:
            return " ".join(parts[:2])
        if data.get("countryName"):
            return str(data["countryName"])
    except Exception:
        pass
    return f"위도 {lat:.2f}, 경도 {lon:.2f}"


def fetch_open_meteo_for_coords(lat: float, lon: float) -> tuple[dict[str, Any], dict[str, Any] | None]:
    weather_url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
        "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,"
        "precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m"
        "&hourly=temperature_2m,weather_code,precipitation_probability,is_day"
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,"
        "uv_index_max,precipitation_probability_max"
        "&wind_speed_unit=ms&timezone=auto&forecast_days=7"
    )
    air_url = (
        f"https://air-quality-api.open-meteo.com/v1/air-quality?latitude={lat}&longitude={lon}"
        "&current=pm10,pm2_5,ozone,nitrogen_dioxide&timezone=auto"
    )

    weather_data = fetch_json(weather_url, timeout=12)
    air_data = None
    try:
        air_data = fetch_json(air_url, timeout=10)
    except Exception:
        air_data = None
    return weather_data, air_data


def ingest_location_weather(
    lat: float,
    lon: float,
    name: str | None = None,
    source: str = "gps",
    db_path: Path = DB_PATH,
) -> dict[str, Any]:
    init_db(db_path)
    now_iso = utc_now_iso()
    resolved_name = name.strip() if name and name.strip() else reverse_geocode_ko(lat, lon)
    weather_data, air_data = fetch_open_meteo_for_coords(lat, lon)

    with get_connection(db_path) as conn:
        loc_id = find_or_create_location(conn, resolved_name, lat, lon, source, now_iso)
        snap_id = save_weather_snapshot(conn, loc_id, now_iso, weather_data, air_data)
        log_ingest_run(
            conn,
            f"open-meteo:{resolved_name}",
            "ok",
            1,
            f"snapshot_id={snap_id}",
            now_iso,
        )
        conn.commit()

    return {
        "location_id": loc_id,
        "name": resolved_name,
        "lat": lat,
        "lon": lon,
        "source": source,
        "fetched_at": now_iso,
        "weather": weather_data,
        "air": air_data,
    }


def ingest_usgs_earthquakes(db_path: Path = DB_PATH) -> int:
    url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson"
    now_iso = utc_now_iso()
    data = fetch_json(url, timeout=12)
    features = data.get("features", [])[:25]
    saved = 0

    with get_connection(db_path) as conn:
        for feat in features:
            eq_id = feat.get("id")
            props = feat.get("properties") or {}
            coords = (feat.get("geometry") or {}).get("coordinates") or [None, None, None]
            mag = props.get("mag")
            place = props.get("place") or "Unknown location"
            ts_ms = props.get("time")
            if not eq_id or mag is None or ts_ms is None:
                continue
            event_time = datetime.fromtimestamp(ts_ms / 1000.0, tz=timezone.utc).isoformat(timespec="seconds")
            conn.execute(
                """
                INSERT INTO earthquakes (id, place, magnitude, depth_km, event_time, url, lat, lon, fetched_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    place = excluded.place,
                    magnitude = excluded.magnitude,
                    depth_km = excluded.depth_km,
                    event_time = excluded.event_time,
                    url = excluded.url,
                    fetched_at = excluded.fetched_at
                """,
                (
                    eq_id,
                    place,
                    float(mag),
                    float(coords[2]) if len(coords) > 2 and coords[2] is not None else None,
                    event_time,
                    props.get("url"),
                    float(coords[1]) if len(coords) > 1 and coords[1] is not None else None,
                    float(coords[0]) if len(coords) > 0 and coords[0] is not None else None,
                    now_iso,
                ),
            )
            saved += 1
        log_ingest_run(conn, "usgs-earthquakes", "ok", saved, "M2.5+ 24h feed", now_iso)
        conn.commit()
    return saved


def ingest_exchange_rates(db_path: Path = DB_PATH) -> int:
    url = "https://api.frankfurter.app/latest?from=USD&to=KRW,JPY,EUR,CNY,GBP,AUD,CAD,CHF"
    now_iso = utc_now_iso()
    data = fetch_json(url, timeout=12)
    base = data.get("base", "USD")
    rate_date = data.get("date", now_iso[:10])
    rates = data.get("rates") or {}
    saved = 0

    with get_connection(db_path) as conn:
        for target, val in rates.items():
            conn.execute(
                """
                INSERT INTO exchange_rates (base_currency, target_currency, rate, rate_date, fetched_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(base_currency, target_currency, rate_date) DO UPDATE SET
                    rate = excluded.rate,
                    fetched_at = excluded.fetched_at
                """,
                (base, target, float(val), rate_date, now_iso),
            )
            saved += 1
        log_ingest_run(conn, "frankfurter-ecb-rates", "ok", saved, f"base={base} date={rate_date}", now_iso)
        conn.commit()
    return saved


def ingest_space_weather(db_path: Path = DB_PATH) -> int:
    url = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"
    now_iso = utc_now_iso()
    rows = fetch_json(url, timeout=12)
    if not isinstance(rows, list) or not rows:
        return 0

    data_rows = rows[1:][-16:] if isinstance(rows[0], list) else rows[-16:]
    saved = 0

    with get_connection(db_path) as conn:
        for row in data_rows:
            if isinstance(row, dict):
                time_tag = str(row.get("time_tag") or "")
                kp_raw = row.get("Kp")
                a_raw = row.get("a_running")
                st_raw = row.get("station_count")
            elif isinstance(row, list) and len(row) >= 2:
                time_tag = str(row[0])
                kp_raw = row[1]
                a_raw = row[2] if len(row) > 2 else None
                st_raw = row[3] if len(row) > 3 else None
            else:
                continue

            if not time_tag:
                continue
            try:
                kp = float(kp_raw)
            except (TypeError, ValueError):
                continue
            a_run = float(a_raw) if a_raw not in (None, "") else None
            stations = int(st_raw) if st_raw not in (None, "") else None
            conn.execute(
                """
                INSERT INTO space_weather (time_tag, kp_index, a_running, station_count, fetched_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(time_tag) DO UPDATE SET
                    kp_index = excluded.kp_index,
                    a_running = excluded.a_running,
                    station_count = excluded.station_count,
                    fetched_at = excluded.fetched_at
                """,
                (time_tag, kp, a_run, stations, now_iso),
            )
            saved += 1
        log_ingest_run(conn, "noaa-swpc-kp-index", "ok", saved, "Planetary K-index", now_iso)
        conn.commit()
    return saved


def build_snapshot_payload(db_path: Path = DB_PATH) -> dict[str, Any]:
    with get_connection(db_path) as conn:
        loc_rows = conn.execute(
            """
            SELECT l.id, l.name, l.lat, l.lon, l.source, l.updated_at,
                   ws.fetched_at, ws.temperature_c, ws.apparent_c, ws.humidity,
                   ws.wind_speed, ws.pressure, ws.cloud_cover, ws.weather_code,
                   ws.is_day, ws.precipitation, ws.pm10, ws.pm25, ws.ozone,
                   ws.weather_json, ws.air_json
            FROM locations l
            JOIN weather_snapshots ws ON ws.id = (
                SELECT id FROM weather_snapshots
                WHERE location_id = l.id
                ORDER BY fetched_at DESC, id DESC
                LIMIT 1
            )
            ORDER BY l.updated_at DESC
            """
        ).fetchall()

        locations = []
        for r in loc_rows:
            locations.append({
                "id": r["id"],
                "name": r["name"],
                "lat": r["lat"],
                "lon": r["lon"],
                "source": r["source"],
                "fetched_at": r["fetched_at"],
                "summary": {
                    "temperature_c": r["temperature_c"],
                    "apparent_c": r["apparent_c"],
                    "humidity": r["humidity"],
                    "wind_speed": r["wind_speed"],
                    "weather_code": r["weather_code"],
                    "is_day": r["is_day"],
                    "pm10": r["pm10"],
                    "pm25": r["pm25"],
                    "ozone": r["ozone"],
                },
                "weather": json.loads(r["weather_json"]),
                "air": json.loads(r["air_json"]) if r["air_json"] else None,
            })

        eq_rows = conn.execute(
            """
            SELECT id, place, magnitude, depth_km, event_time, url, lat, lon, fetched_at
            FROM earthquakes
            ORDER BY event_time DESC
            LIMIT 12
            """
        ).fetchall()

        rate_rows = conn.execute(
            """
            SELECT base_currency, target_currency, rate, rate_date, fetched_at
            FROM exchange_rates
            WHERE rate_date = (SELECT MAX(rate_date) FROM exchange_rates)
            ORDER BY target_currency ASC
            """
        ).fetchall()

        sw_rows = conn.execute(
            """
            SELECT time_tag, kp_index, a_running, station_count, fetched_at
            FROM space_weather
            ORDER BY time_tag DESC
            LIMIT 8
            """
        ).fetchall()

        run_rows = conn.execute(
            """
            SELECT source, status, records_saved, detail, ran_at
            FROM ingest_runs
            ORDER BY id DESC
            LIMIT 12
            """
        ).fetchall()

        counts = {
            "locations": conn.execute("SELECT COUNT(*) FROM locations").fetchone()[0],
            "weather_snapshots": conn.execute("SELECT COUNT(*) FROM weather_snapshots").fetchone()[0],
            "earthquakes": conn.execute("SELECT COUNT(*) FROM earthquakes").fetchone()[0],
            "exchange_rates": conn.execute("SELECT COUNT(*) FROM exchange_rates").fetchone()[0],
            "space_weather": conn.execute("SELECT COUNT(*) FROM space_weather").fetchone()[0],
        }

    return {
        "generated_at": utc_now_iso(),
        "counts": counts,
        "locations": locations,
        "earthquakes": [dict(r) for r in eq_rows],
        "exchange_rates": [dict(r) for r in rate_rows],
        "space_weather": [dict(r) for r in sw_rows],
        "ingest_runs": [dict(r) for r in run_rows],
    }


def export_snapshot(db_path: Path = DB_PATH, snapshot_path: Path = SNAPSHOT_PATH) -> dict[str, Any]:
    payload = build_snapshot_payload(db_path)
    snapshot_path.parent.mkdir(parents=True, exist_ok=True)
    snapshot_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return payload


def run_full_ingestion(db_path: Path = DB_PATH, snapshot_path: Path = SNAPSHOT_PATH) -> dict[str, Any]:
    init_db(db_path)
    results: dict[str, Any] = {"stations": 0, "earthquakes": 0, "exchange_rates": 0, "space_weather": 0, "errors": []}

    for st in DEFAULT_STATIONS:
        try:
            ingest_location_weather(st["lat"], st["lon"], st["name"], source="station", db_path=db_path)
            results["stations"] += 1
        except Exception as exc:
            now_iso = utc_now_iso()
            with get_connection(db_path) as conn:
                log_ingest_run(conn, f"open-meteo:{st['name']}", "error", 0, str(exc), now_iso)
                conn.commit()
            results["errors"].append(f"{st['name']}: {exc}")

    for key, fn in (
        ("earthquakes", ingest_usgs_earthquakes),
        ("exchange_rates", ingest_exchange_rates),
        ("space_weather", ingest_space_weather),
    ):
        try:
            results[key] = fn(db_path)
        except Exception as exc:
            now_iso = utc_now_iso()
            with get_connection(db_path) as conn:
                log_ingest_run(conn, key, "error", 0, str(exc), now_iso)
                conn.commit()
            results["errors"].append(f"{key}: {exc}")

    snapshot = export_snapshot(db_path, snapshot_path)
    results["counts"] = snapshot["counts"]
    results["generated_at"] = snapshot["generated_at"]
    return results


if __name__ == "__main__":
    summary = run_full_ingestion()
    print(json.dumps(summary, ensure_ascii=False, indent=2))
