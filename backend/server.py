"""Threaded HTTP server & REST API backed by SQLite for weather-app."""

from __future__ import annotations

import argparse
import json
import mimetypes
import threading
import urllib.parse
from datetime import datetime, timedelta, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from backend.db import DB_PATH, ROOT_DIR, SNAPSHOT_PATH, get_connection, init_db
from backend.ingest import (
    export_snapshot,
    fetch_json,
    ingest_location_weather,
    run_full_ingestion,
)

INGEST_LOCK = threading.Lock()
CACHE_TTL_MINUTES = 10


def parse_iso(ts: str) -> datetime | None:
    try:
        return datetime.fromisoformat(ts)
    except Exception:
        return None


def get_cached_weather(lat: float, lon: float, force: bool = False) -> dict[str, Any] | None:
    if force:
        return None
    with get_connection(DB_PATH) as conn:
        row = conn.execute(
            """
            SELECT l.id AS location_id, l.name, l.lat, l.lon, l.source,
                   ws.id AS snapshot_id, ws.fetched_at, ws.weather_json, ws.air_json
            FROM locations l
            JOIN weather_snapshots ws ON ws.location_id = l.id
            WHERE ABS(l.lat - ?) < 0.02 AND ABS(l.lon - ?) < 0.02
            ORDER BY ws.fetched_at DESC, ws.id DESC
            LIMIT 1
            """,
            (lat, lon),
        ).fetchone()
        if not row:
            return None

        fetched_dt = parse_iso(row["fetched_at"])
        if not fetched_dt:
            return None
        if datetime.now(timezone.utc) - fetched_dt > timedelta(minutes=CACHE_TTL_MINUTES):
            return None

        return {
            "location_id": row["location_id"],
            "name": row["name"],
            "lat": row["lat"],
            "lon": row["lon"],
            "source": row["source"],
            "fetched_at": row["fetched_at"],
            "weather": json.loads(row["weather_json"]),
            "air": json.loads(row["air_json"]) if row["air_json"] else None,
        }


def get_location_history(location_id: int, limit: int = 8) -> list[dict[str, Any]]:
    with get_connection(DB_PATH) as conn:
        rows = conn.execute(
            """
            SELECT fetched_at, temperature_c, apparent_c, humidity, wind_speed,
                   pressure, weather_code, pm10, pm25
            FROM weather_snapshots
            WHERE location_id = ?
            ORDER BY fetched_at DESC, id DESC
            LIMIT ?
            """,
            (location_id, limit),
        ).fetchall()
    return [dict(r) for r in rows]


def get_db_counts_and_runs() -> dict[str, Any]:
    with get_connection(DB_PATH) as conn:
        counts = {
            "locations": conn.execute("SELECT COUNT(*) FROM locations").fetchone()[0],
            "weather_snapshots": conn.execute("SELECT COUNT(*) FROM weather_snapshots").fetchone()[0],
            "earthquakes": conn.execute("SELECT COUNT(*) FROM earthquakes").fetchone()[0],
            "exchange_rates": conn.execute("SELECT COUNT(*) FROM exchange_rates").fetchone()[0],
            "space_weather": conn.execute("SELECT COUNT(*) FROM space_weather").fetchone()[0],
        }
        runs = [
            dict(r)
            for r in conn.execute(
                "SELECT source, status, records_saved, detail, ran_at FROM ingest_runs ORDER BY id DESC LIMIT 12"
            ).fetchall()
        ]
    return {"counts": counts, "ingest_runs": runs}


def get_persisted_locations() -> list[dict[str, Any]]:
    with get_connection(DB_PATH) as conn:
        rows = conn.execute(
            """
            SELECT l.id, l.name, l.lat, l.lon, l.source, l.updated_at,
                   ws.fetched_at, ws.temperature_c, ws.apparent_c, ws.humidity,
                   ws.wind_speed, ws.weather_code, ws.is_day, ws.pm10, ws.pm25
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
    return [dict(r) for r in rows]


def get_extras_payload() -> dict[str, Any]:
    with get_connection(DB_PATH) as conn:
        earthquakes = [
            dict(r)
            for r in conn.execute(
                """
                SELECT id, place, magnitude, depth_km, event_time, url, lat, lon, fetched_at
                FROM earthquakes
                ORDER BY event_time DESC
                LIMIT 12
                """
            ).fetchall()
        ]
        exchange_rates = [
            dict(r)
            for r in conn.execute(
                """
                SELECT base_currency, target_currency, rate, rate_date, fetched_at
                FROM exchange_rates
                WHERE rate_date = (SELECT MAX(rate_date) FROM exchange_rates)
                ORDER BY target_currency ASC
                """
            ).fetchall()
        ]
        space_weather = [
            dict(r)
            for r in conn.execute(
                """
                SELECT time_tag, kp_index, a_running, station_count, fetched_at
                FROM space_weather
                ORDER BY time_tag DESC
                LIMIT 8
                """
            ).fetchall()
        ]
    meta = get_db_counts_and_runs()
    return {
        "counts": meta["counts"],
        "ingest_runs": meta["ingest_runs"],
        "earthquakes": earthquakes,
        "exchange_rates": exchange_rates,
        "space_weather": space_weather,
    }


class WeatherRequestHandler(BaseHTTPRequestHandler):
    server_version = "WeatherBackend/1.0"

    def log_message(self, format: str, *args: Any) -> None:
        # Clean concise log
        print(f"[{self.log_date_time_string()}] {format % args}")

    def send_json(self, status: int, payload: Any) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def _ensure_db(self) -> None:
        if not DB_PATH.exists():
            with INGEST_LOCK:
                init_db(DB_PATH)
        else:
            init_db(DB_PATH)

    def _parse_target(self) -> tuple[str, dict[str, list[str]]]:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)
        if path in ("/api/index", "/api/index.py") and "route" in query:
            route_val = query.pop("route")[0].lstrip("/")
            path = f"/api/{route_val}"
        return path, query

    def do_GET(self) -> None:
        self._ensure_db()
        path, query = self._parse_target()

        if path == "/api/health":
            meta = get_db_counts_and_runs()
            self.send_json(HTTPStatus.OK, {
                "status": "ok",
                "backend": "python-sqlite",
                "db_path": str(DB_PATH.name),
                **meta,
            })
            return

        if path == "/api/locations":
            self.send_json(HTTPStatus.OK, {"locations": get_persisted_locations()})
            return

        if path == "/api/extras":
            self.send_json(HTTPStatus.OK, get_extras_payload())
            return

        if path == "/api/search":
            q = (query.get("q") or [""])[0].strip()
            if not q:
                self.send_json(HTTPStatus.OK, {"results": []})
                return
            try:
                url = (
                    "https://geocoding-api.open-meteo.com/v1/search"
                    f"?name={urllib.parse.quote(q)}&count=6&language=ko&format=json"
                )
                data = fetch_json(url, timeout=10)
                self.send_json(HTTPStatus.OK, {"results": data.get("results") or []})
            except Exception as exc:
                self.send_json(HTTPStatus.BAD_GATEWAY, {"error": str(exc), "results": []})
            return

        if path == "/api/weather":
            try:
                lat = float((query.get("lat") or [""])[0])
                lon = float((query.get("lon") or [""])[0])
            except ValueError:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "유효한 lat, lon 파라미터가 필요합니다."})
                return

            name = (query.get("name") or [None])[0]
            source = (query.get("source") or ["gps"])[0]
            force = (query.get("force") or ["0"])[0] in ("1", "true", "yes")

            try:
                cached = get_cached_weather(lat, lon, force=force)
                if cached:
                    history = get_location_history(cached["location_id"])
                    self.send_json(HTTPStatus.OK, {
                        "mode": "db-cache",
                        **cached,
                        "history": history,
                    })
                    return

                with INGEST_LOCK:
                    ingested = ingest_location_weather(lat, lon, name=name, source=source, db_path=DB_PATH)
                    export_snapshot(DB_PATH, SNAPSHOT_PATH)

                history = get_location_history(ingested["location_id"])
                self.send_json(HTTPStatus.OK, {
                    "mode": "live-ingested",
                    **ingested,
                    "history": history,
                })
            except Exception as exc:
                self.send_json(HTTPStatus.BAD_GATEWAY, {"error": f"기상 데이터 조회/적재 실패: {exc}"})
            return

        self.serve_static(path)

    def do_POST(self) -> None:
        self._ensure_db()
        path, _ = self._parse_target()
        if path == "/api/ingest":
            with INGEST_LOCK:
                summary = run_full_ingestion(DB_PATH, SNAPSHOT_PATH)
            payload = {"summary": summary, **get_extras_payload(), "locations": get_persisted_locations()}
            self.send_json(HTTPStatus.OK, payload)
            return

        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Unknown endpoint"})

    def serve_static(self, req_path: str) -> None:
        rel = "index.html" if req_path in ("", "/") else req_path.lstrip("/")
        # Block access to backend internals or database file directly
        if rel.startswith(("backend/", "api/")) or rel.endswith((".db", ".db-wal", ".db-shm")):
            self.send_error(HTTPStatus.FORBIDDEN, "Forbidden")
            return

        target = (ROOT_DIR / rel).resolve()
        if ROOT_DIR.resolve() not in target.parents and target != ROOT_DIR.resolve():
            self.send_error(HTTPStatus.FORBIDDEN, "Forbidden")
            return
        if not target.exists() or not target.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "Not Found")
            return

        ctype, _ = mimetypes.guess_type(str(target))
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype = f"{ctype}; charset=utf-8"

        data = target.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main() -> None:
    parser = argparse.ArgumentParser(description="Weather App Backend Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--no-seed", action="store_true", help="Skip initial ingestion check")
    args = parser.parse_args()

    init_db(DB_PATH)
    if not args.no_seed:
        meta = get_db_counts_and_runs()
        if meta["counts"]["weather_snapshots"] == 0:
            print("Initial DB is empty. Running keyless official open-data ingestion...")
            run_full_ingestion(DB_PATH, SNAPSHOT_PATH)

    httpd = ThreadingHTTPServer((args.host, args.port), WeatherRequestHandler)
    print(f"Weather Backend Server running at http://{args.host}:{args.port}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        httpd.server_close()


if __name__ == "__main__":
    main()
