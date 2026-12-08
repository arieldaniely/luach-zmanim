import { blendHistoricalTracks, calculateFlightZmanim, createFlightPath, flightDefaults, flightMethods,
  localFlightInstants, withHistoricalVariation } from './flight-zmanim.mjs';
import { flightProfileOptions, flightProfiles } from './flight-profiles.mjs';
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
  set: 'שקיעה', night: 'צאת הכוכבים', earlyNight: 'גבול יום מוקדם', midnight: 'חצות הלילה', arrival: 'הגעה לשער',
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

function tableClockParts(timestamp, zone) {
  const rounded = Math.round(timestamp / MINUTE) * MINUTE;
  const date = dateInZone(rounded, zone).split('-').reverse().join('/');
  return { date, time: formatTime(rounded, zone) };
}

function tableClock(timestamp, zone) {
  const { date, time } = tableClockParts(timestamp, zone);
  return date + ' ' + time;
}

function elapsedClock(time, departure) {
  const minutes = Math.round((time - departure) / MINUTE);
  return Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0');
}

function flightEventLabel({ id, method }) {
  return labels[id] + (method ? ' · ' + method : '');
}

for (const [category, methods] of Object.entries(flightMethods)) {
  const selector = byId('flight-' + category);
  const rules = Object.entries(methods).sort(([, a], [, b]) => (a.degrees ?? Infinity) - (b.degrees ?? Infinity));
  selector.replaceChildren(...rules.map(([key, rule]) => new Option(rule.label, key)),
    new Option('השוואת כל השיטות', 'all'));
  if (category === 'dawn' || category === 'night') {
    selector.add(new Option(category === 'dawn' ? '16.1° ו־72 דקות' : '8.5° ו־72 דקות', 'flight'));
  }
}

const advancedSettings = byId('flight-advanced');
const methodDialog = byId('flight-method-dialog');
const methodForm = byId('flight-method-form');
let activeProfile = 'ofek';
let selectedProfiles = [activeProfile];
let customSettings;
let switchingProfile = false;

function profileLink(profile) {
  const link = document.createElement('a');
  [link.href, link.textContent] = profile.source;
  return link;
}

for (const [id, profile] of Object.entries(flightProfiles)) {
  const card = document.createElement('div');
  card.className = 'profile-choice';
  const choice = document.createElement('label');
  choice.className = 'choice';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.name = 'profile';
  checkbox.value = id;
  const copy = document.createElement('span');
  const title = document.createElement('strong');
  title.textContent = profile.label;
  copy.append(title);
  choice.append(checkbox, copy);
  card.append(choice);
  const actions = document.createElement('div');
  actions.className = 'profile-choice-actions';
  const info = document.createElement('button');
  info.type = 'button';
  info.className = 'text-button';
  info.textContent = 'הגדרות ומקורות';
  info.setAttribute('aria-expanded', 'false');
  const details = document.createElement('div');
  details.className = 'flight-choice-details';
  details.hidden = true;
  const description = document.createElement('p');
  description.textContent = profile.description;
  details.append(description);
  if (profile.source) details.append(profileLink(profile));
  info.addEventListener('click', () => {
    details.hidden = !details.hidden;
    info.setAttribute('aria-expanded', String(!details.hidden));
  });
  actions.append(info);
  card.append(actions, details);
  byId(profile.localMga || id === 'rabbeinu-tam' ? 'flight-mga-choices'
    : profile.events || profile.relativeTimes ? 'flight-documented-choices' : 'flight-comparison-choices').append(card);
}

function applyProfile(reset = true) {
  const profile = flightProfiles[activeProfile];
  const settings = profile.settings ? flightProfileOptions(profile) : customSettings;
  if (reset && settings) {
    for (const key of Object.keys(flightDefaults)) byId('flight-' + key).value = settings[key];
    byId('flight-ground-morning').checked = settings.groundMorning;
  }
  byId('flight-comparison-settings').hidden = Boolean(profile.events || profile.relativeTimes);
  byId('flight-active-profile').textContent = profile.label;
  byId('flight-method-count').textContent = selectedProfiles.length;
  describeHorizon();
}

function describeHorizon() {
  byId('flight-horizon-help').hidden = !['terrain', 'all'].includes(byId('flight-altitude').value);
}

function selectMethodChoices(ids) {
  byId('flight-method-error').textContent = '';
  for (const input of methodForm.querySelectorAll('input[name="profile"]')) {
    input.checked = ids.includes(input.value);
    if (input.checked && input.closest('details')) input.closest('details').open = true;
  }
}
function openMethods() {
  selectMethodChoices(selectedProfiles);
  methodDialog.showModal();
}
methodForm.addEventListener('change', () => { byId('flight-method-error').textContent = ''; });
byId('flight-profile-preset').addEventListener('click', () => selectMethodChoices(['model', 'mga-16.1', 'mga-fixed72']));
byId('flight-choose-profile').addEventListener('click', openMethods);
byId('flight-change-profile').addEventListener('click', openMethods);
function activateProfile(id) {
  const previous = activeProfile;
  activeProfile = id;
  if (activeProfile === 'custom') advancedSettings.open = true;
  applyProfile(previous !== id);
  if (previous === id) {
    renderMethodSwitch();
    return;
  }
  if (!results.hidden && (activeProfile !== 'custom' || customSettings)) {
    switchingProfile = true;
    form.requestSubmit();
    switchingProfile = false;
  } else {
    form.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
methodForm.addEventListener('submit', event => {
  event.preventDefault();
  const choices = new FormData(methodForm).getAll('profile');
  if (!choices.length) {
    byId('flight-method-error').textContent = 'יש לבחור לפחות שיטת חישוב אחת.';
    return;
  }
  const latest = choices.find(id => !selectedProfiles.includes(id));
  selectedProfiles = choices;
  methodDialog.close();
  activateProfile(latest ?? (choices.includes(activeProfile) ? activeProfile : choices[0]));
});
byId('flight-altitude').addEventListener('change', describeHorizon);
advancedSettings.addEventListener('change', () => {
  customSettings = Object.fromEntries(Object.keys(flightDefaults).map(key => [key, byId('flight-' + key).value]));
  customSettings.groundMorning = byId('flight-ground-morning').checked;
  if (!selectedProfiles.includes('custom')) selectedProfiles = [...selectedProfiles, 'custom'];
  activeProfile = 'custom';
  applyProfile(false);
});
applyProfile();

function renderMethodSwitch() {
  const switches = byId('flight-result-methods');
  switches.hidden = selectedProfiles.length < 2;
  switches.replaceChildren(...selectedProfiles.map(id => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'method-chip';
    button.textContent = flightProfiles[id].label;
    button.setAttribute('aria-pressed', String(activeProfile === id));
    button.addEventListener('click', () => activateProfile(id));
    return button;
  }));
}

const resultList = byId('flight-full-list');
const showAllButton = byId('flight-show-all');
function showAll(open) {
  resultList.classList.toggle('is-collapsed', !open);
  showAllButton.setAttribute('aria-expanded', String(open));
  showAllButton.textContent = open ? 'סגירת טבלת הזמנים' : 'כל הזמנים בטיסה';
}
showAllButton.addEventListener('click', () => showAll(showAllButton.getAttribute('aria-expanded') === 'false'));

function renderFlightCards(events, from, to, documented) {
  const cards = byId('flight-cards');
  const main = documented ? events.filter(event => !event.sampleOnly).slice(0, 6) : [];
  cards.hidden = !main.length;
  byId('flight-result-actions').hidden = !main.length;
  byId('flight-result-clock-basis').textContent = 'השעונים לפי שדה היציאה וההגעה';
  showAll(!main.length);
  cards.replaceChildren(...main.map(event => {
    const card = document.createElement('article');
    card.className = 'daily-card';
    const title = document.createElement('h3');
    title.className = 'daily-card-label';
    title.textContent = labels[event.id];
    const readouts = document.createElement('div');
    readouts.className = 'daily-readouts';
    for (const airport of [from, to]) {
      const { date, time } = tableClockParts(event.time, airport.tz);
      const readout = document.createElement('span');
      const clock = document.createElement('bdi');
      clock.className = 'clock';
      clock.dir = 'ltr';
      clock.textContent = time;
      const detail = document.createElement('small');
      detail.dir = 'ltr';
      detail.textContent = airport.code;
      const dateLabel = document.createElement('small');
      dateLabel.dir = 'ltr';
      dateLabel.textContent = date;
      readout.append(clock, detail, dateLabel);
      if (event.historical?.range) {
        const [first, last] = event.historical.range.map(instant => tableClockParts(instant, airport.tz));
        if (first.date === date && last.date === date && first.time !== last.time) {
          const range = document.createElement('small');
          range.dir = 'ltr';
          range.textContent = first.time + ' – ' + last.time;
          readout.append(range);
        }
      }
      readouts.append(readout);
    }
    const method = document.createElement('small');
    method.className = 'flight-event-method';
    method.textContent = event.method ?? '';
    card.append(title, readouts, method);
    return card;
  }));
}

function renderResults({ number, from, to, departure, arrival, events, route, options, timing, terrainUnavailable }) {
  byId('flight-summary').textContent = (number ? 'טיסה ' + number + ' · ' : '') + 'מ־' + from.code + ' ל־' + to.code;
  byId('flight-result-origin').textContent = from.code;
  byId('flight-result-destination').textContent = to.code;
  byId('flight-result-origin-city').textContent = airportCity(from);
  byId('flight-result-destination-city').textContent = airportCity(to);
  const duration = Math.round((arrival - departure) / MINUTE);
  byId('flight-result-duration').textContent = Math.floor(duration / 60) + ' ש׳ ' + duration % 60 + ' דק׳';
  byId('flight-origin-clock').textContent = 'שעון היציאה (' + from.code + ')';
  byId('flight-destination-clock').textContent = 'שעון ההגעה (' + to.code + ')';
  byId('flight-route-kind').textContent = route?.source === 'planned' ? 'מסלול מתוכנן'
    : route?.source === 'historical' ? 'מסלול לפי טיסות עבר' : 'מסלול משוער · מעגל גדול';
  byId('flight-source').textContent = route?.source === 'planned' ? 'FlightAware'
    : route?.source === 'historical' ? route.samples + ' טיסות · ' + route.provider
      : 'גובה שיוט משוער של 36,000 רגל';
  const chosen = key => byId('flight-' + key).selectedOptions[0].textContent;
  const terrainNote = byId('flight-terrain-note');
  terrainNote.hidden = !terrainUnavailable && options.altitude !== 'terrain' && options.altitude !== 'all';
  terrainNote.textContent = terrainUnavailable ? 'נתוני גובה הקרקע אינם זמינים. הטבלה משווה בין פני הים לאופק המטוס.'
    : 'גובה הקרקע לפי מודל Mapzen לאורך המסלול, בהנחת אופק פתוח.';
  const profile = flightProfiles[activeProfile];
  byId('flight-result-profile').textContent = profile.label;
  renderMethodSwitch();
  const source = byId('flight-result-source-link');
  source.hidden = !profile.source;
  if (profile.source) [source.href, source.textContent] = profile.source;
  byId('flight-model-note').hidden = Boolean(profile.events);
  byId('flight-model-note').textContent = profile.relativeTimes
    ? 'אופק מחפש מתי המטוס עובר מעל מקום שבו הגיע הזמן המקומי. התחזית תלויה במסלול ובשעת ההמראה.'
    : 'הזמנים היחסיים מחושבים בין חציות לאורך המסלול. גבולות יום שמחוץ לשעות הטיסה מחושבים במיקום שדה היציאה או ההגעה.';
  byId('flight-settings').textContent = profile.events || profile.relativeTimes ? profile.description : [
    terrainUnavailable ? 'השוואת פני הים והמטוס' : chosen('altitude'),
    'עלות השחר ' + chosen('dawn'), 'משיכיר ' + chosen('tallit'),
    'מג״א ' + chosen('mga'), 'צאת ' + chosen('night'), 'מנחה גדולה ' + chosen('mincha'), 'פלג ' + chosen('plag'),
    options.groundMorning ? 'זוויות הבוקר לפי המישור' : 'זוויות הבוקר לפי האופק הגאומטרי של המטוס',
  ].join(' · ') + (timing.outbound === undefined && timing.inbound === undefined ? ''
    : ' · דקות הסעה ביציאה ובהגעה ' + [timing.outbound, timing.inbound]
      .map(value => value === undefined ? 'משוער' : value / MINUTE).join(' / '));
  const dawnNote = byId('flight-dawn-note');
  const dawnAngle = profile.relativeTimes && profile.settings?.dawn;
  dawnNote.hidden = !dawnAngle || events.some(event => event.id === 'dawn');
  if (dawnAngle) dawnNote.textContent = 'חציית עלות השחר ב־' + dawnAngle + '° לא נמצאה בין היציאה להגעה.';
  byId('flight-historical-help').hidden = !route?.tracks?.length || !events.length;
  byId('flight-no-events').hidden = Boolean(events.length);
  renderFlightCards(events, from, to, Boolean(profile.events || profile.relativeTimes));
  const rows = [{ id: 'departure', time: departure }, ...events, { id: 'arrival', time: arrival }];
  byId('flight-rows').replaceChildren(...rows.map(event => {
    const { time, historical, sampleOnly } = event;
    const row = document.createElement('tr');
    const title = document.createElement('th');
    title.scope = 'row';
    title.textContent = labels[event.id];
    if (event.method) {
      const method = document.createElement('small');
      method.className = 'flight-event-method';
      method.textContent = event.method;
      title.append(method);
    }
    if (historical && (historical.present !== historical.total || historical.multiple || sampleOnly)) {
      const note = document.createElement('small');
      note.className = 'flight-event-note';
      note.textContent = historical.multiple ? 'חציות חוזרות · אין טווח יחיד'
        : (sampleOnly ? 'במסלולי העבר בלבד · ' : '') + historical.present + ' מתוך ' + historical.total + ' מסלולי עבר';
      title.append(note);
    }
    row.append(title);
    for (const zone of [from.tz, to.tz, null]) {
      const clock = instant => zone ? tableClockParts(instant, zone) : { time: elapsedClock(instant, departure) };
      const local = clock(time);
      const cell = document.createElement('td');
      const text = document.createElement('bdi');
      text.dir = 'ltr';
      text.className = 'flight-event-time';
      text.textContent = local.time;
      cell.append(text);
      if (local.date) {
        const date = document.createElement('bdi');
        date.dir = 'ltr';
        date.className = 'flight-event-date';
        date.textContent = local.date;
        cell.append(date);
      }
      if (historical?.range) {
        const [first, last] = historical.range.map(clock);
        if (first.time !== last.time || first.date !== last.date) {
          const range = document.createElement('small');
          range.className = 'flight-event-note';
          range.dir = 'ltr';
          range.textContent = first.date === last.date && first.date === local.date
            ? first.time + ' – ' + last.time
            : [first, last].map(({ date, time }) => [date, time].filter(Boolean).join(' ')).join(' – ');
          cell.append(range);
        }
      }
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
  let lastRoute;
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
    const reuseRoute = switchingProfile;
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
      const taxi = id => {
        const value = byId(id).valueAsNumber;
        return Number.isNaN(value) ? undefined : value * MINUTE;
      };
      const timing = { outbound: taxi('flight-taxi-out'), inbound: taxi('flight-taxi-in') };
      const estimatedPath = createFlightPath(from, to, departure, arrival, undefined, timing);
      const options = Object.fromEntries(Object.keys(flightDefaults).map(key => [key, byId('flight-' + key).value]));
      options.groundMorning = byId('flight-ground-morning').checked;
      options.events = flightProfiles[activeProfile].events;
      options.relativeTimes = flightProfiles[activeProfile].relativeTimes;
      options.localMga = flightProfiles[activeProfile].localMga;
      const routeKey = [number, from.code, to.code, departure, arrival].join('/');
      const canReuse = reuseRoute && lastRoute?.key === routeKey;
      if (number && !canReuse) status.textContent = 'בודקים אם קיים מסלול לטיסה…';
      const route = canReuse ? lastRoute.route : await lookupRoute(number, from, to, departure);
      if (revision !== attempt) return;
      lastRoute = { key: routeKey, route };
      let path = route ? createFlightPath(from, to, departure, arrival, route, timing) : estimatedPath;
      let historicalPaths = route?.tracks?.map(({ points }) =>
        createFlightPath(from, to, departure, arrival, { source: 'historical', points }, timing)) ?? [];
      let terrainUnavailable = false;
      if (options.altitude === 'terrain' || options.altitude === 'all') {
        status.textContent = 'טוענים את נתוני גובה הקרקע לאורך המסלול…';
        try {
          const { addFlightTerrain } = await import('./flight-terrain.mjs');
          [path, ...historicalPaths] = await addFlightTerrain([path, ...historicalPaths], departure, arrival);
        } catch {
          if (options.altitude === 'terrain') {
            throw new Error('נתוני גובה הקרקע אינם זמינים למסלול הזה. אפשר לנסות שוב או לבחור בגובה פני הים.');
          }
          terrainUnavailable = true;
          options.altitude = 'both';
        }
        if (revision !== attempt) return;
      }
      const historical = historicalPaths.map(recordedPath => calculateFlightZmanim(recordedPath, departure, arrival, options));
      const events = withHistoricalVariation(calculateFlightZmanim(path, departure, arrival, options), historical);
      status.textContent = '';
      const rows = renderResults({ number, from, to, departure, arrival, events, route, options, timing, terrainUnavailable });
      byId('flight-globe-status').textContent = '';
      globeModel = { path, departure, arrival, title: byId('flight-summary').textContent, from: from.code, to: to.code,
        events: rows.filter(row => !row.sampleOnly).map(row => ({ ...row, label: flightEventLabel(row) })),
        clock: time => [[from.code, tableClock(time, from.tz)], [to.code, tableClock(time, to.tz)]] };
    } catch (error) {
      if (revision === attempt) status.textContent = error.message;
    } finally {
      if (revision === attempt) submit.disabled = false;
    }
  });
}

init().catch(() => { status.textContent = 'מאגר שדות התעופה לא נטען. נסו לטעון את הדף מחדש.'; });
