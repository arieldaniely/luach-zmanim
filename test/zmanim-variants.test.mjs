import assert from 'node:assert/strict';
import test from 'node:test';
import { calendarDay, dayNumber } from '../src/calendar.mjs';
import { locations } from '../src/locations.mjs';
import { calculateDay, timeMap, times } from '../src/methods.mjs';
import { dateInZone, MINUTE, solarDay } from '../src/solar.mjs';

const city = locations.find(location => location.id === 'jerusalem');
const day = iso => calendarDay(dayNumber(iso), city);
const calculate = (iso, ids, place = city) => calculateDay(day(iso), place, ['gra'], ids).gra;

test('Calculation variants have unique selectable identifiers', () => {
  assert.equal(timeMap.size, times.length);
  for (const item of times) {
    assert.match(item.id, /^[a-zA-Z][a-zA-Z0-9.-]*$/);
    if (item.duration) assert.ok(item.calculate);
  }
});

test('Sunset cutoffs include open terrain and fractions, with a common optical model', () => {
  const ids = times.filter(item => item.id.startsWith('set-visible-')).map(item => item.id);
  const skyline = new Map(ids.map(id => {
    const distance = Number(id.slice('set-visible-'.length));
    return [distance, Array(720).fill(3 - distance / 20)];
  }));
  const place = { ...city, horizon: skyline };
  const iso = '2026-12-04';
  const sun = solarDay(iso, place);
  const result = calculate(iso, [...ids, 'candles-terrain-0.2'], place);
  assert.ok(ids.includes('set-visible-0') && ids.includes('set-visible-0.2') && ids.includes('set-visible-55'));
  for (const id of ids) {
    assert.ok(Number.isFinite(result[id]));
    assert.equal(result[id], sun.visible(Number(id.slice('set-visible-'.length)), false, true));
  }
  assert.equal(result['candles-terrain-0.2'], result['set-visible-0.2'] - 20 * MINUTE);
  assert.equal(calculate(iso, ['candles-terrain-0.2'])['candles-terrain-0.2'], null);
});

test('Derived alternatives honor independent endpoints and Hebrew calendar days', () => {
  const iso = '2025-04-11';
  const id = 'chametzBurn-day-seasonal-dawn-90-angle-6.45';
  const sun = solarDay(iso, city);
  const dawn = sun.rise - (sun.set - sun.rise) / 8;
  const values = calculate(iso, [id, 'chametzEat-day-flat', 'rise-next-flat', 'set-previous-flat', 'night-hour-horizon']);
  const next = solarDay('2025-04-12', city);
  assert.equal(values[id], dawn + (sun.pm(6.45) - dawn) * 5 / 12);
  assert.equal(values['chametzEat-day-flat'], null);
  assert.equal(values['rise-next-flat'], next.rise);
  assert.equal(values['set-previous-flat'], solarDay('2025-04-10', city).set);
  assert.equal(values['night-hour-horizon'], (next.rise - sun.set) / (12 * MINUTE));
  assert.equal(calculate('2025-04-12', [id])[id], null);
});

test('Lunar calculations distinguish disc edge, elevation, and calendar window', () => {
  const iso = '2026-12-06';
  const values = calculate(iso, ['moonrise-elevated-civil-full', 'moonrise-flat-civil-full',
    'moonrise-elevated-civil-lit', 'moonset-flat-hebrew-full']);
  const rise = values['moonrise-elevated-civil-full'];
  assert.equal(dateInZone(rise, city.tz), iso);
  assert.ok(rise < values['moonrise-flat-civil-full']);
  assert.ok(values['moonrise-elevated-civil-lit'] >= rise);
  const set = values['moonset-flat-hebrew-full'];
  assert.ok(set >= solarDay('2026-12-05', city).set && set < solarDay(iso, city).set);
});
