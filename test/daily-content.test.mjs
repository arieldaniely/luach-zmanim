import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calendarDay, dayNumber, offsetDay } from '../src/calendar.mjs';
import { dailyContent } from '../src/daily-content.mjs';
import { dailyTimeline } from '../src/daily-zmanim.mjs';
import { halachaArchiveEntries } from '../src/halachayomit-data.mjs';
import { halachaYomit } from '../src/halachayomit.mjs';
import { calculateDay, timeMap } from '../src/methods.mjs';
import { solarDay } from '../src/solar.mjs';
import { terrainProfiles } from '../src/terrain-horizon.mjs';

const jerusalem = { id: 'jerusalem', lat: 31.778, lon: 35.235, elevation: 800, tz: 'Asia/Jerusalem', israel: true, candles: 40 };
const date = iso => calendarDay(dayNumber(iso), jerusalem);

test('the daily timeline uses the full local date, including night hours and DST changes', () => {
  const position = dailyTimeline(dayNumber('2026-12-06'), jerusalem.tz);
  assert.equal(position(Date.parse('2026-12-06T00:00:00+02:00')), 0);
  assert.equal(position(Date.parse('2026-12-06T06:00:00+02:00')), 25);
  assert.equal(position(Date.parse('2026-12-06T21:00:00+02:00')), 87.5);
  assert.equal(position(Date.parse('2026-12-07T00:00:00+02:00')), null);
  assert.equal(position(Date.parse('2026-12-05T23:59:59+02:00')), null);
  assert.equal(position(null), null);

  const shortDay = dailyTimeline(dayNumber('2026-03-27'), jerusalem.tz);
  assert.equal(shortDay(Date.parse('2026-03-27T12:30:00+03:00')), 50);
  assert.equal(shortDay(Date.parse('2026-03-28T00:00:00+03:00')), null);
});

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

test('calendar notes still follow the local rite and Hebrew memorial dates', () => {
  assert.ok(!dailyContent(date('2027-12-05'), true).notes.some(note => note.title.includes('בחו״ל')));
  assert.ok(dailyContent(date('2027-12-05'), false).notes.some(note => note.title.includes('בחו״ל')));
  assert.ok(!dailyContent(date('2027-12-04'), false).notes.some(note => note.title.includes('בחו״ל')));
  // Dec 4, 2026 is Friday: diaspora Tal UMatar shifts to Motzaei Shabbat (Dec 5, 2026).
  const fridayDec4 = dailyContent(date('2026-12-04'), false).notes;
  assert.ok(fridayDec4.some(note => note.title.includes('מוצאי שבת')));
  const shabbatDec5 = dailyContent(date('2026-12-05'), false).notes;
  assert.ok(shabbatDec5.some(note => note.title.includes('מוצאי שבת')));
  // Pesach and Shemini Atzeret prayer-change notes.
  assert.ok(dailyContent(date('2026-04-02'), true).notes.some(note => note.title.includes('הטל')));
  assert.ok(dailyContent(date('2026-10-03'), true).notes.some(note => note.title.includes('משיב הרוח')));
  const memorials = dailyContent(date('2026-12-30'), true).memorials;
  assert.ok(memorials.some(entry => entry.title.includes('הרמב״ם') && entry.source.startsWith('https://')));
});

test('daily halacha prefers the actual publication and identifies archive picks', () => {
  const [published, id, title] = halachaArchiveEntries.at(-1);
  assert.deepEqual(halachaYomit(date(published)), {
    date: published, title, source: 'https://halachayomit.co.il/he/ReadHalacha.aspx?HalachaID=' + id,
  });
  const tomorrow = calendarDay(offsetDay(dayNumber(published), 1), jerusalem);
  const archive = halachaYomit(tomorrow);
  assert.ok(archive.date < tomorrow.iso);
  assert.ok(halachaArchiveEntries.some(([date, , title]) => date === archive.date && title === archive.title));
});

test('daily halacha covers every date in a Hebrew leap-year cycle', () => {
  const publishedMonths = new Set(halachaArchiveEntries.map(([iso]) => date(iso).h.month));
  for (const month of ['Tishri', 'Heshvan', 'Kislev', 'Tevet', 'Shevat', 'Nisan', 'Iyar', 'Sivan', 'Tamuz', 'Av', 'Elul']) {
    assert.ok(publishedMonths.has(month), month);
  }
  assert.ok(publishedMonths.has('Adar') || publishedMonths.has('Adar II'));
  const months = new Set();
  for (let day = dayNumber('2027-01-01'); day < dayNumber('2046-01-01'); day = offsetDay(day, 1)) {
    const calendar = calendarDay(day, jerusalem);
    months.add(calendar.h.month);
    const article = halachaYomit(calendar);
    assert.ok(article?.title && article?.source, calendar.iso);
  }
  assert.ok(months.has('Adar I') && months.has('Adar II') && months.has('Adar'));
});
