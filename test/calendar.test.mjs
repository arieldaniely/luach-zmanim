import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDay, dayNumber, hebrewDate, isoDate, yearMonths } from '../src/calendar.mjs';
import { locations } from '../src/locations.mjs';
import { calculateDay, methods } from '../src/methods.mjs';
import { dateInZone, formatTime, MINUTE, solarDay } from '../src/solar.mjs';

const location = id => locations.find(place => place.id === id);
const date = (iso, id = 'jerusalem') => calendarDay(dayNumber(iso), location(id));
const timesOn = (iso, id, method) => calculateDay(date(iso, id), location(id), [method])[method];
const close = (actual, expected, tolerance = 25) =>
  assert.ok(Math.abs(actual - expected) < tolerance * 1000, `${actual} differs from ${expected}`);

test('Hebrew leap years include both Adars without gaps', () => {
  const months = yearMonths('hebrew', 5787);
  assert.equal(months.length, 13);
  assert.equal(isoDate(months[0].start), '2026-09-12');
  assert.equal(months[5].label, 'אדר א׳');
  assert.equal(months[6].label, 'אדר ב׳');
  assert.equal(hebrewDate(months.at(-1).end).month, 'Elul');
  for (let index = 1; index < months.length; index += 1) {
    assert.equal(months[index].start - months[index - 1].end, 86400000);
  }
});

test('Shabbat and consecutive festival transitions distinguish the evening lighting', () => {
  assert.equal(date('2026-11-27').candles, true);
  assert.equal(date('2026-11-28').havdalah, true);
  assert.equal(date('2026-09-12').candlesAfterDark, true);
  assert.equal(date('2026-09-12').havdalah, false);
  assert.equal(date('2026-04-02', 'nyc').candlesAfterDark, true);
  assert.equal(date('2026-04-02').havdalah, true);
  assert.equal(date('2026-04-01').chametz, true);
  assert.equal(date('2026-09-20').kippurTomorrow, true);
});

test('The November Jerusalem Itim LaBina sample agrees within one minute', () => {
  const result = timesOn('2026-11-21', 'jerusalem', 'itim');
  // The official synagogue demo for 11 Kislev 5787 shows these local times.
  for (const [key, hhmm] of Object.entries({
    dawn: '04:38', shema: '08:01', noon: '11:24', night: '17:05', havdalah: '17:15', rt: '17:52',
  })) {
    const expected = Date.parse('2026-11-21T' + hhmm + ':00+02:00');
    close(Math.round(result[key] / MINUTE) * MINUTE, expected, 61);
  }
});

test('Ohr HaChaim seasonal times follow the upstream formula in winter and summer', () => {
  for (const iso of ['2026-01-15', '2026-06-21', '2026-12-21']) {
    const result = timesOn(iso, 'bnei-brak', 'ohr');
    const hour = (result.set - result.rise) / 12;
    close(result.dawn, result.rise - 1.2 * hour, .001);
    close(result.tallit, result.rise - 1.1 * hour, .001);
    close(result.night, result.set + .225 * hour, .001);
    close(result.mincha, result.noon + Math.max(30 * MINUTE, hour / 2), .001);
    close(result.plag, result.night - 1.25 * hour, .001);
  }
});

test('The historical Itim calculation uses apparent-horizon angles and fixed-minute MGA', () => {
  const city = location('jerusalem');
  const iso = '2026-06-21';
  const sun = solarDay(iso, city);
  const result = timesOn(iso, city.id, 'itim-legacy');
  assert.equal(result.dawn90, sun.apparentAm(18.9712));
  assert.equal(result.dawn, sun.apparentAm(15.2193));
  assert.equal(result.night, sun.apparentPm(3.8217));
  close(result.shema, result.rise + (result.set - result.rise) / 4 - 36 * MINUTE, .001);
});

test('Timezone conversion handles daylight saving and the date line', () => {
  assert.equal(formatTime(Date.parse('2026-03-26T12:00Z'), 'Asia/Jerusalem'), '14:00');
  assert.equal(formatTime(Date.parse('2026-03-27T12:00Z'), 'Asia/Jerusalem'), '15:00');
  for (const id of ['nyc', 'tokyo', 'auckland']) {
    const city = location(id);
    const result = solarDay('2026-11-28', city);
    assert.equal(dateInZone(result.rise, city.tz), '2026-11-28');
    assert.ok(result.rise < result.noon && result.noon < result.set);
  }
});

test('Polar events without a solar crossing stay unavailable across all profiles', () => {
  const loc = location('tromso');
  const result = calculateDay(date('2026-06-21', loc.id), loc, methods.map(method => method.id));
  for (const day of Object.values(result)) {
    assert.equal(day.rise, null);
    assert.equal(day.shema, null);
    assert.equal(day.rt, null);
    assert.ok(Number.isFinite(day.noon));
  }
});
