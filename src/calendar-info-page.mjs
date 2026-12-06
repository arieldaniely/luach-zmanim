import { dayNumber, yearMonths } from './calendar.mjs';
import { setupCalendarInfo } from './calendar-info.mjs?v=3';
import { loadWorldLocations, locations, validateLocation } from './locations.mjs';
import { currentProfileId, methodMap, saveCustomMethod } from './methods.mjs';
import { dateInZone } from './solar.mjs';

function readSettings() {
  const parse = value => {
    try { return JSON.parse(value) ?? {}; } catch { return {}; }
  };
  let saved = {};
  try { saved = parse(localStorage.getItem('ofek.settings.v1')); } catch { /* Direct links carry their settings. */ }
  try {
    const linked = parse(decodeURIComponent(location.hash.slice(1)));
    return linked.city ? linked : saved;
  } catch { return saved; }
}

const settings = readSettings();
let place = locations.find(city => city.id === settings.city) ?? validateLocation(settings.custom);
if (!place && /^geo-\d+$/.test(settings.city)) {
  const snapshot = validateLocation(settings.worldLocation);
  place = snapshot ? { ...snapshot, id: settings.city }
    : (await loadWorldLocations().catch(() => [])).find(city => city.id === settings.city);
}
place ??= locations[0];
const today = dayNumber(dateInZone(Date.now(), place.tz));
const system = settings.system === 'hebrew' ? 'hebrew' : 'gregorian';
const validYear = Number.isInteger(settings.year) &&
  (system === 'hebrew' ? settings.year >= 5661 && settings.year <= 5860 : settings.year >= 1901 && settings.year <= 2099);
const savedMonths = validYear ? yearMonths(system, settings.year) : [];
const selection = savedMonths[settings.start] ?? savedMonths[0];
const linkedDate = typeof settings.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(settings.date)
  ? dayNumber(settings.date) : NaN;
const date = Number.isFinite(linkedDate) ? linkedDate : selection?.start ?? today;

if (Array.isArray(settings.customMethods)) settings.customMethods.forEach(saveCustomMethod);
const method = Array.isArray(settings.methods) ? currentProfileId(settings.methods[0]) : 'gra';
setupCalendarInfo(document.getElementById('calendar-info'), {
  date, minYear: 5661, maxYear: 5860, place, method: methodMap.has(method) ? method : 'gra', seconds: settings.seconds === true,
});
