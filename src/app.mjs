import { calendarDay, completePdfRange, dayNumber, gregorianMonths, hebrewDate, hebrewMonths, hebrewNumber, isoDate, offsetDay, weekdays, weekday, yearMonths } from './calendar.mjs?v=8';
import { candleChoices, loadWorldLocations, locations, validateLocation } from './locations.mjs?v=3';
import { indexLocations, normalizePlaceName, searchLocations } from './location-search.mjs?v=1';
import { calculateDay, defaultCandleMinutes, defaultTimes, disclaimer, methodMap, methods, onlyEvent, timeMap, times } from './methods.mjs?v=12';
import { defaultObservances, loadObservances, observanceCredit, observanceMap, observances } from './observances.mjs';
import { dateInZone, formatTime, solarDay } from './solar.mjs';
import { dailyContent } from './daily-content.mjs';
import { halachaYomit } from './halachayomit.mjs';
import { loadTerrainHorizon } from './terrain-horizon.mjs';
import { drawPdfPage, exportPdfCalendar, loadPdfResources, pdfDesigns, pdfTimeLabels, planPdfCalendar } from './pdf-calendar.mjs?v=10';
import { loadPrintEditorial } from './pdf-editorial.mjs?v=10';
import { moonBlessingNotes } from './moon-blessing.mjs';
import { installDatePicker } from './date-picker.mjs';

const $ = id => document.getElementById(id);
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
const spreadTimeLabels = {
  shema: 'ק״ש לפי השיטה', graShema: 'ק״ש זריחה–שקיעה',
  tefila: 'תפילה לפי השיטה', graTefila: 'תפילה זריחה–שקיעה',
};
const rangeFor = system => system === 'hebrew' ? [5661, 5860] : [1901, 2099];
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
  try {
    const hash = decodeURIComponent(location.hash.slice(1));
    return JSON.parse(hash.startsWith('{') ? hash : localStorage.getItem(storageKey)) ?? {};
  } catch {
    return {};
  }
}

function load(saved, worldSnapshot) {
  const place = cityMap.get(saved.city) ??
    (worldSnapshot ? { ...worldSnapshot, id: saved.city } : null) ??
    validateLocation(saved.custom) ?? locations[0];
  const here = dayNumber(dateInZone(Date.now(), place.tz));
  const system = saved.system === 'hebrew' ? 'hebrew' : 'gregorian';
  const currentYear = system === 'hebrew' ? hebrewDate(here).year : new Date(here).getUTCFullYear();
  const year = bounded(saved.year, ...rangeFor(system), currentYear);
  const months = yearMonths(system, year);
  const currentMonth = Math.max(0, months.findIndex(month => month.start <= here && month.end >= here));
  const start = bounded(saved.start, 0, months.length - 1, currentMonth);
  return {
    place, system, year, start, end: bounded(saved.end, start, months.length - 1, start),
    methods: selectedFrom(saved.methods, methodMap, ['mga-angle-local']), times: selectedFrom(saved.times, timeMap, defaultTimes),
    observances: selectedObservances(saved.observances), candleOffsets: savedOffsets(saved.candleOffsets),
    layout: Object.hasOwn(layoutNames, saved.layout) ? saved.layout : 'month',
    theme: themes.includes(saved.theme) ? saved.theme : 'sage', seconds: saved.seconds === true,
  };
}
const saved = getSaved();
const worldSnapshot = worldLocationId(saved.city) && validateLocation(saved.worldLocation);
if (worldLocationId(saved.city) && !worldSnapshot) {
  try { await prepareWorldLocations(); } catch { /* The built-in locations are still available. */ }
}
const state = load(saved, worldSnapshot);
let months = yearMonths(state.system, state.year);
let pages = [];
let pageIndex = 0;
let calculated = new Map();
let editorial = new Map();
let editorialKey = null;
let editorialLoading = false;
let editorialError = false;
const studyRequests = new Map();
const terrainRequests = new Map();
const terrainKey = () => JSON.stringify([state.place.id, state.place.lat, state.place.lon, state.place.elevation]);
const activeTerrain = () => terrainRequests.get(terrainKey());
const wantsTerrain = () => state.times.some(id => timeMap.get(id).terrain);
let selectedDay = null;
let detailDay = null;
const dailyMin = dayNumber('1900-01-01');
const dailyMax = dayNumber('2100-12-31');

function serialize() {
  const { place, ...settings } = state;
  return {
    ...settings, city: place.id,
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

const yearLabel = () => state.system === 'hebrew' ? hebrewNumber(state.year) : state.year;
const preferredCandleOffset = () => state.candleOffsets[state.place.id];
const defaultCandleOffsets = () => [...new Set(state.methods.map(id => defaultCandleMinutes(state.place, id)))];
const candleLabel = () => (preferredCandleOffset() ?? defaultCandleOffsets().join(' / ')) + ' דק׳ לפני השקיעה';
function syncCandleControls() {
  const { local, regional } = candleChoices(state.place);
  const override = preferredCandleOffset();
  const defaults = defaultCandleOffsets();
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
  $('city-meta').textContent = state.place.israel ? 'לוח ארץ ישראל' : 'לוח חו״ל';
  syncCandleControls();
  $('system').value = state.system;
  [$('year').min, $('year').max] = rangeFor(state.system);
  $('year').value = state.year;
  for (const [id, index] of [['start-month', state.start], ['end-month', state.end]]) {
    const select = $(id);
    select.innerHTML = months.map(({ label }, i) => '<option value="' + i + '">' + label + '</option>').join('');
    select.value = index;
  }
  $('method-count').textContent = state.methods.length;
  $('time-count').textContent = state.times.length;
  $('observance-count').textContent = state.observances.length;
  $('layout').value = state.layout;
  $('theme').value = state.theme;
  $('seconds').checked = state.seconds;
  $('sheet').dataset.theme = state.theme;
}

function groupPages() {
  if (state.layout === 'month' || state.layout === 'grid') {
    return months.slice(state.start, state.end + 1).map(item => ({ ...item, label: item.label + ' ' + yearLabel() }));
  }
  const result = [];
  const last = months[state.end].end;
  for (let start = months[state.start].start; start <= last;) {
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
    calculated.set(date, day);
  }
  return calculated.get(date);
}
function calculationPlace() {
  return { ...state.place, candleOverride: preferredCandleOffset(), horizon: activeTerrain()?.profiles };
}

function renderTerrainStatus() {
  const terrain = wantsTerrain() ? activeTerrain() : null;
  $('terrain-status').hidden = !terrain || (!terrain.loading && !terrain.error);
  $('terrain-status').textContent = terrain?.loading ? 'טוען נתוני תוואי שטח לחישוב האופק…'
    : 'נתוני תוואי השטח אינם זמינים למיקום הזה כרגע.';
  $('terrain-retry').hidden = !terrain?.error;
}

function ensureTerrain(retry = false) {
  const key = terrainKey();
  if (terrainRequests.has(key) && !retry) return;
  if (terrainRequests.size >= 6) {
    const removable = [...terrainRequests].find(([other, request]) => other !== key && !request.loading);
    if (removable) terrainRequests.delete(removable[0]);
  }
  const terrain = { loading: true };
  terrainRequests.set(key, terrain);
  renderTerrainStatus();
  loadTerrainHorizon(state.place).then(profiles => { terrain.profiles = profiles; })
    .catch(() => { terrain.error = true; }).finally(() => {
      terrain.loading = false;
      if (terrainKey() !== key || activeTerrain() !== terrain) return;
      calculated = new Map();
      renderObservanceStatus();
      renderTerrainStatus();
      renderPage();
      if (dialog.open && detailDay !== null) renderDetailTerrain(detailDay);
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
  return { start: months[state.start].start, end: months[state.end].end };
}

function exportRange(weeksPerPage) {
  const { start, end } = selectedRange();
  return completePdfRange(start, end, weeksPerPage);
}

function updateObservances() {
  const { start, end } = exportRange(2);
  const request = {
    start: isoDate(start), end: isoDate(end),
    israel: state.place.israel, ids: [...state.observances].sort(),
  };
  const key = JSON.stringify(request);
  if (key === editorialKey) return;
  editorialKey = key;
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

function dayContent(day, ids, kind) {
  return (editorial.get(day.iso) ?? []).filter(item =>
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
function localClock(value, id) {
  if (timeMap.get(id)?.duration && Number.isFinite(value)) {
    const seconds = Math.round(value * 60);
    return state.seconds ? Math.floor(seconds / 60) + ' דק׳ ' + seconds % 60 + ' שנ׳' : Math.round(value) + ' דק׳';
  }
  return formatTime(value, state.place.tz, state.seconds);
}
function dayClass(day) {
  return (day.sacred ? ' sacred' : '') + (day.iso === today() ? ' current-day' : '');
}
function eventApplies(day, id) {
  const conditions = {
    candles: day.candles || day.candlesAfterDark, havdalah: day.havdalah,
    havdalahRt: day.shabbat && day.havdalah, fastStart: day.kind === 'fast',
    fastEnd: ['fast', 'longFast'].includes(day.kind) || day.yomKippur, fastEvening: day.fastTomorrow || day.kippurTomorrow,
    chametzEat: day.chametz, chametzBurn: day.chametz,
  };
  return !onlyEvent.has(id) || conditions[id];
}

function values(day, id, inspect = false) {
  if (!eventApplies(day, id)) return '<span class="dash" title="הזמן אינו חל ביום זה">·</span>';
  const shown = state.methods.map(method => localClock(day.values[method][id], id));
  const extra = id === 'candles' && day.candlesAfterDark ? '<span class="after-dark"> אחרי החשכה</span>' : '';
  function clock(index) {
    const method = state.methods[index];
    const time = shown[index];
    const content = '<bdi class="clock">' + time + '</bdi>';
    const item = inspect ? timeMap.get(id) : null;
    return inspect && !item.duration && Number.isFinite(day.values[method][id])
      ? skyButton(id, content, 'הדמיה בזמן ' + item.name + ' · ' + time + ' · ' + methodMap.get(method).name, method)
      : content;
  }
  if (new Set(shown).size === 1) return clock(0) + extra;
  return '<div class="compare">' + shown.map((_, index) =>
    '<div title="' + enc(methodMap.get(state.methods[index]).name) + '">' + clock(index) +
    '<span class="method-tag c' + index % 6 + '">' + (index + 1) + '</span></div>').join('') + extra + '</div>';
}

function eventLabels(day, calendarIds) {
  return calendarNotes(day, calendarIds).map(label => '<span class="event">' + enc(label) + '</span>').join('');
}

function cellTime(day, id, method) {
  if (!method) return values(day, id);
  return '<bdi class="clock">' + (eventApplies(day, id) ? localClock(day.values[method][id], id) : '·') + '</bdi>' +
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

function renderDaily() {
  const day = getDay(detailsDate());
  const method = state.methods[0];
  $('daily-slots').dataset.seconds = String(state.seconds);
  $('daily-heading').textContent = day.hebrewLabel + ' ' + hebrewNumber(day.h.year);
  $('daily-meta').textContent = 'יום ' + weekdays[day.dow] + ' · ' + gDate.format(day.date) + ' · ' + state.place.name;
  $('daily-date-label').textContent = gDate.format(day.date);
  $('day-back').disabled = day.date <= dailyMin;
  $('day-forward').disabled = day.date >= dailyMax;
  $('daily-today').disabled = day.iso === today();
  $('daily-method').textContent = methodMap.get(method).name + ' · שעון מקומי';
  const slots = [
    ['dawn', 'עלות השחר'], ['rise', 'הנץ החמה'], ['shema', 'סוף קריאת שמע'],
    ['set', 'שקיעה'], day.havdalah ? ['havdalah', 'צאת שבת וחג']
      : day.candles || day.candlesAfterDark ? ['candles', 'הדלקת נרות'] : ['night', 'צאת הכוכבים'],
  ];
  $('daily-slots').innerHTML = '<dl>' + slots.map(([id, label]) => {
    const content = cellTime(day, id, method);
    const clickable = eventApplies(day, id) && Number.isFinite(day.values[method][id]);
    return '<div><dt>' + label + '</dt><dd>' + (clickable
      ? skyButton(id, content, 'הדמיה בזמן ' + label + ' · ' + localClock(day.values[method][id], id), method)
      : content) + '</dd></div>';
  }).join('') + '</dl>';
  const { notes, memorials } = dailyContent(day, state.place.israel);
  const halacha = halachaYomit(day);
  const featured = [
    ...calendarNotes(day, state.observances).map(title => ['מועד', title]),
    ...(day.omer ? [['ספירת העומר', 'יום ' + day.omer + ' לעומר']] : []),
    ...notes.map(({ category, title }) => [category, title]),
    ...memorials.map(({ title }) => ['נפטרו היום', title]),
    ...dayContent(day, state.observances, 'study').map(({ id, name }) => [observanceMap.get(id).label, name]),
  ].slice(0, 2);
  $('daily-context').innerHTML = '<dl><div><dt>' + halachaLabel(day, halacha) +
    '</dt><dd>' + halachaLink(halacha) + '</dd></div>' + featured.map(([label, title]) =>
    '<div><dt>' + enc(label) + '</dt><dd>' + enc(title) + '</dd></div>').join('') + '</dl>';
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
installDatePicker({
  min: dailyMin, max: dailyMax, selected: detailsDate,
  today: () => dayNumber(today()), place: () => state.place,
  select: date => { selectedDay = date === dayNumber(today()) ? null : date; renderDaily(); },
});
$('daily-details').addEventListener('click', () => openDayDetails(detailsDate()));
$('terrain-retry').addEventListener('click', () => ensureTerrain(true));

const skyDialog = $('sky-dialog');
let skyRequest = 0;
async function openSky(date, eventId = 'set', methodId = state.methods[0]) {
  const day = getDay(date);
  const place = calculationPlace();
  const available = times.filter(item => !item.duration && eventApplies(day, item.id) &&
    (!item.terrain || place.horizon));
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
    const { skyView } = await import('./sky-view.mjs?v=2');
    const show = await skyView();
    if (!skyDialog.open || request !== skyRequest) return;
    show({ iso: day.iso, place, methods: methodsForView, selectedMethod: methodId,
      selectedEvent: eventId, seconds: state.seconds });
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
  const button = event.target.closest('[data-sky-event]');
  if (button) openSky(detailsDate(), button.dataset.skyEvent, button.dataset.skyMethod);
});
skyDialog.addEventListener('click', event => { if (event.target === skyDialog) skyDialog.close(); });

function detailTimeGroups(date, withTerrain) {
  const day = getDay(date);
  const shown = times.filter(item => Boolean(item.terrain) === withTerrain && eventApplies(day, item.id));
  const valuesForDetail = { ...day, values: calculateDay(day, calculationPlace(), state.methods, shown.map(item => item.id)) };
  const groups = new Map();
  for (const item of shown) {
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group).push(item);
  }
  return [...groups].map(([group, items]) => '<details class="detail-group"' +
    (group === 'בוקר' || withTerrain ? ' open' : '') + '><summary>' + enc(group) + '</summary><dl>' +
    items.map(({ id, name }) => '<div><dt>' + enc(name) + '</dt><dd>' + values(valuesForDetail, id, true) +
      '</dd></div>').join('') +
    '</dl></details>').join('');
}

function renderDetailTerrain(date) {
  const block = $('detail-terrain');
  if (!block) return;
  const terrain = activeTerrain();
  if (terrain?.profiles) {
    block.innerHTML = detailTimeGroups(date, true) + '<p>אומדן לפי תוואי שטח של <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a>.</p>';
    return;
  }
  if (terrain?.loading) {
    block.innerHTML = '<p role="status">טוען נתוני תוואי שטח לחישוב האופק…</p>';
    return;
  }
  block.innerHTML = (terrain?.error ? '<p role="status">נתוני האופק אינם זמינים למיקום הזה כרגע.</p>' : '') +
    '<button type="button" class="button outlined" id="load-detail-terrain">' +
    (terrain?.error ? 'ניסיון נוסף' : 'חישוב נץ ושקיעה לפי תוואי שטח') + '</button>';
  $('load-detail-terrain').addEventListener('click', () => {
    ensureTerrain(Boolean(terrain?.error));
    renderDetailTerrain(date);
  });
}

function openDayDetails(date) {
  const day = getDay(date);
  const { notes, memorials } = dailyContent(day, state.place.israel);
  const halacha = halachaYomit(day);
  const eventLabel = [...calendarNotes(day, state.observances), day.omer ? 'יום ' + day.omer + ' לעומר' : ''].filter(Boolean).join(' · ');
  const articles = entries => entries.map(({ category, title, text, source }) =>
    '<article class="detail-note"><small>' + enc(category) + '</small><h4>' + enc(title) + '</h4>' +
    (text ? '<p>' + enc(text) + '</p>' : '') + '<a href="' + enc(source) +
    '" target="_blank" rel="noopener" aria-label="מקור: ' + enc(title) + '">מקור</a></article>').join('');
  const study = studyNotes(day, state.observances, true);
  showDialog(day.hebrewLabel + ' · ' + gDate.format(day.date),
    '<div class="dialog-scroll daily-details"><p>' + enc(state.place.name) + (eventLabel ? ' · ' + enc(eventLabel) : '') +
    '</p><section><h3>' + halachaLabel(day, halacha) + '</h3><article class="detail-note"><h4>' + halachaLink(halacha) +
    '</h4><p>הלכה יומית על פי פסקי הרב עובדיה יוסף' +
    (day.iso !== halacha.date ? ' · פורסם ב־' + enc(gDate.format(dayNumber(halacha.date))) : '') +
    '</p></article></section>' + (study ? '<div class="study-lines">' + study + '</div>' : '') +
    (notes.length ? '<section><h3>מידע ליום זה</h3>' + articles(notes) + '</section>' : '') +
    (memorials.length ? '<section><h3>נפטרו היום</h3>' + articles(memorials) + '</section>' : '') +
    '<section><div class="detail-title"><h3>זמני היום לפי שיטה</h3><button type="button" class="text-button" id="detail-time-choice">בחירת זמנים ללוח</button></div>' +
    '<p>' + state.methods.map((id, index) => (index + 1) + '. ' + enc(methodMap.get(id).name)).join(' · ') + '</p>' +
    detailTimeGroups(date, false) + '<div id="detail-terrain"></div></section></div>');
  detailDay = date;
  $('detail-time-choice').addEventListener('click', () => chooser('times'));
  renderDetailTerrain(date);
}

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
      const label = layout === 'spread' && method ? spreadTimeLabels[id] ?? timeMap.get(id).name : timeMap.get(id).name;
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
    ((state.end === state.start) ? 'חודש אחד' : (state.end - state.start + 1) + ' חודשים') + ' · נרות ' + candleLabel();
  $('active-methods').innerHTML = state.methods.map((id, index) => {
    const method = methodMap.get(id);
    return '<button class="method-chip" type="button" data-source="' + id + '">' +
      '<span class="method-tag c' + index % 6 + '">' + (index + 1) + '</span><span>' + enc(method.name) + '</span></button>';
  }).join('');
  if (wantsTerrain()) ensureTerrain();
  renderTerrainStatus();
  updateObservances();
  renderObservanceStatus();
  renderPage();
  persist();
}

function choosePeriod(system, year, anchor) {
  state.system = system;
  state.year = year;
  months = yearMonths(system, year);
  const index = months.findIndex(month => month.start <= anchor && month.end >= anchor);
  state.start = Math.max(index, 0);
  state.end = state.start;
  update();
}

$('filters').addEventListener('submit', event => {
  event.preventDefault();
  const year = $('year').valueAsNumber;
  if (year !== state.year) choosePeriod(state.system, year);
  else update(false);
  inform('הלוח עודכן');
});
$('system').addEventListener('change', event => {
  const system = event.target.value;
  const anchor = dayNumber(today());
  choosePeriod(system, system === 'hebrew' ? hebrewDate(anchor).year : new Date(anchor).getUTCFullYear(), anchor);
});
$('year').addEventListener('change', event => {
  if (event.target.checkValidity()) choosePeriod(state.system, event.target.valueAsNumber);
});
$('start-month').addEventListener('change', event => {
  state.start = Number(event.target.value);
  state.end = Math.max(state.start, state.end);
  update();
});
$('end-month').addEventListener('change', event => {
  state.end = Number(event.target.value);
  state.start = Math.min(state.start, state.end);
  update();
});
$('this-month').addEventListener('click', () => {
  const anchor = dayNumber(today());
  const year = state.system === 'hebrew' ? hebrewDate(anchor).year : new Date(anchor).getUTCFullYear();
  choosePeriod(state.system, year, anchor);
});
$('whole-year').addEventListener('click', () => {
  state.start = 0;
  state.end = months.length - 1;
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
for (const key of ['layout', 'theme', 'seconds']) {
  $(key).addEventListener('change', event => {
    state[key] = key === 'seconds' ? event.target.checked : event.target.value;
    update(key === 'layout');
  });
}
$('previous').addEventListener('click', () => { pageIndex -= 1; renderPage(); });
$('next').addEventListener('click', () => { pageIndex += 1; renderPage(); });

let found = [];
let cityIndex = -1;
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
  const status = worldSearch && !worldPlacesIndex
    ? worldLoadFailed ? 'טעינת המיקומים בחו״ל נכשלה. אפשר לפתוח שוב את החיפוש או להגדיר מיקום מותאם.' : 'טוען את מאגר המיקומים בחו״ל…'
    : !found.length ? 'לא נמצא מיקום. אפשר להגדיר מיקום מותאם.'
      : more ? 'תוצאות נוספות זמינות בחיפוש ממוקד יותר.' : '';
  cityList.innerHTML = found.map((place, index) => {
    const area = place.country ? countryNames.of(place.country) : place.israel ? 'ישראל' : place.tz.replaceAll('_', ' ');
    const detail = [locationKinds[place.kind], place.region, area].filter(Boolean).join(' · ');
    return '<li id="city-' + index + '" role="option" aria-selected="false" data-city="' + enc(place.id) + '">' +
      enc(place.name) + '<small>' + enc(detail) + '</small></li>';
  }).join('') + (status ? '<li class="empty-option" role="presentation">' + enc(status) + '</li>' : '');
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
    if (!found.length) return;
    cityIndex = event.key === 'ArrowDown' ? (cityIndex + 1) % found.length : (cityIndex <= 0 ? found.length - 1 : cityIndex - 1);
    for (const option of cityList.querySelectorAll('[role=option]')) option.setAttribute('aria-selected', 'false');
    const selected = $('city-' + cityIndex);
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
  }
});
cityList.addEventListener('pointerdown', event => event.preventDefault());
cityList.addEventListener('click', event => {
  const item = event.target.closest('[data-city]');
  if (item) setCity(cityMap.get(item.dataset.city));
});

const dialog = $('dialog');
function showDialog(title, content) {
  detailDay = null;
  $('dialog-title').textContent = title;
  $('dialog-content').innerHTML = content;
  if (!dialog.open) dialog.showModal();
  $('dialog-content').scrollTop = 0;
  $('dialog-close').focus();
}
$('dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
$('dialog-content').addEventListener('click', event => {
  const button = event.target.closest('[data-sky-event]');
  if (button && detailDay !== null) openSky(detailDay, button.dataset.skyEvent, button.dataset.skyMethod);
});

function chooser(kind) {
  const isMethod = kind === 'methods';
  const isObservance = kind === 'observances';
  const items = isMethod ? methods : isObservance ? observances.map(item => ({ ...item, name: item.label })) : times;
  const groups = isMethod ? [['פרופילי חישוב', items.slice(0, 8)], ['שיטות נוספות', items.slice(8)]]
    : isObservance ? [['לוח שבועי ומועדים', items.filter(item => item.kind === 'calendar')],
      ['מסלולי לימוד', items.filter(item => item.kind === 'study')]] :
    [...new Set(items.map(item => item.group))].map(group => [group, items.filter(item => item.group === group)]);
  showDialog(isMethod ? 'שיטות חישוב' : isObservance ? 'פרשות, מועדים ולימוד' : 'זמנים להצגה',
    '<form class="choice-form" id="choice-form"><div class="dialog-scroll"><div class="choice-tools">' +
    (isMethod ? '<button type="button" class="text-button" id="preset">השוואת הלוחות המרכזיים</button>' :
      '<button type="button" class="text-button" id="preset">בחירה בסיסית</button><button type="button" class="text-button" id="select-all">' +
      (isObservance ? 'בחירת הכול' : 'בחירת כל הזמנים') + '</button>') +
    '</div>' + groups.map(([group, choices]) => '<fieldset><legend>' + enc(group) + '</legend>' +
      '<div class="choice-grid">' + choices.map(item => '<label class="choice">' +
        '<input type="checkbox" name="item" value="' + item.id + '"' + (state[kind].includes(item.id) ? ' checked' : '') +
        '><span><strong>' + enc(item.name) + '</strong>' +
        (item.subtitle ? '<small>' + enc(item.subtitle) + '</small>' : '') + '</span></label>').join('') +
      '</div></fieldset>').join('') + '</div><div class="dialog-actions"><p class="form-error" id="choice-error" aria-live="polite"></p>' +
      '<button type="submit" class="button primary">החלה על הלוח</button></div></form>');
  const form = $('choice-form');
  const selectPreset = ids => {
    for (const input of form.querySelectorAll('input')) input.checked = ids.includes(input.value);
  };
  $('preset').addEventListener('click', () => selectPreset(isMethod
    ? ['mga-angle-local', 'seasonal-strict', 'eliyahu', 'angular-ashkenaz']
    : isObservance ? defaultObservances : defaultTimes));
  $('select-all')?.addEventListener('click', () => selectPreset(items.map(item => item.id)));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const selected = new FormData(form).getAll('item');
    if (!selected.length && !isObservance) { $('choice-error').textContent = 'יש לבחור לפחות אפשרות אחת.'; return; }
    state[kind] = selected;
    dialog.close();
    update(false);
  });
}
$('choose-methods').addEventListener('click', () => chooser('methods'));
$('choose-times').addEventListener('click', () => chooser('times'));
$('choose-observances').addEventListener('click', () => chooser('observances'));

function openSources(id) {
  const selected = id ? [methodMap.get(id)] : methods;
  showDialog(id ? selected[0].name : 'מקורות ושיטות',
    '<div class="dialog-scroll sources"><p>' + disclaimer + '</p>' +
    '<p>השעות מוצגות בשעון המקומי, בעיגול לדקה הקרובה כברירת מחדל. קו מפריד מציין זמן חסר ונקודה מציינת שהזמן אינו חל בתאריך זה.</p>' +
    selected.map(method => '<article><h3>' + enc(method.name) + '</h3><p>' + enc(method.detail) + '</p>' +
      method.refs.map(([url, label]) => '<a href="' + enc(url) + '" target="_blank" rel="noopener">' + enc(label) + '</a>').join('') +
      '</article>').join('') +
    '<article><h3>אסטרונומיה</h3><a href="https://gml.noaa.gov/grad/solcalc/calcdetails.html" target="_blank" rel="noopener">תיעוד NOAA</a></article>' +
    '<article><h3>נתוני מיקומים</h3><p>הקואורדינטות והגבהים מקורבים. במיקומים שנוספו מוגדרת הדלקה 20 דקות לפני השקיעה בארץ ו־18 דקות בחו״ל. אפשר לשנות את הערך בבורר מנהגי ההדלקה.</p>' +
    '<a href="https://data.gov.il/he/datasets/cio/unified" target="_blank" rel="noopener">מערך הדיגיטל הלאומי</a>' +
    '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors · ODbL</a>' +
    '<a href="https://www.geonames.org/export/" target="_blank" rel="noopener">GeoNames · CC BY 4.0</a>' +
    '<a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Mapzen Terrain Tiles</a></article>' +
    '<article><h3>נץ ושקיעה נראים</h3><p>החישוב דוגם את תוואי השטח ברדיוס 110 ק״מ. ניכוי ק״מ פירושו התעלמות מפני הקרקע עד למרחק שנבחר. הערכים משוערים ותלויים בקואורדינטות, בגובה וברזולוציית המפה. חזיתות מבנים ומזג אוויר מקומי אינם נכללים.</p>' +
    '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">ייחוס למקורות הגובה</a></article>' +
    '<article><h3>מידע יומי וימי זיכרון</h3><p>הרשומות נערכו לפי תאריך עברי. מקורות מוצגים לצד כל רשומה בתצוגת היום.</p>' +
    '<a href="https://www.yeshiva.org.il/events/memorial" target="_blank" rel="noopener">לוח ימי הזיכרון של אתר ישיבה</a></article>' +
    '<article><h3>מנהגי הדלקת נרות</h3><p>ערך ברירת המחדל מבוסס על מנהג נפוץ לעיר או לאזור. בוחרים מנהג מתאים או מזינים מספר דקות לפני השקיעה.</p>' +
    '<a href="https://www.hebcal.com/home/195/jewish-calendar-rest-api" target="_blank" rel="noopener">מנהגים בירושלים, חיפה, זכרון יעקב וערכי ברירת מחדל</a>' +
    '<a href="https://www.chabad.org/calendar/candleLighting_cdo/c/247/jewish/Candle-Lighting.htm" target="_blank" rel="noopener">מנהג ירושלים בהדלקת נרות</a>' +
    '<a href="https://www.chabad.org/calendar/candleLighting_cdo/c/531/jewish/Candle-Lighting.htm" target="_blank" rel="noopener">מנהג 22 דקות בתל אביב</a>' +
    '<a href="https://www.chabad.org/calendar/candleLighting_cdo/locationId/701/locationType/1/jewish/Candle-Lighting.htm" target="_blank" rel="noopener">מנהג 22 דקות בבני ברק</a>' +
    '<a href="https://www.chabad.org/calendar/candleLighting_cdo/locationId/300/locationType/1/jewish/Candle-Lighting.htm" target="_blank" rel="noopener">מנהג 18 דקות בלונדון</a></article></div>');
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

$('custom-open').addEventListener('click', () => {
  const place = state.place;
  showDialog('מיקום מותאם', '<form id="custom-form"><div class="dialog-scroll custom-fields">' +
    '<label>שם היישוב<input name="name" maxlength="70" required value="' + enc(place.id === 'custom' ? place.name : '') + '"></label>' +
    '<label>אזור זמן IANA<input name="tz" dir="ltr" required placeholder="Asia/Jerusalem" value="' + enc(place.tz) + '"></label>' +
    '<label>קו רוחב<input name="lat" type="number" step="any" min="-89.9999" max="89.9999" required value="' + place.lat + '"></label>' +
    '<label>קו אורך<input name="lon" type="number" step="any" min="-180" max="180" required value="' + place.lon + '"></label>' +
    '<label>גובה במטרים<input name="elevation" type="number" min="-500" max="9000" step="any" required value="' + place.elevation + '"></label>' +
    '<label>דקות להדלקת נרות<input name="candles" type="number" min="0" max="120" step="any" required value="' + place.candles + '"></label>' +
    '<label class="checkbox"><input type="checkbox" name="israel"' + (place.israel ? ' checked' : '') + '> לוח חגי ארץ ישראל</label>' +
    '<label class="checkbox"><input type="checkbox" name="walled"' + (place.walled ? ' checked' : '') + '> פורים בט״ו באדר</label>' +
    '</div><div class="dialog-actions"><p id="custom-error" class="form-error" aria-live="polite"></p>' +
    '<button class="button primary" type="submit">בחירת מיקום</button></div></form>');
  $('custom-form').addEventListener('submit', event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target));
    const result = validateLocation({ ...data, israel: !!data.israel, walled: !!data.walled });
    if (!result) { $('custom-error').textContent = 'בדקו את הקואורדינטות ואת שם אזור הזמן, למשל Asia/Jerusalem.'; return; }
    delete state.candleOffsets.custom;
    dialog.close();
    setCity(result);
  });
});

$('share').addEventListener('click', async () => {
  const url = new URL(location.href);
  url.hash = encodeURIComponent(JSON.stringify(serialize()));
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
$('csv').addEventListener('click', () => {
  const columns = state.times.flatMap(id => state.methods.map(method => ({ id, method })));
  const includeCredit = editorial.size > 0;
  const csv = [['תאריך', 'תאריך עברי', 'יום', 'מועד', 'עיר', 'אזור זמן', 'אופן הדלקת נרות', 'מנהג הדלקה',
    ...state.observances.map(id => observanceMap.get(id).label),
    ...(includeCredit ? ['מקור נתוני הפרשות, המועדים והלימוד'] : []),
    ...columns.map(({ id, method }) => timeMap.get(id).name + ' · ' + methodMap.get(method).name),
    'הלכה יומית', 'קישור להלכה יומית', 'תאריך פרסום ההלכה']];
  for (const day of daysOf(selectedRange())) {
    const halacha = halachaYomit(day);
    csv.push([day.iso, day.hebrewLabel + ' ' + hebrewNumber(day.h.year), weekdays[day.dow], day.event,
      state.place.name, state.place.tz,
      state.times.includes('candles') && day.candlesAfterDark ? 'אחרי החשכה' : '',
      candleLabel(),
      ...state.observances.map(id => (editorial.get(day.iso) ?? []).filter(item => item.id === id).map(item => item.name).join(' · ')),
      ...(includeCredit ? [observanceCredit + ' https://www.hebcal.com/home/developer-apis · https://creativecommons.org/licenses/by/4.0/'] : []),
      ...columns.map(({ id, method }) => eventApplies(day, id) ? localClock(day.values[method][id], id) : ''),
      halacha.title, halacha.source, halacha.date]);
  }
  const blob = new Blob(['\ufeff' + csv.map(row => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ofek-' + state.year + '-' + state.place.id + '.csv';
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
  const study = state.observances.filter(id => observanceMap.get(id).kind === 'study' && editorial.size);
  const mainStudyCount = (isGrid || isCard) ? 1 : 2;
  const mainCalendar = [...calendar, ...study.slice(0, mainStudyCount)];
  const landscape = isGrid || isCard || state.times.length + Math.min(mainStudyCount, study.length) > 6 || state.methods.length > 1;
  const sheetStart = '<section class="print-sheet print-' + state.layout + '" data-theme="' + state.theme + '">';
  $('print-page').textContent = '@page { size: A4 ' + (landscape ? 'landscape' : 'portrait') + '; margin: 9mm; }';
  $('print-area').innerHTML = pages.map(page => {
    const days = daysOf(page);
    const footer = '<footer class="print-note">' + disclaimer +
      (editorial.size ? '<div>' + observanceCredit + ' <a href="https://www.hebcal.com/home/developer-apis">מידע</a> · ' +
        '<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></div>' : '') +
      (editorialLoading || editorialError ? '<div>נתוני הלימוד, הפרשות והמועדים טרם נטענו.</div>' : '') + '</footer>';
    let plans;
    if (isGrid || isCard) {
      const sixWeeks = days[0].dow + days.length > 35;
      const limits = { grid: study.length && sixWeeks ? 5 : 6, spread: 14, cards: 8, desk: 12 };
      const limit = Math.min(limits[state.layout], state.seconds && isGrid ? 4 : Infinity);
      plans = state.methods.flatMap(method => chunks(state.times, limit).map(ids => ({
        label: methodMap.get(method).name,
        content: isGrid ? grid(days, ids, method, mainCalendar) : cardCalendar(days, ids, state.layout, method, mainCalendar),
      })));
    } else {
      const columnsPerPage = (landscape ? (state.seconds ? 12 : 13) : 6) - Math.min(mainStudyCount, study.length);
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
function pdfCalendar(extra, referenceWarning) {
  const clean = text => text.replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g, '');
  const monthOf = day => state.system === 'hebrew' ? hebrewMonths[day.h.month] : gregorianMonths[new Date(day.date).getUTCMonth()];
  const getBoundary = date => ({ iso: isoDate(date), month: monthOf(getDay(date)) });
  const range = exportRange(2);
  const days = daysOf(range);
  const primaryMethod = state.methods[0];
  const moonNotes = moonBlessingNotes(range.start, range.end, instant => dateInZone(instant, state.place.tz), date => {
    const current = getDay(date);
    const tomorrow = getDay(offsetDay(date, 1));
    if (tomorrow.sacred || (current.h.month === 'Tishri' && current.h.day < 10) ||
        (current.h.month === 'Av' && current.h.day < 10 && current.kind !== 'longFast')) return null;
    const dusk = solarDay(current.iso, state.place).pm(8.5);
    const dawn = solarDay(tomorrow.iso, state.place).am(16.1);
    if (dusk === null || dawn === null) return null;
    const { havdalah, fastEnd } = current.values[primaryMethod];
    return { start: Math.max(dusk, havdalah ?? dusk, fastEnd ?? dusk), end: dawn };
  }, (instant, boundary) => {
    const precision = state.seconds ? 1000 : 60000;
    const round = boundary === 'start' ? Math.ceil : Math.floor;
    return formatTime(round(instant / precision) * precision, state.place.tz, state.seconds);
  });
  const otherCity = { jerusalem: 'tel-aviv', 'tel-aviv': 'jerusalem' }[state.place.id];
  const secondPlace = otherCity ? cityMap.get(otherCity) : undefined;
  const secondLocation = secondPlace && { ...secondPlace, candleOverride: state.candleOffsets[otherCity] };
  const shortCity = { jerusalem: 'י־ם', 'tel-aviv': 'ת״א' };
  const ids = [...new Set([...state.times, ...pdfDesigns.flatMap(design => design.times)])];
  const timeColumns = new Map(ids.map(id => [id, { id, label: pdfTimeLabels[id] ?? timeMap.get(id).name, event: onlyEvent.has(id) }]));
  return {
    place: clean(state.place.name), candleLabel: candleLabel(), disclaimer,
    placeShort: shortCity[state.place.id] ?? '', otherCity: shortCity[otherCity] ?? '',
    referenceWarning, referenceCredit: extra?.size ? 'נתוני הלוח והקריאה: Hebcal.com · CC BY 4.0' : '',
    singleWeekEnd: isoDate(exportRange(1).end),
    start: getBoundary(months[state.start].start), end: getBoundary(months[state.end].end),
    credit: editorial.size ? observanceCredit : '',
    warning: editorialError ? 'נתוני הלימוד, הפרשות והמועדים טרם נטענו.' : '',
    timeColumns, methods: state.methods.map(id => ({ id, label: methodMap.get(id).name })),
    studies: editorial.size ? state.observances.filter(id => observanceMap.get(id).kind === 'study') : [],
    days: days.map(day => {
      const civil = new Date(day.date);
      const comparison = secondLocation && (day.candles || day.candlesAfterDark || day.havdalah)
        ? calculateDay(calendarDay(day.date, secondLocation), secondLocation, state.methods) : null;
      const compared = comparison && Object.fromEntries(state.methods.map(method => [method,
        Object.fromEntries(['candles', 'havdalah'].map(id => [id,
          formatTime(comparison[method][id], secondLocation.tz, state.seconds)])),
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
      events: [...new Set(calendarNotes(day, state.observances).map(clean))],
      studies: dayContent(day, state.observances, 'study').map(({ id, name }) => ({ id, name: clean(name), label: observanceMap.get(id).label })),
      times: Object.fromEntries(state.methods.map(method => [method, Object.fromEntries(
        ids.map(id => [id, eventApplies(day, id) ? {
          value: localClock(day.values[method][id], id), afterDark: id === 'candles' && day.candlesAfterDark,
        } : null]),
      )])),
      };
    }),
  };
}

let lastPdfDesign = pdfDesigns[0];
async function openPdfExport() {
  let data;
  const filename = 'ofek-' + state.year + '-' + state.place.id;
  const plans = new Map();
  showDialog('ייצוא ל‑PDF', '<form id="pdf-form"><div class="pdf-workspace">' +
    '<fieldset class="pdf-designs"><legend>עיצוב הדפים</legend>' + pdfDesigns.map(design =>
      '<label class="pdf-design"><input type="radio" name="pdf-design" value="' + design.id + '"' +
      (lastPdfDesign === design ? ' checked' : '') + '><span class="pdf-swatch" data-design="' + design.id + '" aria-hidden="true"></span>' +
      '<span class="pdf-design-copy"><strong>' + design.name + '</strong><small>' + design.detail + '</small></span></label>').join('') +
    '<div class="pdf-times"><label for="pdf-times">זמנים להצגה</label>' +
    '<select id="pdf-times"><option value="preset">ברירת המחדל של העיצוב</option><option value="calendar">הזמנים שבחרתי בלוח</option></select>' +
    '<p id="pdf-time-summary"></p></div></fieldset><section class="pdf-preview" aria-labelledby="pdf-preview-title">' +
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
  const fieldset = form.querySelector('fieldset');
  dialog.classList.add('pdf-dialog');
  let design = lastPdfDesign;
  let index = 0;
  let pages;
  let calendar;
  let ready = false;
  let operation;

  function showPage() {
    drawPdfPage($('pdf-page-preview'), calendar, design, pages, index);
    $('pdf-format').textContent = design.format;
    $('pdf-page-count').textContent = 'עמוד ' + (index + 1) + ' מתוך ' + pages.length;
    previous.disabled = index === 0;
    next.disabled = index === pages.length - 1;
  }

  function selectDesign(selected) {
    design = lastPdfDesign = selected;
    const useCalendar = form.querySelector('#pdf-times').value === 'calendar';
    const ids = useCalendar ? state.times : design.times;
    const days = design.columns === 2 ? data.days : data.days.filter(day => day.iso <= data.singleWeekEnd);
    calendar = { ...data, days, usingPreset: !useCalendar, times: ids.map(id => data.timeColumns.get(id)) };
    form.querySelector('#pdf-time-summary').textContent = calendar.times.map(time => time.label).join(' · ');
    const key = design.id + ':' + useCalendar;
    if (!plans.has(key)) plans.set(key, planPdfCalendar(calendar, design));
    pages = plans.get(key);
    index = 0;
    status.textContent = '';
    status.classList.remove('form-error');
    showPage();
  }

  dialog.addEventListener('close', () => {
    operation?.abort();
    dialog.classList.remove('pdf-dialog');
  }, { once: true });
  form.addEventListener('change', () => {
    if (ready) selectDesign(pdfDesigns.find(item => item.id === form.elements['pdf-design'].value));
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
      const pdf = await exportPdfCalendar(calendar, design, pages, count => {
        status.textContent = 'מכין את ה‑PDF (' + count + ' מתוך ' + pages.length + ')…';
      }, signal);
      const url = URL.createObjectURL(pdf);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename + '-' + design.id + '.pdf';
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
    const { start, end } = exportRange(2);
    const [extra] = await Promise.all([
      loadPrintEditorial(isoDate(start), isoDate(end), state.place.israel).catch(() => null),
      loadPdfResources(),
    ]);
    if (!dialog.open || !form.isConnected) return;
    data = pdfCalendar(extra, extra ? '' : 'נתוני קריאה, מולד ודף יומי אינם זמינים.');
    selectDesign(design);
    ready = true;
    fieldset.disabled = download.disabled = false;
  } catch {
    status.classList.add('form-error');
    status.textContent = 'טעינת התצוגה נכשלה. אפשר לסגור את החלון ולפתוח אותו מחדש.';
  }
}

$('print').addEventListener('click', openPdfExport);
addEventListener('beforeprint', preparePrint);
addEventListener('afterprint', () => { $('print-area').replaceChildren(); });

$('notice-text').textContent = disclaimer;
update();
