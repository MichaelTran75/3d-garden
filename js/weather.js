    window.__cancelGardenBoot?.();
    window.__disposeGarden?.();
    window.gardenWeather?.destroy();
    window.gardenWeather = (() => {
      const CITIES = [
        { id: 'gialai', name: 'Gia Lai (Pleiku)', lat: 13.98333, lon: 108.0, zone: 'Asia/Ho_Chi_Minh' },
        { id: 'sydney', name: 'Sydney', lat: -33.8688, lon: 151.2093, zone: 'Australia/Sydney' },
        { id: 'melbourne', name: 'Melbourne', lat: -37.8136, lon: 144.9631, zone: 'Australia/Melbourne' },
        { id: 'brisbane', name: 'Brisbane', lat: -27.4698, lon: 153.0251, zone: 'Australia/Brisbane' },
        { id: 'perth', name: 'Perth', lat: -31.9523, lon: 115.8613, zone: 'Australia/Perth' },
        { id: 'adelaide', name: 'Adelaide', lat: -34.9285, lon: 138.6007, zone: 'Australia/Adelaide' },
        { id: 'hcmc', name: 'TP. Hồ Chí Minh', lat: 10.8231, lon: 106.6297, zone: 'Asia/Ho_Chi_Minh' },
        { id: 'hanoi', name: 'Hà Nội', lat: 21.0285, lon: 105.8542, zone: 'Asia/Ho_Chi_Minh' },
        { id: 'danang', name: 'Đà Nẵng', lat: 16.0544, lon: 108.2022, zone: 'Asia/Ho_Chi_Minh' },
        { id: 'tokyo', name: 'Tokyo', lat: 35.6762, lon: 139.6503, zone: 'Asia/Tokyo' },
        { id: 'singapore', name: 'Singapore', lat: 1.3521, lon: 103.8198, zone: 'Asia/Singapore' }
      ];

      const SCENE_CLOCK = { name: 'Gia Lai (Pleiku)', zone: 'Asia/Ho_Chi_Minh' };
      const REFRESH_MS = 15 * 60 * 1000, MAX_CURRENT_AGE = 60 * 60 * 1000;
      const CACHE_PREFIX = 'garden.weather.v1.', CITY_KEY = CACHE_PREFIX + 'city.pleiku-time-v3';
      const $ = id => document.getElementById(id), finite = v => typeof v === 'number' && Number.isFinite(v);
      const num = (v, digits = 1) => finite(v) ? v.toLocaleString('vi-VN', { maximumFractionDigits: digits }) : '—';
      const saved = key => { try { return JSON.parse(localStorage.getItem(key)); } catch (_) { return null; } };
      const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {   } };
      const rainyCodes = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99]);
      const thunderCodes = new Set([95, 96, 97, 99]);

      const WX_STATES = {
        'clear-day': ['sunBig'], 'clear-night': ['moonBig'], 'partly-day': ['sunSmall', 'cloud'], 'partly-night': ['moonSmall', 'cloud'],
        cloudy: ['cloudBack', 'cloud'], fog: ['cloudHi', 'fog'], drizzle: ['cloudHi', 'drizzle'], rain: ['cloudHi', 'rain'],
        showers: ['sunLow', 'cloudLow', 'rain'], thunder: ['cloudHi', 'bolt'], snow: ['cloudHi', 'snow']
      };
      const WX_C = { sun: '#f0a02f', moon: '#dfae3c', fair: '#fbfcfd', grey: '#a3b1bd', storm: '#6d7d8c', back: '#a3b1bd', drop: '#3b8bd0', bolt: '#f2ac26', fog: '#8796a3' };
      const WX_CLOUD = 'M19 47h27a9.5 9.5 0 0 0 1.2-18.93A13.5 13.5 0 0 0 21.6 24.2 11.4 11.4 0 0 0 19 47z';
      const r2 = n => Math.round(n * 100) / 100;
      function wxCrescent(cx, cy, r, ox, oy, rb) {
        const d = Math.hypot(ox, oy), a = (r * r - rb * rb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r * r - a * a));
        const mx = cx + a * ox / d, my = cy + a * oy / d, p1 = [mx + h * oy / d, my - h * ox / d], p2 = [mx - h * oy / d, my + h * ox / d];
        return `M${r2(p1[0])} ${r2(p1[1])}A${r} ${r} 0 1 0 ${r2(p2[0])} ${r2(p2[1])}A${rb} ${rb} 0 0 1 ${r2(p1[0])} ${r2(p1[1])}z`;
      }
      function weatherIcon(kind) {
        const L = WX_STATES[kind]; if (!L) return '';
        const C = WX_C, sky = kind === 'thunder' ? C.storm : ['rain', 'showers', 'drizzle', 'fog', 'snow'].includes(kind) ? C.grey : C.fair;
        const sun = (cx, cy, r, a0, a1) => {
          let d = ''; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); d += `M${r2(cx + c * a0)} ${r2(cy + s * a0)}L${r2(cx + c * a1)} ${r2(cy + s * a1)}`; }
          return `<path class="wx-rays" style="transform-origin:${cx}px ${cy}px" d="${d}" stroke="${C.sun}" stroke-width="${r2(r * .34)}"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${C.sun}"/>`;
        };
        const moon = (...q) => `<path d="${wxCrescent(...q)}" fill="${C.moon}"/>`;
        const cloud = (tr, fill) => `<g class="wx-cloud"><path d="${WX_CLOUD}" transform="${tr}" fill="${fill}"/></g>`;
        const drops = (h, pts) => `<g stroke="${C.drop}" stroke-width="3.4">` + pts.map(([x, y]) => `<path class="wx-drop" d="M${x} ${y}l${r2(-h * .3)} ${h}"/>`).join('') + '</g>';
        const flake = (x, y, r) => { let d = ''; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + Math.PI / 6, c = r2(Math.cos(a) * r), s = r2(Math.sin(a) * r); d += `M${r2(x - c)} ${r2(y - s)}L${r2(x + c)} ${r2(y + s)}`; } return `<path class="wx-flake" d="${d}" stroke="${C.drop}" stroke-width="2.4"/>`; };
        const draw = {
          sunBig: () => sun(32, 32, 12, 18.5, 25), sunSmall: () => sun(22, 21, 8.6, 13.4, 18), sunLow: () => sun(15.5, 14, 7.4, 11.2, 14.6),
          moonBig: () => moon(31, 33, 19, 12, -9.5, 15.5), moonSmall: () => moon(22, 21, 13, 8.2, -6.5, 10.6),
          cloud: () => cloud('translate(4 7)', sky), cloudHi: () => cloud('translate(0 -6)', sky), cloudLow: () => cloud('translate(4 -4)', sky), cloudBack: () => cloud('translate(-5 -5) scale(.82)', C.back),
          fog: () => `<g class="wx-fog" stroke="${C.fog}" stroke-width="3.4"><path d="M13 48.5H45"/><path d="M20 55H52"/><path d="M15 61.5H38"/></g>`,
          drizzle: () => drops(4, [[23, 48], [34, 52], [45, 48]]), rain: () => drops(10, [[23, 47], [34, 50], [45, 47]]),
          bolt: () => `<path class="wx-bolt" d="M36 36L24.5 51.5h7.5L28 63.5 42.5 46.5h-8L40 36z" fill="${C.bolt}" stroke="none"/>`,
          snow: () => flake(20, 51, 4.6) + flake(33.5, 56, 4.6) + flake(47, 51, 4.6)
        };

        const shade = s => { const ink = s.replace(/(fill|stroke)="#[0-9a-f]+"/g, '$1="#33291a"');
          return [[0, .09], [2.2, .075], [4.4, .06], [6.8, .045], [9.4, .035]].map(([w, o]) => {
            const fat = ink.replace(/stroke-width="([\d.]+)"/g, (m, n) => `stroke-width="${r2(+n + w)}"`).replace(/fill="#33291a"(?: stroke="none")?/g, `fill="#33291a" stroke="#33291a" stroke-width="${w}"`);
            return `<g opacity="${o}">${fat}</g>`; }).join(''); };
        const layer = s => `<g transform="translate(0 2.6)">${shade(s)}</g>${s}`;
        return `<svg class="wx-icon" shape-rendering="geometricPrecision" viewBox="0 0 64 64" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${L.map(l => layer(draw[l]())).join('')}</svg>`;
      }
      function describe(code, isDay = true) {
        if (code === 0) return [isDay ? 'clear-day' : 'clear-night', isDay ? 'Trời quang' : 'Đêm quang'];
        if (code === 1 || code === 2) return [isDay ? 'partly-day' : 'partly-night', code === 1 ? 'Ít mây' : 'Mây rải rác'];
        if (code === 3) return ['cloudy', 'Nhiều mây'];
        if ([45, 48].includes(code)) return ['fog', 'Sương mù'];
        if ([51, 53, 55, 56, 57].includes(code)) return ['drizzle', 'Mưa phùn'];
        if ([61, 63, 65, 66, 67].includes(code)) return ['rain', 'Mưa'];
        if ([80, 81, 82].includes(code)) return [isDay ? 'showers' : 'rain', 'Mưa rào'];
        if ([71, 73, 75, 77, 85, 86].includes(code)) return ['snow', 'Tuyết'];
        if (thunderCodes.has(code)) return ['thunder', 'Mưa dông'];
        return ['', 'Chưa có dữ liệu'];
      }
      const current_unitsOk = (data, key) => !data?.current_units?.[key] || data.current_units[key] === 'km/h';
      function validPayload(data) {
        if (!data || data.error || !data.current || !finite(data.utc_offset_seconds)) return false;
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(data.current.time || '')) return false;
        if (![data.current.temperature_2m, data.current.wind_speed_10m, data.current.weather_code].some(finite)) return false;
        if (finite(data.current.temperature_2m) && data.current_units?.temperature_2m !== '°C') return false;
        if (finite(data.current.wind_speed_10m) && data.current_units?.wind_speed_10m !== 'km/h') return false;
        return Number.isFinite(Date.parse(data.current.time + 'Z'));
      }
      const state = { city: CITIES.find(c => c.id === saved(CITY_KEY)) || CITIES[0], data: null, fetchedAt: 0, phase: 'loading', temperature: null, windSpeed: null, windDirection: null, windGusts: null, raining: false, thunder: false, fresh: false };
      let awakeFn = null, localHour = 12, timeFormatter, dateFormatter, dayFormatter, requestId = 0, controller = null, lastMinute = -1;
      let destroyed = false, clockTimer = null, refreshTimer = null, requestTimeout = null;
      let forecastData = null, forecastDay = '', forecastCity = '';
      const weatherEvents = new AbortController(), weatherListeners = new Set();
      const shortDay = new Intl.DateTimeFormat('vi-VN', { weekday: 'short', timeZone: 'UTC' });
      function setFormatters() {
        timeFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: SCENE_CLOCK.zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
        dateFormatter = new Intl.DateTimeFormat('vi-VN', { timeZone: SCENE_CLOCK.zone, day: '2-digit', month: '2-digit' });
        dayFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: state.city.zone, year: 'numeric', month: '2-digit', day: '2-digit' });
      }
      function updateClock() {
        const now = new Date(), time = timeFormatter.format(now), parts = time.split(':').map(Number);
        localHour = parts[0] + parts[1] / 60 + parts[2] / 3600;
        const shown = time.slice(0, 5);
        if ($('clock').textContent !== shown) $('clock').textContent = shown;
        $('clock').dateTime = now.toISOString();
        $('clock').setAttribute('aria-label', 'Giờ ' + SCENE_CLOCK.name + ': ' + shown);
        $('weather-date').textContent = dateFormatter.format(now).replace(/[-.]/g, '/') + ' · ' + SCENE_CLOCK.name.replace(/^.*\((.*)\)$/, '$1');
      }
      function renderForecast() {
        const daily = state.data?.daily, today = dayFormatter.format(new Date());
        if (forecastData === daily && forecastDay === today && forecastCity === state.city.id) return;
        forecastData = daily; forecastDay = today; forecastCity = state.city.id;
        const upcoming = (Array.isArray(daily?.time) ? daily.time : []).map((day, i) => ({ day, i })).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d.day) && Number.isFinite(Date.parse(d.day + 'T12:00:00Z')) && d.day > today).slice(0, 5);
        const rows = [];
        for (let n = 0; n < 5; n++) {
          const entry = upcoming[n], i = entry?.i, date = entry ? new Date(entry.day + 'T12:00:00Z') : null;
          const [kind, text] = describe(daily?.weather_code?.[i]);
          const lo = daily?.temperature_2m_min?.[i], hi = daily?.temperature_2m_max?.[i], pop = daily?.precipitation_probability_max?.[i];
          const wd = date ? shortDay.format(date).replace(/^Th(ứ)?\s*/, 'T') : '+' + (n + 1), label = date ? wd + ' ' + entry.day.slice(8) + '/' + entry.day.slice(5, 7) : 'Ngày +' + (n + 1);
          const li = document.createElement('li'); li.className = 'weather-day';
          const description = label + ': ' + text + ', ' + num(lo, 0) + ' đến ' + num(hi, 0) + ' °C' + (finite(pop) ? ', khả năng mưa ' + num(pop, 0) + '%' : '');
          li.title = description; li.setAttribute('aria-label', description);
          const caption = document.createElement('span'); caption.className = 'weather-day-label'; caption.textContent = wd;
          const icon = document.createElement('span'); icon.className = 'weather-day-icon'; if (kind) icon.innerHTML = weatherIcon(kind); else icon.textContent = '—'; icon.setAttribute('aria-hidden', 'true');
          const range = document.createElement('span'); range.className = 'weather-day-range';
          const max = document.createElement('b'); max.textContent = num(hi, 0) + '°';
          const min = document.createElement('span'); min.textContent = ' / ' + num(lo, 0) + '°';
          range.append(max, min); li.append(caption, icon, range); rows.push(li);
        }
        $('weather-forecast').replaceChildren(...rows);
        $('weather-forecast').setAttribute('aria-label', 'Dự báo 5 ngày tiếp theo tại ' + state.city.name);
      }
      function renderWeather() {
        const current = state.data?.current, now = Date.now();
        const observedAt = current ? Date.parse(current.time + 'Z') - state.data.utc_offset_seconds * 1000 : NaN;
        state.fresh = !!current && now - observedAt <= MAX_CURRENT_AGE && now >= observedAt - 15 * 60 * 1000 && now - state.fetchedAt <= MAX_CURRENT_AGE;
        state.temperature = finite(current?.temperature_2m) ? current.temperature_2m : null;
        state.windSpeed = finite(current?.wind_speed_10m) ? Math.max(0, current.wind_speed_10m) : null;
        state.windDirection = finite(current?.wind_direction_10m) ? current.wind_direction_10m : null;
        state.windGusts = finite(current?.wind_gusts_10m) && current_unitsOk(state.data, 'wind_gusts_10m') ? Math.max(0, current.wind_gusts_10m) : null;
        state.raining = state.fresh && (rainyCodes.has(current.weather_code) || current.rain > 0 || current.showers > 0);
        state.thunder = state.fresh && thunderCodes.has(current.weather_code);
        const [kind, text] = describe(current?.weather_code, current?.is_day !== 0), curIcon = $('weather-current-icon');
        if (current && kind) { if (curIcon.dataset.kind !== kind) { curIcon.innerHTML = weatherIcon(kind); curIcon.dataset.kind = kind; } } else { curIcon.textContent = '—'; curIcon.dataset.kind = ''; }
        $('weather-current-icon').setAttribute('aria-label', text);
        $('weather-current-icon').title = text;
        $('weather-temperature').textContent = num(state.temperature) + ' °C';
        $('weather-now-temp').textContent = current ? num(state.temperature, 0) + '°' : '—°';
        $('weather-wind').textContent = num(state.windSpeed) + ' km/h';
        $('weather-mast-city').textContent = state.city.name + ' · khí tượng';
        const stamp = current ? current.time.slice(11, 16) + ' ' + current.time.slice(8, 10) + '/' + current.time.slice(5, 7) : '';
        const stored = !!current && (state.phase !== 'ready' || !state.fresh);
        let status;
        if (state.phase === 'loading') status = current ? 'Đang cập nhật · bản lưu ' + stamp : 'Đang tải thời tiết…';
        else if (state.phase === 'error') status = current ? 'Chưa cập nhật được · bản lưu ' + stamp : 'Chưa có kết nối · bấm ↻ để thử lại';
        else if (stored) status = 'Bản lưu ' + stamp;
        else status = 'Dữ liệu ' + stamp + ' · mỗi 15 phút';
        $('weather-status').textContent = status;
        $('weather-dock').dataset.stale = String(stored || state.phase === 'error');
        $('weather-mast-status').textContent = current ? (stored ? 'Bản lưu · ' : '') + text + ' · ' + current.time.slice(11, 16) : (state.phase === 'error' ? 'Chưa có dữ liệu' : 'Đang tải…');
        $('weather-mast').title = status + ' · Dữ liệu mô hình Open-Meteo';
        $('weather-refresh').disabled = state.phase === 'loading';
        renderForecast();
        for (const listener of weatherListeners) listener(state);
      }
      function loadCache() {
        const cached = saved(CACHE_PREFIX + state.city.id), age = Date.now() - cached?.fetchedAt;
        if (cached && finite(cached.fetchedAt) && age >= 0 && age < 24 * 60 * 60 * 1000 && validPayload(cached.data)) {
          state.data = cached.data; state.fetchedAt = cached.fetchedAt; state.phase = 'cached';
        } else { state.data = null; state.fetchedAt = 0; state.phase = 'loading'; }
      }
      async function refreshWeather() {
        if (destroyed) return;
        const id = ++requestId, city = state.city;
        if (controller) controller.abort();
        const request = new AbortController(); controller = request;
        state.phase = 'loading'; renderWeather();
        if (requestTimeout !== null) clearTimeout(requestTimeout);
        const timeout = requestTimeout = setTimeout(() => request.abort(), 12000);
        const params = new URLSearchParams({ latitude: city.lat, longitude: city.lon, current: 'temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,rain,showers,weather_code,is_day,precipitation,relative_humidity_2m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,cape,surface_pressure', hourly: 'uv_index,shortwave_radiation,temperature_2m,wind_speed_10m,cloud_cover', daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max', timezone: city.zone, temperature_unit: 'celsius', wind_speed_unit: 'kmh', precipitation_unit: 'mm', forecast_days: '6' });
        try {
          const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, { signal: request.signal, credentials: 'omit' });
          if (!response.ok) throw new Error('Weather HTTP ' + response.status);
          const data = await response.json();
          if (id !== requestId) return;
          if (!validPayload(data)) throw new Error('Weather data unavailable');
          state.data = data; state.fetchedAt = Date.now(); state.phase = 'ready';
          save(CACHE_PREFIX + city.id, { data, fetchedAt: state.fetchedAt });
        } catch (_) { if (id === requestId) state.phase = 'error'; }
        finally { clearTimeout(timeout); if (requestTimeout === timeout) requestTimeout = null; if (!destroyed && id === requestId) { controller = null; renderWeather(); } }
      }
      const citySelect = $('weather-city'); citySelect.replaceChildren();
      for (const city of CITIES) { const option = document.createElement('option'); option.value = city.id; option.textContent = city.name; citySelect.append(option); }
      citySelect.value = state.city.id;
      citySelect.addEventListener('change', () => {
        state.city = CITIES.find(c => c.id === citySelect.value) || CITIES[0];
        save(CITY_KEY, state.city.id); setFormatters(); loadCache(); updateClock(); refreshWeather();
      }, { signal: weatherEvents.signal });
      $('weather-refresh').addEventListener('click', refreshWeather, { signal: weatherEvents.signal });
      function pauseWeather() {
        if (clockTimer !== null) clearInterval(clockTimer);
        if (refreshTimer !== null) clearInterval(refreshTimer);
        clockTimer = refreshTimer = null;
        if (controller) { requestId++; controller.abort(); controller = null; state.phase = state.data ? 'cached' : 'loading'; }
        if (requestTimeout !== null) clearTimeout(requestTimeout);
        requestTimeout = null;
      }
      function resumeWeather() {
        if (destroyed || document.hidden || clockTimer !== null) return;
        updateClock(); renderWeather();
        if (!controller && (!state.data || state.phase === 'cached' || Date.now() - state.fetchedAt >= REFRESH_MS)) refreshWeather();
        clockTimer = setInterval(() => {
          updateClock();
          const minute = Math.floor(Date.now() / 60000);
          if (minute !== lastMinute) { lastMinute = minute; renderWeather(); }
        }, 1000);
        refreshTimer = setInterval(() => { if (!document.hidden && !controller) refreshWeather(); }, REFRESH_MS);
      }
      function destroy() {
        if (destroyed) return;
        destroyed = true; pauseWeather(); weatherEvents.abort();
        state.data = null; forecastData = null; weatherListeners.clear();
      }
      document.addEventListener('visibilitychange', () => document.hidden ? pauseWeather() : resumeWeather(), { signal: weatherEvents.signal });
      window.addEventListener('pagehide', e => e.persisted ? pauseWeather() : destroy(), { signal: weatherEvents.signal });
      window.addEventListener('pageshow', resumeWeather, { signal: weatherEvents.signal });
      setFormatters(); loadCache(); resumeWeather();
      return { state, destroy, subscribe(listener) { weatherListeners.add(listener); listener(state); return () => weatherListeners.delete(listener); }, get localHour() { return localHour; }, get wildlifeAwake() { return awakeFn ? awakeFn() : localHour >= 6 && localHour < 18.5; }, setAwake(f) { awakeFn = f; } };
    })();
