# 내 위치 날씨 & 오픈데이터 플랫폼

브라우저 Geolocation API와 **API 키가 필요 없는 공식 오픈데이터**를 백엔드(Python + SQLite)에서 수집·적재하고 프론트엔드와 통신하는 날씨·공공데이터 대시보드입니다.

## 아키텍처
- **백엔드 (`backend/`)**
  - `db.py`: SQLite(`data/weather.db`) 스키마 및 저장소 (`locations`, `weather_snapshots`, `earthquakes`, `exchange_rates`, `space_weather`, `ingest_runs`)
  - `ingest.py`: 키 없이 호출 가능한 공식 오픈데이터 수집·적재 및 `data/snapshot.json` 내보내기
  - `server.py`: 정적 파일 서빙 + REST API (`/api/health`, `/api/weather`, `/api/locations`, `/api/extras`, `/api/search`, `POST /api/ingest`)
- **프론트엔드 (`index.html`, `style.css`, `app.js`)**
  - 백엔드 실행 시 `/api/*` 엔드포인트와 통신하여 SQLite 적재 데이터를 조회·갱신
  - GitHub Pages 등 정적 호스팅 시 `data/snapshot.json` + 브라우저 실시간 API 폴백 지원

## 수집하는 무인증(Keyless) 공식 데이터
1. **Open-Meteo Forecast & Air Quality API** — 실시간 날씨, 24시간/7일 예보, UV, 미세먼지(PM10/PM2.5), 오존
2. **USGS Earthquake Hazards Program** — 최근 24시간 전 세계 M2.5+ 공식 지진 피드
3. **ECB / Frankfurter API** — 유럽중앙은행 공식 기준 환율 (`USD → KRW, EUR, JPY, GBP, CNY`)
4. **NOAA SWPC Planetary K-index** — 미국 해양대기청(NOAA) 우주기상 지자기 지수
5. **BigDataCloud Reverse Geocoding** — 브라우저 GPS 위경도 → 한국어 지역명 변환

## 로컬 백엔드 실행 방법
```bash
# 1. 공식 오픈데이터 최초 수집 및 SQLite 적재
python -m backend.ingest

# 2. 백엔드 API + 프론트엔드 서버 실행 (기본 127.0.0.1:8000)
python -m backend.server
```
브라우저에서 `http://127.0.0.1:8000`으로 접속하세요.
