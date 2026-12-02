import { readFileSync } from 'node:fs';
import { calendarDay, dayNumber } from '../src/calendar.mjs';
import { locations } from '../src/locations.mjs';
import { calculateDay, formatProfileTime, methodMap } from '../src/methods.mjs';
import { formatTime } from '../src/solar.mjs';

const file = process.argv[2] ?? new URL('../test/fixtures/zmanim-reference-samples.json', import.meta.url);
const groups = JSON.parse(readFileSync(file, 'utf8'));
const cities = new Map(locations.map(place => [place.id, place]));

function clock(value) {
  const parts = /^(\d{1,2}):(\d{2})(?::(\d{2})|([.:]))?$/.exec(value);
  if (!parts) return null;
  const [, hours, minutes, seconds, half] = parts;
  const elapsed = Number(seconds ?? (half === ':' ? 45 : half === '.' ? 15 : 0));
  return (Number(hours) * 60 + Number(minutes)) * 60 + elapsed;
}

function record(map, key, difference, tolerance) {
  const entry = map.get(key) ?? { compared: 0, exact: 0, unavailable: 0, outside: 0, biasSeconds: 0, maxSeconds: 0 };
  entry.compared++;
  if (difference === null) {
    entry.unavailable++;
  } else {
    entry.exact += Number(difference === 0);
    entry.biasSeconds += difference;
    entry.maxSeconds = Math.max(entry.maxSeconds, Math.abs(difference));
    entry.outside += Number(Math.abs(difference) > tolerance);
  }
  map.set(key, entry);
}

for (const { label, source, profile, presentation = 'minute', toleranceSeconds, rows } of groups) {
  if (!methodMap.has(profile) || !Number.isFinite(toleranceSeconds)) throw new Error('Invalid group: ' + label);
  const totals = new Map();
  const fields = new Map();
  const exceptions = [];
  for (const { city, date, values, zone } of rows) {
    const place = cities.get(city);
    if (!place) throw new Error('Unknown city: ' + city);
    const day = calendarDay(dayNumber(date), place);
    const calculated = calculateDay(day, place, [profile], Object.keys(values))[profile];
    for (const [field, printedTime] of Object.entries(values)) {
      const expected = clock(printedTime);
      if (expected === null) throw new Error('Invalid printed time: ' + printedTime);
      const instant = calculated[field];
      const printed = presentation === 'profile'
        ? formatProfileTime(instant, zone ?? place.tz, false, field, profile, day.candlesAfterDark)
        : formatTime(instant, zone ?? place.tz, presentation === 'seconds');
      const measured = clock(printed);
      const difference = measured === null ? null : (measured - expected + 129600) % 86400 - 43200;
      record(totals, city, difference, toleranceSeconds);
      record(fields, field, difference, toleranceSeconds);
      if (difference === null || Math.abs(difference) > toleranceSeconds) {
        exceptions.push({ city, date, field, printedTime, calculated: printed, difference });
      }
    }
  }
  const summarize = map => Object.fromEntries([...map].map(([name, { biasSeconds, ...values }]) =>
    [name, { ...values, meanSignedSeconds: +(biasSeconds / Math.max(1, values.compared - values.unavailable)).toFixed(1) }]));
  console.log(label + '\n' + source);
  console.table(summarize(totals));
  console.table(summarize(fields));
  if (exceptions.length) {
    console.table(exceptions);
    process.exitCode = 1;
  }
}
