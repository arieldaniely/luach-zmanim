import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDay, completePdfRange, dayNumber, hebrewDate, isoDate, yearMonths } from '../src/calendar.mjs';
import { candleChoices, locations } from '../src/locations.mjs';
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

test('PDF dates fill all weeks of the last sheet', () => {
  const [tishrei, cheshvan] = yearMonths('hebrew', 5787);
  const dates = (end, weeks) => Object.values(completePdfRange(tishrei.start, end, weeks)).map(isoDate);
  assert.deepEqual(dates(cheshvan.end, 1), ['2026-09-06', '2026-11-14']);
  assert.deepEqual(dates(cheshvan.end, 2), ['2026-09-06', '2026-11-14']);
  assert.deepEqual(dates(dayNumber('2026-09-15'), 1), ['2026-09-06', '2026-09-19']);
  assert.deepEqual(dates(dayNumber('2026-09-22'), 2), ['2026-09-06', '2026-10-03']);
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
  const saturday = timesOn('2026-11-28', 'jerusalem', 'eliyahu');
  assert.equal(saturday.havdalahRt, saturday.set + 72 * MINUTE);
  assert.equal(timesOn('2026-09-12', 'jerusalem', 'eliyahu').havdalahRt, null);
  assert.equal(timesOn('2026-11-27', 'jerusalem', 'eliyahu').havdalahRt, null);
});

test('The local 19.75-degree profile agrees with the Jerusalem sample within one minute', () => {
  const result = timesOn('2026-11-21', 'jerusalem', 'mga-angle-local');
  for (const [key, hhmm] of Object.entries({
    dawn: '04:38', shema: '08:01', noon: '11:24', night: '17:05', havdalah: '17:15', rt: '17:52',
  })) {
    const expected = Date.parse('2026-11-21T' + hhmm + ':00+02:00');
    close(Math.round(result[key] / MINUTE) * MINUTE, expected, 61);
  }
});

test('The strict seasonal profile calculates the right fractions in winter and summer', () => {
  for (const iso of ['2026-01-15', '2026-06-21', '2026-12-21']) {
    const result = timesOn(iso, 'bnei-brak', 'seasonal-strict');
    const hour = (result.set - result.rise) / 12;
    close(result.dawn, result.rise - 1.2 * hour, .001);
    close(result.tallit, result.rise - 1.1 * hour, .001);
    close(result.night, result.set + .225 * hour, .001);
    close(result.mincha, result.noon + Math.max(30 * MINUTE, hour / 2), .001);
    close(result.plag, result.night - 1.25 * hour, .001);
  }
});

test('Rav Mordechai Eliyahu derives local times from the Jerusalem rules', () => {
  for (const [id, iso] of [['haifa', '2026-11-28'], ['sydney', '2026-06-20'], ['nyc', '2026-06-20']]) {
    const result = timesOn(iso, id, 'eliyahu');
    const sun = solarDay(iso, location(id));
    if (id !== 'haifa') {
      assert.equal(result.rise, sun.riseHigh);
      assert.equal(result.set, sun.setHigh);
    }
    const daylight = (result.set - result.rise) / 12;
    close(result.noon, (result.rise + result.set) / 2, .001);
    close(result.dawn, result.rise - 1.5 * daylight, .001);
    close(result.tallit, result.rise - 1.11 * daylight, .001);
    assert.ok(result.set < result.night && result.night < result.havdalah);
    const hour = (result.night - result.dawn) / 12;
    close(result.shema, result.dawn + 3 * hour, .001);
    close(result.tefila, result.dawn + 4 * hour, .001);
    close(result.mincha, result.noon + 30 * MINUTE, .001);
    close(result.minchaSmall, result.night - 2.5 * hour, .001);
    close(result.plag, result.night - 1.25 * hour, .001);
    close(result.havdalahRt, result.set + 72 * MINUTE, .001);
  }
  assert.equal(timesOn('2026-12-20', 'haifa', 'eliyahu').fastEnd, timesOn('2026-12-20', 'haifa', 'eliyahu').night);
  const kippur = timesOn('2026-09-21', 'haifa', 'eliyahu');
  assert.equal(kippur.fastEnd, kippur.set + 35 * MINUTE);
  assert.equal(kippur.fastEnd, kippur.havdalah);
  const friday = timesOn('2026-11-27', 'nyc', 'eliyahu');
  assert.equal(friday.candles, friday.set - 30 * MINUTE);
  const graFriday = timesOn('2026-11-27', 'nyc', 'gra');
  assert.equal(graFriday.candles, graFriday.set - location('nyc').candles * MINUTE);
  const afterDark = timesOn('2026-09-12', 'nyc', 'eliyahu');
  assert.equal(afterDark.candles, solarDay('2026-09-12', location('nyc')).pm(8.5));
  const nearMidnightSun = timesOn('2026-05-15', 'tromso', 'eliyahu');
  assert.ok(Number.isFinite(nearMidnightSun.set));
  assert.equal(nearMidnightSun.night, null);
  assert.equal(nearMidnightSun.shema, null);
  assert.equal(nearMidnightSun.minchaSmall, null);
  assert.equal(nearMidnightSun.plag, null);
});

test('Rav Mordechai Eliyahu agrees with sampled zman.info times within one displayed minute', () => {
  const samples = [
    ['tel-aviv', '2027-05-28', { rise: '05:37', shema: '07:56', set: '19:42', candles: '19:12' }],
    ['haifa', '2026-12-05', { rise: '06:33', noon: '11:33', set: '16:33', havdalah: '17:13' }],
    ['tiberias', '2027-03-13', { rise: '05:50', tefila: '08:57', set: '17:47', havdalah: '18:20' }],
    ['ashdod', '2026-12-05', { rise: '06:32', set: '16:37' }],
  ];
  for (const [id, iso, expected] of samples) {
    const city = location(id);
    const result = timesOn(iso, id, 'eliyahu');
    for (const [field, clock] of Object.entries(expected)) {
      const actual = formatTime(result[field], city.tz);
      close(Date.parse(iso + 'T' + actual + 'Z'), Date.parse(iso + 'T' + clock + 'Z'), 61);
    }
  }
});

test('Rav Mordechai Eliyahu Jerusalem uses the calendar’s seasonal and fixed-minute rules', () => {
  const winter = timesOn('2023-01-07', 'jerusalem', 'eliyahu');
  const summer = timesOn('2023-06-24', 'jerusalem', 'eliyahu');
  for (const [result, tallit, nightfall] of [[winter, 60, 25], [summer, 75, 28]]) {
    close(result.rise - result.tallit, tallit * MINUTE, .001);
    close(result.mincha - result.noon, 30 * MINUTE, .001);
    close(result.night - result.set, nightfall * MINUTE, .001);
    close(result.rt - result.set, 72 * MINUTE, .001);
  }
});

test('Local candle offsets can be overridden and do not change after-dark lighting', () => {
  const city = location('jerusalem');
  assert.equal(city.candles, 40);
  assert.deepEqual(candleChoices(location('tel-aviv')).local, [25, 30]);
  const earlierFriday = date('2026-11-27');
  const afterDark = date('2026-09-12');
  const getCandles = (day, candleOverride) => calculateDay(day, { ...city, candleOverride }, ['eliyahu']).eliyahu.candles;
  close(getCandles(earlierFriday, 20) - getCandles(earlierFriday), 20 * MINUTE, .001);
  assert.equal(getCandles(afterDark, 20), getCandles(afterDark));
});

test('The refraction profile uses apparent-horizon angles and fixed-minute MGA', () => {
  const city = location('jerusalem');
  const iso = '2026-06-21';
  const sun = solarDay(iso, city);
  const result = timesOn(iso, city.id, 'mga-fixed-apparent');
  assert.equal(result.dawn90, sun.apparentAm(18.9712));
  assert.equal(result.dawn, sun.apparentAm(15.2193));
  assert.equal(result.night, sun.apparentPm(3.8217));
  close(result.shema, result.rise + (result.set - result.rise) / 4 - 36 * MINUTE, .001);
});

test('The refraction approximation tracks the ray-tracing reference in three cities', () => {
  // Expected UTC times from the SPA/ray-tracing reference, not from this implementation.
  const fields = ['dawn90', 'dawn', 'rise', 'shema', 'noon', 'set', 'night', 'rt'];
  const samples = [
    ['jerusalem', '2026-11-21', ['02:38:59', '02:57:06', '04:12:41', '06:12:43', '09:24:53', '14:36:50', '14:56:13', '15:52:25']],
    ['bnei-brak', '2026-06-21', ['00:42:29', '01:07:11', '02:35:04', '05:32:46', '09:42:27', '16:49:51', '17:10:41', '18:17:44']],
    ['safed', '2031-03-15', ['02:18:22', '02:36:28', '03:49:09', '06:12:12', '09:46:59', '15:45:20', '16:03:34', '16:58:08']],
  ];
  for (const [city, iso, expected] of samples) {
    const result = timesOn(iso, city, 'mga-fixed-apparent');
    fields.forEach((key, index) => close(result[key], Date.parse(iso + 'T' + expected[index] + 'Z')));
  }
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
