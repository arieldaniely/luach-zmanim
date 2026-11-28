import { calendarDay, dayNumber, hebrewDate, hebrewNumber, offsetDay, weekdays, weekday, yearMonths } from './calendar.mjs';
import { locations, validateLocation } from './locations.mjs';
import { calculateDay, defaultTimes, disclaimer, methodMap, methods, onlyEvent, timeMap, times } from './methods.mjs';
import { dateInZone, formatTime } from './solar.mjs';

const $ = id => document.getElementById(id);
const enc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const icons = {
  book: '<path d="M12 7c-3-2.6-6-2.9-9-2v14c3-.9 6-.6 9 2 3-2.6 6-2.9 9-2V5c-3-.9-6-.6-9 2Zm0 0v14"/>',
  code: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-12-2 14"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  sliders: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="11" cy="18" r="2" fill="currentColor"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M10 9v11"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>', left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>',
  refresh: '<path d="M20 7v5h-5m4.5-2a8 8 0 1 0-1.6 7.5"/>',
  link: '<path d="m10 13 4-4m-6 6-2 2a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m4 1 2-2a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0" transform="translate(1 0)"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/>',
  printer: '<path d="M6 8V3h12v5M6 17H3V9h18v8h-3M6 14h12v7H6zM6 11h1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};
function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
}
for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);

const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0591-\u05c7'׳"״-]/g, '').trim();
const layoutNames = { month: 'טבלה חודשית', grid: 'לוח קיר', fortnight: 'טבלה דו־שבועית', week: 'טבלה שבועית' };
const themes = ['sage', 'ink', 'paper'];
const rangeFor = system => system === 'hebrew' ? [5661, 5860] : [1901, 2099];
const gDate = new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', day: '2-digit', month: '2-digit' });
const compactDate = day => new Date(day.date).getUTCDate();
const cityMap = new Map(locations.map(place => [place.id, place]));
const today = () => dateInZone(Date.now(), state.place.tz);
const selectedFrom = (value, map, fallback) => {
  const values = Array.isArray(value) ? [...new Set(value.filter(id => map.has(id)))] : [];
  return values.length ? values : [...fallback];
};
const bounded = (value, min, max, fallback) =>
  Number.isInteger(value) && value >= min && value <= max ? value : fallback;
const storageKey = 'ofek.settings.v1';
function getSaved() {
  try {
    return JSON.parse(location.hash.slice(1) ? decodeURIComponent(location.hash.slice(1)) : localStorage.getItem(storageKey)) ?? {};
  } catch {
    return {};
  }
}

function load() {
  const saved = getSaved();
  const place = cityMap.get(saved.city) ?? validateLocation(saved.custom) ?? locations[0];
  const here = dayNumber(dateInZone(Date.now(), place.tz));
  const system = saved.system === 'hebrew' ? 'hebrew' : 'gregorian';
  const currentYear = system === 'hebrew' ? hebrewDate(here).year : new Date(here).getUTCFullYear();
  const year = bounded(saved.year, ...rangeFor(system), currentYear);
  const months = yearMonths(system, year);
  const currentMonth = Math.max(0, months.findIndex(month => month.start <= here && month.end >= here));
  const start = bounded(saved.start, 0, months.length - 1, currentMonth);
  return {
    place, system, year, start, end: bounded(saved.end, start, months.length - 1, start),
    methods: selectedFrom(saved.methods, methodMap, ['itim']), times: selectedFrom(saved.times, timeMap, defaultTimes),
    layout: Object.hasOwn(layoutNames, saved.layout) ? saved.layout : 'month',
    theme: themes.includes(saved.theme) ? saved.theme : 'sage', seconds: saved.seconds === true,
  };
}
const state = load();
let months = yearMonths(state.system, state.year);
let pages = [];
let pageIndex = 0;
let calculated = new Map();

function serialize() {
  const { place, ...settings } = state;
  return { ...settings, city: place.id, ...(place.id === 'custom' && { custom: place }) };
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
function syncControls() {
  $('city-search').value = state.place.name;
  $('city-meta').textContent = state.place.israel ? 'לוח ארץ ישראל' : 'לוח חו״ל';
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
    const days = state.layout === 'fortnight' ? 14 : 7 - weekday(start);
    const end = Math.min(last, offsetDay(start, days - 1));
    result.push({ start, end, label: (state.layout === 'week' ? 'שבוע ' : 'שבועיים ') + '· ' + shortDate.format(start) + '–' + shortDate.format(end) });
    start = offsetDay(end, 1);
  }
  return result;
}

function getDay(date) {
  if (!calculated.has(date)) {
    const day = calendarDay(date, state.place);
    day.values = calculateDay(day, state.place, state.methods);
    calculated.set(date, day);
  }
  return calculated.get(date);
}
function daysOf(page) {
  const days = [];
  for (let date = page.start; date <= page.end; date = offsetDay(date, 1)) days.push(getDay(date));
  return days;
}
const localClock = value => formatTime(value, state.place.tz, state.seconds);
function dayClass(day) {
  return (day.sacred ? ' sacred' : '') + (day.iso === today() ? ' current-day' : '');
}
function eventApplies(day, id) {
  const conditions = {
    candles: day.candles || day.candlesAfterDark, havdalah: day.havdalah, fastStart: day.kind === 'fast',
    fastEnd: ['fast', 'longFast'].includes(day.kind) || day.yomKippur, fastEvening: day.fastTomorrow || day.kippurTomorrow,
    chametzEat: day.chametz, chametzBurn: day.chametz,
  };
  return !onlyEvent.has(id) || conditions[id];
}

function values(day, id) {
  if (!eventApplies(day, id)) return '<span class="dash" title="הזמן אינו חל ביום זה">·</span>';
  const shown = state.methods.map(method => localClock(day.values[method][id]));
  const extra = id === 'candles' && day.candlesAfterDark ? '<span class="after-dark"> אחרי החשכה</span>' : '';
  if (new Set(shown).size === 1) return '<bdi class="clock">' + shown[0] + '</bdi>' + extra;
  return '<div class="compare">' + shown.map((time, index) =>
    '<div title="' + enc(methodMap.get(state.methods[index]).name) + '"><bdi class="clock">' + time +
    '</bdi><span class="method-tag c' + index % 6 + '">' + (index + 1) + '</span></div>').join('') + extra + '</div>';
}

function table(days, ids, printColumns = null) {
  const columns = printColumns ?? ids.map(id => ({ id }));
  return '<div class="table-scroller"' + (printColumns ? '' : ' tabindex="0" role="region" aria-label="טבלת זמני היום"') +
    '><table class="day-table"><thead><tr><th scope="col" class="date-col">תאריך</th>' +
    columns.map(({ id, method }) => '<th scope="col">' + enc(timeMap.get(id).name) +
      (method && state.methods.length > 1 ? '<small>' + enc(methodMap.get(method).name) + '</small>' : '') +
      '</th>').join('') + '</tr></thead><tbody>' + days.map(day => {
    const label = shortDate.format(day.date) + ' · ' + (printColumns ? '' : 'יום ') + weekdays[day.dow];
    const title = '<bdi>' + day.hebrewLabel + '</bdi><small>' + label + '</small>';
    const event = day.event ? '<span class="event">' + enc(day.event) + '</span>' : '';
    return '<tr class="' + dayClass(day) + '"><th scope="row" class="date-col">' +
      (printColumns ? '<div>' + title + '</div>' : '<button type="button" class="day-open" data-date="' + day.iso + '">' + title + '</button>') +
      event + '</th>' + columns.map(({ id, method }) =>
        '<td>' + (method ? '<bdi class="clock">' + (eventApplies(day, id) ? localClock(day.values[method][id]) : '·') + '</bdi>' +
        (id === 'candles' && day.candlesAfterDark ? '<span class="after-dark"> אחרי החשכה</span>' : '') : values(day, id)) +
        '</td>').join('') + '</tr>';
  }).join('') + '</tbody></table></div>';
}

function grid(days, ids, printMethod) {
  const padding = days[0].dow;
  const headers = weekdays.map(name => '<span class="grid-head">' + name + '</span>').join('');
  return '<div class="grid-scroller"><div class="day-grid">' + headers + '<div class="empty"></div>'.repeat(padding) +
    days.map(day => {
      const title = '<span><bdi>' + compactDate(day) + '</bdi><small>' + day.hebrewLabel + '</small></span>';
      const dates = printMethod ? '<div class="day-open">' + title + '</div>' :
        '<button type="button" class="day-open" data-date="' + day.iso + '">' + title + '</button>';
      return '<article class="grid-day ' + dayClass(day) + '">' + dates +
        (day.event ? '<span class="event">' + enc(day.event) + '</span>' : '') +
        '<dl>' + ids.filter(id => eventApplies(day, id)).map(id =>
          '<div><dt>' + enc(timeMap.get(id).name) + '</dt><dd>' + (printMethod ?
            '<bdi class="clock">' + localClock(day.values[printMethod][id]) + '</bdi>' +
            (id === 'candles' && day.candlesAfterDark ? '<span class="after-dark"> אחרי החשכה</span>' : '') :
            values(day, id)) + '</dd></div>').join('') + '</dl></article>';
    }).join('') + '<div class="empty"></div>'.repeat((7 - (padding + days.length) % 7) % 7) + '</div></div>';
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
  $('calendar-body').innerHTML = state.layout === 'grid' ? grid(days, state.times) : table(days, state.times);
}

function update(resetPage = true) {
  syncControls();
  calculated = new Map();
  pages = groupPages();
  if (resetPage) pageIndex = 0;
  pageIndex = Math.min(pageIndex, pages.length - 1);
  $('calendar-meta').textContent = state.place.name + ' · ' + layoutNames[state.layout] + ' · ' +
    ((state.end === state.start) ? 'חודש אחד' : (state.end - state.start + 1) + ' חודשים');
  $('active-methods').innerHTML = state.methods.map((id, index) => {
    const method = methodMap.get(id);
    return '<button class="method-chip" type="button" data-source="' + id + '">' +
      '<span class="method-tag c' + index % 6 + '">' + (index + 1) + '</span><span>' + enc(method.name) + '</span></button>';
  }).join('');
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
function cityOptions(query) {
  const search = normalize(query);
  found = locations.filter(place => normalize(place.name + ' ' + place.aliases).includes(search));
  cityIndex = -1;
  $('cities').innerHTML = found.length ? found.map((place, index) =>
    '<li id="city-' + index + '" role="option" aria-selected="false" data-city="' + place.id + '">' +
    enc(place.name) + '<small>' + (place.israel ? 'ישראל' : enc(place.tz.replaceAll('_', ' '))) + '</small></li>').join('') :
    '<li class="empty-option">לא נמצאה עיר. אפשר להגדיר מיקום מותאם.</li>';
  $('cities').hidden = false;
  city.setAttribute('aria-expanded', 'true');
  city.removeAttribute('aria-activedescendant');
}
function closeCities() {
  $('cities').hidden = true;
  city.setAttribute('aria-expanded', 'false');
  city.removeAttribute('aria-activedescendant');
  city.value = state.place.name;
}
function setCity(place) {
  state.place = place;
  closeCities();
  update(false);
}
city.addEventListener('focus', () => { city.select(); cityOptions(''); });
city.addEventListener('input', () => cityOptions(city.value));
city.addEventListener('blur', closeCities);
city.addEventListener('keydown', event => {
  if (event.key === 'Escape') { closeCities(); return; }
  if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault();
    if ($('cities').hidden) cityOptions('');
    if (!found.length) return;
    cityIndex = event.key === 'ArrowDown' ? (cityIndex + 1) % found.length : (cityIndex <= 0 ? found.length - 1 : cityIndex - 1);
    for (const option of $('cities').querySelectorAll('[role=option]')) option.setAttribute('aria-selected', 'false');
    const selected = $('city-' + cityIndex);
    selected.setAttribute('aria-selected', 'true');
    selected.scrollIntoView({ block: 'nearest' });
    city.setAttribute('aria-activedescendant', selected.id);
  }
  if (event.key === 'Enter') {
    event.preventDefault();
    const selected = found[cityIndex] ?? found.find(place => normalize(place.name) === normalize(city.value)) ?? (found.length === 1 ? found[0] : null);
    if (selected) setCity(selected);
  }
});
$('cities').addEventListener('pointerdown', event => event.preventDefault());
$('cities').addEventListener('click', event => {
  const item = event.target.closest('[data-city]');
  if (item) setCity(cityMap.get(item.dataset.city));
});

const dialog = $('dialog');
function showDialog(title, content) {
  $('dialog-title').textContent = title;
  $('dialog-content').innerHTML = content;
  if (!dialog.open) dialog.showModal();
  $('dialog-content').scrollTop = 0;
  $('dialog-close').focus();
}
$('dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });

function chooser(kind) {
  const isMethod = kind === 'methods';
  const items = isMethod ? methods : times;
  const groups = isMethod ? [['שיטות ולוחות', items.slice(0, 8)], ['שיטות נוספות', items.slice(8)]] :
    [...new Set(items.map(item => item.group))].map(group => [group, items.filter(item => item.group === group)]);
  showDialog(isMethod ? 'שיטות חישוב' : 'זמנים להצגה',
    '<form class="choice-form" id="choice-form"><div class="dialog-scroll"><div class="choice-tools">' +
    (isMethod ? '<button type="button" class="text-button" id="preset">השוואת הלוחות המרכזיים</button>' :
      '<button type="button" class="text-button" id="preset">בחירה בסיסית</button><button type="button" class="text-button" id="select-all">בחירת כל הזמנים</button>') +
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
  $('preset').addEventListener('click', () => selectPreset(isMethod ? ['itim', 'ohr', 'eliyahu', 'sky-ash'] : defaultTimes));
  $('select-all')?.addEventListener('click', () => selectPreset(times.map(time => time.id)));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const selected = new FormData(form).getAll('item');
    if (!selected.length) { $('choice-error').textContent = 'יש לבחור לפחות אפשרות אחת.'; return; }
    state[kind] = selected;
    dialog.close();
    update(false);
  });
}
$('choose-methods').addEventListener('click', () => chooser('methods'));
$('choose-times').addEventListener('click', () => chooser('times'));

function openSources(id) {
  const selected = id ? [methodMap.get(id)] : methods;
  showDialog(id ? selected[0].name : 'מקורות ושיטות',
    '<div class="dialog-scroll sources"><p>' + disclaimer + '</p>' +
    '<p>כל הזמנים בשעון המקומי של העיר. ברירת המחדל היא עיגול לדקה הקרובה. גובה הערים משוער, וזמני האופק אינם כוללים הרים, מבנים או מצב אטמוספרי בזמן אמת. קו מפריד מציין זמן חסר, ונקודה מציינת שהזמן אינו חל בתאריך זה.</p>' +
    selected.map(method => '<article><h3>' + enc(method.name) + '</h3><p>' + enc(method.detail) + '</p>' +
      method.refs.map(([url, label]) => '<a href="' + enc(url) + '" target="_blank" rel="noopener">' + enc(label) + '</a>').join('') +
      '</article>').join('') +
    '<article><h3>אסטרונומיה</h3><a href="https://gml.noaa.gov/grad/solcalc/calcdetails.html" target="_blank" rel="noopener">תיעוד NOAA</a></article></div>');
}
$('sources-top').addEventListener('click', () => openSources());
$('sources-footer').addEventListener('click', () => openSources());
$('active-methods').addEventListener('click', event => {
  const button = event.target.closest('[data-source]');
  if (button) openSources(button.dataset.source);
});

$('calendar-body').addEventListener('click', event => {
  const button = event.target.closest('[data-date]');
  if (!button) return;
  const day = getDay(dayNumber(button.dataset.date));
  const eventLabel = [day.event, day.omer ? 'יום ' + day.omer + ' לעומר' : ''].filter(Boolean).join(' · ');
  showDialog(day.hebrewLabel + ' · ' + gDate.format(day.date),
    '<div class="dialog-scroll daily-details"><p>' + enc(state.place.name) + (eventLabel ? ' · ' + enc(eventLabel) : '') +
      '</p>' + table([day], state.times) + '</div>');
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

const csvCell = input => '"' + String(input ?? '').replaceAll('"', '""') + '"';
$('csv').addEventListener('click', () => {
  const columns = state.times.flatMap(id => state.methods.map(method => ({ id, method })));
  const csv = [['תאריך', 'תאריך עברי', 'יום', 'מועד', 'עיר', 'אזור זמן', 'אופן הדלקת נרות',
    ...columns.map(({ id, method }) => timeMap.get(id).name + ' · ' + methodMap.get(method).name)]];
  for (const day of pages.flatMap(daysOf)) {
    csv.push([day.iso, day.hebrewLabel + ' ' + hebrewNumber(day.h.year), weekdays[day.dow], day.event,
      /^[=+\-@\t\r]/.test(state.place.name) ? "'" + state.place.name : state.place.name, state.place.tz,
      state.times.includes('candles') && day.candlesAfterDark ? 'אחרי החשכה' : '',
      ...columns.map(({ id, method }) => eventApplies(day, id) ? localClock(day.values[method][id]) : '')]);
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
    '</p></div><div><strong>' + enc(state.place.name) + '</strong><p>' + enc(methodsLabel) +
    (total > 1 ? ' · חלק ' + (index + 1) + '/' + total : '') + '</p></div></header>';
}
function preparePrint() {
  const isGrid = state.layout === 'grid';
  const landscape = isGrid || state.times.length > 6 || state.methods.length > 1;
  const sheetStart = '<section class="print-sheet print-' + state.layout + '" data-theme="' + state.theme + '">';
  $('print-page').textContent = '@page { size: A4 ' + (landscape ? 'landscape' : 'portrait') + '; margin: 9mm; }';
  $('print-area').innerHTML = pages.map(page => {
    const days = daysOf(page);
    const footer = '<footer class="print-note">' + disclaimer + '</footer>';
    if (isGrid) {
      const groups = state.methods.flatMap(method => chunks(state.times, state.seconds ? 4 : 6).map(ids => ({ method, ids })));
      return groups.map(({ method, ids }, index) => sheetStart +
        printHeader(page, methodMap.get(method).name, index, groups.length) + grid(days, ids, method) + footer + '</section>').join('');
    }
    const columnsPerPage = landscape ? (state.seconds ? 12 : 13) : 6;
    const groups = chunks(state.times.flatMap(id => state.methods.map(method => ({ id, method }))), columnsPerPage);
    return groups.map((columns, index) => sheetStart +
      printHeader(page, [...new Set(columns.map(({ method }) => methodMap.get(method).name))].join(' · '), index, groups.length) +
      table(days, state.times, columns) + footer + '</section>').join('');
  }).join('');
}
$('print').addEventListener('click', () => window.print());
addEventListener('beforeprint', preparePrint);
addEventListener('afterprint', () => { $('print-area').replaceChildren(); });

$('notice-text').textContent = disclaimer;
update();
