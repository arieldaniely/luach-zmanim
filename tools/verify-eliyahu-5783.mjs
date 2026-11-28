import { readFileSync } from 'node:fs';
import { calendarDay, dayNumber } from '../src/calendar.mjs';
import { locations } from '../src/locations.mjs';
import { calculateDay } from '../src/methods.mjs';
import { formatTime } from '../src/solar.mjs';

const rows = JSON.parse(readFileSync(0, 'utf8'));
const city = locations.find(place => place.id === 'jerusalem');
const summarize = new Map();
const outliers = [];
let count = 0;
let displayOutliers = 0;
function clockSeconds(clock) {
  const [hours, minutes, seconds = 0] = clock.split(':').map(Number);
  return hours * 3600 + minutes * 60 + seconds;
}

for (const { iso, page, values } of rows) {
  const day = calendarDay(dayNumber(iso), city);
  const calculated = calculateDay(day, city, ['eliyahu']).eliyahu;
  for (const [field, minutes] of Object.entries(values)) {
    const printed = minutes * 60;
    const instant = calculated[field];
    const actual = clockSeconds(formatTime(instant, city.tz, true));
    const displayed = clockSeconds(formatTime(instant, city.tz));
    const offset = actual - printed;
    const failure = !Number.isFinite(offset) || Math.abs(offset) > 90;
    if (failure) outliers.push({ date: iso, page, field, differenceSeconds: offset });
    if (!Number.isFinite(displayed) || Math.abs(displayed - printed) > 90) displayOutliers += 1;
    if (!summarize.has(field)) summarize.set(field, { field, count: 0, over90: 0, maxSeconds: 0 });
    const entry = summarize.get(field);
    entry.count += 1;
    entry.over90 += Number(failure);
    entry.maxSeconds = Math.max(entry.maxSeconds, Math.abs(offset));
    count += 1;
  }
}

console.table([...summarize.values()]);
console.table(outliers);
console.log({ days: rows.length, compared: count, within90Seconds: count - outliers.length, displayOutliers });
process.exitCode = Number(outliers.length > 0);
