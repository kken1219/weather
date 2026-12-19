'use strict';

// ---- 天気コード（WMO）→ 日本語・絵文字 ----
const WEATHER = {
  0: ['快晴', '☀️'], 1: ['晴れ', '🌤️'], 2: ['晴れ時々くもり', '⛅'], 3: ['くもり', '☁️'],
  45: ['霧', '🌫️'], 48: ['霧', '🌫️'],
  51: ['小雨', '🌦️'], 53: ['小雨', '🌦️'], 55: ['雨', '🌧️'],
  56: ['みぞれ', '🌨️'], 57: ['みぞれ', '🌨️'],
  61: ['小雨', '🌦️'], 63: ['雨', '🌧️'], 65: ['大雨', '🌧️'],
  66: ['みぞれ', '🌨️'], 67: ['みぞれ', '🌨️'],
  71: ['小雪', '🌨️'], 73: ['雪', '🌨️'], 75: ['大雪', '❄️'], 77: ['あられ', '🌨️'],
  80: ['にわか雨', '🌦️'], 81: ['にわか雨', '🌧️'], 82: ['激しいにわか雨', '⛈️'],
  85: ['にわか雪', '🌨️'], 86: ['強いにわか雪', '❄️'],
  95: ['雷雨', '⛈️'], 96: ['雷雨・ひょう', '⛈️'], 99: ['雷雨・ひょう', '⛈️'],
};
const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const KEY_PLACE = 'wx.place';
const KEY_CACHE = 'wx.cache';

const $ = (id) => document.getElementById(id);
let AREAS = [];

// ---- 保存データ ----
function loadJSON(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function saveJSON(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* 保存できなくても動作は続ける */ }
}

// ---- 地域選択 ----
function fillSelect(sel, items, placeholder) {
  sel.innerHTML = '';
  const ph = new Option(placeholder, '');
  ph.disabled = true; ph.selected = true;
  sel.add(ph);
  items.forEach((name, i) => sel.add(new Option(name, String(i))));
  sel.disabled = items.length === 0;
}

function currentRegion() { return AREAS[$('selRegion').value]; }
function currentPref() { const r = currentRegion(); return r && r.prefs[$('selPref').value]; }

function onRegionChange() {
  const r = currentRegion();
  fillSelect($('selPref'), r.prefs.map(p => p.name), '都道府県を選ぶ');
  fillSelect($('selCity'), [], '市区町村を選ぶ');
  $('selCity').disabled = true;
  // 都道府県が1つだけ（北海道）なら自動で選ぶ
  if (r.prefs.length === 1) { $('selPref').value = '0'; onPrefChange(); }
  updateOk();
}
function onPrefChange() {
  const p = currentPref();
  fillSelect($('selCity'), p.cities.map(c => c[0]), '市区町村を選ぶ');
  updateOk();
}
function updateOk() { $('okBtn').disabled = $('selCity').value === ''; }

function openPicker() {
  const place = loadJSON(KEY_PLACE);
  fillSelect($('selRegion'), AREAS.map(r => r.name), '地方を選ぶ');
  fillSelect($('selPref'), [], '都道府県を選ぶ'); $('selPref').disabled = true;
  fillSelect($('selCity'), [], '市区町村を選ぶ'); $('selCity').disabled = true;
  // 前回の選択を初期表示
  if (place) {
    const ri = AREAS.findIndex(r => r.name === place.region);
    if (ri >= 0) {
      $('selRegion').value = String(ri); onRegionChange();
      const pi = AREAS[ri].prefs.findIndex(p => p.name === place.pref);
      if (pi >= 0) {
        $('selPref').value = String(pi); onPrefChange();
        const ci = AREAS[ri].prefs[pi].cities.findIndex(c => c[0] === place.city);
        if (ci >= 0) $('selCity').value = String(ci);
      }
    }
  }
  updateOk();
  $('cancelBtn').hidden = !place;
  $('changeBtn').hidden = true;
  $('picker').hidden = false;
  $('forecast').hidden = true;
}

function closePicker() {
  $('picker').hidden = true;
  $('forecast').hidden = false;
  $('changeBtn').hidden = false;
}

function confirmPlace() {
  const r = currentRegion(), p = currentPref();
  const c = p && p.cities[$('selCity').value];
  if (!c) return;
  const place = { region: r.name, pref: p.name, city: c[0], lat: c[1], lon: c[2] };
  saveJSON(KEY_PLACE, place);
  closePicker();
  showPlace(place);
  $('days').innerHTML = '';
  fetchForecast(place);
}

// ---- 予報表示 ----
function showPlace(place) {
  $('placeSub').textContent = place.pref;
  $('placeName').textContent = place.city;
  document.title = place.city + 'の週間天気';
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function render(daily) {
  const today = todayStr();
  const ul = $('days');
  ul.innerHTML = '';
  daily.time.forEach((t, i) => {
    if (t < today) return; // 古いキャッシュの過去日は出さない
    const [y, m, d] = t.split('-').map(Number);
    const wd = new Date(y, m - 1, d).getDay();
    const [label, icon] = WEATHER[daily.weather_code[i]] || ['—', '❔'];
    const tmax = daily.temperature_2m_max[i], tmin = daily.temperature_2m_min[i];
    const li = document.createElement('li');
    li.className = 'day' + (t === today ? ' today' : '') + (wd === 6 ? ' sat' : wd === 0 ? ' sun' : '');
    li.innerHTML = `
      <div class="date"><div class="md">${m}/${d}</div><div class="wd">(${WEEKDAYS[wd]})${t === today ? '<span class="tag">今日</span>' : ''}</div></div>
      <div class="icon" aria-hidden="true">${icon}</div>
      <div class="wx">${label}</div>
      <div class="temps"><span class="tmax">${fmt(tmax)}<span class="unit">℃</span></span><span class="tmin">${fmt(tmin)}<span class="unit">℃</span></span></div>`;
    ul.appendChild(li);
  });
}
function fmt(v) { return v == null ? '-' : String(Math.round(v)); }

function setStatus(text, isError) {
  $('status').textContent = text;
  $('status').classList.toggle('error', !!isError);
}

async function fetchForecast(place) {
  setStatus('予報を取得しています…');
  $('reloadBtn').disabled = true;
  const url = 'https://api.open-meteo.com/v1/forecast'
    + `?latitude=${place.lat}&longitude=${place.lon}`
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min'
    + '&timezone=Asia%2FTokyo&forecast_days=7';
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    saveJSON(KEY_CACHE, { city: place.city, pref: place.pref, at: Date.now(), daily: data.daily });
    render(data.daily);
    setStatus(updatedText(Date.now()));
  } catch (e) {
    const cache = loadJSON(KEY_CACHE);
    if (cache && cache.city === place.city && cache.pref === place.pref) {
      render(cache.daily);
      setStatus('通信できないため、前回の予報を表示しています（' + updatedText(cache.at) + '）', true);
    } else {
      setStatus('予報を取得できませんでした。電波の良い所で「最新の予報に更新」を押してください。', true);
    }
  } finally {
    $('reloadBtn').disabled = false;
  }
}
function updatedText(ms) {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} 更新`;
}

// ---- 起動 ----
async function init() {
  $('selRegion').addEventListener('change', onRegionChange);
  $('selPref').addEventListener('change', onPrefChange);
  $('selCity').addEventListener('change', updateOk);
  $('okBtn').addEventListener('click', confirmPlace);
  $('cancelBtn').addEventListener('click', closePicker);
  $('changeBtn').addEventListener('click', openPicker);
  $('reloadBtn').addEventListener('click', () => { const p = loadJSON(KEY_PLACE); if (p) fetchForecast(p); });

  try {
    AREAS = await (await fetch('cities.json')).json();
  } catch {
    setStatus('地域データを読み込めませんでした。', true);
    $('forecast').hidden = false;
    return;
  }

  const place = loadJSON(KEY_PLACE);
  if (place) {
    showPlace(place);
    $('forecast').hidden = false;
    const cache = loadJSON(KEY_CACHE);
    if (cache && cache.city === place.city && cache.pref === place.pref) render(cache.daily); // まず前回分を即表示
    fetchForecast(place);
  } else {
    openPicker(); // 初回は地域選択から
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

init();
