(() => {
  'use strict';

  const STORAGE_KEY = 'location_weather_saved_places_v1';
  const UNIT_KEY = 'location_weather_unit_v1';

  const state = {
    unit: localStorage.getItem(UNIT_KEY) === 'F' ? 'F' : 'C',
    rateMode: 'KRW',
    backendAvailable: false,
    snapshotData: null,
    currentLocation: null, // { lat, lon, name, source, mode }
    weatherData: null,
    airData: null,
    history: [],
    storedLocations: [],
    extras: null,
    savedPlaces: loadSavedPlaces(),
  };

  const el = {
    body: document.body,
    backendModePill: document.getElementById('backend-mode-pill'),
    backendStats: document.getElementById('backend-stats'),
    ingestBtn: document.getElementById('ingest-btn'),
    statusBanner: document.getElementById('status-banner'),
    statusText: document.getElementById('status-text'),
    fallbackCities: document.getElementById('fallback-cities'),
    storedStationsCard: document.getElementById('stored-stations-card'),
    storedStationsList: document.getElementById('stored-stations-list'),
    stationsCountLabel: document.getElementById('stations-count-label'),
    dashboard: document.getElementById('weather-dashboard'),
    searchForm: document.getElementById('search-form'),
    cityInput: document.getElementById('city-input'),
    searchResults: document.getElementById('search-results'),
    locateBtn: document.getElementById('locate-btn'),
    unitBtn: document.getElementById('unit-btn'),
    refreshBtn: document.getElementById('refresh-btn'),
    savePlaceBtn: document.getElementById('save-place-btn'),
    savedPlacesWrap: document.getElementById('saved-places'),
    savedList: document.getElementById('saved-list'),
    sourceBadge: document.getElementById('source-badge'),
    cacheBadge: document.getElementById('cache-badge'),
    locationName: document.getElementById('location-name'),
    locationCoords: document.getElementById('location-coords'),
    updatedTime: document.getElementById('updated-time'),
    currentIcon: document.getElementById('current-icon'),
    currentTemp: document.getElementById('current-temp'),
    weatherDesc: document.getElementById('weather-desc'),
    feelsLike: document.getElementById('feels-like'),
    todayMinMax: document.getElementById('today-minmax'),
    precipProb: document.getElementById('precip-prob'),
    hourlyList: document.getElementById('hourly-list'),
    dailyList: document.getElementById('daily-list'),
    historyCard: document.getElementById('history-card'),
    historyList: document.getElementById('history-list'),
    metricHumidity: document.getElementById('metric-humidity'),
    metricHumidityNote: document.getElementById('metric-humidity-note'),
    metricWind: document.getElementById('metric-wind'),
    metricWindNote: document.getElementById('metric-wind-note'),
    metricUv: document.getElementById('metric-uv'),
    metricUvNote: document.getElementById('metric-uv-note'),
    metricAqi: document.getElementById('metric-aqi'),
    metricAqiNote: document.getElementById('metric-aqi-note'),
    metricPressure: document.getElementById('metric-pressure'),
    metricCloud: document.getElementById('metric-cloud'),
    metricSun: document.getElementById('metric-sun'),
    metricPrecip: document.getElementById('metric-precip'),
    extrasSection: document.getElementById('extras-section'),
    earthquakeList: document.getElementById('earthquake-list'),
    ratesSection: document.getElementById('rates-section'),
    rateBaseBtn: document.getElementById('rate-base-btn'),
    rateDateLabel: document.getElementById('rate-date-label'),
    ratesGrid: document.getElementById('rates-grid'),
    spaceWeatherBox: document.getElementById('space-weather-box'),
  };

  function describeWmoCode(code, isDay = 1) {
    const map = {
      0: { label: '맑음', theme: isDay ? 'theme-clear-day' : 'theme-clear-night', icon: isDay ? 'sun' : 'moon' },
      1: { label: '대체로 맑음', theme: isDay ? 'theme-clear-day' : 'theme-clear-night', icon: isDay ? 'partly-day' : 'partly-night' },
      2: { label: '구름 조금', theme: 'theme-cloudy', icon: isDay ? 'partly-day' : 'partly-night' },
      3: { label: '흐림', theme: 'theme-cloudy', icon: 'cloud' },
      45: { label: '안개', theme: 'theme-cloudy', icon: 'fog' },
      48: { label: '짙은 안개', theme: 'theme-cloudy', icon: 'fog' },
      51: { label: '약한 이슬비', theme: 'theme-rain', icon: 'rain' },
      53: { label: '이슬비', theme: 'theme-rain', icon: 'rain' },
      55: { label: '강한 이슬비', theme: 'theme-rain', icon: 'rain' },
      56: { label: '어는 이슬비', theme: 'theme-rain', icon: 'rain' },
      57: { label: '강한 어는 이슬비', theme: 'theme-rain', icon: 'rain' },
      61: { label: '약한 비', theme: 'theme-rain', icon: 'rain' },
      63: { label: '비', theme: 'theme-rain', icon: 'rain' },
      65: { label: '강한 비', theme: 'theme-rain', icon: 'rain' },
      66: { label: '어는 비', theme: 'theme-rain', icon: 'rain' },
      67: { label: '강한 어는 비', theme: 'theme-rain', icon: 'rain' },
      71: { label: '약한 눈', theme: 'theme-snow', icon: 'snow' },
      73: { label: '눈', theme: 'theme-snow', icon: 'snow' },
      75: { label: '강한 눈', theme: 'theme-snow', icon: 'snow' },
      77: { label: '싸락눈', theme: 'theme-snow', icon: 'snow' },
      80: { label: '약한 소나기', theme: 'theme-rain', icon: 'rain' },
      81: { label: '소나기', theme: 'theme-rain', icon: 'rain' },
      82: { label: '강한 소나기', theme: 'theme-rain', icon: 'rain' },
      85: { label: '약한 눈보라', theme: 'theme-snow', icon: 'snow' },
      86: { label: '강한 눈보라', theme: 'theme-snow', icon: 'snow' },
      95: { label: '뇌우', theme: 'theme-storm', icon: 'storm' },
      96: { label: '우박을 동반한 뇌우', theme: 'theme-storm', icon: 'storm' },
      99: { label: '강한 우박 뇌우', theme: 'theme-storm', icon: 'storm' },
    };
    return map[code] || { label: '알 수 없음', theme: 'theme-cloudy', icon: 'cloud' };
  }

  function getWeatherSvg(iconType) {
    const svgs = {
      sun: `
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none">
          <circle cx="32" cy="32" r="13" fill="#FDE047"/>
          <g stroke="#FDE047" stroke-width="3.2" stroke-linecap="round">
            <line x1="32" y1="6" x2="32" y2="13"/>
            <line x1="32" y1="51" x2="32" y2="58"/>
            <line x1="6" y1="32" x2="13" y2="32"/>
            <line x1="51" y1="32" x2="58" y2="32"/>
            <line x1="13.6" y1="13.6" x2="18.6" y2="18.6"/>
            <line x1="45.4" y1="45.4" x2="50.4" y2="50.4"/>
            <line x1="50.4" y1="13.6" x2="45.4" y2="18.6"/>
            <line x1="18.6" y1="45.4" x2="13.6" y2="50.4"/>
          </g>
        </svg>`,
      moon: `
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none">
          <path d="M44 39.5A17 17 0 0 1 24.5 20a17 17 0 1 0 19.5 19.5Z" fill="#E0E7FF"/>
          <circle cx="46" cy="18" r="2.2" fill="#FDE047"/>
          <circle cx="51" cy="27" r="1.5" fill="#FDE047"/>
        </svg>`,
      'partly-day': `
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none">
          <circle cx="24" cy="24" r="10" fill="#FDE047"/>
          <g stroke="#FDE047" stroke-width="2.5" stroke-linecap="round">
            <line x1="24" y1="7" x2="24" y2="11"/>
            <line x1="7" y1="24" x2="11" y2="24"/>
            <line x1="12" y1="12" x2="15" y2="15"/>
            <line x1="36" y1="12" x2="33" y2="15"/>
          </g>
          <path d="M21 47h24a9 9 0 0 0 1.4-17.9A12 12 0 0 0 23.2 26 10 10 0 0 0 21 47Z" fill="#F8FAFC"/>
        </svg>`,
      'partly-night': `
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none">
          <path d="M33 27a11 11 0 0 1-11-11 11 11 0 1 0 11 11Z" fill="#C7D2FE"/>
          <path d="M21 48h24a9 9 0 0 0 1.4-17.9A12 12 0 0 0 23.2 27 10 10 0 0 0 21 48Z" fill="#E2E8F0"/>
        </svg>`,
      cloud: `
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none">
          <path d="M18 46h28a10 10 0 0 0 1.6-19.9A13.5 13.5 0 0 0 21.3 23 11 11 0 0 0 18 46Z" fill="#F1F5F9"/>
        </svg>`,
      fog: `
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none">
          <path d="M17 34h30a8.5 8.5 0 0 0 1.3-16.9A11.5 11.5 0 0 0 25.8 14.5 9.5 9.5 0 0 0 17 34Z" fill="#E2E8F0"/>
          <g stroke="#CBD5E1" stroke-width="3" stroke-linecap="round">
            <line x1="14" y1="41" x2="50" y2="41"/>
            <line x1="19" y1="48" x2="45" y2="48"/>
          </g>
        </svg>`,
      rain: `
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none">
          <path d="M18 39h28a9.5 9.5 0 0 0 1.5-18.9A12.5 12.5 0 0 0 23.1 17 10.5 10.5 0 0 0 18 39Z" fill="#E2E8F0"/>
          <g stroke="#7DD3FC" stroke-width="3" stroke-linecap="round">
            <line x1="22" y1="45" x2="19" y2="54"/>
            <line x1="32" y1="45" x2="29" y2="54"/>
            <line x1="42" y1="45" x2="39" y2="54"/>
          </g>
        </svg>`,
      snow: `
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none">
          <path d="M18 39h28a9.5 9.5 0 0 0 1.5-18.9A12.5 12.5 0 0 0 23.1 17 10.5 10.5 0 0 0 18 39Z" fill="#F8FAFC"/>
          <g fill="#E0F2FE">
            <circle cx="22" cy="48" r="2.6"/>
            <circle cx="32" cy="52" r="2.6"/>
            <circle cx="42" cy="48" r="2.6"/>
          </g>
        </svg>`,
      storm: `
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none">
          <path d="M18 38h28a9.5 9.5 0 0 0 1.5-18.9A12.5 12.5 0 0 0 23.1 16 10.5 10.5 0 0 0 18 38Z" fill="#CBD5E1"/>
          <polygon points="33,39 24,51 31,51 28,60 40,46 33,46" fill="#FACC15"/>
        </svg>`,
    };
    return svgs[iconType] || svgs.cloud;
  }

  function showStatus(message, { isError = false, showFallback = false, loading = false } = {}) {
    el.statusText.textContent = message;
    el.statusBanner.classList.remove('hidden', 'is-error', 'no-spin');
    if (isError) el.statusBanner.classList.add('is-error');
    if (!loading) el.statusBanner.classList.add('no-spin');
    el.fallbackCities.classList.toggle('hidden', !showFallback);
  }

  function hideStatus() {
    el.statusBanner.classList.add('hidden');
  }

  function formatTemp(celsius, withUnit = true) {
    if (celsius == null || Number.isNaN(celsius)) return '--';
    const val = state.unit === 'F' ? (celsius * 9) / 5 + 32 : celsius;
    return `${Math.round(val)}°${withUnit ? state.unit : ''}`;
  }

  function convertTempNumber(celsius) {
    return state.unit === 'F' ? (celsius * 9) / 5 + 32 : celsius;
  }

  function formatLocalTime(isoStr) {
    if (!isoStr) return '--';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleString('ko-KR', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  // 백엔드 연결 탐지 및 초기 적재 데이터 로드
  async function initBackendConnection() {
    if (window.location.protocol !== 'file:') {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (res.ok) {
          const health = await res.json();
          if (health.backend === 'python-sqlite') {
            state.backendAvailable = true;
            updateBackendBanner(health.counts);
            await Promise.all([loadStoredLocationsFromApi(), loadExtrasFromApi()]);
            return;
          }
        }
      } catch {
        // 정적 호스팅(GitHub Pages) 모드로 폴백
      }
    }

    state.backendAvailable = false;
    el.ingestBtn.textContent = '스냅샷 다시 읽기';
    await loadStaticSnapshot();
  }

  function updateBackendBanner(counts) {
    if (state.backendAvailable) {
      el.backendModePill.textContent = 'Python + SQLite 백엔드 연결됨';
      el.backendModePill.className = 'backend-pill is-live';
      el.backendStats.textContent =
        `적재 현황: 지역 ${counts.locations} · 기상 스냅샷 ${counts.weather_snapshots} · 지진 ${counts.earthquakes} · 환율 ${counts.exchange_rates} · 우주기상 ${counts.space_weather}`;
    } else {
      el.backendModePill.textContent = '정적 스냅샷 + 실시간 API 모드';
      el.backendModePill.className = 'backend-pill is-static';
      if (counts) {
        el.backendStats.textContent =
          `저장 스냅샷: 지역 ${counts.locations} · 지진 ${counts.earthquakes} · 환율 ${counts.exchange_rates} · 우주기상 ${counts.space_weather}`;
      } else {
        el.backendStats.textContent = '백엔드 미실행 (로컬 서버 실행 시 SQLite DB 직접 적재 가능)';
      }
    }
  }

  async function loadStoredLocationsFromApi() {
    try {
      const res = await fetch('/api/locations', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      state.storedLocations = data.locations || [];
      renderStoredStations();
    } catch {
      // ignore
    }
  }

  async function loadExtrasFromApi() {
    try {
      const res = await fetch('/api/extras', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      state.extras = data;
      updateBackendBanner(data.counts);
      renderExtras();
    } catch {
      // ignore
    }
  }

  async function loadStaticSnapshot() {
    try {
      const res = await fetch('./data/snapshot.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('no snapshot');
      const snap = await res.json();
      state.snapshotData = snap;
      state.storedLocations = (snap.locations || []).map((loc) => ({
        id: loc.id,
        name: loc.name,
        lat: loc.lat,
        lon: loc.lon,
        source: loc.source,
        fetched_at: loc.fetched_at,
        temperature_c: loc.summary?.temperature_c,
        weather_code: loc.summary?.weather_code,
        is_day: loc.summary?.is_day,
        pm25: loc.summary?.pm25,
      }));
      state.extras = {
        counts: snap.counts,
        earthquakes: snap.earthquakes || [],
        exchange_rates: snap.exchange_rates || [],
        space_weather: snap.space_weather || [],
      };
      updateBackendBanner(snap.counts);
      renderStoredStations();
      renderExtras();
    } catch {
      updateBackendBanner(null);
    }
  }

  async function triggerBackendIngest() {
    if (!state.backendAvailable) {
      await loadStaticSnapshot();
      showStatus('정적 호스팅 모드에서는 저장된 snapshot.json을 다시 불러왔습니다. 실시간 DB 적재는 Python 백엔드에서 동작합니다.', {
        showFallback: false,
      });
      setTimeout(hideStatus, 3500);
      return;
    }

    el.ingestBtn.disabled = true;
    const origText = el.ingestBtn.textContent;
    el.ingestBtn.textContent = '공식 데이터 적재 중...';
    try {
      const res = await fetch('/api/ingest', { method: 'POST' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      state.storedLocations = data.locations || [];
      state.extras = data;
      updateBackendBanner(data.counts);
      renderStoredStations();
      renderExtras();
      if (state.currentLocation) {
        await loadWeatherForCoords(
          state.currentLocation.lat,
          state.currentLocation.lon,
          state.currentLocation.name,
          state.currentLocation.source,
          true
        );
      }
    } catch (err) {
      showStatus(`백엔드 적재 실패: ${err.message}`, { isError: true });
    } finally {
      el.ingestBtn.disabled = false;
      el.ingestBtn.textContent = origText;
    }
  }

  // 브라우저 위치 정보 요청
  function requestBrowserLocation() {
    if (!('geolocation' in navigator)) {
      showStatus(
        '이 브라우저는 위치 정보(Geolocation API)를 지원하지 않습니다. 아래 도시 또는 적재된 지역을 선택해 주세요.',
        { isError: true, showFallback: true }
      );
      return;
    }

    showStatus('브라우저에서 현재 위치를 확인하고 있습니다...', { loading: true });

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await loadWeatherForCoords(pos.coords.latitude, pos.coords.longitude, null, 'gps');
      },
      (err) => {
        let msg = '현재 위치를 가져오지 못했습니다.';
        if (err.code === err.PERMISSION_DENIED) {
          msg = '위치 접근 권한이 거부되었습니다. 위치 권한을 허용하거나 DB 적재 지역 / 도시 검색을 이용해 주세요.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = '위치 정보를 사용할 수 없습니다. 아래 지역을 선택하거나 검색해 주세요.';
        } else if (err.code === err.TIMEOUT) {
          msg = '위치 확인 시간이 초과되었습니다. 다시 시도하거나 지역을 선택해 주세요.';
        }
        showStatus(msg, { isError: true, showFallback: true });
        // 위치 권한 거부 시에도 적재된 서울 등 첫 번째 지역 자동 표시로 빈 화면 방지
        if (!state.weatherData && state.storedLocations.length > 0) {
          const first = state.storedLocations[0];
          loadWeatherForCoords(first.lat, first.lon, first.name, first.source || 'station');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000,
      }
    );
  }

  // 역지오코딩 (정적 폴백용)
  async function reverseGeocodeDirect(lat, lon) {
    try {
      const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=ko`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Reverse geocode failed');
      const data = await res.json();
      const parts = [data.principalSubdivision, data.city, data.locality]
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i);
      if (parts.length > 0) return parts.slice(0, 2).join(' ');
      if (data.countryName) return data.countryName;
    } catch {
      // fallback
    }
    return `위도 ${lat.toFixed(2)}, 경도 ${lon.toFixed(2)}`;
  }

  // 날씨 데이터 로드 (백엔드 API 우선, 불가 시 스냅샷/직접 API 폴백)
  async function loadWeatherForCoords(lat, lon, explicitName, source = 'gps', force = false) {
    showStatus('백엔드와 기상 데이터를 동기화하는 중입니다...', { loading: true });

    if (state.backendAvailable) {
      try {
        const params = new URLSearchParams({
          lat: String(lat),
          lon: String(lon),
          source,
          force: force ? '1' : '0',
        });
        if (explicitName) params.set('name', explicitName);

        const res = await fetch(`/api/weather?${params.toString()}`, { cache: 'no-store' });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `HTTP ${res.status}`);
        }
        const data = await res.json();
        state.weatherData = data.weather;
        state.airData = data.air;
        state.history = data.history || [];
        state.currentLocation = {
          lat: data.lat,
          lon: data.lon,
          name: data.name,
          source: data.source || source,
          mode: data.mode,
          fetchedAt: data.fetched_at,
        };

        hideStatus();
        renderDashboard();
        await Promise.all([loadStoredLocationsFromApi(), loadExtrasFromApi()]);
        return;
      } catch (err) {
        showStatus(`백엔드 통신 실패: ${err.message}`, { isError: true, showFallback: true });
        return;
      }
    }

    // 정적 호스팅(GitHub Pages) 폴백: 스냅샷 또는 실시간 Open-Meteo
    const snapMatch = (state.snapshotData?.locations || []).find(
      (loc) => Math.abs(loc.lat - lat) < 0.02 && Math.abs(loc.lon - lon) < 0.02
    );

    if (snapMatch && !force) {
      state.weatherData = snapMatch.weather;
      state.airData = snapMatch.air;
      state.history = [];
      state.currentLocation = {
        lat: snapMatch.lat,
        lon: snapMatch.lon,
        name: snapMatch.name,
        source: snapMatch.source || source,
        mode: 'snapshot',
        fetchedAt: snapMatch.fetched_at,
      };
      hideStatus();
      renderDashboard();
      return;
    }

    const weatherUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m` +
      `&hourly=temperature_2m,weather_code,precipitation_probability,is_day` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max` +
      `&wind_speed_unit=ms&timezone=auto&forecast_days=7`;
    const airUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
      `&current=pm10,pm2_5,ozone&timezone=auto`;

    try {
      const [wRes, aRes, nameRes] = await Promise.allSettled([
        fetch(weatherUrl).then((r) => {
          if (!r.ok) throw new Error(`날씨 API 오류 (${r.status})`);
          return r.json();
        }),
        fetch(airUrl).then((r) => (r.ok ? r.json() : null)),
        explicitName ? Promise.resolve(explicitName) : reverseGeocodeDirect(lat, lon),
      ]);
      if (wRes.status !== 'fulfilled') throw wRes.reason;

      state.weatherData = wRes.value;
      state.airData = aRes.status === 'fulfilled' ? aRes.value : null;
      state.history = [];
      state.currentLocation = {
        lat,
        lon,
        name: nameRes.status === 'fulfilled' ? nameRes.value : `위도 ${lat.toFixed(2)}, 경도 ${lon.toFixed(2)}`,
        source,
        mode: 'browser-direct',
        fetchedAt: new Date().toISOString(),
      };
      hideStatus();
      renderDashboard();
    } catch (err) {
      showStatus(`날씨 정보를 가져오지 못했습니다: ${err.message}`, {
        isError: true,
        showFallback: true,
      });
    }
  }

  // 도시 검색
  async function searchCities(query) {
    const trimmed = query.trim();
    if (!trimmed) {
      el.searchResults.classList.add('hidden');
      return;
    }

    try {
      let results = [];
      if (state.backendAvailable) {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = await res.json();
          results = data.results || [];
        }
      } else {
        const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=6&language=ko&format=json`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          results = data.results || [];
        }
      }
      renderSearchResults(results);
    } catch {
      renderSearchResults([]);
    }
  }

  function renderSearchResults(results) {
    el.searchResults.innerHTML = '';
    if (results.length === 0) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '검색 결과가 없습니다.';
      btn.disabled = true;
      li.appendChild(btn);
      el.searchResults.appendChild(li);
      el.searchResults.classList.remove('hidden');
      return;
    }

    results.forEach((place) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';

      const mainSpan = document.createElement('span');
      mainSpan.textContent = place.name;

      const subSpan = document.createElement('span');
      subSpan.className = 'sub-region';
      subSpan.textContent = [place.admin1, place.country].filter(Boolean).join(', ');

      btn.append(mainSpan, subSpan);
      btn.addEventListener('click', () => {
        const displayName = place.admin1 && place.admin1 !== place.name
          ? `${place.name} · ${place.admin1}`
          : place.name;
        el.searchResults.classList.add('hidden');
        el.cityInput.value = '';
        loadWeatherForCoords(place.latitude, place.longitude, displayName, 'search');
      });

      li.appendChild(btn);
      el.searchResults.appendChild(li);
    });

    el.searchResults.classList.remove('hidden');
  }

  function getDustGrade(pm10, pm25) {
    if (pm10 == null && pm25 == null) return { text: '정보 없음', cls: '' };
    const val25 = pm25 ?? 0;
    const val10 = pm10 ?? 0;
    if (val25 > 75 || val10 > 150) return { text: '매우나쁨', cls: 'aqi-very-bad' };
    if (val25 > 35 || val10 > 80) return { text: '나쁨', cls: 'aqi-bad' };
    if (val25 > 15 || val10 > 30) return { text: '보통', cls: 'aqi-moderate' };
    return { text: '좋음', cls: 'aqi-good' };
  }

  function getUvNote(uv) {
    if (uv == null) return '--';
    if (uv >= 11) return '위험 · 외출 자제';
    if (uv >= 8) return '매우 높음 · 자외선 차단 필수';
    if (uv >= 6) return '높음 · 선크림 권장';
    if (uv >= 3) return '보통';
    return '낮음';
  }

  function getHumidityNote(h) {
    if (h >= 75) return '습함';
    if (h >= 40) return '쾌적한 수준';
    return '건조함 · 수분 보충';
  }

  function getWindNote(ms) {
    if (ms >= 14) return '강풍 주의';
    if (ms >= 8) return '약간 강한 바람';
    if (ms >= 4) return '선선한 바람';
    return '잔잔한 바람';
  }

  function formatHourLabel(isoStr, isFirst) {
    if (isFirst) return '지금';
    const d = new Date(isoStr);
    return `${String(d.getHours()).padStart(2, '0')}시`;
  }

  function formatTimeOnly(isoStr) {
    if (!isoStr) return '--:--';
    const parts = isoStr.split('T');
    return parts[1] ? parts[1].slice(0, 5) : '--:--';
  }

  function formatDayLabel(isoDate, index) {
    if (index === 0) return '오늘';
    if (index === 1) return '내일';
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    const d = new Date(`${isoDate}T00:00:00`);
    return `${d.getMonth() + 1}/${d.getDate()} (${days[d.getDay()]})`;
  }

  // DB 적재 지역 현황판 렌더
  function renderStoredStations() {
    el.storedStationsList.innerHTML = '';
    if (!state.storedLocations || state.storedLocations.length === 0) {
      el.storedStationsCard.classList.add('hidden');
      return;
    }

    el.stationsCountLabel.textContent = `${state.storedLocations.length}개 지역 저장됨`;
    state.storedLocations.forEach((loc) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive =
        state.currentLocation &&
        Math.abs(state.currentLocation.lat - loc.lat) < 0.02 &&
        Math.abs(state.currentLocation.lon - loc.lon) < 0.02;
      btn.className = `station-tile${isActive ? ' is-active' : ''}`;

      const nameEl = document.createElement('span');
      nameEl.className = 'station-name';
      nameEl.textContent = loc.name;

      const tempRow = document.createElement('div');
      tempRow.className = 'station-temp-row';

      const tempEl = document.createElement('strong');
      tempEl.className = 'station-temp';
      tempEl.textContent = formatTemp(loc.temperature_c, false);

      const descEl = document.createElement('span');
      descEl.className = 'station-meta';
      descEl.textContent = describeWmoCode(loc.weather_code, loc.is_day ?? 1).label;

      tempRow.append(tempEl, descEl);

      const metaEl = document.createElement('span');
      metaEl.className = 'station-meta';
      metaEl.textContent = loc.pm25 != null ? `초미세 ${Math.round(loc.pm25)} ㎍/㎥` : formatLocalTime(loc.fetched_at);

      btn.append(nameEl, tempRow, metaEl);
      btn.addEventListener('click', () => {
        loadWeatherForCoords(loc.lat, loc.lon, loc.name, loc.source || 'station');
      });

      el.storedStationsList.appendChild(btn);
    });

    el.storedStationsCard.classList.remove('hidden');
  }

  // 공식 공공 오픈데이터 렌더 (지진, 환율, 우주기상)
  function renderExtras() {
    if (!state.extras) {
      el.extrasSection.classList.add('hidden');
      return;
    }

    // 1) USGS 지진
    el.earthquakeList.innerHTML = '';
    const quakes = state.extras.earthquakes || [];
    if (quakes.length === 0) {
      const p = document.createElement('p');
      p.className = 'metric-note';
      p.textContent = '저장된 지진 데이터가 없습니다.';
      el.earthquakeList.appendChild(p);
    } else {
      quakes.forEach((eq) => {
        const a = document.createElement('a');
        a.className = 'eq-row';
        a.href = eq.url || 'https://earthquake.usgs.gov/';
        a.target = '_blank';
        a.rel = 'noopener noreferrer';

        const left = document.createElement('div');
        left.className = 'eq-left';

        const mag = document.createElement('span');
        mag.className = `eq-mag${eq.magnitude >= 5 ? ' is-high' : ''}`;
        mag.textContent = `M ${Number(eq.magnitude).toFixed(1)}`;

        const place = document.createElement('span');
        place.className = 'eq-place';
        const depthTxt = eq.depth_km != null ? ` (깊이 ${Math.round(eq.depth_km)}km)` : '';
        place.textContent = `${eq.place}${depthTxt}`;

        left.append(mag, place);

        const time = document.createElement('span');
        time.className = 'eq-time';
        time.textContent = formatLocalTime(eq.event_time);

        a.append(left, time);
        el.earthquakeList.appendChild(a);
      });
    }

    // 2) ECB 공식 대표 국가 환율
    renderRates();

    // 3) NOAA SWPC 우주기상 Kp-Index
    el.spaceWeatherBox.innerHTML = '';
    const sw = state.extras.space_weather || [];
    if (sw.length > 0) {
      const latest = sw[0];
      const kp = Number(latest.kp_index);
      let statusLabel = '안정 (Quiet)';
      if (kp >= 5) statusLabel = '지자기 폭풍 (Storm)';
      else if (kp >= 4) statusLabel = '활동 증가 (Active)';

      const hero = document.createElement('div');
      hero.className = 'kp-hero';

      const left = document.createElement('div');
      const val = document.createElement('div');
      val.className = 'kp-val';
      val.textContent = `Kp ${kp.toFixed(2)}`;
      const note = document.createElement('div');
      note.className = 'metric-note';
      note.textContent = statusLabel;
      left.append(val, note);

      const right = document.createElement('div');
      right.className = 'section-sub';
      right.textContent = formatLocalTime(`${latest.time_tag}Z`);

      hero.append(left, right);
      el.spaceWeatherBox.appendChild(hero);

      const bars = document.createElement('div');
      bars.className = 'kp-bars';
      sw.slice(0, 8).reverse().forEach((item) => {
        const col = document.createElement('div');
        col.className = 'kp-bar-col';

        const bar = document.createElement('div');
        const k = Number(item.kp_index);
        bar.className = `kp-bar${k >= 5 ? ' is-high' : k >= 3.5 ? ' is-mid' : ''}`;
        bar.style.height = `${Math.min(100, Math.max(15, (k / 9) * 100))}%`;
        bar.title = `${item.time_tag} UTC: Kp ${k}`;

        const lbl = document.createElement('span');
        lbl.className = 'kp-bar-lbl';
        lbl.textContent = k.toFixed(1);

        col.append(bar, lbl);
        bars.appendChild(col);
      });
      el.spaceWeatherBox.appendChild(bars);
    }

    el.extrasSection.classList.remove('hidden');
  }

  function renderRates() {
    const rates = state.extras?.exchange_rates || [];
    el.ratesGrid.innerHTML = '';
    if (rates.length === 0) {
      el.ratesSection.classList.add('hidden');
      el.rateDateLabel.textContent = '기준일 --';
      return;
    }

    el.rateDateLabel.textContent = `기준일 ${rates[0].rate_date}`;
    el.rateBaseBtn.textContent = state.rateMode === 'KRW' ? '원화 기준 (KRW)' : '달러 기준 (USD)';

    const byCode = {};
    rates.forEach((r) => {
      byCode[r.target_currency] = Number(r.rate);
    });
    const usdToKrw = byCode.KRW;

    const currencies = [
      { code: 'USD', label: '🇺🇸 미국', unit: 1 },
      { code: 'JPY', label: '🇯🇵 일본', unit: 100 },
      { code: 'EUR', label: '🇪🇺 유럽연합', unit: 1 },
      { code: 'CNY', label: '🇨🇳 중국', unit: 1 },
      { code: 'GBP', label: '🇬🇧 영국', unit: 1 },
      { code: 'AUD', label: '🇦🇺 호주', unit: 1 },
      { code: 'CAD', label: '🇨🇦 캐나다', unit: 1 },
      { code: 'CHF', label: '🇨🇭 스위스', unit: 1 },
    ];

    currencies.forEach((item) => {
      const usdRate = item.code === 'USD' ? 1 : byCode[item.code];
      if (!usdRate) return;

      const card = document.createElement('div');
      card.className = 'rate-item';

      const top = document.createElement('div');
      top.className = 'rate-top';

      const country = document.createElement('span');
      country.className = 'rate-country';
      country.textContent = item.label;

      const unitEl = document.createElement('span');
      unitEl.className = 'rate-unit';
      unitEl.textContent = `${item.unit} ${item.code}`;

      top.append(country, unitEl);

      const val = document.createElement('strong');
      val.className = 'rate-val';

      if (state.rateMode === 'KRW' && usdToKrw) {
        const krwVal = (usdToKrw / usdRate) * item.unit;
        val.textContent = `${krwVal.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}원`;
      } else if (item.code === 'USD') {
        unitEl.textContent = '1 USD →';
        val.textContent = usdToKrw
          ? `${usdToKrw.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} KRW`
          : '1.00 USD';
      } else {
        unitEl.textContent = '1 USD →';
        val.textContent = `${usdRate.toLocaleString('ko-KR', { maximumFractionDigits: item.code === 'JPY' ? 1 : 3 })} ${item.code}`;
      }

      card.append(top, val);
      el.ratesGrid.appendChild(card);
    });

    el.ratesSection.classList.remove('hidden');
  }

  function renderHistory() {
    el.historyList.innerHTML = '';
    if (!state.history || state.history.length === 0) {
      el.historyCard.classList.add('hidden');
      return;
    }

    state.history.forEach((h) => {
      const row = document.createElement('div');
      row.className = 'history-row';

      const t = document.createElement('span');
      t.className = 'history-time';
      t.textContent = formatLocalTime(h.fetched_at);

      const temp = document.createElement('strong');
      temp.textContent = formatTemp(h.temperature_c);

      const hum = document.createElement('span');
      hum.textContent = `습도 ${h.humidity ?? '--'}%`;

      const wind = document.createElement('span');
      wind.textContent = `바람 ${h.wind_speed != null ? Number(h.wind_speed).toFixed(1) : '--'}m/s`;

      const pm = document.createElement('span');
      pm.textContent = `PM2.5 ${h.pm25 != null ? Math.round(h.pm25) : '--'}`;

      row.append(t, temp, hum, wind, pm);
      el.historyList.appendChild(row);
    });

    el.historyCard.classList.remove('hidden');
  }

  function renderDashboard() {
    if (!state.weatherData || !state.currentLocation) return;

    const { current, hourly, daily } = state.weatherData;
    const loc = state.currentLocation;
    const meta = describeWmoCode(current.weather_code, current.is_day);

    el.body.className = meta.theme;

    const badgeLabels = {
      gps: 'GPS 현재 위치',
      search: '검색한 지역',
      preset: '선택한 지역',
      station: 'DB 적재 거점',
    };
    el.sourceBadge.textContent = badgeLabels[loc.source] || '현재 지역';

    const modeMap = {
      'db-cache': 'SQLite DB 캐시 응답',
      'live-ingested': '백엔드 신규 적재 완료',
      snapshot: '저장 스냅샷',
      'browser-direct': '브라우저 직접 조회',
    };
    if (loc.mode && modeMap[loc.mode]) {
      el.cacheBadge.textContent = modeMap[loc.mode];
      el.cacheBadge.classList.remove('hidden');
    } else {
      el.cacheBadge.classList.add('hidden');
    }

    el.locationName.textContent = loc.name;
    el.locationCoords.textContent = `위도 ${loc.lat.toFixed(4)}° · 경도 ${loc.lon.toFixed(4)}°`;
    el.updatedTime.textContent = `적재 시각 ${formatLocalTime(loc.fetchedAt)}`;

    el.currentIcon.innerHTML = getWeatherSvg(meta.icon);
    el.currentTemp.textContent = formatTemp(current.temperature_2m, false);
    el.weatherDesc.textContent = meta.label;
    el.feelsLike.textContent = formatTemp(current.apparent_temperature);
    el.todayMinMax.textContent = `${formatTemp(daily.temperature_2m_max[0], false)} / ${formatTemp(daily.temperature_2m_min[0], false)}`;

    const currentIsoHour = current.time.slice(0, 13);
    let startHourIdx = hourly.time.findIndex((t) => t.startsWith(currentIsoHour));
    if (startHourIdx < 0) startHourIdx = 0;

    const currentPop = hourly.precipitation_probability?.[startHourIdx] ?? daily.precipitation_probability_max?.[0] ?? 0;
    el.precipProb.textContent = `${currentPop}%`;

    el.metricHumidity.textContent = `${current.relative_humidity_2m}%`;
    el.metricHumidityNote.textContent = getHumidityNote(current.relative_humidity_2m);

    el.metricWind.textContent = `${current.wind_speed_10m.toFixed(1)} m/s`;
    el.metricWindNote.textContent = getWindNote(current.wind_speed_10m);

    const uvToday = daily.uv_index_max?.[0];
    el.metricUv.textContent = uvToday != null ? uvToday.toFixed(1) : '--';
    el.metricUvNote.textContent = getUvNote(uvToday);

    const pm10 = state.airData?.current?.pm10;
    const pm25 = state.airData?.current?.pm2_5;
    const ozone = state.airData?.current?.ozone;
    const grade = getDustGrade(pm10, pm25);
    el.metricAqi.innerHTML = '';
    el.metricAqi.appendChild(document.createTextNode(grade.text));
    if (grade.cls) {
      const badge = document.createElement('span');
      badge.className = `aqi-badge ${grade.cls}`;
      badge.textContent = pm25 != null ? `PM2.5 ${Math.round(pm25)}` : '';
      if (badge.textContent) el.metricAqi.appendChild(badge);
    }
    el.metricAqiNote.textContent =
      pm10 != null || pm25 != null
        ? `미세 ${pm10 != null ? Math.round(pm10) : '-'} · 초미세 ${pm25 != null ? Math.round(pm25) : '-'}${ozone != null ? ` · 오존 ${Math.round(ozone)}` : ''} ㎍/㎥`
        : '대기질 데이터를 불러올 수 없습니다';

    el.metricPressure.textContent = `${Math.round(current.surface_pressure)} hPa`;
    el.metricCloud.textContent = `구름량 ${current.cloud_cover}%`;

    el.metricSun.textContent = `${formatTimeOnly(daily.sunrise?.[0])} / ${formatTimeOnly(daily.sunset?.[0])}`;
    el.metricPrecip.textContent = `현재 강수량 ${current.precipitation} mm`;

    el.hourlyList.innerHTML = '';
    const endHourIdx = Math.min(startHourIdx + 24, hourly.time.length);
    for (let i = startHourIdx; i < endHourIdx; i += 1) {
      const item = document.createElement('div');
      item.className = `hour-item${i === startHourIdx ? ' is-now' : ''}`;

      const timeEl = document.createElement('span');
      timeEl.className = 'hour-time';
      timeEl.textContent = formatHourLabel(hourly.time[i], i === startHourIdx);

      const iconEl = document.createElement('div');
      iconEl.className = 'hour-icon';
      iconEl.innerHTML = getWeatherSvg(describeWmoCode(hourly.weather_code[i], hourly.is_day[i]).icon);

      const rainEl = document.createElement('span');
      rainEl.className = 'hour-rain';
      const pop = hourly.precipitation_probability?.[i] ?? 0;
      rainEl.textContent = pop > 0 ? `${pop}%` : '';

      const tempEl = document.createElement('span');
      tempEl.className = 'hour-temp';
      tempEl.textContent = formatTemp(hourly.temperature_2m[i], false);

      item.append(timeEl, iconEl, rainEl, tempEl);
      el.hourlyList.appendChild(item);
    }

    el.dailyList.innerHTML = '';
    const weekMin = Math.min(...daily.temperature_2m_min);
    const weekMax = Math.max(...daily.temperature_2m_max);
    const weekSpan = Math.max(weekMax - weekMin, 1);

    for (let i = 0; i < daily.time.length; i += 1) {
      const row = document.createElement('div');
      row.className = 'day-row';

      const nameEl = document.createElement('span');
      nameEl.className = 'day-name';
      nameEl.textContent = formatDayLabel(daily.time[i], i);

      const iconEl = document.createElement('div');
      iconEl.className = 'day-icon';
      iconEl.innerHTML = getWeatherSvg(describeWmoCode(daily.weather_code[i], 1).icon);

      const rainEl = document.createElement('span');
      rainEl.className = 'day-rain';
      const dPop = daily.precipitation_probability_max?.[i] ?? 0;
      rainEl.textContent = dPop > 0 ? `💧${dPop}%` : '';

      const barWrap = document.createElement('div');
      barWrap.className = 'temp-bar-wrap';
      const barFill = document.createElement('div');
      barFill.className = 'temp-bar-fill';
      const leftPct = ((daily.temperature_2m_min[i] - weekMin) / weekSpan) * 100;
      const widthPct = Math.max(((daily.temperature_2m_max[i] - daily.temperature_2m_min[i]) / weekSpan) * 100, 8);
      barFill.style.left = `${leftPct}%`;
      barFill.style.width = `${Math.min(widthPct, 100 - leftPct)}%`;
      barWrap.appendChild(barFill);

      const tempsEl = document.createElement('div');
      tempsEl.className = 'day-temps';
      const minEl = document.createElement('span');
      minEl.className = 'day-min';
      minEl.textContent = `${Math.round(convertTempNumber(daily.temperature_2m_min[i]))}°`;
      const maxEl = document.createElement('span');
      maxEl.className = 'day-max';
      maxEl.textContent = `${Math.round(convertTempNumber(daily.temperature_2m_max[i]))}°`;
      tempsEl.append(minEl, maxEl);

      row.append(nameEl, iconEl, rainEl, barWrap, tempsEl);
      el.dailyList.appendChild(row);
    }

    updateSaveButton();
    renderSavedPlaces();
    renderStoredStations();
    renderHistory();
    el.dashboard.classList.remove('hidden');
  }

  function loadSavedPlaces() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function persistSavedPlaces() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.savedPlaces));
    } catch {
      // ignore
    }
  }

  function isCurrentPlaceSaved() {
    if (!state.currentLocation) return false;
    return state.savedPlaces.some(
      (p) =>
        Math.abs(p.lat - state.currentLocation.lat) < 0.02 &&
        Math.abs(p.lon - state.currentLocation.lon) < 0.02
    );
  }

  function updateSaveButton() {
    const saved = isCurrentPlaceSaved();
    el.savePlaceBtn.textContent = saved ? '★' : '☆';
    el.savePlaceBtn.title = saved ? '저장된 지역에서 제거' : '이 지역 저장하기';
  }

  function toggleSaveCurrentPlace() {
    if (!state.currentLocation) return;
    const idx = state.savedPlaces.findIndex(
      (p) =>
        Math.abs(p.lat - state.currentLocation.lat) < 0.02 &&
        Math.abs(p.lon - state.currentLocation.lon) < 0.02
    );
    if (idx >= 0) {
      state.savedPlaces.splice(idx, 1);
    } else {
      state.savedPlaces.unshift({
        name: state.currentLocation.name,
        lat: state.currentLocation.lat,
        lon: state.currentLocation.lon,
      });
      if (state.savedPlaces.length > 8) state.savedPlaces.pop();
    }
    persistSavedPlaces();
    updateSaveButton();
    renderSavedPlaces();
  }

  function renderSavedPlaces() {
    el.savedList.innerHTML = '';
    if (state.savedPlaces.length === 0) {
      el.savedPlacesWrap.classList.add('hidden');
      return;
    }

    state.savedPlaces.forEach((place, idx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.textContent = place.name;

      const del = document.createElement('span');
      del.className = 'remove-chip';
      del.textContent = '×';
      del.title = '삭제';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        state.savedPlaces.splice(idx, 1);
        persistSavedPlaces();
        updateSaveButton();
        renderSavedPlaces();
      });

      chip.appendChild(del);
      chip.addEventListener('click', () => {
        loadWeatherForCoords(place.lat, place.lon, place.name, 'preset');
      });

      el.savedList.appendChild(chip);
    });

    el.savedPlacesWrap.classList.remove('hidden');
  }

  // 이벤트 바인딩
  el.locateBtn.addEventListener('click', requestBrowserLocation);
  el.ingestBtn.addEventListener('click', triggerBackendIngest);
  el.rateBaseBtn.addEventListener('click', () => {
    state.rateMode = state.rateMode === 'KRW' ? 'USD' : 'KRW';
    renderRates();
  });

  el.unitBtn.addEventListener('click', () => {
    state.unit = state.unit === 'C' ? 'F' : 'C';
    localStorage.setItem(UNIT_KEY, state.unit);
    el.unitBtn.textContent = `°${state.unit}`;
    renderDashboard();
  });

  el.refreshBtn.addEventListener('click', () => {
    if (!state.currentLocation) {
      requestBrowserLocation();
      return;
    }
    loadWeatherForCoords(
      state.currentLocation.lat,
      state.currentLocation.lon,
      state.currentLocation.source === 'gps' ? null : state.currentLocation.name,
      state.currentLocation.source,
      true
    );
  });

  el.savePlaceBtn.addEventListener('click', toggleSaveCurrentPlace);

  el.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    searchCities(el.cityInput.value);
  });

  let searchTimer = null;
  el.cityInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const val = el.cityInput.value;
    if (!val.trim()) {
      el.searchResults.classList.add('hidden');
      return;
    }
    searchTimer = setTimeout(() => searchCities(val), 350);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrap')) {
      el.searchResults.classList.add('hidden');
    }
  });

  el.fallbackCities.querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      loadWeatherForCoords(Number(btn.dataset.lat), Number(btn.dataset.lon), btn.dataset.name, 'preset');
    });
  });

  // 초기 실행
  (async function bootstrap() {
    el.unitBtn.textContent = `°${state.unit}`;
    renderSavedPlaces();
    await initBackendConnection();
    requestBrowserLocation();
  })();
})();
