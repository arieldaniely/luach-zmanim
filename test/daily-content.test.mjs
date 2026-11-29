import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calendarDay, dayNumber } from '../src/calendar.mjs';
import { dailyContent } from '../src/daily-content.mjs';
import { calculateDay, timeMap } from '../src/methods.mjs';
import { solarDay } from '../src/solar.mjs';
import { terrainProfiles } from '../src/terrain-horizon.mjs';

const jerusalem = { id: 'jerusalem', lat: 31.778, lon: 35.235, elevation: 800, tz: 'Asia/Jerusalem', israel: true, candles: 40 };
const date = iso => calendarDay(dayNumber(iso), jerusalem);

test('explicit variants are consistent across methods, including a duration and polar omissions', () => {
  const day = date('2026-11-29');
  const sun = solarDay(day.iso, jerusalem);
  const ids = ['dawn-fixed-90', 'dawn-angle-72', 'shema-strict-mga', 'gra-hour', 'night-gaonim', 'night-645', 'rise-visible-55'];
  const values = calculateDay(day, jerusalem, ['gra', 'eliyahu'], ids);
  for (const id of ids) {
    assert.ok(timeMap.has(id));
    assert.equal(values.gra[id], values.eliyahu[id]);
  }
  assert.equal(values.gra['dawn-fixed-90'], sun.rise - 90 * 60_000);
  assert.equal(values.gra['dawn-angle-72'], sun.am(16));
  assert.equal(values.gra['gra-hour'], (sun.set - sun.rise) / (12 * 60_000));
  assert.ok(values.gra['night-gaonim'] < values.gra['night-645']);
  assert.equal(values.gra['rise-visible-55'], null);
  const polar = calculateDay(date('2026-12-21'), { ...jerusalem, lat: 80 }, ['gra'], ids).gra;
  assert.equal(polar['gra-hour'], null);
  assert.equal(polar['dawn-fixed-90'], null);
});

test('excluding nearby terrain changes the observed horizon and sunrise', () => {
  const rays = Array.from({ length: 360 }, () => [[1000, 950], [3000, 800], [70_000, 800]]);
  const horizon = terrainProfiles(800, rays, [0, 2]);
  assert.ok(horizon.get(0)[90] > horizon.get(2)[90]);
  const sun = solarDay('2026-11-29', { ...jerusalem, horizon });
  assert.ok(sun.visible(0, true) > sun.visible(2, true));
  assert.ok(sun.visible(0, false) < sun.visible(2, false));
});

test('daily topics follow Hebrew dates, the local rite, and Chanukah rather than the workbook dates', () => {
  assert.ok(dailyContent(date('2026-11-29'), true).notes.some(note => note.category === 'מוסר ותפילה'));
  const shabbat = dailyContent(date('2026-12-05'), true).notes;
  assert.ok(shabbat.some(note => note.category === 'מאה ברכות'));
  assert.ok(!shabbat.some(note => note.title.includes('בחו״ל')));
  assert.ok(dailyContent(date('2027-12-05'), false).notes.some(note => note.title.includes('בחו״ל')));
  assert.ok(!dailyContent(date('2027-12-04'), false).notes.some(note => note.title.includes('בחו״ל')));
  const memorials = dailyContent(date('2026-12-30'), true).memorials;
  assert.ok(memorials.some(entry => entry.title.includes('הרמב״ם') && entry.source.startsWith('https://')));
});
