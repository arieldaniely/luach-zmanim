import { blendHistoricalTracks, createFlightPath, calculateFlightZmanim, localFlightInstants } from './flight-zmanim.mjs';
import { findPublicFlightRoute, findRecentFlights } from './flight-history.mjs';
import { applyFlightSchedule, recentFlightSchedules } from './flight-schedule.mjs';
import { installDatePicker } from './date-picker.mjs';
import { dateInZone, formatTime, MINUTE } from './solar.mjs';

const byId = id => document.getElementById(id);
const form = byId('flight-form');
const submit = byId('flight-submit');
const status = byId('flight-status');
const results = byId('flight-results');
const localDate = new Intl.DateTimeFormat('he-IL', { dateStyle: 'medium', timeZone: 'UTC' });
const cities = { JFK: 'ניו יורק', EWR: 'ניוארק', LGA: 'ניו יורק', TLV: 'תל אביב' };
const airportCity = airport => cities[airport.code] ?? (airport.city || airport.name);
const flightNumber = () => byId('flight-number').value.trim().toUpperCase().replace(/\s+/g, '');
const validNumber = number => /^(?:[A-Z0-9]{2}|[A-Z]{3})\d{1,4}[A-Z]?$/.test(number);
const labels = {
  departure: 'יציאה מהשער', dawn: 'עלות השחר', tallit: 'משיכיר · טלית ותפילין', rise: 'הנץ החמה',
  mgaShema: 'סוף זמן קריאת שמע · מג״א', graShema: 'סוף זמן קריאת שמע · גר״א',
  mgaTefila: 'סוף זמן תפילה · מג״א', graTefila: 'סוף זמן תפילה · גר״א', noon: 'חצות היום',
  mincha: 'מנחה גדולה', minchaSmall: 'מנחה קטנה', plag: 'פלג המנחה',
  set: 'שקיעה', night: 'צאת הכוכבים', arrival: 'הגעה לשער',
};
const aliases = {
  TLV: 'נתבג בן גוריון תל אביב לוד ישראל', ETM: 'רמון אילת ישראל', HFA: 'חיפה ישראל',
  JFK: 'ניו יורק קנדי New York', EWR: 'ניו יורק ניוארק New York', LGA: 'ניו יורק לה גוארדיה New York',
  LHR: 'לונדון הית׳רו', LGW: 'לונדון גטוויק', STN: 'לונדון סטנסטד', LTN: 'לונדון לוטון',
  CDG: 'פריז שארל דה גול Paris', ORY: 'פריז אורלי Paris', LAX: 'לוס אנג׳לס',
  AMS: 'אמסטרדם סכיפהול', FCO: 'רומא פיומיצ׳ינו', FRA: 'פרנקפורט', BER: 'ברלין',
  DXB: 'דובאי', AUH: 'אבו דאבי', BKK: 'בנגקוק', ATH: 'אתונה', IST: 'איסטנבול',
  VIE: 'וינה', ZRH: 'ציריך', MAD: 'מדריד', BCN: 'ברצלונה', YYZ: 'טורונטו',
};
const normalize = value => value.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f\u0591-\u05c7"'׳״’]/g, '').replace(/[-–—]/g, ' ').trim();

function bindAirport(id, airports) {
  const input = byId(id);
  const list = byId(id + '-list');
  const hint = byId(id + '-help');
  let chosen = null;
  let matches = [];
  let active = -1;

  function close() {
    list.hidden = true;
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function choose(airport) {
    chosen = airport;
    input.value = chosen.code + ' · ' + chosen.name;
    hint.textContent = [chosen.city, chosen.country, chosen.tz].filter(Boolean).join(' · ');
    close();
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function suggest() {
    const query = normalize(input.value);
    if (chosen || query.length < 2) return close();
    const words = query.split(/\s+/);
    const exact = query.toUpperCase();
    matches = airports.filter(airport => words.every(word => airport.search.includes(word)))
      .sort((a, b) => (b.codes.includes(exact) ? 1 : 0) - (a.codes.includes(exact) ? 1 : 0))
      .slice(0, 8);
    hint.textContent = matches.length ? 'יש לבחור שדה תעופה מהרשימה.' : 'לא נמצא שדה תעופה. נסו קוד או שם אחר.';
    if (!matches.length) return close();
    active = -1;
    input.removeAttribute('aria-activedescendant');
    list.replaceChildren(...matches.map((airport, index) => {
      const item = document.createElement('li');
      item.id = id + '-option-' + index;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', 'false');
      const title = document.createElement('bdi');
      title.textContent = airport.code + ' · ' + airport.name;
      const place = document.createElement('small');
      place.textContent = [airport.city, airport.country].filter(Boolean).join(' · ');
      item.append(title, place);
      item.addEventListener('mousedown', event => event.preventDefault());
      item.addEventListener('click', () => choose(airport));
      return item;
    }));
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  input.addEventListener('input', () => {
    chosen = null;
    hint.textContent = 'יש לבחור שדה תעופה.';
    suggest();
  });
  input.addEventListener('focus', suggest);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !list.hidden) { event.preventDefault(); close(); return; }
    const arrow = event.key === 'ArrowDown' || event.key === 'ArrowUp';
    if (arrow && list.hidden) suggest();
    if (list.hidden) return;
    if (arrow) {
      event.preventDefault();
      if (active >= 0) list.children[active].setAttribute('aria-selected', 'false');
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      active = active < 0 && direction < 0 ? matches.length - 1
        : (active + direction + matches.length) % matches.length;
      const item = list.children[active];
      item.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', item.id);
      item.scrollIntoView({ block: 'nearest' });
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      choose(matches[Math.max(0, active)]);
    }
  });
  return {
    get(required = true) {
      if (required && !chosen) {
        input.focus();
        throw new Error('יש לבחור את שדה התעופה מרשימת ההצעות.');
      }
      return chosen;
    },
    set: choose,
  };
}

function readTicketTime(id, zone) {
  const button = byId(id + '-date');
  const date = button.dataset.date;
  if (!date) {
    button.focus();
    throw new Error(id === 'origin' ? 'יש לבחור תאריך יציאה.' : 'יש לבחור תאריך הגעה.');
  }
  const time = byId(id + '-time').value;
  const field = byId(id + '-offset-field');
  const select = byId(id + '-offset');
  const instants = localFlightInstants(date, time, zone);
  if (!instants.length) {
    byId(id + '-time').focus();
    throw new Error('השעה המקומית שהוזנה אינה קיימת בתאריך זה. בדקו את התאריך ואת השעה בכרטיס.');
  }
  if (instants.length === 1) return instants[0];
  if (field.hidden) {
    const clock = new Intl.DateTimeFormat('en', { timeZone: zone, hour: '2-digit', timeZoneName: 'longOffset' });
    select.replaceChildren(new Option('בחרו הפרש מ־UTC', ''), ...instants.map(instant => {
      const offset = clock.formatToParts(instant).find(part => part.type === 'timeZoneName').value.replace('GMT', 'UTC');
      return new Option(offset, String(instant));
    }));
    field.hidden = false;
  }
  if (select.value) return Number(select.value);
  select.focus();
  throw new Error('במעבר לשעון חורף יש לבחור את הפרש השעה מ־UTC כפי שמופיע בפרטי הטיסה.');
}

async function lookupLocalRoute(number, origin, destination, departure, search) {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return null;
  try {
    const response = await fetch('./api/flight/route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ number, origin, destination, departure, search }),
      signal: AbortSignal.timeout(search === 'planned' ? 10_000 : 30_000),
    });
    if (!response.ok) return null;
    return (await response.json()).route ?? null;
  } catch {
    return null;
  }
}

async function lookupRoute(number, from, to, departure) {
  const { icao: origin } = from;
  const { icao: destination } = to;
  if (!number || !origin || !destination) return null;
  const route = await lookupLocalRoute(number, origin, destination, departure, 'planned')
    ?? await findPublicFlightRoute(number, from, to, departure);
  if (route) return route;
  const historical = await lookupLocalRoute(number, origin, destination, departure, 'historical');
  return historical?.tracks ? blendHistoricalTracks(from, to, historical.tracks, 'OpenSky') : null;
}

function tableClock(timestamp, zone) {
  const rounded = Math.round(timestamp / MINUTE) * MINUTE;
  const date = dateInZone(rounded, zone).split('-').reverse().join('/');
  return date + ' ' + formatTime(rounded, zone);
}

function renderResults({ number, from, to, departure, arrival, events, route, options }) {
  byId('flight-summary').textContent = (number ? 'טיסה ' + number + ' · ' : '') + 'מ־' + from.code + ' ל־' + to.code;
  byId('flight-result-origin').textContent = from.code;
  byId('flight-result-destination').textContent = to.code;
  byId('flight-result-origin-city').textContent = airportCity(from);
  byId('flight-result-destination-city').textContent = airportCity(to);
  const duration = Math.round((arrival - departure) / MINUTE);
  byId('flight-result-duration').textContent = Math.floor(duration / 60) + ' ש׳ ' + duration % 60 + ' דק׳';
  byId('flight-origin-clock').textContent = 'שעון היציאה (' + from.code + ')';
  byId('flight-destination-clock').textContent = 'שעון ההגעה (' + to.code + ')';
  byId('flight-source').textContent = route?.source === 'planned' ? 'מסלול מתוכנן · FlightAware'
    : route?.source === 'historical' ? 'קירוב לפי ' + route.samples + ' טיסות עבר · ' + route.provider
      : (number ? 'אין מספיק מסלולי עבר מתאימים. ' : '') + 'מעגל גדול · גובה שיוט משוער של 36,000 רגל';
  const altitude = options.altitude === 'air' ? 'גובה המטוס' : 'גובה הקרקע';
  byId('flight-settings').textContent = 'חישוב לפי ' + altitude + ' · עלות השחר ומג״א ' + options.dawn + '°'
    + (options.groundMorning ? ' · עלות השחר ומשיכיר לפי הקרקע' : '');
  byId('flight-no-events').hidden = Boolean(events.length);
  const rows = [{ id: 'departure', time: departure }, ...events, { id: 'arrival', time: arrival }];
  byId('flight-rows').replaceChildren(...rows.map(({ id, time }) => {
    const row = document.createElement('tr');
    const title = document.createElement('th');
    title.scope = 'row';
    title.textContent = labels[id];
    row.append(title);
    const minutes = Math.round((time - departure) / MINUTE);
    const elapsed = Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0');
    for (const value of [tableClock(time, from.tz), tableClock(time, to.tz), elapsed]) {
      const cell = document.createElement('td');
      const text = document.createElement('bdi');
      text.dir = 'ltr';
      text.textContent = value;
      cell.append(text);
      row.append(cell);
    }
    return row;
  }));
  results.hidden = false;
  byId('flight-results-title').focus();
  return rows;
}

function setFlightDate(id, date) {
  const button = byId(id);
  button.dataset.date = date;
  button.textContent = localDate.format(Date.parse(date + 'T00:00Z'));
  button.dispatchEvent(new Event('change', { bubbles: true }));
}

function installSchedule(airports, origin, destination) {
  const find = byId('flight-find-schedule');
  const input = byId('flight-number');
  const panel = byId('flight-schedule');
  const selector = byId('flight-schedule-route');
  const summary = byId('flight-schedule-summary');
  const scheduleStatus = byId('flight-schedule-status');
  let schedules = [];
  let revision = 0;
  let fillOnDate = false;
  const selected = () => schedules[Number(selector.value)];
  function describe() {
    const item = selected();
    const number = document.createElement('strong');
    number.textContent = input.value.trim().toUpperCase();
    const start = document.createElement('strong');
    start.textContent = item.startTime;
    const end = document.createElement('strong');
    end.textContent = item.endTime;
    const carrier = item.airline ? ' (' + item.airline + ')' : '';
    summary.replaceChildren(number, carrier + ' · ' + airportCity(item.from) + ' ל' + airportCity(item.to)
      + ' · יציאה מהשער בערך ב־', start, ' והגעה לשער בערך ב־', end,
    ' (' + item.count + (item.count === 1 ? ' טיסה' : ' טיסות') + ' לפי נתוני ADS-B).');
  }
  function fill() {
    const date = byId('origin-date').dataset.date;
    if (!date) {
      fillOnDate = true;
      scheduleStatus.textContent = 'בחרו תאריך יציאה כדי למלא את פרטי הטיסה.';
      byId('origin-date').focus();
      byId('origin-date').click();
      return;
    }
    const item = selected();
    const estimated = applyFlightSchedule(item, date);
    if (!estimated) {
      scheduleStatus.textContent = 'שעת היציאה המשוערת אינה קיימת בתאריך שנבחר בגלל שינוי שעון. הזינו את השעות מהכרטיס.';
      return;
    }
    origin.set(item.from);
    destination.set(item.to);
    setFlightDate('destination-date', estimated.endDate);
    byId('origin-time').value = item.startTime;
    byId('destination-time').value = estimated.endTime;
    for (const id of ['origin-time', 'destination-time']) byId(id).dispatchEvent(new Event('change', { bubbles: true }));
    scheduleStatus.textContent = 'השדות מולאו בשעות משוערות. אפשר לעדכן אותם לפי הכרטיס.';
  }
  input.addEventListener('input', () => {
    revision += 1;
    fillOnDate = false;
    panel.hidden = true;
    find.disabled = false;
    scheduleStatus.textContent = '';
  });
  selector.addEventListener('change', describe);
  byId('flight-fill-schedule').addEventListener('click', fill);
  find.addEventListener('click', async () => {
    const number = flightNumber();
    if (!validNumber(number)) {
      scheduleStatus.textContent = 'יש להזין מספר טיסה, למשל LY 8.';
      input.focus();
      return;
    }
    const search = ++revision;
    fillOnDate = false;
    panel.hidden = true;
    find.disabled = true;
    scheduleStatus.textContent = 'מחפשים טיסות קודמות…';
    try {
      const samples = await findRecentFlights(number);
      if (search !== revision) return;
      schedules = recentFlightSchedules(samples, airports);
      if (!schedules.length) {
        scheduleStatus.textContent = 'לא נמצאו טיסות קודמות עם זמני מעקב ושדות תעופה מזוהים.';
        return;
      }
      selector.replaceChildren(...schedules.map((item, index) =>
        new Option(item.from.code + ' / ' + item.to.code, String(index))));
      const matching = schedules.findIndex(item => item.from === origin.get(false) && item.to === destination.get(false));
      if (matching >= 0) selector.value = String(matching);
      byId('flight-schedule-route-field').hidden = schedules.length < 2;
      scheduleStatus.textContent = '';
      panel.hidden = false;
      describe();
    } catch {
      if (search === revision) scheduleStatus.textContent = 'החיפוש לא זמין כרגע. אפשר להזין את הפרטים מהכרטיס.';
    } finally {
      if (search === revision) find.disabled = false;
    }
  });
  find.disabled = false;
  return () => {
    const item = selected();
    const emptyTimes = !byId('origin-time').value && !byId('destination-time').value;
    const matches = item && (!origin.get(false) || origin.get(false) === item.from)
      && (!destination.get(false) || destination.get(false) === item.to);
    if (!panel.hidden && (fillOnDate || (emptyTimes && matches))) fill();
    fillOnDate = false;
  };
}

async function init() {
  const response = await fetch('./assets/flight-airports.json');
  if (!response.ok) throw new Error('Airport data unavailable');
  const airports = (await response.json()).map(([ident, iata, icao, name, city, country, lat, lon, elevation, tz]) => ({
    code: iata || icao || ident,
    codes: [iata, icao, ident],
    icao: /^[A-Z]{4}$/.test(icao) ? icao : '',
    name, city, country, lat, lon, elevation, tz,
    search: normalize([ident, iata, icao, name, city, country, aliases[iata] || ''].join(' ')),
  }));
  const origin = bindAirport('origin', airports);
  const destination = bindAirport('destination', airports);
  const onDepartureDate = installSchedule(airports, origin, destination);
  const airportForDate = mode => (mode === 'destination-date' ? destination : origin).get(false);
  const today = mode => Date.parse(dateInZone(Date.now(), airportForDate(mode)?.tz ?? 'Asia/Jerusalem') + 'T00:00Z');
  installDatePicker({
    today,
    place: mode => ({ israel: (airportForDate(mode)?.country ?? 'IL') === 'IL', walled: false }),
    periodTriggers: ['origin-date', 'destination-date'],
    periodLabels: { 'origin-date': 'בחירת תאריך יציאה', 'destination-date': 'בחירת תאריך הגעה' },
    periods: {
      current(mode) {
        const date = byId(mode).dataset.date || (mode === 'destination-date' ? byId('origin-date').dataset.date : '');
        return { system: 'gregorian', date: date ? Date.parse(date + 'T00:00Z') : today(mode),
          min: Date.UTC(1900, 0, 1), max: Date.UTC(2100, 11, 31) };
      },
      select(mode, date) {
        setFlightDate(mode, new Date(date).toISOString().slice(0, 10));
        if (mode === 'origin-date') onDepartureDate();
      },
    },
  });
  const resetAmbiguity = id => { byId(id + '-offset-field').hidden = true; };
  for (const id of ['origin', 'destination']) {
    for (const suffix of ['', '-date', '-time']) {
      byId(id + suffix).addEventListener('input', () => resetAmbiguity(id));
      byId(id + suffix).addEventListener('change', () => resetAmbiguity(id));
    }
  }
  let revision = 0;
  let globeModel;
  let globeLoader;
  const clearResults = () => {
    revision += 1;
    results.hidden = true;
    globeModel = null;
    status.textContent = '';
    submit.disabled = false;
  };
  form.addEventListener('input', clearResults);
  form.addEventListener('change', clearResults);
  byId('flight-print').addEventListener('click', () => window.print());
  const globeButton = byId('flight-show-globe');
  globeButton.addEventListener('click', async () => {
    const model = globeModel;
    globeButton.disabled = true;
    byId('flight-globe-status').textContent = '';
    try {
      globeLoader ??= import('./flight-globe.mjs').then(module => module.installFlightGlobe());
      const open = await globeLoader;
      if (model && model === globeModel) open(model);
    } catch {
      globeLoader = null;
      byId('flight-globe-status').textContent = 'הגלובוס לא נטען. אפשר לנסות שוב.';
    } finally {
      globeButton.disabled = false;
    }
  });
  submit.disabled = false;
  status.textContent = '';
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const attempt = ++revision;
    results.hidden = true;
    submit.disabled = true;
    status.textContent = '';
    try {
      const from = origin.get();
      const to = destination.get();
      if (from === to) throw new Error('יש לבחור שדה תעופה שונה להגעה.');
      const departure = readTicketTime('origin', from.tz);
      const arrival = readTicketTime('destination', to.tz);
      const number = flightNumber();
      if (number && !validNumber(number)) {
        throw new Error('יש להזין מספר טיסה תקין, למשל LY 8.');
      }
      const estimatedPath = createFlightPath(from, to, departure, arrival);
      const options = { dawn: Number(byId('flight-dawn').value), altitude: byId('flight-altitude').value,
        groundMorning: byId('flight-ground-morning').checked };
      if (number) status.textContent = 'בודקים אם קיים מסלול לטיסה…';
      const route = await lookupRoute(number, from, to, departure);
      if (revision !== attempt) return;
      const path = route ? createFlightPath(from, to, departure, arrival, route) : estimatedPath;
      const events = calculateFlightZmanim(path, departure, arrival, options);
      status.textContent = '';
      const rows = renderResults({ number, from, to, departure, arrival, events, route, options });
      byId('flight-globe-status').textContent = '';
      globeModel = { path, departure, arrival, title: byId('flight-summary').textContent, from: from.code, to: to.code,
        events: rows.map(row => ({ ...row, label: labels[row.id] })),
        clock: time => [[from.code, tableClock(time, from.tz)], [to.code, tableClock(time, to.tz)]] };
    } catch (error) {
      if (revision === attempt) status.textContent = error.message;
    } finally {
      if (revision === attempt) submit.disabled = false;
    }
  });
}

init().catch(() => { status.textContent = 'מאגר שדות התעופה לא נטען. נסו לטעון את הדף מחדש.'; });
