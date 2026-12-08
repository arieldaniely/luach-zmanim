import { calendarDay, calendarDateLabel, calendarYear, completePdfRange, dayNumber, fullMonthRange, gregorianMonths, hebrewDate, hebrewMonths, hebrewNumber,
  isoDate, monthPages, offsetDay, parseCalendarDate, weekdays, weekday, yearMonths } from './calendar.mjs';
import { candleChoices, loadWorldLocations, locations, validateLocation } from './locations.mjs';
import { indexLocations, normalizePlaceName, searchLocations } from './location-search.mjs';
import { deviceCoordinates, findAddresses, lookupElevation, resolvePreciseLocation } from './precise-location.mjs';
import { mountLocationMap } from './location-map.mjs';
import { calculateDay, calendarTimeSelection, communityCalendarTimes, currentProfileId, defaultCandleMinutes, defaultTimeRounding,
  defaultTimes, disclaimer, formatProfileTime, independenceNotice, methodMap, methods, onlyEvent, saveCustomMethod,
  selectableMethods, timeMap, timeRoundingModes, times } from './methods.mjs';
import { usesTerrain } from './profile-rules.mjs';
import { defaultObservances, groupObservances, loadObservances, observanceCredit, observanceMap, observances } from './observances.mjs';
import { localEvents, localLearning, localReadings } from './local-calendar.mjs';
import { dateInZone, formatTime, MINUTE, solarDay } from './solar.mjs';
import { dailyContent, monthVerse } from './daily-content.mjs';
import { additionalDailyHalachot, halachaYomit } from './halachayomit.mjs';
import { loadTerrainHorizon } from './terrain-horizon.mjs';
import { communityObservationPlace } from './community-solar.mjs';
import { isBlessingNight, moonBlessingNotes } from './moon-blessing.mjs';
import { installDatePicker } from './date-picker.mjs';
import { dailyCardRows, dailyTimeline, dailyTimeRows, featuredEvents, primaryTimes, zmanAlternatives, zmanPresentation } from './daily-zmanim.mjs';

const $ = id => document.getElementById(id);
const sectionLinks = [...document.querySelectorAll('.main-nav a[href^="#"]')];
function updateActiveSectionLink() {
  const selected = sectionLinks.find(link => link.hash === location.hash) ?? sectionLinks[0];
  for (const link of sectionLinks) {
    if (link === selected) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
addEventListener('hashchange', updateActiveSectionLink);
updateActiveSectionLink();

const enc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const icons = {
  book: '<path d="M12 7c-3-2.6-6-2.9-9-2v14c3-.9 6-.6 9 2 3-2.6 6-2.9 9-2V5c-3-.9-6-.6-9 2Zm0 0v14"/>',
  code: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-12-2 14"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  today: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/><circle cx="12" cy="15.5" r="2"/>',
  swap: '<path d="M4 8h15l-3-3m4 11H5l3 3"/>',
  sliders: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="11" cy="18" r="2" fill="currentColor"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M10 9v11"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>', left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>',
  refresh: '<path d="M20 7v5h-5m4.5-2a8 8 0 1 0-1.6 7.5"/>',
  link: '<path d="m10 13 4-4m-6 6-2 2a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m4 1 2-2a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0" transform="translate(1 0)"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  dawn: '<path d="M3 17h18M5 21h14m-7-17v3m-6 2 2 2m10-2-2 2m-8 6a4 4 0 1 1 8 0"/>',
  rise: '<path d="M3 18h18m-12-6 3-3 3 3m-3-3v7M5 14l1 1m12 0 1-1M12 4v2"/>',
  set: '<path d="M3 18h18m-12-5 3 3 3-3m-3-4v7M5 14l1 1m12 0 1-1M12 4v2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.5 15A8.5 8.5 0 0 1 9 3.5 8.7 8.7 0 1 0 20.5 15Z"/>',
  stars: '<path d="m9 4 1.6 4.4L15 10l-4.4 1.6L9 16l-1.6-4.4L3 10l4.4-1.6L9 4Zm9 10 1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1 1-2.5Z"/>',
  candles: '<path d="M4 21h16M6 21v-8h4v8m4 0V9h4v12M8 10c-2-1-2-2 0-4 2 2 2 3 0 4Zm8-4c-2-1-2-2 0-4 2 2 2 3 0 4Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  tallit: '<path d="M4 5h16v12H4zm3 0v12m2-12v12m6-12v12m2-12v12M5 17v3m4-3v3m6-3v3m4-3v3"/>',
  fast: '<path d="M8 7c0 4-3 6-3 9a7 5 0 0 0 14 0c0-3-3-5-3-9H8ZM6 4h12M4 20 20 4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};
function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
}
for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);

const layoutNames = {
  month: 'טבלה חודשית', grid: 'לוח קיר', fortnight: 'טבלה דו־שבועית', week: 'טבלה שבועית',
  spread: 'שבועיים בשני טורים', cards: 'כרטיסי ימים', desk: 'לוח שולחני',
};
const themes = ['sage', 'ink', 'paper', 'sand', 'plum'];
const cardLayouts = new Set(['spread', 'cards', 'desk']);
const rangeFor = system => system === 'hebrew' ? [5661, 5860] : [1901, 2099];
const dailyMin = dayNumber('1900-01-01');
const dailyMax = dayNumber('2100-12-31');
const gDate = new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', day: '2-digit', month: '2-digit' });
const exportDate = new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });
const compactDate = day => new Date(day.date).getUTCDate();
const cityMap = new Map(locations.map(place => [place.id, place]));
const localPlacesIndex = indexLocations(locations);
const worldLocationId = id => typeof id === 'string' && /^geo-\d+$/.test(id);
let worldPlacesIndex;
let worldSearchRequest;
function prepareWorldLocations() {
  worldSearchRequest ??= loadWorldLocations().then(places => {
    worldPlacesIndex = indexLocations(places);
    for (const place of places) cityMap.set(place.id, place);
  }).catch(error => {
    worldSearchRequest = undefined;
    throw error;
  });
  return worldSearchRequest;
}
const today = () => dateInZone(Date.now(), state.place.tz);
const selectedFrom = (value, map, fallback) => {
  const values = Array.isArray(value) ? [...new Set(value.filter(id => map.has(id)))] : [];
  return values.length ? values : [...fallback];
};
const bounded = (value, min, max, fallback) =>
  Number.isInteger(value) && value >= min && value <= max ? value : fallback;
const storageKey = 'ofek.settings.v1';
function selectedObservances(value) {
  return Array.isArray(value) ? [...new Set(value.filter(id => observanceMap.has(id)))] : [...defaultObservances];
}
function savedOffsets(input) {
  if (typeof input !== 'object' || !input) return {};
  return Object.fromEntries(Object.entries(input).filter(([id, minutes]) =>
    (cityMap.has(id) || worldLocationId(id) || id === 'custom') && Number.isInteger(minutes) && minutes >= 0 && minutes <= 120));
}
function getSaved() {
  let local = {};
  try { local = JSON.parse(localStorage.getItem(storageKey)) ?? {}; } catch { /* Stored settings may be unavailable. */ }
  try {
    const hash = decodeURIComponent(location.hash.slice(1));
    if (!hash.startsWith('{')) return local;
    const shared = JSON.parse(hash);
    return { ...shared, customMethods: [
      ...(Array.isArray(local.customMethods) ? local.customMethods : []),
      ...(Array.isArray(shared.customMethods) ? shared.customMethods : []),
    ] };
  } catch {
    return local;
  }
}

function load(saved, worldSnapshot) {
  const place = cityMap.get(saved.city) ??
    (worldSnapshot ? { ...worldSnapshot, id: saved.city } : null) ??
    validateLocation(saved.custom) ?? locations[0];
  const here = dayNumber(dateInZone(Date.now(), place.tz));
  const system = saved.system === 'hebrew' ? 'hebrew' : 'gregorian';
  const currentYear = calendarYear(here, system);
  const year = bounded(saved.year, ...rangeFor(system), currentYear);
  const months = yearMonths(system, year);
  const currentMonth = Math.max(0, months.findIndex(month => month.start <= here && month.end >= here));
  const first = bounded(saved.start, 0, months.length - 1, currentMonth);
  const last = bounded(saved.end, first, months.length - 1, first);
  const start = bounded(parseCalendarDate(saved.startDate), dailyMin, dailyMax, months[first].start);
  const end = bounded(parseCalendarDate(saved.endDate), start, dailyMax, Math.max(start, months[last].end));
  const customMethods = Array.isArray(saved.customMethods)
    ? [...new Map(saved.customMethods.map(saveCustomMethod).filter(Boolean).map(method => [method.id, method])).values()] : [];
  const rounding = timeRoundingModes.has(saved.rounding) ? saved.rounding
    : saved.seconds === true ? 'seconds' : saved.roundLeChumra === true ? 'le-chumra' : defaultTimeRounding;
  return {
    place, system, start, end,
    methods: selectedFrom(Array.isArray(saved.methods) ? saved.methods.map(currentProfileId) : saved.methods, methodMap, ['gra']), customMethods,
    times: calendarTimeSelection(saved.times),
    observances: selectedObservances(saved.observances), candleOffsets: savedOffsets(saved.candleOffsets),
    layout: Object.hasOwn(layoutNames, saved.layout) ? saved.layout : 'month',
    theme: themes.includes(saved.theme) ? saved.theme : 'sage', rounding,
  };
}
const saved = getSaved();
const worldSnapshot = worldLocationId(saved.city) && validateLocation(saved.worldLocation);
if (worldLocationId(saved.city) && !worldSnapshot) {
  try { await prepareWorldLocations(); } catch { /* The built-in locations are still available. */ }
}
const state = load(saved, worldSnapshot);
const showsSecondsThroughout = () => ['seconds', 'nearest-five-seconds', 'nearest-quarter-minute'].includes(state.rounding);
let pages = [];
let pageIndex = 0;
let calculated = new Map();
let editorial = new Map();
let editorialKey = null;
let editorialRange = null;
let editorialLoading = false;
let editorialError = false;
const singleDayEditorial = new Map();
const studyRequests = new Map();
const terrainRequests = new Map();
const terrainModels = () => new Set(state.methods.map(id => methodMap.get(id).solarModel ?? 'default'));
const terrainKey = () => JSON.stringify([state.place.id, state.place.lat, state.place.lon, state.place.elevation,
  ...[...terrainModels()].sort()]);
const activeTerrain = () => terrainRequests.get(terrainKey());
const profileNeedsTerrain = (place = state.place) => state.methods.some(id => usesTerrain(methodMap.get(id).settings, place));
const timeMatchesPlace = item => !item.locationId || item.locationId === state.place.id;
const timeUsesTerrain = item => item.terrain ?? false;
const wantsTerrain = () => profileNeedsTerrain() || state.times.some(id => {
  const item = timeMap.get(id);
  return timeUsesTerrain(item) && timeMatchesPlace(item);
});
let selectedDay = null;
let detailDay = null;

function serialize(shared = false) {
  const { place, start, end, ...settings } = state;
  return {
    ...settings, city: place.id, startDate: isoDate(start), endDate: isoDate(end),
    ...(shared && { customMethods: settings.customMethods.filter(item => settings.methods.includes(item.id)) }),
    ...(place.id === 'custom' && { custom: place }),
    ...(worldLocationId(place.id) && {
      worldLocation: {
        name: place.name, lat: place.lat, lon: place.lon, elevation: place.elevation,
        tz: place.tz, candles: place.candles,
      },
    }),
  };
}
function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(serialize())); } catch { /* The current session still works. */ }
}
let messageTimer;
function inform(message) {
  $('message').textContent = message;
  $('message').hidden = false;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { $('message').hidden = true; }, 3600);
}

const startYear = () => calendarYear(state.start, state.system);
const preferredCandleOffset = () => state.candleOffsets[state.place.id];
const defaultCandleOffsets = () => [...new Set(state.methods.map(id => defaultCandleMinutes(state.place, id)))];
const candleLabel = () => [...new Set(state.methods.map(id => defaultCandleMinutes({
  ...state.place, candleOverride: preferredCandleOffset(),
}, id)))].join(' / ') + ' דק׳ לפני השקיעה';
function syncCandleControls() {
  const override = preferredCandleOffset();
  const defaults = defaultCandleOffsets();
  const { local, regional } = candleChoices(state.place, defaults.length === 1 ? defaults[0] : null);
  const options = ids => ids.map(minutes => '<option value="' + minutes + '">' + minutes + ' דקות</option>').join('');
  $('candle-select').innerHTML = '<option value="default">' + defaults.join(' / ') + ' דקות · ברירת מחדל</option>' +
    (local.length ? '<optgroup label="אפשרויות מקומיות">' + options(local) + '</optgroup>' : '') +
    (regional.length ? '<optgroup label="מנהגים נפוצים">' + options(regional) + '</optgroup>' : '') +
    '<option value="custom">מספר דקות מותאם</option>';
  const custom = override !== undefined && ![...local, ...regional].includes(override);
  $('candle-select').value = override === undefined ? 'default' : custom ? 'custom' : String(override);
  $('candle-custom-label').hidden = !custom;
  $('candle-custom').value = override ?? defaults[0];
}

function syncControls() {
  $('city-search').value = state.place.name;
  $('city-meta').textContent = [state.place.israel ? 'לוח ארץ ישראל' : 'לוח חו״ל',
    state.place.cityName, Math.round(state.place.elevation) + ' מ׳'].filter(Boolean).join(' · ');
  syncCandleControls();
  $('system').value = state.system;
  for (const [id, date] of [['start-date', state.start], ['end-date', state.end]]) {
    $(id).innerHTML = '<span>' + enc(calendarDateLabel(date, 'hebrew')) + '</span><small>' +
      enc(gDate.format(date)) + '</small>';
  }
  $('method-count').textContent = state.methods.length;
  $('time-count').textContent = state.times.length;
  $('observance-count').textContent = state.observances.length;
  $('layout').value = state.layout;
  $('theme').value = state.theme;
  const rounding = $('time-rounding');
  rounding.value = state.rounding;
  $('rounding-description').textContent = rounding.selectedOptions[0].dataset.description;
  for (const [preview, sample, time] of [['rise', '06:14:41', 'rise'], ['shema', '08:47:23', 'graShema']]) {
    $('rounding-' + preview).textContent = formatProfileTime(Date.parse('2026-01-01T' + sample + 'Z'), 'UTC',
      false, time, state.methods[0], false, state.place, state.rounding);
  }
  $('sheet').dataset.theme = state.theme;
}

function groupPages() {
  if (state.layout === 'month' || state.layout === 'grid') {
    return monthPages(state.system, state.start, state.end);
  }
  const result = [];
  const last = state.end;
  for (let start = state.start; start <= last;) {
    const fortnight = ['fortnight', 'spread'].includes(state.layout);
    const days = fortnight ? (state.layout === 'spread' ? 14 - weekday(start) : 14) : 7 - weekday(start);
    const end = Math.min(last, offsetDay(start, days - 1));
    result.push({ start, end, label: (fortnight ? 'שבועיים ' : 'שבוע ') + '· ' + shortDate.format(start) + '–' + shortDate.format(end) });
    start = offsetDay(end, 1);
  }
  return result;
}

function getDay(date) {
  if (!calculated.has(date)) {
    const day = calendarDay(date, state.place);
    day.values = calculateDay(day, calculationPlace(), state.methods, state.times);
    if (calculated.size >= 366) calculated.delete(calculated.keys().next().value);
    calculated.set(date, day);
  }
  return calculated.get(date);
}
function calculationPlace() {
  const terrain = activeTerrain();
  return { ...state.place, candleOverride: preferredCandleOffset(), horizon: terrain?.horizon,
    communityHorizon: terrain?.communityHorizon };
}

async function loadCalendarTerrain(place, models = terrainModels()) {
  const community = communityObservationPlace(place);
  const separate = community !== place;
  const [standard, local] = await Promise.allSettled([
    !separate || models.has('default') ? loadTerrainHorizon(place) : undefined,
    separate && models.has('community') ? loadTerrainHorizon(community) : undefined,
  ]);
  const horizon = standard.value;
  const communityHorizon = separate ? local.value : horizon;
  return { horizon, communityHorizon, profiles: horizon ?? communityHorizon,
    error: [standard, local].some(result => result.status === 'rejected') };
}

function renderTerrainStatus() {
  const terrain = wantsTerrain() ? activeTerrain() : null;
  $('terrain-status').hidden = !terrain || (!terrain.loading && !terrain.error);
  $('terrain-status').textContent = terrain?.loading ? 'טוען נתוני תוואי שטח לחישוב האופק…'
    : 'נתוני תוואי השטח אינם זמינים כרגע (לא נמצאו אריחים מקומיים תחת assets/terrain ואין חיבור לאריחים המקוונים).';
  $('terrain-retry').hidden = !terrain?.error;
}

function ensureTerrain(retry = false) {
  const key = terrainKey();
  const existing = terrainRequests.get(key);
  if (existing && (!retry || existing.loading)) return;
  if (terrainRequests.size >= 6) {
    const removable = [...terrainRequests].find(([other, request]) => other !== key && !request.loading);
    if (removable) terrainRequests.delete(removable[0]);
  }
  const terrain = { loading: true };
  const place = state.place;
  const models = terrainModels();
  terrainRequests.set(key, terrain);
  renderTerrainStatus();
  // Let the browser paint the current times before the survey samples the surrounding terrain.
  terrain.promise = new Promise(resolve => {
    if (document.hidden) setTimeout(resolve, 0);
    else requestAnimationFrame(() => setTimeout(resolve, 0));
  }).then(() => loadCalendarTerrain(place, models)).then(result => Object.assign(terrain, result))
    .catch(() => { terrain.error = true; }).finally(() => {
      terrain.loading = false;
      if (terrainKey() !== key || activeTerrain() !== terrain) return;
      calculated = new Map();
      renderObservanceStatus();
      renderTerrainStatus();
      if (terrain.profiles && wantsTerrain()) renderPage();
      if (dayDialog.open) {
        if (terrain.profiles) renderDayTimes();
        refreshDayTerrain();
      }
    });
  renderObservanceStatus();
}
function daysOf(page) {
  const days = [];
  for (let date = page.start; date <= page.end; date = offsetDay(date, 1)) days.push(getDay(date));
  return days;
}

function renderObservanceStatus() {
  $('observance-status').hidden = !editorialLoading && !editorialError;
  $('observance-status').textContent = editorialLoading ? 'טוען פרשות, מועדים ולימוד יומי…'
    : editorialError ? 'נתוני הפרשות, המועדים והלימוד היומי אינם זמינים כרגע. זמני היום זמינים.' : '';
  $('observance-retry').hidden = !editorialError;
  $('observance-credit').hidden = !editorial.size;
  const exportingBlocked = editorialLoading || (wantsTerrain() && activeTerrain()?.loading);
  $('print').disabled = exportingBlocked;
  $('csv').disabled = exportingBlocked;
}

function selectedRange() {
  return { start: state.start, end: state.end };
}

function observanceRequest({ start, end }) {
  return {
    start: isoDate(start), end: isoDate(end),
    israel: state.place.israel, ids: [...state.observances].sort(),
  };
}

function updateObservances() {
  const request = observanceRequest(pages[pageIndex]);
  const key = JSON.stringify(request);
  if (key === editorialKey) return;
  editorialKey = key;
  editorialRange = { start: request.start, end: request.end };
  editorial = new Map();
  editorialError = false;
  editorialLoading = !!request.ids.length;
  renderObservanceStatus();
  if (!editorialLoading) return;
  if (!studyRequests.has(key)) {
    if (studyRequests.size >= 24) studyRequests.delete(studyRequests.keys().next().value);
    studyRequests.set(key, loadObservances(request).catch(error => {
      studyRequests.delete(key);
      throw error;
    }));
  }
  studyRequests.get(key).then(data => {
    if (key === editorialKey) editorial = data;
  }).catch(() => {
    if (key === editorialKey) editorialError = true;
  }).finally(() => {
    if (key !== editorialKey) return;
    editorialLoading = false;
    renderObservanceStatus();
    renderPage();
  });
}
$('observance-retry').addEventListener('click', () => {
  editorialKey = null;
  updateObservances();
});

function editorialEntriesForDay(day, ids) {
  if (editorialRange && day.iso >= editorialRange.start && day.iso <= editorialRange.end) {
    return editorial.get(day.iso) ?? [];
  }
  if (!ids.length) return [];
  const key = day.iso + '|' + state.place.israel + '|' + [...ids].sort().join(',');
  if (!singleDayEditorial.has(key)) {
    if (singleDayEditorial.size >= 64) singleDayEditorial.delete(singleDayEditorial.keys().next().value);
    const items = groupObservances([
      ...localEvents(day.iso, day.iso, state.place.israel),
      ...localLearning(day.iso, day.iso, state.place.israel, ids),
    ], ids).get(day.iso) ?? [];
    singleDayEditorial.set(key, items);
  }
  return singleDayEditorial.get(key);
}

function dayContent(day, ids, kind) {
  return editorialEntriesForDay(day, ids).filter(item =>
    ids.includes(item.id) && observanceMap.get(item.id).kind === kind);
}

function calendarNotes(day, ids) {
  const labels = [day.event, ...dayContent(day, ids, 'calendar').map(item => item.name)].filter(Boolean);
  return [...new Set(labels)];
}

function studyNotes(day, ids, labeled = false) {
  return dayContent(day, ids, 'study').map(item =>
    '<span>' + (labeled ? '<strong>' + enc(observanceMap.get(item.id).label) + '</strong> ' : '') +
    enc(item.name) + '</span>').join('');
}
const nextDayExpected = new Set(['midnight', 'middle-watch']);
function dayShiftFor(value, id, dayIso) {
  if (!dayIso || nextDayExpected.has(id) || timeMap.get(id)?.duration || !Number.isFinite(value)) return 0;
  const localDate = dateInZone(value, state.place.tz);
  return localDate === dayIso ? 0 : localDate > dayIso ? 1 : -1;
}
function localClock(value, id, method, afterDark = false) {
  if (timeMap.get(id)?.duration && Number.isFinite(value)) {
    const seconds = Math.round(value * 60);
    return state.rounding === 'seconds' ? Math.floor(seconds / 60) + ' דק׳ ' + seconds % 60 + ' שנ׳' : Math.round(value) + ' דק׳';
  }
  const place = id === 'candles' ? { ...state.place, candleOverride: preferredCandleOffset() } : state.place;
  return formatProfileTime(value, place.tz, false, id, method, afterDark, place, state.rounding);
}
function clockHtml(value, shift = 0, stacked = false) {
  const clock = /^(\d{1,2}:\d{2})(:\d{2})$/.exec(value);
  const half = /^\d{1,2}:\d{2}([.:])$/.exec(value)?.[1];
  const title = half === '.' ? 'חצי הדקה הראשון' : 'חצי הדקה השני';
  const shiftTag = shift === 1 ? '<sup class="day-shift" title="חל ביום שלמחרת">+1</sup>'
    : shift === -1 ? '<sup class="day-shift" title="חל ביום הקודם">−1</sup>' : '';
  const parts = stacked && /^(\d{1,2}):(\d{2})(:\d{2}|[.:])?$/.exec(value);
  if (parts) {
    const [, hours, minutes, precision] = parts;
    const suffix = half ? '<span class="half-minute">' + half + '</span>' : precision ? '<small>' + precision + '</small>' : '';
    return '<bdi class="clock clock-stacked" dir="ltr"' + (half ? ' title="' + title + '"' : '') +
      '><span class="daily-sr-only">' + enc(value) + '</span><span aria-hidden="true">' + hours.padStart(2, '0') +
      '</span><span aria-hidden="true">' + minutes + suffix + '</span>' + shiftTag + '</bdi>';
  }
  return '<bdi class="clock"' + (/^\d{1,2}:/.test(value) ? ' dir="ltr"' : '') + (half ? ' title="' + title + '"' : '') + '>' +
    (clock ? clock[1] + '<span class="clock-seconds">' + clock[2] + '</span>' : half
      ? enc(value.slice(0, -1)) + '<span class="half-minute">' + half + '</span>' : enc(value)) + shiftTag + '</bdi>';
}
const usesHalfMarks = usingPrintedPreset => [defaultTimeRounding, 'minute-start-marks', 'sunset-offsets-marks'].includes(state.rounding) ||
  (state.rounding === 'profile' && (usingPrintedPreset || state.methods.some(id =>
    ['half-minute-marks', 'quarter-horizon'].includes(methodMap.get(id)?.settings.rounding))));
const activeDisclaimer = (usingPrintedPreset = false) => disclaimer + (usesHalfMarks(usingPrintedPreset)
  ? ' סימוני חצי דקה: נקודה (.) בחצי הראשון של הדקה, נקודתיים (:) בחצי השני.' : '');
function dayClass(day) {
  return (day.sacred ? ' sacred' : '') + (day.iso === today() ? ' current-day' : '');
}
function eventApplies(day, id) {
  const applies = timeMap.get(id)?.applies;
  if (applies) return applies(day);
  const conditions = {
    candles: day.candles || day.candlesAfterDark, havdalah: day.havdalah,
    havdalahRt: day.havdalah, fastStart: day.kind === 'fast',
    fastEnd: ['fast', 'longFast'].includes(day.kind) || day.yomKippur, fastEvening: day.fastTomorrow || day.kippurTomorrow,
    chametzEat: day.chametzEat, chametzBurn: day.chametzBurn,
  };
  return !onlyEvent.has(id) || conditions[id];
}

function values(day, id) {
  if (!eventApplies(day, id)) return '<span class="dash" title="הזמן אינו חל ביום זה">·</span>';
  const shown = state.methods.map(method => localClock(day.values[method][id], id, method, day.candlesAfterDark));
  const extra = id === 'candles' && day.candlesAfterDark ? '<span class="after-dark"> אחרי החשכה</span>' : '';
  function clock(index) {
    const method = state.methods[index];
    const time = shown[index];
    const raw = day.values[method][id];
    const content = clockHtml(time, dayShiftFor(raw, id, day.iso));
    return content;
  }
  if (new Set(shown).size === 1) return clock(0) + extra;
  return '<div class="compare">' + shown.map((_, index) =>
    '<div title="' + enc(methodMap.get(state.methods[index]).name) + '">' + clock(index) +
    '<span class="method-tag c' + index % 6 + '">' + (index + 1) + '</span></div>').join('') + extra + '</div>';
}

function eventLabels(day, calendarIds) {
  return calendarNotes(day, calendarIds).map(label => '<span class="event">' + enc(label) + '</span>').join('');
}

function cellTime(day, id, method, stacked = false) {
  if (!method) return values(day, id);
  const applies = eventApplies(day, id);
  const raw = applies ? day.values[method][id] : null;
  return clockHtml(applies ? localClock(raw, id, method, day.candlesAfterDark) : '·',
    applies ? dayShiftFor(raw, id, day.iso) : 0, stacked) +
    (id === 'candles' && day.candlesAfterDark ? '<span class="after-dark"> אחרי החשכה</span>' : '');
}

function detailsDate() {
  return selectedDay ?? dayNumber(today());
}

function skyButton(id, content, label, method) {
  return '<button type="button" class="zman-inspect" data-sky-event="' + id + '" data-sky-method="' + method +
    '" aria-haspopup="dialog" aria-controls="sky-dialog" aria-label="' + enc(label) +
    '" title="' + enc(label) + '">' + content + '</button>';
}

const compactLabels = {
  noon: 'היום', midnight: 'הלילה', mincha: 'גדולה', minchaSmall: 'קטנה', plag: 'פלג', night: 'לפי השיטה', rt: 'רבנו תם',
};
const shortCardTitles = {
  dawn: 'ע״ה', tallit: 'טלית ותפילין', rise: 'נץ', shema: 'סו״ז ק״ש', tefila: 'סו״ז תפילה',
  set: 'שקיעה', night: 'צה״כ',
};
const horizonEvents = [...new Set([...defaultTimes, ...featuredEvents, 'havdalahRt', 'midnight'])];
const comparedHorizonTimes = new Set(Object.values(primaryTimes).flat());
const horizonHitWidth = 20;
let horizonDay, horizonPosition;

function adaptiveLabel(full, short = full) {
  if (full === short) return enc(full);
  return '<span class="daily-sr-only">' + enc(full) + '</span><span class="daily-label-full" aria-hidden="true">' +
    enc(full) + '</span><span class="daily-label-short" aria-hidden="true">' + enc(short) + '</span>';
}

function dailyCards(cards, day, method) {
  return cards.map(([root, ...ids]) => {
    const { title, icon: symbol } = zmanPresentation(root);
    const readouts = ids.length ? ids : [root];
    const cardTitle = { mincha: 'מנחה', noon: 'חצות', set: 'שקיעת החמה' }[root] ?? title;
    return '<button type="button" class="daily-card" data-daily-count="' + readouts.length + '" data-daily-zman="' + root +
      '" aria-haspopup="dialog" aria-controls="day-dialog"><span class="daily-card-label">' + icon(symbol) +
      '<span>' + adaptiveLabel(cardTitle, shortCardTitles[root]) + '</span>' +
      '</span><span class="daily-readouts">' + readouts.map(id => '<span data-zman-readout="' + id + '">' + (ids.length
      ? '<small>' + adaptiveLabel(compactLabels[id] ?? zmanPresentation(id).label, id === 'rt' ? 'ר״ת' : undefined) + '</small>' : '') +
      cellTime(day, id, method, true) + '</span>').join('') + '</span></button>';
  }).join('');
}

function renderHorizonLandmarks() {
  if (!horizonDay) return;
  const trackWidth = $('daily-track').clientWidth;
  if (!trackWidth) return;
  const method = state.methods[0];
  const day = horizonDay;
  const entries = [getDay(offsetDay(day.date, -1)), day, getDay(offsetDay(day.date, 1))]
    .flatMap(source => horizonEvents.flatMap(id => {
      const position = horizonPosition(source.values[method][id]);
      return position === null ? [] : [{ id, source, position }];
    }))
    .sort((a, b) => a.position - b.position);

  const groups = [];
  for (const entry of entries) {
    const group = groups.at(-1);
    const gap = group && (entry.position - group.at(-1).position) / 100 * trackWidth;
    if (group && gap < horizonHitWidth) group.push(entry);
    else groups.push([entry]);
  }
  $('daily-landmarks').innerHTML = groups.map((group, index) => {
    const start = group[0].position;
    const end = group.at(-1).position;
    const tooltipId = 'daily-zman-tooltip-' + index;
    const ticks = group.map(({ id, position }) => '<span class="horizon-tick" data-zman="' + id +
      '" style="--tick-position:' + position + '%" aria-hidden="true"></span>').join('');
    const details = group.map(({ id, source }) => {
      const { title, label } = zmanPresentation(id);
      const name = id === 'midnight' ? 'חצות הלילה' : comparedHorizonTimes.has(id) ? title + ' · ' + label : title;
      const clock = localClock(source.values[method][id], id, method, source.candlesAfterDark);
      return '<span>' + enc(name) + ' ' + clockHtml(clock) + '</span>';
    }).join('');
    const markerName = group.length === 1 ? 'זמן בציר' : 'זמנים סמוכים בציר';
    return '<div class="horizon-marker horizon-landmark" tabindex="0" aria-label="' + markerName + '" aria-describedby="' + tooltipId +
      '" style="--horizon-position:' + (start + end) / 2 + '%;--horizon-span:' + (end - start) +
      '%;--horizon-hit:' + horizonHitWidth + 'px">' + ticks +
      '<span class="horizon-tooltip" id="' + tooltipId + '" role="tooltip">' + details + '</span></div>';
  }).join('');
}

new ResizeObserver(renderHorizonLandmarks).observe($('daily-track'));

function renderHorizon() {
  if (!horizonDay) return;
  const day = horizonDay;
  const now = Date.now();
  const position = horizonPosition(now);
  const current = position !== null;
  if (selectedDay === null && dateInZone(now, state.place.tz) !== day.iso) {
    renderDaily();
    return;
  }
  $('daily-today').disabled = current;
  const marker = $('daily-now');
  marker.hidden = !current;
  const slots = $('daily-slots');
  slots.querySelector('.daily-card.is-next')?.classList.remove('is-next');
  if (!current) return;

  marker.style.setProperty('--horizon-position', position + '%');
  $('daily-clock').textContent = formatTime(Math.floor(now / MINUTE) * MINUTE, state.place.tz);
  const method = state.methods[0];
  const previous = day.date > dailyMin ? getDay(offsetDay(day.date, -1)) : null;
  const tomorrow = day.date < dailyMax ? getDay(offsetDay(day.date, 1)) : null;
  let next;
  for (const source of [day, previous, tomorrow].filter(Boolean)) {
    for (const id of horizonEvents) {
      const instant = source.values[method][id];
      if (Number.isFinite(instant) && instant > now && (!next || instant < next.instant)) {
        next = { id, instant, source };
      }
    }
  }
  $('daily-next').hidden = !next;
  if (!next) return;
  const readout = [...slots.querySelectorAll('[data-zman-readout="' + next.id + '"]')]
    .find(item => (item.dataset.zmanDate ?? day.iso) === next.source.iso);
  readout?.closest('.daily-card').classList.add('is-next');
  const name = zmanPresentation(next.id);
  const opinion = comparedHorizonTimes.has(next.id) ? ' · ' + name.label : '';
  const prefix = dateInZone(next.instant, state.place.tz) > day.iso ? 'מחר · ' : 'הבא · ';
  $('daily-next-label').textContent = prefix + name.title + opinion;
  $('daily-next-time').textContent = localClock(next.instant, next.id, method, next.source.candlesAfterDark);
}

function dailyEventReadout(label, day, id, method) {
  return '<button type="button" class="daily-event-readout" data-daily-zman="' + id + '" data-zman-readout="' + id +
    '" data-zman-date="' + day.iso + '" aria-haspopup="dialog" aria-controls="day-dialog"><small>' + enc(label) +
    '</small>' + cellTime(day, id, method, true) + '</button>';
}

function dailyEventCard(type, label, symbol, width, readouts) {
  const titleId = 'daily-' + type + '-title';
  return '<section class="daily-card daily-' + type + '" data-daily-count="' + width + '" aria-labelledby="' + titleId +
    '"><h2 class="daily-card-label" id="' + titleId + '">' + icon(symbol) + '<span>' + enc(label) +
    '</span></h2><div class="daily-readouts">' + readouts.join('') + '</div></section>';
}

function dailySacredCard(day, method) {
  const tomorrow = getDay(offsetDay(day.date, 1));
  const saturday = offsetDay(day.date, (6 - day.dow + 7) % 7);
  if (day.kind !== 'holy' && tomorrow.kind !== 'holy' && saturday > dailyMax) return '';
  const target = day.kind === 'holy' ? day : tomorrow.kind === 'holy' ? tomorrow : getDay(saturday);
  const eve = getDay(offsetDay(target.date, -1));
  let end = target;
  while (!end.havdalah) end = getDay(offsetDay(end.date, 1));

  let label = target.event;
  if (target.kind === 'holy') {
    if (target.shabbat) label = 'שבת ו' + label;
  } else if (!label.startsWith('שבת חול המועד')) {
    const parsha = localEvents(target.iso, target.iso, state.place.israel)
      .find(event => event.category === 'parashat')?.hebrew;
    label = parsha ? parsha.replace(/^פרשת /, 'שבת ') : day.shabbat ? 'השבת' : 'שבת הקרובה';
  }

  const readouts = [];
  if (target.yomKippur) {
    const sameTime = localClock(eve.values[method].candles, 'candles', method) ===
      localClock(eve.values[method].fastEvening, 'fastEvening', method);
    if (!sameTime) {
      readouts.push(dailyEventReadout('הדלקת נרות', eve, 'candles', method));
    }
    readouts.push(dailyEventReadout(sameTime ? 'הדלקה ותחילת הצום' : 'תחילת הצום', eve, 'fastEvening', method));
    readouts.push(dailyEventReadout(end.shabbat ? 'צאת הצום ושבת' : 'צאת הצום והחג', end, 'fastEnd', method));
  } else {
    const exitLabel = end.shabbat ? (end.kind === 'holy' ? 'צאת שבת וחג' : 'צאת שבת') : 'צאת החג';
    readouts.push(dailyEventReadout('הדלקת נרות', eve, 'candles', method));
    if (target === day && eventApplies(day, 'candles')) {
      readouts.push(dailyEventReadout(day.dow === 5 ? 'הדלקה לשבת' : 'הדלקה הערב', day, 'candles', method));
    }
    readouts.push(dailyEventReadout(exitLabel, end, 'havdalah', method));
  }
  readouts.push(dailyEventReadout('צאת ר״ת', end, 'havdalahRt', method));
  return dailyEventCard('sacred', label, 'candles', 3, readouts);
}

function dailyFastCard(day, method) {
  const fast = day.fastTomorrow ? getDay(offsetDay(day.date, 1)) : day;
  if (!['fast', 'longFast'].includes(fast.kind)) return '';
  const start = fast.kind === 'longFast' ? getDay(offsetDay(fast.date, -1)) : fast;
  const startId = fast.kind === 'longFast' ? 'fastEvening' : 'fastStart';
  return dailyEventCard('fast', fast.event, 'fast', 2, [
    dailyEventReadout('תחילת הצום', start, startId, method),
    dailyEventReadout('סיום הצום', fast, 'fastEnd', method),
  ]);
}

function dailyChametzCard(day, method) {
  if (!day.chametzEat && !day.chametzBurn) return '';
  const eat = day.chametzEat ? day : getDay(offsetDay(day.date, 1));
  const burn = day.chametzBurn ? day : getDay(offsetDay(day.date, -1));
  const split = eat.date !== burn.date;
  return dailyEventCard('chametz', 'זמני חמץ', 'clock', 2, [
    dailyEventReadout('סוף זמן אכילה' + (split ? ' בשבת' : ''), eat, 'chametzEat', method),
    dailyEventReadout('סוף זמן ביעור' + (split ? ' ביום שישי' : ''), burn, 'chametzBurn', method),
  ]);
}

function renderDaily() {
  const day = getDay(detailsDate());
  const method = state.methods[0];
  $('daily-heading').textContent = day.hebrewLabel + ' ' + hebrewNumber(day.h.year);
  $('daily-meta').textContent = 'יום ' + weekdays[day.dow] + ' · ' + gDate.format(day.date);
  $('daily-location-name').textContent = state.place.name;
  $('daily-date-label').textContent = gDate.format(day.date);
  $('day-back').disabled = day.date <= dailyMin;
  $('day-forward').disabled = day.date >= dailyMax;
  $('daily-method').textContent = methodMap.get(method).name;
  const events = dailyFastCard(day, method) + dailyChametzCard(day, method);
  $('daily-slots').innerHTML = dailyCardRows.map((cards, index) =>
    '<div class="daily-card-row">' + dailyCards(cards, day, method) + (index ? dailySacredCard(day, method) : '') + '</div>').join('') +
    (events ? '<div class="daily-card-row daily-event-row">' + events + '</div>' : '');
  horizonDay = day;
  horizonPosition = dailyTimeline(day.date, state.place.tz);
  $('daily-horizon').hidden = false;
  renderHorizonLandmarks();
  renderHorizon();
  const { notes, memorials, history } = dailyContent(day, state.place.israel);
  const halacha = halachaYomit(day);
  const featured = [
    ...calendarNotes(day, state.observances).map(title => ['מועד', title]),
    ...(day.omer ? [['ספירת העומר', 'יום ' + day.omer + ' לעומר']] : []),
    ...notes.map(({ category, title }) => [category, title]),
    ...history.map(({ category, title }) => [category, title]),
    ...memorials.map(({ title, dateLabel }) => ['ימי זיכרון', title + ' · ' + dateLabel]),
    ...dayContent(day, state.observances, 'study').map(({ id, name }) => [observanceMap.get(id).label, name]),
  ].slice(0, 2);
  const readings = localReadings(day.iso, day.iso, state.place.israel, state.place.walled)[0]?.leyning ?? [];
  featured.push(...readings.map(({ label, text, reference }) => [label, text, reference]));
  $('daily-context').innerHTML = '<dl><div><dt>' + halachaLabel(day, halacha) +
    '</dt><dd>' + halachaLink(halacha) + '</dd></div>' + Object.values(additionalDailyHalachot(day, state.place.israel)).filter(Boolean)
    .map(article => detailEntry(article.category, halachaLink(article))).join('') + featured.map(([label, title, reference], index) =>
    detailEntry(label, readingLabel(title, reference, 'daily-reading-' + index))).join('') + '</dl>';
}

function readingLabel(text, reference, tooltipId) {
  if (!reference) return enc(text);
  return '<span class="reading-reference" tabindex="0" aria-describedby="' + tooltipId + '">' + enc(text) +
    '<span class="reading-tooltip" id="' + tooltipId + '" role="tooltip">' + enc(reference) + '</span></span>';
}

function halachaLabel(day, halacha) {
  return day.iso === halacha.date ? 'הלכה יומית' : 'הלכה יומית מהארכיון';
}

function halachaLink(halacha) {
  return '<a href="' + enc(halacha.source) + '" target="_blank" rel="noopener">' + enc(halacha.title) + '</a>';
}

function moveDay(offset) {
  selectedDay = offsetDay(detailsDate(), offset);
  renderDaily();
}
$('day-back').addEventListener('click', () => moveDay(-1));
$('day-forward').addEventListener('click', () => moveDay(1));
$('daily-today').addEventListener('click', () => { selectedDay = null; renderDaily(); });
$('daily-location').addEventListener('click', () => {
  $('city-search').focus();
  $('city-search').select();
});
setInterval(renderHorizon, 15_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderHorizon(); });
installDatePicker({
  min: dailyMin, max: dailyMax, selected: detailsDate,
  today: () => dayNumber(today()), place: () => state.place,
  select: date => { selectedDay = date === dayNumber(today()) ? null : date; renderDaily(); },
  periods: {
    current(mode) {
      return {
        system: state.system, date: mode === 'end-date' ? state.end : state.start,
        min: dailyMin, max: dailyMax,
      };
    },
    select(mode, date) {
      if (mode === 'start-date') {
        state.start = date;
        state.end = Math.max(date, state.end);
      } else {
        state.end = date;
        state.start = Math.min(date, state.start);
      }
      update();
    },
  },
});
$('daily-details').addEventListener('click', () => openDayDetails(detailsDate()));
$('terrain-retry').addEventListener('click', () => ensureTerrain(true));

const skyDialog = $('sky-dialog');
let skyRequest = 0;
async function openSky(date, eventId, methodId = state.methods[0]) {
  const day = getDay(date);
  const place = calculationPlace();
  const available = times.filter(item => !item.duration && timeMatchesPlace(item) && eventApplies(day, item.id) &&
    (!timeUsesTerrain(item) || place.horizon || place.communityHorizon));
  const readings = calculateDay(day, place, state.methods, available.map(item => item.id));
  const methodsForView = state.methods.map(id => ({
    id, label: methodMap.get(id).name,
    events: available.map(item => ({ id: item.id, label: item.name, instant: readings[id][item.id] }))
      .filter(item => Number.isFinite(item.instant)).sort((a, b) => a.instant - b.instant),
  }));
  const request = ++skyRequest;
  $('sky-context').textContent = place.name + ' · ' + gDate.format(date) + ' · ' + day.hebrewLabel;
  const status = $('sky-status');
  const content = $('sky-content');
  status.textContent = 'טוען את מפת כדור הארץ ומפת הירח…';
  status.hidden = false;
  content.hidden = true;
  if (!skyDialog.open) skyDialog.showModal();
  skyDialog.scrollTop = 0;
  try {
    const { skyView } = await import('./sky-view.mjs');
    const show = await skyView();
    if (!skyDialog.open || request !== skyRequest) return;
    show({ iso: day.iso, place, methods: methodsForView, selectedMethod: methodId,
      selectedEvent: eventId, seconds: state.rounding === 'seconds' });
    status.hidden = true;
    content.hidden = false;
  } catch (error) {
    if (!skyDialog.open || request !== skyRequest) return;
    console.error(error);
    status.textContent = 'לא הצלחנו לטעון את ההדמיה. אפשר לסגור ולפתוח שוב.';
  }
}

$('daily-sky').addEventListener('click', () => openSky(detailsDate()));
$('daily-slots').addEventListener('click', event => {
  const button = event.target.closest('[data-daily-zman]');
  const readout = event.target.closest('[data-zman-readout]')?.dataset.zmanReadout;
  if (button) {
    const date = button.dataset.zmanDate ? dayNumber(button.dataset.zmanDate) : detailsDate();
    openDayDetails(date, dailyTimeRows.includes(readout) ? readout : button.dataset.dailyZman);
  }
});
skyDialog.addEventListener('click', event => { if (event.target === skyDialog) skyDialog.close(); });

const dayDialog = $('day-dialog');
const dayDialogContent = $('day-dialog-content');
const allStudyIds = observances.filter(item => item.kind === 'study').map(item => item.id);

function detailReadout(day, id, method) {
  const item = timeMap.get(id);
  if (!Number.isFinite(day.values[method][id])) return '<span class="detail-time-missing">אין שעה זמינה</span>';
  const time = cellTime(day, id, method);
  if (item.duration) return time;
  return skyButton(id, time, 'הדמיה · ' + zmanPresentation(id).label + ' · ' + methodMap.get(method).name, method);
}

function detailEntry(label, time) {
  return '<div><dt>' + enc(label) + '</dt><dd>' + time + '</dd></div>';
}

function detailRow(day, root, hasTerrain) {
  const method = state.methods[0];
  const ids = primaryTimes[root] ?? [root];
  const { title, icon: symbol, description } = zmanPresentation(root);
  const variants = zmanAlternatives(root, item => timeMatchesPlace(item) && eventApplies(day, item.id));
  const opinions = ids.filter(id => eventApplies(day, id)).flatMap(id => state.methods.map(profile => ({ id, profile,
    label: [timeMap.get(id)?.root || primaryTimes[root] ? zmanPresentation(id).label : '', methodMap.get(profile).name]
      .filter(Boolean).join(' · '),
  })));
  const formulas = variants.filter(item => !ids.includes(item.id))
    .map(item => ({ id: item.id, terrain: timeUsesTerrain(item), profile: method,
      label: zmanPresentation(item.id).label, formula: true }));
  const hasTime = ({ id, profile }) => Number.isFinite(day.values[profile][id]);
  const preferred = opinions.find(hasTime) ?? formulas.find(hasTime) ?? opinions[0] ?? formulas[0];
  const primaryLabel = preferred.profile !== method || preferred.formula ? preferred.label
    : timeMap.get(root)?.root || primaryTimes[root] ? zmanPresentation(preferred.id).label : '';
  const readout = ({ id, profile, label }) => detailEntry(label, detailReadout(day, id, profile));
  const remaining = opinions.filter(item => item !== preferred).map(readout);
  const alternatives = formulas.filter(item => item !== preferred && !item.terrain).map(readout);
  const terrain = hasTerrain ? formulas.filter(item => item !== preferred && item.terrain).map(readout) : [];
  const visibleId = { rise: 'rise-visible-2', set: 'set-visible-2' }[root];
  const visible = hasTerrain && formulas.find(item => item.id === visibleId && item !== preferred && hasTime(item));
  const terrainPreview = visible ? '<small class="detail-terrain-preview">' + enc(visible.label) + ' · ' +
    cellTime(day, visible.id, visible.profile) + '</small>' : '';
  const available = hasTime(preferred);
  const isDuration = timeMap.get(preferred.id).duration;
  const sky = available && !isDuration ?
    '<button type="button" class="text-button detail-sky" data-sky-event="' + preferred.id + '" data-sky-method="' +
      enc(preferred.profile) + '" aria-haspopup="dialog" aria-controls="sky-dialog">' + icon('globe') + ' הצגה בהדמיית השמיים</button>' : '';
  const html = '<details class="detail-zman" name="daily-zman" data-detail-root="' + root + '"><summary>' +
    '<span class="detail-zman-label">' + icon(symbol) + '<span>' + enc(title) + terrainPreview + '</span></span>' +
    '<span class="detail-zman-time">' + (primaryLabel ? '<small>' + enc(primaryLabel) + '</small>' : '') +
    (available ? cellTime(day, preferred.id, preferred.profile) : '<span class="detail-time-missing">אין שעה זמינה</span>') + '</span></summary>' +
    '<div class="detail-zman-body">' + (description ? '<p>' + enc(description) + '</p>' : '') + sky +
    (remaining.length ? '<h4>דעות ופרופילים</h4><dl>' + remaining.join('') + '</dl>' : '') +
    (alternatives.length ? '<h4>חלופות חישוב</h4><dl>' + alternatives.join('') + '</dl>' : '') +
    (terrain.length ? '<h4>אופק לפי תוואי שטח</h4><dl>' + terrain.join('') + '</dl>' : '') +
    '</div></details>';
  return { html, order: available && !isDuration ? day.values[preferred.profile][preferred.id] : Infinity };
}

function renderDayTimes() {
  const day = calendarDay(detailDay, state.place);
  const place = calculationPlace();
  const available = times.filter(item => timeMatchesPlace(item) && eventApplies(day, item.id) &&
    (!timeUsesTerrain(item) || place.horizon || place.communityHorizon));
  const ids = available.map(item => item.id);
  day.values = calculateDay(day, place, state.methods, ids);
  const pane = $('day-detail-times');
  const list = $('day-time-list');
  const scroll = pane.scrollTop;
  const openRoot = list.querySelector('details[open]')?.dataset.detailRoot;
  const focusedRoot = list.contains(document.activeElement) ? document.activeElement.closest('details')?.dataset.detailRoot : null;
  const additional = new Map();
  for (const item of available) {
    if (item.root && !dailyTimeRows.includes(item.root) && !additional.has(item.root)) additional.set(item.root, item.id);
  }
  const alternativeRoots = new Set(available.filter(item => item.root).map(item => item.root));
  const rows = [...dailyTimeRows.filter(id => eventApplies(day, id) || alternativeRoots.has(id)), ...additional.values()]
    .map(id => detailRow(day, id, Boolean(place.horizon || place.communityHorizon)));
  rows.sort((a, b) => a.order - b.order);
  list.innerHTML = rows.map(row => row.html).join('');
  const expanded = openRoot && list.querySelector('[data-detail-root="' + openRoot + '"]');
  if (expanded) expanded.open = true;
  pane.scrollTop = scroll;
  if (focusedRoot) list.querySelector('[data-detail-root="' + focusedRoot + '"] summary')?.focus({ preventScroll: true });
}

function refreshDayTerrain() {
  const current = activeTerrain();
  const status = $('detail-terrain-status');
  status.dataset.state = current?.loading ? 'loading' : current?.profiles ? 'ready' : 'unavailable';
  status.textContent = current?.loading ? 'מחשב נץ ושקיעה לפי תוואי השטח…'
    : current?.profiles ? 'חישוב האופק המקומי הושלם.'
    : 'נתוני תוואי השטח אינם זמינים כרגע. הזמנים שכבר חושבו מוצגים ברשימה.';
}

function openDayDetails(date, activeRoot) {
  detailDay = date;
  const day = calendarDay(date, state.place);
  const { notes, memorials, history } = dailyContent(day, state.place.israel);
  const halacha = halachaYomit(day);
  const eventLabel = [...calendarNotes(day, state.observances), day.omer ? 'יום ' + day.omer + ' לעומר' : ''].filter(Boolean).join(' · ');
  const articles = entries => entries.map(({ category, title, text, source, dateLabel }) =>
    '<article class="detail-note"><small>' + enc([category, dateLabel].filter(Boolean).join(' · ')) + '</small><h4>' + enc(title) + '</h4>' +
    (text ? '<p>' + enc(text) + '</p>' : '') + (source ? '<a href="' + enc(source) +
    '" target="_blank" rel="noopener" aria-label="מקור על ' + enc(title) + '">מקור</a>' : '') + '</article>').join('');
  const furtherHalacha = Object.values(additionalDailyHalachot(day, state.place.israel)).filter(Boolean).map(article =>
    '<article class="detail-note"><small>' + enc(article.category) + '</small><h4>' + halachaLink(article) + '</h4>' +
    (article.text ? '<p data-halacha-text>' + enc(article.text) + '</p>' +
      '<button type="button" class="text-button" data-copy-halacha>העתקת ההלכה</button> <small role="status"></small>' : '') +
    (article.credit ? '<p><small>' + enc(article.credit) + ' · <a href="' + enc(article.license) +
      '" target="_blank" rel="noopener">CC BY-SA 4.0</a></small></p>' : '') +
    '</article>').join('');
  const study = localLearning(day.iso, day.iso, state.place.israel, allStudyIds)
    .map(({ category, hebrew }) => detailEntry(observanceMap.get(category).label, enc(hebrew))).join('');
  const readings = localReadings(day.iso, day.iso, state.place.israel, state.place.walled)[0]?.leyning ?? [];
  const moon = blessingNotes(day.date, day.date).get(day.iso) ?? [];

  $('day-dialog-title').textContent = calendarDateLabel(date, 'hebrew');
  $('day-dialog-meta').textContent = [state.place.name, gDate.format(date), eventLabel].filter(Boolean).join(' · ');
  dayDialogContent.dataset.dayView = 'times';
  dayDialogContent.innerHTML =
    '<nav class="day-mobile-nav" aria-label="תוכן יומי">' +
    '<button type="button" class="button" data-day-view="times" aria-controls="day-detail-times" aria-pressed="true">זמנים</button>' +
    '<button type="button" class="button" data-day-view="study" aria-controls="day-detail-study" aria-pressed="false">לימוד וקריאות</button>' +
    '<button type="button" class="button" data-day-view="memorial" aria-controls="day-detail-memorial" aria-pressed="false">ימי זיכרון</button></nav>' +
    '<div class="day-detail-grid">' +
    '<section class="day-detail-column" id="day-detail-times" aria-label="זמני היום">' +
    '<div class="day-detail-toolbar"><div class="day-detail-profile">' + icon('layers') + '<strong>' +
    enc(methodMap.get(state.methods[0]).name) + '</strong><button type="button" class="text-button" id="detail-time-choice">זמנים ללוח</button></div>' +
    '<p role="status" id="detail-terrain-status"></p></div>' +
    '<div id="day-time-list"></div></section>' +
    '<aside class="day-detail-column" id="day-detail-memorial"><h3>' + icon('candles') + ' ימי זיכרון</h3>' +
    (memorials.length ? articles(memorials) : '<p>אין רשומות ליום זה.</p>') +
    (history.length ? '<section><h3>היום בהיסטוריה</h3>' + articles(history) + '</section>' : '') + '</aside>' +
    '<aside class="day-detail-column" id="day-detail-study"><h3>' + icon('book') + ' לימוד יומי</h3>' +
    '<article class="detail-note"><small>' + halachaLabel(day, halacha) + '</small><h4>' + halachaLink(halacha) + '</h4>' +
    '<p>הלכה יומית על פי פסקי הרב עובדיה יוסף' +
    (day.iso !== halacha.date ? ' · פורסם ב־' + enc(gDate.format(dayNumber(halacha.date))) : '') + '</p></article>' +
    furtherHalacha +
    (study ? '<dl class="day-study-list">' + study + '</dl>' : '') +
    (readings.length ? '<section><h3>קריאות והפטרות</h3><dl>' + readings.map(({ label, text, reference }, index) =>
      detailEntry(label, readingLabel(text, reference, 'dialog-reading-' + index))).join('') + '</dl></section>' : '') +
    (moon.length ? '<section><h3>ברכת הלבנה</h3>' + moon.map(note => '<p>' + enc(note) + '</p>').join('') + '</section>' : '') +
    (notes.length ? '<section><h3>מידע ליום זה</h3>' + articles(notes) + '</section>' : '') + '</aside></div>';
  renderDayTimes();
  if (!dayDialog.open) dayDialog.showModal();
  ensureTerrain(Boolean(activeTerrain()?.error));
  refreshDayTerrain();
  const entry = activeRoot && [...dayDialog.querySelectorAll('[data-detail-root]')]
    .find(row => row.dataset.detailRoot === activeRoot);
  if (entry) {
    entry.open = true;
    entry.querySelector('summary').focus();
  } else {
    $('day-dialog-close').focus();
  }
}

dayDialog.addEventListener('click', event => {
  if (event.target === dayDialog) {
    dayDialog.close();
    return;
  }
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.skyEvent) openSky(detailDay, button.dataset.skyEvent, button.dataset.skyMethod);
  if (button.dataset.dayView) {
    dayDialogContent.dataset.dayView = button.dataset.dayView;
    for (const candidate of dayDialog.querySelectorAll('[data-day-view]')) {
      candidate.setAttribute('aria-pressed', String(candidate === button));
    }
  }
  if (button.id === 'detail-time-choice') chooser('times');
  if (button.hasAttribute('data-copy-halacha')) {
    const article = button.closest('article');
    const status = article.querySelector('[role="status"]');
    const text = article.querySelector('[data-halacha-text]').textContent;
    const showCopyFailure = () => { status.textContent = 'אפשר לבחור את הטקסט ולהעתיק אותו ידנית.'; };
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => { status.textContent = 'ההלכה הועתקה.'; }, showCopyFailure);
    } else {
      showCopyFailure();
    }
  }
});

function table(days, ids, printColumns = null, calendarIds = state.observances) {
  const columns = printColumns ?? ids.map(id => ({ id }));
  const study = calendarIds.filter(id => observanceMap.get(id).kind === 'study');
  return '<div class="table-scroller"' + (printColumns ? '' : ' tabindex="0" role="region" aria-label="טבלת זמני היום"') +
    '><table class="day-table"><thead><tr><th scope="col" class="date-col">תאריך</th>' +
    columns.map(({ id, method }) => '<th scope="col">' + enc(timeMap.get(id).name) +
      (method && state.methods.length > 1 ? '<small>' + enc(methodMap.get(method).name) + '</small>' : '') +
      '</th>').join('') + study.map(id => '<th scope="col" class="study-col">' + enc(observanceMap.get(id).label) + '</th>').join('') +
      '</tr></thead><tbody>' + days.map(day => {
    const label = shortDate.format(day.date) + ' · ' + (printColumns ? '' : 'יום ') + weekdays[day.dow];
    const title = '<bdi>' + day.hebrewLabel + '</bdi><small>' + label + '</small>';
    return '<tr class="' + dayClass(day) + '"><th scope="row" class="date-col">' +
      (printColumns ? '<div>' + title + '</div>' : '<button type="button" class="day-open" data-date="' + day.iso + '">' + title + '</button>') +
      eventLabels(day, calendarIds) + '</th>' + columns.map(({ id, method }) =>
        '<td>' + cellTime(day, id, method) + '</td>').join('') +
        study.map(id => '<td class="study-col">' + studyNotes(day, [id]) + '</td>').join('') + '</tr>';
  }).join('') + '</tbody></table></div>';
}

function grid(days, ids, printMethod, calendarIds = state.observances) {
  const padding = days[0].dow;
  const headers = weekdays.map(name => '<span class="grid-head">' + name + '</span>').join('');
  const gridClass = padding + days.length > 35 ? 'day-grid grid-six' : 'day-grid';
  return '<div class="grid-scroller"><div class="' + gridClass + '">' + headers + '<div class="empty"></div>'.repeat(padding) +
    days.map(day => {
      const title = '<span><bdi>' + compactDate(day) + '</bdi><small>' + day.hebrewLabel + '</small></span>';
      const dates = printMethod ? '<div class="day-open">' + title + '</div>' :
        '<button type="button" class="day-open" data-date="' + day.iso + '">' + title + '</button>';
      return '<article class="grid-day ' + dayClass(day) + '">' + dates +
        eventLabels(day, calendarIds) +
        '<dl>' + ids.filter(id => eventApplies(day, id)).map(id =>
          '<div><dt>' + enc(timeMap.get(id).name) + '</dt><dd>' + cellTime(day, id, printMethod) +
          '</dd></div>').join('') + '</dl>' +
        '<div class="study-lines">' + studyNotes(day, calendarIds, true) + '</div></article>';
    }).join('') + '<div class="empty"></div>'.repeat((7 - (padding + days.length) % 7) % 7) + '</div></div>';
}

function cardCalendar(days, ids, layout, method, calendarIds = state.observances) {
  const weeks = [];
  for (const day of days) {
    if (!weeks.length || day.dow === 0) weeks.push([]);
    weeks.at(-1).push(day);
  }
  const renderDay = day => {
    const title = '<span class="card-weekday">' + weekdays[day.dow] + '</span>' +
      '<strong>' + enc(day.hebrewLabel) + '</strong><bdi>' + shortDate.format(day.date) + '</bdi>';
    const date = method ? '<div class="card-date">' + title + '</div>'
      : '<button class="card-date day-open" type="button" data-date="' + day.iso + '">' + title + '</button>';
    const notes = eventLabels(day, calendarIds);
    const study = studyNotes(day, calendarIds, true);
    const rows = ids.filter(id => eventApplies(day, id)).map(id => {
      const label = timeMap.get(id).name;
      return '<div><dt>' + enc(label) + '</dt><dd>' + cellTime(day, id, method) + '</dd></div>';
    }).join('');
    return '<article class="day-card' + dayClass(day) + '">' + date + '<div class="card-body">' +
      (notes ? '<div class="card-events">' + notes + '</div>' : '') + '<dl>' + rows + '</dl>' +
      (study ? '<div class="study-lines">' + study + '</div>' : '') + '</div></article>';
  };
  const content = layout === 'spread'
    ? weeks.map(week => '<section class="week-panel"><h4><bdi>' + shortDate.format(week[0].date) + '–' +
      shortDate.format(week.at(-1).date) + '</bdi></h4>' + week.map(renderDay).join('') + '</section>').join('')
    : days.map(renderDay).join('');
  return '<div class="card-calendar card-' + layout + '" style="--spread-columns:' +
    Math.min(7, ids.length) + '">' + content + '</div>';
}

function pageSubtitle(page) {
  return gDate.format(page.start) + ' – ' + gDate.format(page.end);
}
function renderPage() {
  const page = pages[pageIndex];
  $('page-title').textContent = page.label;
  $('page-subtitle').textContent = pageSubtitle(page);
  $('month-verse').textContent = state.system === 'hebrew' && ['month', 'grid'].includes(state.layout)
    ? monthVerse(hebrewDate(page.start).month) : '';
  $('page-count').textContent = (pageIndex + 1) + ' / ' + pages.length;
  $('previous').disabled = pageIndex === 0;
  $('next').disabled = pageIndex === pages.length - 1;
  const days = daysOf(page);
  $('calendar-body').innerHTML = state.layout === 'grid' ? grid(days, state.times)
    : cardLayouts.has(state.layout) ? cardCalendar(days, state.times, state.layout) : table(days, state.times);
  renderDaily();
}

function update(resetPage = true) {
  syncControls();
  calculated = new Map();
  pages = groupPages();
  if (resetPage) pageIndex = 0;
  pageIndex = Math.min(pageIndex, pages.length - 1);
  $('calendar-meta').textContent = state.place.name + ' · ' + layoutNames[state.layout] + ' · ' +
    calendarDateLabel(state.start, state.system) + (state.end === state.start ? '' : ' – ' +
      calendarDateLabel(state.end, state.system)) + ' · נרות ' + candleLabel();
  $('active-methods').innerHTML = state.methods.map((id, index) => {
    const method = methodMap.get(id);
    return '<button class="method-chip" type="button" data-source="' + id + '">' +
      '<span class="method-tag c' + index % 6 + '">' + (index + 1) + '</span><span>' + enc(method.name) + '</span></button>';
  }).join('');
  $('notice-text').textContent = activeDisclaimer();
  if (wantsTerrain()) ensureTerrain();
  renderTerrainStatus();
  updateObservances();
  renderObservanceStatus();
  renderPage();
  persist();
  const infoUrl = new URL('./calendar-info.html', location.href);
  const { city, custom, worldLocation, customMethods, methods, rounding } = serialize(true);
  infoUrl.hash = encodeURIComponent(JSON.stringify({
    city, custom, worldLocation, customMethods, methods, seconds: rounding === 'seconds', date: isoDate(selectedRange().start),
  }));
  $('calendar-info-link').href = infoUrl;
}

function selectMonth(date) {
  const month = yearMonths(state.system, calendarYear(date, state.system))
    .find(item => item.start <= date && date <= item.end);
  state.start = Math.max(dailyMin, month.start);
  state.end = Math.min(dailyMax, month.end);
  update();
}

$('filters').addEventListener('submit', event => {
  event.preventDefault();
  update(false);
  inform('הלוח עודכן');
});
$('system').addEventListener('change', event => {
  state.system = event.target.value;
  update();
});
$('this-month').addEventListener('click', () => selectMonth(dayNumber(today())));
$('whole-year').addEventListener('click', () => {
  const months = yearMonths(state.system, startYear());
  state.start = Math.max(dailyMin, months[0].start);
  state.end = Math.min(dailyMax, months.at(-1).end);
  update();
});
$('candle-select').addEventListener('change', event => {
  const { value } = event.target;
  if (value === 'custom') {
    $('candle-custom-label').hidden = false;
    $('candle-custom').focus();
    return;
  }
  if (value === 'default') delete state.candleOffsets[state.place.id];
  else state.candleOffsets[state.place.id] = Number(value);
  update(false);
});
$('candle-custom').addEventListener('change', event => {
  if (!Number.isInteger(event.target.valueAsNumber) || !event.target.reportValidity()) return;
  state.candleOffsets[state.place.id] = event.target.valueAsNumber;
  update(false);
});
for (const key of ['layout', 'theme']) {
  $(key).addEventListener('change', event => {
    state[key] = event.target.value;
    update(key === 'layout');
  });
}
$('time-rounding').addEventListener('change', event => {
  state.rounding = event.target.value;
  update(false);
});
function movePage(direction) {
  pageIndex += direction;
  updateObservances();
  renderPage();
}
$('previous').addEventListener('click', () => movePage(-1));
$('next').addEventListener('click', () => movePage(1));

let found = [];
let cityIndex = -1;
let typedCityQuery = '';
const city = $('city-search');
const cityList = $('cities');
const countryNames = new Intl.DisplayNames('he', { type: 'region' });
const locationKinds = { farm: 'חווה', hill: 'גבעה או פסגה', suburb: 'שכונה', hamlet: 'יישוב קטן' };
let worldLoadFailed = false;

function cityOptions(query) {
  const worldSearch = normalizePlaceName(query).length >= 2;
  const { matches, more } = searchLocations(
    worldSearch && worldPlacesIndex ? [localPlacesIndex, worldPlacesIndex] : [localPlacesIndex], query);
  found = matches;
  cityIndex = -1;
  const addressOption = !found.length && Boolean(query.trim());
  const status = worldSearch && !worldPlacesIndex
    ? worldLoadFailed ? 'טעינת המיקומים בחו״ל נכשלה. אפשר לנסות שוב או להזין קואורדינטות.' : 'טוען את מאגר המיקומים בחו״ל…'
    : addressOption ? 'לא נמצא יישוב בחיפוש.'
      : more ? 'תוצאות נוספות זמינות בחיפוש ממוקד יותר.' : '';
  cityList.innerHTML = found.map((place, index) => {
    const area = place.country ? countryNames.of(place.country) : place.israel ? 'ישראל' : place.tz.replaceAll('_', ' ');
    const detail = [locationKinds[place.kind], place.region, area].filter(Boolean).join(' · ');
    return '<li id="city-' + index + '" role="option" aria-selected="false" data-city="' + enc(place.id) + '">' +
      enc(place.name) + '<small>' + enc(detail) + '</small></li>';
  }).join('') + (status ? '<li class="empty-option" role="presentation">' + enc(status) + '</li>' : '') +
    (addressOption ? '<li id="city-0" role="option" aria-selected="false" data-address>אפשר לאתר כתובת ›</li>' : '');
  cityList.scrollTop = 0;
  cityList.hidden = false;
  city.setAttribute('aria-expanded', 'true');
  city.removeAttribute('aria-activedescendant');
}
function closeCities() {
  cityList.hidden = true;
  city.setAttribute('aria-expanded', 'false');
  city.removeAttribute('aria-activedescendant');
  city.value = state.place.name;
}
function setCity(place) {
  typedCityQuery = '';
  state.place = place;
  closeCities();
  update(false);
}
city.addEventListener('focus', () => {
  worldLoadFailed = false;
  city.select();
  cityOptions('');
});
city.addEventListener('input', () => {
  typedCityQuery = city.value;
  cityOptions(city.value);
  if (normalizePlaceName(city.value).length < 2 || worldSearchRequest || worldLoadFailed) return;
  prepareWorldLocations().catch(() => { worldLoadFailed = true; }).finally(() => {
    if (!cityList.hidden && document.activeElement === city && cityIndex === -1) cityOptions(city.value);
  });
});
city.addEventListener('blur', closeCities);
city.addEventListener('keydown', event => {
  if (event.key === 'Escape') { closeCities(); return; }
  if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault();
    if (cityList.hidden) cityOptions('');
    const options = cityList.querySelectorAll('[role=option]');
    if (!options.length) return;
    cityIndex = event.key === 'ArrowDown' ? (cityIndex + 1) % options.length : (cityIndex <= 0 ? options.length - 1 : cityIndex - 1);
    for (const option of options) option.setAttribute('aria-selected', 'false');
    const selected = options[cityIndex];
    selected.setAttribute('aria-selected', 'true');
    selected.scrollIntoView({ block: 'nearest' });
    city.setAttribute('aria-activedescendant', selected.id);
  }
  if (event.key === 'Enter' && !cityList.hidden) {
    event.preventDefault();
    const query = normalizePlaceName(city.value);
    const exact = found.filter(place => normalizePlaceName(place.name) === query);
    const selected = found[cityIndex] ?? (exact.length === 1 ? exact[0] : null) ?? (found.length === 1 ? found[0] : null);
    if (selected) setCity(selected);
    else if (!found.length && query) openLocation(city.value);
  }
});
cityList.addEventListener('pointerdown', event => event.preventDefault());
cityList.addEventListener('click', event => {
  const item = event.target.closest('[data-city], [data-address]');
  if (item?.hasAttribute('data-address')) openLocation(city.value);
  else if (item) setCity(cityMap.get(item.dataset.city));
});

const dialog = $('dialog');
const sourceHeadingIcon = dialog.querySelector('.source-heading-icon');
function showDialog(title, content, variant) {
  const isSource = variant === 'sources';
  dialog.classList.toggle('source-dialog', isSource);
  sourceHeadingIcon.hidden = !isSource;
  $('dialog-title').textContent = title;
  $('dialog-content').innerHTML = content;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $('dialog-content').scrollTop = 0;
  $('dialog-close').focus();
}
$('dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });

async function openProfileEditor(method, selection, back, copy = false) {
  const { editProfile } = await import('./profile-editor.mjs');
  const clearSharedSettings = () => {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  };
  editProfile({
    show: showDialog, method, copy, methods: selectableMethods([method?.custom?.base ?? method?.id]), enc, back,
    save: input => {
      const record = saveCustomMethod(input);
      if (!record) return;
      state.customMethods = state.customMethods.filter(item => item.id !== record.id).concat(record);
      state.methods = [...new Set([...selection, record.id])];
      clearSharedSettings();
      dialog.close();
      update(false);
      inform('הפרופיל נשמר ונוסף ללוח');
    },
    remove: id => {
      state.customMethods = state.customMethods.filter(item => item.id !== id);
      methodMap.delete(id);
      state.methods = state.methods.filter(item => item !== id);
      if (!state.methods.length) state.methods = ['gra'];
      clearSharedSettings();
      update(false);
      chooser('methods', selection.filter(item => item !== id));
    },
  });
}

function chooser(kind, selection = state[kind]) {
  const isMethod = kind === 'methods';
  const isObservance = kind === 'observances';
  const hasCommunityProfile = kind === 'times' && state.methods.some(id =>
    (methodMap.get(id)?.custom?.base ?? id) === 'ofek-local');
  const items = isMethod ? [...state.customMethods.map(item => methodMap.get(item.id)), ...selectableMethods(selection)]
    : isObservance ? observances.map(item => ({ ...item, name: item.label })) : times;
  const groupItems = list => [...new Set(list.map(item => item.group))]
    .map(group => [group, list.filter(item => item.group === group)]);
  const groups = isObservance ? [['לוח שבועי ומועדים', items.filter(item => item.kind === 'calendar')],
      ['מסלולי לימוד', items.filter(item => item.kind === 'study')]]
    : groupItems(items.filter(item => isMethod || !item.calculate));
  const groupChoices = ([group, choices]) => {
    const advanced = (isMethod && !['פרופילים שלי', 'בסיסי חישוב מתועדים'].includes(group)) || Boolean(choices[0]?.calculate);
    const open = choices.some(item => selection.includes(item.id)) ? ' open' : '';
    return (advanced ? '<details class="profile-fields choice-more"' + open + '><summary>' + enc(group) + '</summary>' : '') +
      '<fieldset><legend' + (advanced ? ' hidden' : '') + '>' + enc(group) + '</legend>' +
      '<div class="choice-grid">' + choices.map(item => (isMethod ? '<div class="profile-choice">' : '') + '<label class="choice">' +
      '<input type="checkbox" name="item" value="' + item.id + '"' + (selection.includes(item.id) ? ' checked' : '') +
      '><span><strong>' + enc(item.name) + '</strong>' +
      (item.subtitle ? '<small>' + enc(item.subtitle) + '</small>' : '') + '</span></label>' +
      (isMethod ? '<div class="profile-choice-actions"><button type="button" class="text-button" data-profile-view="' + item.id +
        '">הגדרות ומקורות</button><button type="button" class="text-button" data-profile-edit="' + item.id + '">' +
        (item.custom ? 'עריכה</button><button type="button" class="text-button" data-profile-edit="' + item.id +
          '" data-profile-copy>שכפול' : 'יצירת עותק מותאם') + '</button></div></div>' : '')).join('') +
      '</div></fieldset>' + (advanced ? '</details>' : '');
  };
  const alternatives = isMethod || isObservance ? [] : items.filter(item => item.calculate);
  showDialog(isMethod ? 'שיטות חישוב' : isObservance ? 'פרשות, מועדים ולימוד' : 'זמנים להצגה',
    '<form class="choice-form" id="choice-form"><div class="dialog-scroll"><div class="choice-tools">' +
    (isMethod ? '<button type="button" class="button" data-profile-edit="">יצירת פרופיל</button>' +
      '<button type="button" class="text-button" id="preset">בחירת פרופילים להשוואה</button>' :
      '<button type="button" class="text-button" id="preset">בחירה בסיסית</button><button type="button" class="text-button" id="select-all">' +
      (isObservance ? 'בחירת הכול' : 'בחירת כל הזמנים') + '</button>') +
    (hasCommunityProfile ? '<button type="button" class="text-button" id="community-times">בחירת זמני היישוב</button>' : '') +
    '</div>' + (isMethod ? '<p class="source-note">' + enc(independenceNotice) + '</p>' : '') + groups.map(groupChoices).join('') +
    (alternatives.length ? '<details class="profile-fields choice-more"' +
      (alternatives.some(item => selection.includes(item.id)) ? ' open' : '') +
      '><summary>זמני השוואה לפי נוסחה קבועה</summary>' + groupItems(alternatives).map(groupChoices).join('') + '</details>' : '') +
    '</div><div class="dialog-actions"><p class="form-error" id="choice-error" aria-live="polite"></p>' +
      '<button type="submit" class="button primary">החלה על הלוח</button></div></form>');
  const form = $('choice-form');
  const selectedItems = () => {
    const checked = new FormData(form).getAll('item');
    return [...selection.filter(id => checked.includes(id)), ...checked.filter(id => !selection.includes(id))];
  };
  const selectPreset = ids => {
    if (kind === 'times') selection = ids;
    for (const input of form.querySelectorAll('input')) {
      input.checked = ids.includes(input.value);
      if (input.checked) {
        for (let section = input.closest('details'); section; section = section.parentElement.closest('details')) {
          section.open = true;
        }
      }
    }
  };
  $('preset').addEventListener('click', () => selectPreset(isMethod
    ? ['gra', 'mga-72f', 'eliyahu-rules', 'tanya']
    : isObservance ? defaultObservances : defaultTimes));
  if (isMethod) form.addEventListener('click', event => {
    const button = event.target.closest('[data-profile-edit], [data-profile-view]');
    if (!button) return;
    const draft = selectedItems();
    const back = () => chooser('methods', draft);
    if (button.hasAttribute('data-profile-view')) openSources(button.dataset.profileView, back, draft);
    else openProfileEditor(methodMap.get(button.dataset.profileEdit), draft, back, button.hasAttribute('data-profile-copy'));
  });
  $('select-all')?.addEventListener('click', () => selectPreset(items.map(item => item.id)));
  $('community-times')?.addEventListener('click', () => selectPreset(communityCalendarTimes));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const selected = selectedItems();
    if (!selected.length && !isObservance) { $('choice-error').textContent = 'יש לבחור לפחות אפשרות אחת.'; return; }
    state[kind] = selected;
    dialog.close();
    update(false);
  });
}
$('choose-methods').addEventListener('click', () => chooser('methods'));
$('choose-times').addEventListener('click', () => chooser('times'));
$('choose-observances').addEventListener('click', () => chooser('observances'));

async function openSources(id, back, selection = state.methods, backLabel = back ? 'חזרה לבחירת פרופילים' : 'סגירה') {
  const method = methodMap.get(id);
  if (!method) {
    openSourceGuide();
    return;
  }
  const { sourceProfilePage } = await import('./source-guide.mjs');
  showDialog(method.name, sourceProfilePage(method, backLabel, independenceNotice, enc), 'sources');
  $('source-back').addEventListener('click', back ?? (() => dialog.close()));
  $('source-edit').addEventListener('click', () => openProfileEditor(method, selection, () => openSources(id, back, selection, backLabel)));
}

async function openSourceGuide(section = 'profiles', focusId) {
  const { sourceGuidePage } = await import('./source-guide.mjs');
  const allMethods = [...state.customMethods.map(item => methodMap.get(item.id)), ...methods];
  showDialog('מקורות ושיטות', sourceGuidePage(section, allMethods, disclaimer, enc), 'sources');
  const content = $('dialog-content');
  const focus = [...content.querySelectorAll('[data-source-profile], [data-source-section]')]
    .find(button => (button.dataset.sourceProfile ?? button.dataset.sourceSection) === focusId);
  focus?.focus();
  content.querySelector('.sources').addEventListener('click', event => {
    const tab = event.target.closest('[data-source-section]');
    if (tab) {
      openSourceGuide(tab.dataset.sourceSection, tab.dataset.sourceSection);
      return;
    }
    const profile = event.target.closest('[data-source-profile]');
    if (!profile) return;
    const id = profile.dataset.sourceProfile;
    openSources(id, () => openSourceGuide('profiles', id), state.methods, 'חזרה לרשימת הפרופילים');
  });
}
$('sources-top').addEventListener('click', () => openSources());
$('sources-footer').addEventListener('click', () => openSources());
$('active-methods').addEventListener('click', event => {
  const button = event.target.closest('[data-source]');
  if (button) openSources(button.dataset.source);
});

$('calendar-body').addEventListener('click', event => {
  const button = event.target.closest('[data-date]');
  if (button) openDayDetails(dayNumber(button.dataset.date));
});

function openLocation(query = '') {
  closeCities();
  const place = state.place;
  showDialog('איתור כתובת ומיקום',
    '<div class="dialog-scroll precise-location">' +
    '<div class="location-actions" role="group" aria-label="דרך בחירת המיקום">' +
    '<button type="button" class="button" data-location-mode="address" aria-pressed="true">חיפוש כתובת</button>' +
    '<button type="button" class="button" data-location-mode="map" aria-pressed="false">בחירה במפה</button>' +
    '<button type="button" class="button" data-location-mode="device" aria-pressed="false">המיקום שלי</button>' +
    '<button type="button" class="button" data-location-mode="manual" aria-pressed="false">קואורדינטות</button></div>' +
    '<div id="address-panel"><form id="address-form" class="date-search">' +
    '<input id="address-query" type="search" required minlength="3" maxlength="150" autocomplete="street-address" dir="auto" ' +
    'aria-label="רחוב, מספר בית ועיר" placeholder="רחוב, מספר בית ועיר" value="' + enc(query.trim()) + '">' +
    '<button class="button primary">חיפוש</button></form><ul id="address-results" class="address-results" hidden></ul></div>' +
    '<div id="location-map" hidden><p id="map-instructions">לחצו על נקודה או גררו את המפה כדי למקם את הסמן. ' +
    'אפשר להזיז את המפה גם באמצעות מקשי החצים.</p>' +
    '<div class="location-map-viewport" tabindex="0" role="group" aria-label="מפה לבחירת מיקום" aria-describedby="map-instructions">' +
    '<div class="location-map-tiles" aria-hidden="true"></div><span class="location-map-pin" aria-hidden="true"></span>' +
    '<a class="location-map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></div>' +
    '<p class="map-tile-status" role="status" hidden>מפת הרחובות לא נטענה. אפשר לחפש כתובת או להזין קואורדינטות.</p>' +
    '<div class="location-map-tools"><button type="button" class="button" data-zoom="1" aria-label="התקרבות">+</button>' +
    '<button type="button" class="button" data-zoom="-1" aria-label="התרחקות">−</button>' +
    '<output dir="ltr" aria-label="קואורדינטות הסמן" aria-live="off"></output>' +
    '<button type="button" class="button primary" data-map-select>איתור פרטי הנקודה</button></div></div>' +
    '<p id="location-status" role="status"></p>' +
    '<form id="custom-form" hidden><div class="custom-fields">' +
    '<label>שם המיקום<input name="name" maxlength="70" required dir="auto" value="' + enc(place.name) + '"></label>' +
    '<label>אזור זמן IANA<input name="tz" dir="ltr" required placeholder="Asia/Jerusalem" value="' + enc(place.tz) + '"></label>' +
    '<label>קו רוחב<input name="lat" dir="ltr" type="number" step="any" min="-89.9999" max="89.9999" required value="' + place.lat + '"></label>' +
    '<label>קו אורך<input name="lon" dir="ltr" type="number" step="any" min="-180" max="180" required value="' + place.lon + '"></label>' +
    '<label>גובה במטרים<input name="elevation" dir="ltr" type="number" min="-500" max="9000" step="any" placeholder="איתור אוטומטי" value="' + place.elevation + '"></label>' +
    '<label>דקות להדלקת נרות<input name="candles" type="number" min="0" max="120" step="any" required value="' + place.candles + '"></label>' +
    '<label class="checkbox"><input type="checkbox" name="israel"' + (place.israel ? ' checked' : '') + '> לוח חגי ארץ ישראל</label>' +
    '<label class="checkbox"><input type="checkbox" name="walled"' + (place.walled ? ' checked' : '') + '> פורים בט״ו באדר</label>' +
    '</div><div class="dialog-actions"><p id="custom-error" class="form-error" aria-live="polite"></p>' +
    '<button class="button" type="button" id="lookup-coordinates">איתור עיר וגובה</button>' +
    '<button class="button primary" type="submit">בחירת מיקום</button></div></form>' +
    '<p class="location-credits">כתובות מאת <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> דרך Photon. ' +
    'נתוני גובה Copernicus DEM דרך <a href="https://open-meteo.com/en/docs/elevation-api">Open-Meteo</a>.</p></div>');
  const addressForm = $('address-form');
  const results = $('address-results');
  const status = $('location-status');
  const form = $('custom-form');
  const fields = form.elements;
  const modes = [...$('dialog-content').querySelectorAll('[data-location-mode]')];
  const mapPanel = $('location-map');
  let resolved = place.id === 'custom' ? place : null;
  let checkedPoint = { lat: place.lat, lon: place.lon };
  let map;
  let request;
  const valid = controller => controller === request && form.isConnected && dialog.open && !controller.signal.aborted;
  const begin = message => {
    request?.abort();
    request = new AbortController();
    form.inert = true;
    status.textContent = message;
    return request;
  };
  const coordinates = () => ({ lat: fields.lat.valueAsNumber, lon: fields.lon.valueAsNumber });
  const clearResult = () => { results.hidden = true; results.replaceChildren(); };

  async function fill(point, address, controller = begin('מאתר עיר, אזור זמן וגובה…')) {
    status.textContent = 'מאתר עיר, אזור זמן וגובה…';
    const data = await resolvePreciseLocation(point, address, locations, controller.signal);
    if (!valid(controller)) return;
    resolved = data;
    checkedPoint = point;
    for (const key of ['lat', 'lon', 'tz', 'name', 'elevation', 'candles']) fields[key].value = data[key] ?? '';
    for (const key of ['israel', 'walled']) fields[key].checked = data[key];
    form.inert = false;
    form.hidden = false;
    $('custom-error').textContent = '';
    status.textContent = [data.cityName, data.elevation == null ? 'הגובה לא זוהה. אפשר להזין אותו ידנית.' : 'גובה משוער ' + data.elevation + ' מ׳',
      !data.tz && 'אזור הזמן לא זוהה. יש להזין אותו ידנית.'].filter(Boolean).join(' · ');
    (data.elevation == null ? fields.elevation : !data.tz ? fields.tz : fields.name).focus();
  }

  addressForm.addEventListener('submit', async event => {
    event.preventDefault();
    const query = $('address-query').value.trim();
    if (query.length < 3) {
      status.textContent = 'הזינו רחוב ומספר בית, ורצוי גם את שם העיר.';
      return;
    }
    const controller = begin('מחפש כתובות…');
    clearResult();
    form.hidden = true;
    try {
      const addresses = await findAddresses(query, place, controller.signal);
      if (!valid(controller)) return;
      status.textContent = addresses.length ? 'בחרו כתובת מהתוצאות.' : 'לא נמצאה כתובת. נסו להוסיף את שם העיר.';
      results.hidden = !addresses.length;
      for (const address of addresses) {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.className = 'button';
        button.type = 'button';
        button.dir = 'auto';
        button.textContent = address.label;
        button.addEventListener('click', () => fill(address, address));
        item.append(button);
        results.append(item);
      }
    } catch {
      if (valid(controller)) status.textContent = 'חיפוש הכתובת נכשל. אפשר לנסות שוב, לבחור במפה או להזין קואורדינטות.';
    }
  });
  async function locateDevice() {
    const controller = begin('ממתין להרשאת המיקום של הדפדפן…');
    try {
      const point = await deviceCoordinates();
      if (valid(controller)) await fill(point, null, controller);
    } catch (error) {
      if (valid(controller)) status.textContent = error.code === 1
        ? 'הגישה למיקום נחסמה. אפשר לאפשר גישה בהגדרות הדפדפן או להזין כתובת.'
        : 'המכשיר לא סיפק מיקום. אפשר לנסות שוב או להזין כתובת.';
    } finally {
      if (valid(controller)) form.inert = false;
    }
  }
  for (const button of modes) button.addEventListener('click', () => {
    const mode = button.dataset.locationMode;
    request?.abort();
    status.textContent = '';
    form.inert = false;
    form.hidden = mode !== 'manual';
    $('address-panel').hidden = mode !== 'address';
    mapPanel.hidden = mode !== 'map';
    for (const option of modes) option.setAttribute('aria-pressed', String(option === button));
    if (mode === 'address') $('address-query').focus();
    if (mode === 'manual') fields.lat.focus();
    if (mode === 'device') locateDevice();
    if (mode === 'map') {
      const point = coordinates();
      const start = Number.isFinite(point.lat) && Number.isFinite(point.lon) ? point : checkedPoint ?? place;
      if (map) map.recenter(start);
      else map = mountLocationMap(mapPanel, start, point => fill(point), () => {
        request?.abort();
        form.hidden = true;
        form.inert = false;
        status.textContent = '';
      });
    }
  });
  $('lookup-coordinates').addEventListener('click', () => {
    if (fields.lat.reportValidity() && fields.lon.reportValidity()) fill(coordinates());
  });
  for (const key of ['lat', 'lon']) fields[key].addEventListener('input', () => {
    if (!checkedPoint) return;
    checkedPoint = null;
    resolved = null;
    fields.elevation.value = '';
    status.textContent = 'אפשר להזין גובה ידנית או להשאיר את השדה ריק לאיתור אוטומטי בעת בחירת המיקום.';
  });
  dialog.addEventListener('close', () => { request?.abort(); map?.dispose(); }, { once: true });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (form.inert) return;
    const error = $('custom-error');
    error.textContent = '';
    const data = Object.fromEntries(new FormData(form));
    if (data.elevation === '') {
      const controller = begin('מאתר גובה לפי הקואורדינטות…');
      const elevation = await lookupElevation(coordinates(), controller.signal);
      if (!valid(controller)) return;
      form.inert = false;
      status.textContent = '';
      if (elevation == null) {
        error.textContent = 'לא הצלחנו לאתר גובה. נסו שוב או הזינו את הגובה ידנית.';
        fields.elevation.focus();
        return;
      }
      fields.elevation.value = data.elevation = elevation;
    }
    const result = validateLocation({ ...resolved, ...data, israel: !!data.israel, walled: !!data.walled });
    if (!result) { error.textContent = 'בדקו את הקואורדינטות ואת שם אזור הזמן, למשל Asia/Jerusalem.'; return; }
    delete state.candleOffsets.custom;
    dialog.close();
    setCity(result);
  });
  $('address-query').focus();
}
$('address-open').addEventListener('click', () => openLocation(typedCityQuery));

$('share').addEventListener('click', async () => {
  const url = new URL(location.href);
  url.hash = encodeURIComponent(JSON.stringify(serialize(true)));
  try {
    await navigator.clipboard.writeText(url.href);
    inform('הקישור ללוח הועתק');
  } catch {
    showDialog('קישור ללוח', '<div class="dialog-scroll custom-fields"><label>קישור לשיתוף<input readonly dir="ltr" value="' +
      enc(url.href) + '"></label></div>');
    $('dialog-content').querySelector('input').select();
  }
});

function csvCell(input) {
  const value = String(input ?? '');
  const literal = /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
  return '"' + literal.replaceAll('"', '""') + '"';
}
function exportFilename() {
  const { start, end } = selectedRange();
  return 'ofek-' + isoDate(start) + (end === start ? '' : '--' + isoDate(end)) + '-' + state.place.id;
}

async function exportObservances(range) {
  if (!state.observances.length) return new Map();
  return loadObservances(observanceRequest(range)).catch(() => null);
}

$('csv').addEventListener('click', async () => {
  const range = selectedRange();
  const exportNotes = await exportObservances(range);
  const readings = new Map(localReadings(isoDate(range.start), isoDate(range.end), state.place.israel, state.place.walled)
    .map(({ date, leyning }) => [date, leyning]));
  const columns = state.times.flatMap(id => state.methods.map(method => ({ id, method })));
  const includeCredit = exportNotes?.size > 0;
  const csv = [['תאריך', 'תאריך עברי', 'יום', 'מועד', 'עיר', 'אזור זמן', 'אופן הדלקת נרות', 'מנהג הדלקה',
    ...state.observances.map(id => observanceMap.get(id).label),
    ...(includeCredit ? ['מקור נתוני הפרשות, המועדים והלימוד'] : []),
    ...columns.map(({ id, method }) => timeMap.get(id).name + ' · ' + methodMap.get(method).name),
    'הלכה יומית', 'קישור להלכה יומית', 'תאריך פרסום ההלכה', 'קריאות והפטרות', 'הבהרה על שחזור הזמנים',
    'תנא דבי אליהו', 'קישור לתנא דבי אליהו', 'קיצור שולחן ערוך', 'טקסט ההלכה', 'קישור לקיצור שולחן ערוך',
    'משנה תורה לרמב״ם', 'טקסט ההלכה ברמב״ם', 'קישור למשנה תורה', 'ייחוס ורישיון לנוסח הרמב״ם']];
  for (const day of daysOf(range)) {
    const halacha = halachaYomit(day);
    const { harav, kitzur, rambam } = additionalDailyHalachot(day, state.place.israel);
    csv.push([day.iso, day.hebrewLabel + ' ' + hebrewNumber(day.h.year), weekdays[day.dow], day.event,
      state.place.name, state.place.tz,
      state.times.includes('candles') && day.candlesAfterDark ? 'אחרי החשכה' : '',
      candleLabel(),
      ...state.observances.map(id => (exportNotes?.get(day.iso) ?? []).filter(item => item.id === id).map(item => item.name).join(' · ')),
      ...(includeCredit ? [observanceCredit + ' https://github.com/hebcal'] : []),
      ...columns.map(({ id, method }) => eventApplies(day, id) ? localClock(day.values[method][id], id, method, day.candlesAfterDark) : ''),
      halacha.title, halacha.source, halacha.date,
      (readings.get(day.iso) ?? []).map(({ label, text }) => label + ' · ' + text).join('\n'), independenceNotice,
      harav?.title ?? '', harav?.source ?? '', kitzur.title, kitzur.text, kitzur.source,
      rambam.title, rambam.text, rambam.source, rambam.credit + ' · CC BY-SA 4.0 ' + rambam.license]);
  }
  const blob = new Blob(['\ufeff' + csv.map(row => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = exportFilename() + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  inform('קובץ CSV הופק');
});

function chunks(array, size) {
  return Array.from({ length: Math.ceil(array.length / size) }, (_, i) => array.slice(i * size, (i + 1) * size));
}
function printHeader(page, methodsLabel, index, total) {
  return '<header class="print-header"><div><h2>' + enc(page.label) + '</h2><p>' + enc(pageSubtitle(page)) +
    '</p></div><div class="print-location"><strong>' + enc(state.place.name) + '</strong><p>' + enc(methodsLabel) +
    ' · נרות ' + enc(candleLabel()) +
    (total > 1 ? ' · חלק ' + (index + 1) + '/' + total : '') + '</p></div></header>';
}
function preparePrint() {
  const isGrid = state.layout === 'grid';
  const isCard = cardLayouts.has(state.layout);
  const calendar = state.observances.filter(id => observanceMap.get(id).kind === 'calendar');
  const study = state.observances.filter(id => observanceMap.get(id).kind === 'study');
  const mainStudyCount = (isGrid || isCard) ? 1 : 2;
  const mainCalendar = [...calendar, ...study.slice(0, mainStudyCount)];
  const landscape = isGrid || isCard || state.times.length + Math.min(mainStudyCount, study.length) > 6 || state.methods.length > 1;
  const sheetStart = '<section class="print-sheet print-' + state.layout + '" data-theme="' + state.theme + '">';
  $('print-page').textContent = '@page { size: A4 ' + (landscape ? 'landscape' : 'portrait') + '; margin: 9mm; }';
  $('print-area').innerHTML = pages.map(page => {
    const days = daysOf(page);
    const footer = '<footer class="print-note">' + activeDisclaimer() +
      (state.observances.length ? '<div>' + observanceCredit + ' <a href="https://github.com/hebcal">מידע ורישיונות</a></div>' : '') +
      (editorialLoading || editorialError ? '<div>נתוני הלימוד, הפרשות והמועדים טרם נטענו.</div>' : '') + '</footer>';
    let plans;
    if (isGrid || isCard) {
      const sixWeeks = days[0].dow + days.length > 35;
      const limits = { grid: study.length && sixWeeks ? 5 : 6, spread: 14, cards: 8, desk: 12 };
      const limit = Math.min(limits[state.layout], showsSecondsThroughout() && isGrid ? 4 : Infinity);
      plans = state.methods.flatMap(method => chunks(state.times, limit).map(ids => ({
        label: methodMap.get(method).name,
        content: isGrid ? grid(days, ids, method, mainCalendar) : cardCalendar(days, ids, state.layout, method, mainCalendar),
      })));
    } else {
      const columnsPerPage = (landscape ? (showsSecondsThroughout() ? 12 : 13) : 6) - Math.min(mainStudyCount, study.length);
      const groups = chunks(state.times.flatMap(id => state.methods.map(method => ({ id, method }))), columnsPerPage);
      plans = groups.map(columns => ({
        label: [...new Set(columns.map(({ method }) => methodMap.get(method).name))].join(' · '),
        content: table(days, state.times, columns, mainCalendar),
      }));
    }
    for (const ids of chunks(study.slice(mainStudyCount), 4)) {
      plans.push({ label: 'לימוד יומי', content: table(days, [], [], [...calendar, ...ids]) });
    }
    return plans.map(({ label, content }, index) =>
      sheetStart + printHeader(page, label, index, plans.length) + content + footer + '</section>').join('');
  }).join('');
}
const comparisonCity = () => ({ jerusalem: 'tel-aviv', 'tel-aviv': 'jerusalem' })[state.place.id];

function blessingNotes(start, end) {
  const primaryMethod = state.methods[0];
  return moonBlessingNotes(start, end, instant => dateInZone(instant, state.place.tz), date => {
    const current = getDay(date);
    const tomorrow = getDay(offsetDay(date, 1));
    if (!isBlessingNight(current, tomorrow)) return null;
    const currentPrimary = current.values[primaryMethod];
    const tomorrowPrimary = tomorrow.values[primaryMethod];
    const dusk = currentPrimary.night ?? solarDay(current.iso, state.place).pm(8.5) ?? currentPrimary.set;
    const dawn = tomorrowPrimary.dawn ?? solarDay(tomorrow.iso, state.place).am(16.1) ?? tomorrowPrimary.rise;
    if (dusk === null || dawn === null) return null;
    const { havdalah, fastEnd } = currentPrimary;
    return { start: Math.max(dusk, havdalah ?? dusk, fastEnd ?? dusk), end: dawn };
  }, (instant, boundary) => {
    const seconds = state.rounding === 'seconds';
    const precision = seconds ? 1000 : MINUTE;
    const round = boundary === 'start' ? Math.ceil : Math.floor;
    return formatTime(round(instant / precision) * precision, state.place.tz, seconds);
  });
}

function pdfCalendar(pdfModule, extra, referenceWarning, comparisonHorizon, exportNotes, range = selectedRange()) {
  const { pdfDesigns, pdfTimeLabels } = pdfModule;
  const clean = text => text.replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g, '');
  const monthOf = day => state.system === 'hebrew' ? hebrewMonths[day.h.month] : gregorianMonths[new Date(day.date).getUTCMonth()];
  const days = daysOf(range);
  const moonNotes = blessingNotes(range.start, range.end);
  const otherCity = comparisonCity();
  const secondPlace = otherCity ? cityMap.get(otherCity) : undefined;
  const secondLocation = secondPlace && { ...secondPlace, candleOverride: state.candleOffsets[otherCity],
    horizon: comparisonHorizon?.horizon, communityHorizon: comparisonHorizon?.communityHorizon };
  const shortCity = { jerusalem: 'י־ם', 'tel-aviv': 'ת״א' };
  const ids = [...new Set([...state.times, ...pdfDesigns.flatMap(design => design.times)])];
  const timeColumns = new Map(ids.map(id => [id, { id, label: pdfTimeLabels[id] ?? timeMap.get(id).name, event: onlyEvent.has(id) }]));
  return {
    place: clean(state.place.name), candleLabel: candleLabel(), disclaimer: activeDisclaimer(),
    placeShort: shortCity[state.place.id] ?? '', otherCity: shortCity[otherCity] ?? '',
    referenceWarning, referenceCredit: extra?.size ? 'חישובי הלוח והקריאה: ספריות Hebcal' : '',
    credit: exportNotes?.size ? observanceCredit : '',
    warning: !exportNotes ? 'נתוני הלימוד, הפרשות והמועדים אינם זמינים.' : '',
    timeColumns, methods: state.methods.map(id => ({ id, label: methodMap.get(id).name })),
    studies: exportNotes?.size ? state.observances.filter(id => observanceMap.get(id).kind === 'study') : [],
    days: days.map(day => {
      const civil = new Date(day.date);
      const notes = exportNotes?.get(day.iso) ?? [];
      const comparison = secondLocation && (day.candles || day.candlesAfterDark || day.havdalah)
        ? calculateDay(calendarDay(day.date, secondLocation), secondLocation, state.methods) : null;
      const compared = comparison && Object.fromEntries(state.methods.map(method => [method,
        Object.fromEntries(['candles', 'havdalah'].map(id => [id,
          formatProfileTime(comparison[method][id], secondLocation.tz, false, id, method,
            day.candlesAfterDark, secondLocation, state.rounding)])),
      ]));
      return {
      month: monthOf(day), iso: day.iso,
      hebrewMonth: hebrewMonths[day.h.month], hebrewYear: hebrewNumber(day.h.year),
      year: state.system === 'hebrew' ? hebrewNumber(day.h.year) : String(new Date(day.date).getUTCFullYear()),
      weekStart: day.dow === 0, weekday: weekdays[day.dow], sacred: day.sacred,
      shabbat: day.shabbat, omer: day.omer, printEditorial: extra?.get(day.iso), compared,
      moonNotes: moonNotes.get(day.iso) ?? [],
      civilDay: String(civil.getUTCDate()), civilMonth: gregorianMonths[civil.getUTCMonth()], civilYear: String(civil.getUTCFullYear()),
      hebrewDate: hebrewNumber(day.h.day).replace(/[׳״]/g, ''), hebrewLabel: day.hebrewLabel,
      fullDate: exportDate.format(day.date), shortDate: shortDate.format(day.date),
      events: [...new Set([...day.event.split(' · '), ...notes.filter(({ id }) => observanceMap.get(id).kind === 'calendar')
        .map(({ name }) => name)].filter(Boolean).map(clean))],
      studies: notes.filter(({ id }) => observanceMap.get(id).kind === 'study')
        .map(({ id, name }) => ({ id, name: clean(name), label: observanceMap.get(id).label })),
      times: Object.fromEntries(state.methods.map(method => [method, Object.fromEntries(
        ids.map(id => [id, eventApplies(day, id) ? {
          value: localClock(day.values[method][id], id, method, day.candlesAfterDark), afterDark: id === 'candles' && day.candlesAfterDark,
        } : null]),
      )])),
      };
    }),
  };
}

let lastPdfDesignId = 'illustrated';
let lastPrintedWeekColor = 'monochrome';
async function openPdfExport() {
  showDialog('ייצוא ל‑PDF', '<div class="dialog-scroll"><p role="status">טוען את מודול ה‑PDF…</p></div>');
  let pdfModule, editorialModule;
  try {
    [pdfModule, editorialModule] = await Promise.all([
      import('./pdf-calendar.mjs'),
      import('./pdf-editorial.mjs'),
    ]);
  } catch {
    $('dialog-content').innerHTML = '<div class="dialog-scroll"><p class="form-error">טעינת מודול ה‑PDF נכשלה.</p></div>';
    return;
  }
  if (!dialog.open) return;
  const { drawPdfPage, exportPdfCalendar, loadPdfResources, pdfDesigns, planPdfCalendar } = pdfModule;
  const { loadPrintEditorial } = editorialModule;
  const lastPdfDesign = pdfDesigns.find(item => item.id === lastPdfDesignId) ?? pdfDesigns[0];
  let data;
  let exportData;
  const filename = exportFilename();
  const plans = new Map();
  showDialog('ייצוא ל‑PDF', '<form id="pdf-form"><div class="pdf-workspace">' +
    '<fieldset class="pdf-designs"><legend>עיצוב הדפים</legend>' + pdfDesigns.map(design =>
      '<label class="pdf-design"><input type="radio" name="pdf-design" value="' + design.id + '"' +
      (lastPdfDesign === design ? ' checked' : '') + '><span class="pdf-swatch" data-design="' + design.id + '" aria-hidden="true"></span>' +
      '<span class="pdf-design-copy"><strong>' + design.name + '</strong><small>' + design.detail + '</small></span></label>').join('') +
    '<div class="pdf-times"><label for="pdf-times">זמנים להצגה</label>' +
    '<select id="pdf-times"><option value="preset">ברירת המחדל של העיצוב</option><option value="calendar">הזמנים שבחרתי בלוח</option></select>' +
    '<p id="pdf-time-summary"></p></div>' +
    '<div class="pdf-times" id="pdf-color-option" hidden><label for="pdf-color">צבעי הלוח</label>' +
    '<select id="pdf-color"><option value="monochrome">שחור לבן</option><option value="color">צבעוני</option></select></div>' +
    '</fieldset><section class="pdf-preview" aria-labelledby="pdf-preview-title">' +
    '<div class="pdf-preview-heading"><h3 id="pdf-preview-title">תצוגה מקדימה</h3><span id="pdf-format"></span></div>' +
    '<div class="pdf-preview-paper"><canvas id="pdf-page-preview" role="img" aria-label="תצוגת עמוד PDF"></canvas></div>' +
    '<div class="pdf-pagination"><button type="button" class="button icon-button" id="pdf-previous" aria-label="עמוד קודם">' + icon('right') + '</button>' +
    '<output id="pdf-page-count" aria-live="polite"></output>' +
    '<button type="button" class="button icon-button" id="pdf-next" aria-label="עמוד הבא">' + icon('left') + '</button></div></section></div>' +
    '<div class="dialog-actions"><p id="pdf-status" role="status"></p>' +
    '<button class="button primary" id="pdf-download" type="submit">' + icon('download') + ' הורדת PDF</button></div></form>');

  const form = $('pdf-form');
  const status = $('pdf-status');
  const download = $('pdf-download');
  const previous = $('pdf-previous');
  const next = $('pdf-next');
  const colorOption = $('pdf-color-option');
  const color = $('pdf-color');
  color.value = lastPrintedWeekColor;
  form.dataset.printedWeekColor = color.value;
  const fieldset = form.querySelector('fieldset');
  dialog.classList.add('pdf-dialog');
  let design = lastPdfDesign;
  let index = 0;
  let pages;
  let calendar;
  let ready = false;
  let operation;
  let printedPreset;

  function showPage() {
    drawPdfPage($('pdf-page-preview'), calendar, designForOutput(), pages, index);
    $('pdf-format').textContent = design.format;
    $('pdf-page-count').textContent = 'עמוד ' + (index + 1) + ' מתוך ' + pages.length;
    previous.disabled = index === 0;
    next.disabled = index === pages.length - 1;
  }

  function designForOutput() {
    return design.colorPalette && color.value === 'color'
      ? { ...design, ...design.colorPalette, colorMode: 'color' }
      : design;
  }

  async function selectDesign(selected) {
    design = selected;
    lastPdfDesignId = selected.id;
    colorOption.hidden = !selected.colorPalette;
    const useCalendar = form.querySelector('#pdf-times').value === 'calendar';
    const chosenRange = selected.table === 'month'
      ? fullMonthRange(state.system, state.start, state.end)
      : completePdfRange(state.start, state.end, selected.columns === 2 ? 2 : 1);
    data = pdfCalendar(pdfModule, ...exportData, chosenRange);
    const ids = useCalendar ? state.times : design.times;
    calendar = { ...data, usingPreset: !useCalendar, times: ids.map(id => data.timeColumns.get(id)) };
    if (!useCalendar && design.preparePreset) {
      if (!printedPreset && design.presetNeedsTerrain(state.place)) {
        status.textContent = 'טוען נתוני תוואי שטח לחישוב הנץ הנראה…';
        ensureTerrain();
        await activeTerrain()?.promise;
        if (!dialog.open || !form.isConnected) return;
      }
      printedPreset ??= design.preparePreset({ ...calendar, disclaimer: activeDisclaimer(true) },
        calculationPlace(), false, state.rounding);
      calendar = printedPreset;
    }
    form.querySelector('#pdf-time-summary').textContent = calendar.times
      .map(({ label, subtitle }) => subtitle ? label + ' ' + subtitle : label).join(' · ');
    const key = design.id + ':' + useCalendar;
    if (!plans.has(key)) plans.set(key, planPdfCalendar(calendar, design));
    pages = plans.get(key);
    index = 0;
    status.textContent = '';
    status.classList.remove('form-error');
    showPage();
  }

  async function refreshDesign(selected) {
    ready = false;
    fieldset.disabled = download.disabled = previous.disabled = next.disabled = true;
    status.classList.remove('form-error');
    try {
      await selectDesign(selected);
      if (!dialog.open || !form.isConnected) return;
      ready = true;
      download.disabled = false;
    } catch {
      status.classList.add('form-error');
      status.textContent = 'טעינת התצוגה נכשלה. אפשר לבחור עיצוב אחר או לנסות שוב.';
    } finally {
      fieldset.disabled = false;
    }
  }

  dialog.addEventListener('close', () => {
    operation?.abort();
    dialog.classList.remove('pdf-dialog');
  }, { once: true });
  form.addEventListener('change', event => {
    if (event.target === color) {
      lastPrintedWeekColor = color.value;
      form.dataset.printedWeekColor = color.value;
      if (ready) showPage();
      return;
    }
    if (data) void refreshDesign(pdfDesigns.find(item => item.id === form.elements['pdf-design'].value));
  });
  previous.addEventListener('click', () => { index -= 1; showPage(); });
  next.addEventListener('click', () => { index += 1; showPage(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!ready || operation) return;
    operation = new AbortController();
    const { signal } = operation;
    fieldset.disabled = download.disabled = true;
    status.classList.remove('form-error');
    status.textContent = 'מכין את עמודי ה‑PDF…';
    try {
      const outputDesign = designForOutput();
      const pdf = await exportPdfCalendar(calendar, outputDesign, pages, count => {
        status.textContent = 'מכין את ה‑PDF (' + count + ' מתוך ' + pages.length + ')…';
      }, signal);
      const url = URL.createObjectURL(pdf);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename + '-' + design.id + (outputDesign.colorMode === 'color' ? '-color' : '') + '.pdf';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      status.textContent = 'קובץ ה‑PDF הוכן להורדה.';
    } catch {
      if (!signal.aborted) {
        status.classList.add('form-error');
        status.textContent = 'לא הצלחנו להפיק את הקובץ. אפשר לנסות שוב.';
      }
    } finally {
      operation = null;
      fieldset.disabled = download.disabled = false;
    }
  });
  fieldset.disabled = download.disabled = previous.disabled = next.disabled = true;
  status.textContent = 'טוען גופנים ונתוני לוח…';
  try {
    const range = selectedRange();
    const monthRange = fullMonthRange(state.system, range.start, range.end);
    const weeklyRange = completePdfRange(range.start, range.end, 2);
    const loadRange = { start: Math.min(monthRange.start, weeklyRange.start), end: Math.max(monthRange.end, weeklyRange.end) };
    const otherPlace = cityMap.get(comparisonCity());
    const withTerrain = otherPlace && profileNeedsTerrain(otherPlace);
    const [extra, , comparisonHorizon, exportNotes] = await Promise.all([
      loadPrintEditorial(isoDate(loadRange.start), isoDate(loadRange.end), state.place.israel, state.place.walled,
        state.observances.includes('modern')).catch(() => null),
      loadPdfResources(),
      withTerrain && otherPlace ? loadCalendarTerrain(otherPlace).catch(() => undefined) : undefined,
      exportObservances(loadRange),
      wantsTerrain() ? activeTerrain()?.promise : undefined,
    ]);
    if (!dialog.open || !form.isConnected) return;
    const warnings = [];
    if (!extra) warnings.push('נתוני קריאה, מולד ודף יומי אינם זמינים.');
    if ((withTerrain && (!comparisonHorizon || comparisonHorizon.error)) || (wantsTerrain() && activeTerrain()?.error)) {
      warnings.push('חלק מנתוני תוואי השטח אינם זמינים.');
    }
    exportData = [extra, warnings.join(' '), comparisonHorizon, exportNotes];
    await refreshDesign(design);
  } catch {
    status.classList.add('form-error');
    status.textContent = 'טעינת התצוגה נכשלה. אפשר לסגור את החלון ולפתוח אותו מחדש.';
  }
}

$('print').addEventListener('click', openPdfExport);
addEventListener('beforeprint', preparePrint);
addEventListener('afterprint', () => { $('print-area').replaceChildren(); });

$('notice-text').textContent = activeDisclaimer();
$('daily-source-notice').textContent = independenceNotice;
$('accuracy-source-notice').textContent = independenceNotice;
const accuracyNotice = $('accuracy-notice');
function openLinkedSources() {
  if (location.hash === '#sources' && !accuracyNotice.open) openSources();
}
accuracyNotice.addEventListener('close', openLinkedSources, { once: true });
addEventListener('hashchange', openLinkedSources);
accuracyNotice.showModal();
update();
