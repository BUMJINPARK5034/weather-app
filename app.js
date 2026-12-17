(() => {
  'use strict';

  const STORAGE_KEY = 'location_weather_saved_places_v1';
  const UNIT_KEY = 'location_weather_unit_v1';

  const state = {
    unit: localStorage.getItem(UNIT_KEY) === 'F' ? 'F' : 'C',
    currentLocation: null, // { lat, lon, name, source: 'gps' | 'search' | 'preset' }
    weatherData: null,
    airData: null,
    savedPlaces: loadSavedPlaces(),
  };

  // DOM 요소
  const el = {
    body: document.body,
    statusBanner: document.getElementById('status-banner'),
    statusText: document.getElementById('status-text'),
    fallbackCities: document.getElementById('fallback-cities'),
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
  };

  // WMO Weather Code 매핑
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

  // 상태 배너 제어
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

  // 단위 변환
  function formatTemp(celsius, withUnit = true) {
    if (celsius == null || Number.isNaN(celsius)) return '--';
    const val = state.unit === 'F' ? (celsius * 9) / 5 + 32 : celsius;
    return `${Math.round(val)}°${withUnit ? state.unit : ''}`;
  }

  function convertTempNumber(celsius) {
    return state.unit === 'F' ? (celsius * 9) / 5 + 32 : celsius;
  }

  // 브라우저 위치 정보 요청
  function requestBrowserLocation() {
    if (!('geolocation' in navigator)) {
      showStatus(
        '이 브라우저는 위치 정보(Geolocation API)를 지원하지 않습니다. 아래 도시를 선택하거나 검색해 주세요.',
        { isError: true, showFallback: true }
      );
      return;
    }

    showStatus('브라우저에서 현재 위치를 확인하고 있습니다...', { loading: true });

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        await loadWeatherForCoords(lat, lon, null, 'gps');
      },
      (err) => {
        let msg = '현재 위치를 가져오지 못했습니다.';
        if (err.code === err.PERMISSION_DENIED) {
          msg = '위치 접근 권한이 거부되었습니다. 브라우저 주소창에서 위치 권한을 허용하거나 도시를 검색해 주세요.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = '위치 정보를 사용할 수 없습니다. 아래 빠른 선택 또는 도시 검색을 이용해 주세요.';
        } else if (err.code === err.TIMEOUT) {
          msg = '위치 확인 시간이 초과되었습니다. 다시 시도하거나 도시를 선택해 주세요.';
        }
        showStatus(msg, { isError: true, showFallback: true });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000,
      }
    );
  }

  // 역지오코딩 (위경도 -> 지역명)
  async function reverseGeocode(lat, lon) {
    try {
      const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=ko`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Reverse geocode failed');
      const data = await res.json();
      const parts = [data.principalSubdivision, data.city, data.locality]
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i);
      if (parts.length > 0) {
        return parts.slice(0, 2).join(' ');
      }
      if (data.countryName) return data.countryName;
    } catch {
      // 역지오코딩 실패 시 좌표 표시로 폴백
    }
    return `위도 ${lat.toFixed(2)}, 경도 ${lon.toFixed(2)}`;
  }

  // 날씨 + 대기질 데이터 로드
  async function loadWeatherForCoords(lat, lon, explicitName, source = 'gps') {
    showStatus('최신 기상 데이터를 불러오는 중입니다...', { loading: true });

    const weatherUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m` +
      `&hourly=temperature_2m,weather_code,precipitation_probability,is_day` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max` +
      `&wind_speed_unit=ms&timezone=auto&forecast_days=7`;

    const airUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
      `&current=pm10,pm2_5&timezone=auto`;

    try {
      const [weatherRes, airRes, resolvedName] = await Promise.allSettled([
        fetch(weatherUrl).then((r) => {
          if (!r.ok) throw new Error(`날씨 API 오류 (${r.status})`);
          return r.json();
        }),
        fetch(airUrl).then((r) => (r.ok ? r.json() : null)),
        explicitName ? Promise.resolve(explicitName) : reverseGeocode(lat, lon),
      ]);

      if (weatherRes.status !== 'fulfilled') {
        throw weatherRes.reason;
      }

      state.weatherData = weatherRes.value;
      state.airData = airRes.status === 'fulfilled' ? airRes.value : null;
      state.currentLocation = {
        lat,
        lon,
        name: resolvedName.status === 'fulfilled' ? resolvedName.value : `위도 ${lat.toFixed(2)}, 경도 ${lon.toFixed(2)}`,
        source,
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

  // 도시 검색 (Open-Meteo Geocoding API)
  async function searchCities(query) {
    const trimmed = query.trim();
    if (!trimmed) {
      el.searchResults.classList.add('hidden');
      return;
    }

    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=6&language=ko&format=json`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('검색 요청 실패');
      const data = await res.json();
      renderSearchResults(data.results || []);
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

      btn.appendChild(mainSpan);
      btn.appendChild(subSpan);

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

  // 대기질 등급 판정 (한국 환경부 기준 참고)
  function getDustGrade(pm10, pm25) {
    if (pm10 == null && pm25 == null) {
      return { text: '정보 없음', cls: '' };
    }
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
    const hour = d.getHours();
    return `${String(hour).padStart(2, '0')}시`;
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

  // 전체 대시보드 렌더링
  function renderDashboard() {
    if (!state.weatherData || !state.currentLocation) return;

    const { current, hourly, daily } = state.weatherData;
    const loc = state.currentLocation;
    const meta = describeWmoCode(current.weather_code, current.is_day);

    // 배경 테마 적용
    el.body.className = meta.theme;

    // 위치 및 메타
    const badgeLabels = {
      gps: 'GPS 현재 위치',
      search: '검색한 지역',
      preset: '선택한 지역',
    };
    el.sourceBadge.textContent = badgeLabels[loc.source] || '현재 지역';
    el.locationName.textContent = loc.name;
    el.locationCoords.textContent = `위도 ${loc.lat.toFixed(4)}° · 경도 ${loc.lon.toFixed(4)}°`;

    const now = new Date();
    el.updatedTime.textContent = `업데이트 ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    // 현재 날씨
    el.currentIcon.innerHTML = getWeatherSvg(meta.icon);
    el.currentTemp.textContent = formatTemp(current.temperature_2m, false);
    el.weatherDesc.textContent = meta.label;
    el.feelsLike.textContent = formatTemp(current.apparent_temperature);
    el.todayMinMax.textContent = `${formatTemp(daily.temperature_2m_max[0], false)} / ${formatTemp(daily.temperature_2m_min[0], false)}`;

    // 현재 시각과 가장 가까운 시간 인덱스 찾기
    const currentIsoHour = current.time.slice(0, 13);
    let startHourIdx = hourly.time.findIndex((t) => t.startsWith(currentIsoHour));
    if (startHourIdx < 0) startHourIdx = 0;

    const currentPop = hourly.precipitation_probability?.[startHourIdx] ?? daily.precipitation_probability_max?.[0] ?? 0;
    el.precipProb.textContent = `${currentPop}%`;

    // 세부 지표
    el.metricHumidity.textContent = `${current.relative_humidity_2m}%`;
    el.metricHumidityNote.textContent = getHumidityNote(current.relative_humidity_2m);

    el.metricWind.textContent = `${current.wind_speed_10m.toFixed(1)} m/s`;
    el.metricWindNote.textContent = getWindNote(current.wind_speed_10m);

    const uvToday = daily.uv_index_max?.[0];
    el.metricUv.textContent = uvToday != null ? uvToday.toFixed(1) : '--';
    el.metricUvNote.textContent = getUvNote(uvToday);

    const pm10 = state.airData?.current?.pm10;
    const pm25 = state.airData?.current?.pm2_5;
    const grade = getDustGrade(pm10, pm25);
    el.metricAqi.innerHTML = '';
    const aqiText = document.createTextNode(grade.text);
    el.metricAqi.appendChild(aqiText);
    if (grade.cls) {
      const badge = document.createElement('span');
      badge.className = `aqi-badge ${grade.cls}`;
      badge.textContent = pm25 != null ? `PM2.5 ${Math.round(pm25)}` : '';
      if (badge.textContent) el.metricAqi.appendChild(badge);
    }
    el.metricAqiNote.textContent =
      pm10 != null || pm25 != null
        ? `미세 ${pm10 != null ? Math.round(pm10) : '-'} · 초미세 ${pm25 != null ? Math.round(pm25) : '-'} ㎍/㎥`
        : '대기질 데이터를 불러올 수 없습니다';

    el.metricPressure.textContent = `${Math.round(current.surface_pressure)} hPa`;
    el.metricCloud.textContent = `구름량 ${current.cloud_cover}%`;

    el.metricSun.textContent = `${formatTimeOnly(daily.sunrise?.[0])} / ${formatTimeOnly(daily.sunset?.[0])}`;
    el.metricPrecip.textContent = `현재 강수량 ${current.precipitation} mm`;

    // 시간별 예보 (24시간)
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
      const hMeta = describeWmoCode(hourly.weather_code[i], hourly.is_day[i]);
      iconEl.innerHTML = getWeatherSvg(hMeta.icon);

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

    // 주간 예보 (7일)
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
      const dMeta = describeWmoCode(daily.weather_code[i], 1);
      iconEl.innerHTML = getWeatherSvg(dMeta.icon);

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
    el.dashboard.classList.remove('hidden');
  }

  // 즐겨찾기 관리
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
      // ignore storage quota errors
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
      state.currentLocation.source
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
      const lat = Number(btn.dataset.lat);
      const lon = Number(btn.dataset.lon);
      const name = btn.dataset.name;
      loadWeatherForCoords(lat, lon, name, 'preset');
    });
  });

  // 초기 실행
  el.unitBtn.textContent = `°${state.unit}`;
  renderSavedPlaces();
  requestBrowserLocation();
})();
