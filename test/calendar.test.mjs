import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDay, completePdfRange, dayNumber, hebrewDate, isoDate, yearMonths } from '../src/calendar.mjs';
import { candleChoices, locations } from '../src/locations.mjs';
import { calculateDay, currentProfileId, formatProfileTime, methodMap, methods, saveCustomMethod } from '../src/methods.mjs';
import { profileFields, usesTerrain, validRule } from '../src/profile-rules.mjs';
import { dateInZone, formatTime, MINUTE, solarDay } from '../src/solar.mjs';
import { terrainProfiles } from '../src/terrain-horizon.mjs';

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
  for (const [id, day] of Object.entries(result)) {
    assert.equal(day.rise, null);
    assert.equal(day.shema, null);
    assert.equal(day.rt, null);
    if (methodMap.get(id).settings.noon === 'transit') assert.ok(Number.isFinite(day.noon));
    else assert.equal(day.noon, null);
  }
});

test('Every built-in profile uses a complete and valid set of rules', () => {
  for (const method of methods) {
    assert.equal(Object.keys(method.settings).length, profileFields.length, method.id);
    for (const { key } of profileFields) assert.ok(validRule(key, method.settings[key]), method.id + '/' + key);
  }
});

test('Published methods have one selectable profile and old settings migrate to it', () => {
  for (const [previous, current] of [
    ['itim-jerusalem', 'itim'], ['itim-bet-shemesh-5785', 'itim'], ['eliyahu', 'eliyahu-rules'],
  ]) {
    assert.equal(currentProfileId(previous), current);
    assert.ok(methods.some(method => method.id === current));
    assert.ok(!methods.some(method => method.id === previous));
  }
  const custom = saveCustomMethod({
    id: 'custom-itim-migrated', base: 'itim-bet-shemesh-5785', name: 'Itim custom',
    rules: { dawn90: 'angle:16.02' },
  });
  assert.equal(custom.base, 'itim');
  assert.equal(methodMap.get(custom.id).settings.dawn90, 'angle:16.02');
});

test('All twelve expanded MGA days preserve their fixed, proportional or angular endpoints', () => {
  const profiles = [
    ...[72, 90, 96, 120].map(minutes => ['mga-' + minutes + 'f', () => minutes * MINUTE]),
    ...[[72, 1 / 10], [90, 1 / 8], [96, 2 / 15], [120, 1 / 6]].map(([minutes, fraction]) =>
      ['mga-' + minutes + 's', sun => (sun.set - sun.rise) * fraction]),
    ...[16.1, 18, 19.8, 26].map(angle => ['mga-angle-' + angle, null, angle]),
  ];
  for (const [id, iso] of [
    ['jerusalem', '2026-03-20'], ['london', '2026-12-21'],
    ['melbourne', '2026-06-21'], ['melbourne', '2026-12-21'],
  ]) {
    const place = location(id);
    const sun = solarDay(iso, place);
    const result = calculateDay(date(iso, id), place, profiles.map(([profile]) => profile));
    for (const [profile, duration, angle] of profiles) {
      const start = duration ? sun.rise - duration(sun) : sun.am(angle);
      const end = duration ? sun.set + duration(sun) : sun.pm(angle);
      assert.ok(Number.isFinite(start) && Number.isFinite(end), id + '/' + profile);
      const values = result[profile];
      close(values.dawn, start, .001);
      close(values.rt, end, .001);
      for (const [field, fraction] of [
        ['shema', 1 / 4], ['tefila', 1 / 3], ['mincha', 13 / 24],
        ['minchaSmall', 19 / 24], ['plag', 43 / 48],
      ]) {
        close(values[field], start + (end - start) * fraction, .001);
      }
      assert.equal(values.night, sun.pm(8.5));
    }
  }
});

test('Custom rules combine independent horizons, offsets, prayer ranges and event times', () => {
  const record = saveCustomMethod({
    id: 'custom-test-mixed', base: 'gra', name: 'Mixed', rules: {
      rise: 'angle:1.37', set: 'elevated', dawn: 'seasonal-horizon:84',
      morningStart: 'fixed-flat:70', morningEnd: 'angle:16', afternoonStart: 'dawn',
      afternoonEnd: 'night', tefila: 'custom-range', tefilaStart: 'angle:18', tefilaEnd: 'fixed-horizon:29',
      plag: 'plag-night-fixed:70',
      night: 'angle:6.5', havdalah: 'fixed-flat:44', 'festival-end': 'angle:9.28',
      'festival-lighting': 'fixed-horizon:60', fastStart: 'angle:17', fast: 'fixed-horizon:24',
      longFast: 'angle:8', kippur: 'fixed-horizon:52', candles: 'before-set:23',
      kippurStart: 'before-flat:33', dawn90: 'angle:Infinity', unrecognized: 'angle:10',
    },
  });
  assert.ok(!Object.hasOwn(record.rules, 'dawn90') && !Object.hasOwn(record.rules, 'unrecognized'));
  assert.equal(methodMap.get(record.id).settings.dawn90, 'angle:19.75');
  assert.equal(usesTerrain(methodMap.get(record.id).settings), false);
  const city = location('jerusalem');
  const on = (iso, place = city, event = {}) => calculateDay(
    { ...date(iso, place.id), ...event }, place, [record.id],
  )[record.id];
  const iso = '2026-11-28';
  const sun = solarDay(iso, city);
  const result = on(iso);
  const rise = sun.am(1.37);
  const set = sun.setHigh;
  const morningStart = sun.rise - 70 * MINUTE;
  assert.equal(result.rise, rise);
  assert.equal(result.set, set);
  close(result.dawn, rise - (set - rise) * 84 / 720, .001);
  close(result.shema, morningStart + (sun.pm(16) - morningStart) / 4, .001);
  const tefilaStart = sun.am(18);
  close(result.tefila, tefilaStart + (set + 29 * MINUTE - tefilaStart) / 3, .001);
  assert.equal(result.plag, sun.pm(6.5) - 70 * MINUTE);
  assert.equal(result.havdalah, sun.set + 44 * MINUTE);
  assert.equal(on(iso, city, { shabbat: false, kind: 'holy' }).havdalah, sun.pm(9.28));
  assert.equal(on(iso, city, { candlesAfterDark: true }).candles, set + 60 * MINUTE);
  assert.equal(on(iso, { ...city, candleOverride: 40 }, { candles: true }).candles, set - 23 * MINUTE);
  const fast = on(iso, city, { kind: 'fast' });
  assert.equal(fast.fastStart, sun.am(17));
  assert.equal(fast.fastEnd, set + 24 * MINUTE);
  assert.equal(on(iso, city, { kind: 'longFast' }).fastEnd, sun.pm(8));
  assert.equal(on(iso, city, { yomKippur: true }).fastEnd, set + 52 * MINUTE);
  assert.equal(on(iso, city, { kippurTomorrow: true }).fastEvening, sun.set - 33 * MINUTE);
});

test('Earliest mincha compares the chosen noon with 6.5 hours on its own daylight horizon', () => {
  const city = location('jerusalem');
  const iso = '2026-06-21';
  const sun = solarDay(iso, city);
  const cases = [
    ['itim', sun.rise, sun.set],
    ['or-hachaim', sun.riseHigh, sun.setHigh],
  ];
  for (const [base, rise, set] of cases) {
    const profile = saveCustomMethod({
      id: 'custom-test-mincha-' + base, base, name: 'Independent noon',
      rules: { noon: 'morning-mid', morningStart: 'fixed-flat:120', morningEnd: 'horizon' },
    });
    const result = timesOn(iso, city.id, profile.id);
    const seasonalMincha = rise + (set - rise) * 6.5 / 12;
    assert.ok(result.noon + 30 * MINUTE < seasonalMincha);
    close(result.mincha, seasonalMincha, .001);
  }
});

test('A selected terrain horizon propagates missing data only to dependent times', () => {
  const record = saveCustomMethod({
    id: 'custom-test-terrain', base: 'gra', name: 'Terrain', rules: { rise: 'terrain:4', dawn: 'seasonal-horizon:72' },
  });
  assert.ok(usesTerrain(methodMap.get(record.id).settings));
  const city = location('jerusalem');
  const iso = '2026-12-01';
  const missing = timesOn(iso, city.id, record.id);
  assert.equal(missing.rise, null);
  assert.equal(missing.dawn, null);
  assert.equal(missing.shema, null);
  assert.equal(missing.tallit, solarDay(iso, city).am(11.5));
  const withTerrain = { ...city, horizon: new Map([[4, Array(360).fill(2)]]) };
  const found = calculateDay(date(iso), withTerrain, [record.id])[record.id];
  assert.equal(found.rise, solarDay(iso, withTerrain).visible(4, true));
  assert.ok(Number.isFinite(found.shema));
});

test('A fractional terrain exclusion and the geometric reference day are independent', () => {
  const rays = Array.from({ length: 720 }, () => [[2300, 700], [2500, 100], [3500, 80]]);
  const horizon = terrainProfiles(100, rays, [2.25, 2.35]);
  const city = location('beit-shemesh');
  const iso = '2024-09-29';
  const sun = solarDay(iso, { ...city, horizon });
  assert.ok(sun.visible(2.25, true) > sun.visible(2.35, true));
  assert.ok(sun.visible(2.25, false) < sun.visible(2.35, false));
  assert.ok(validRule('rise', 'terrain:2.35'));
  assert.equal(sun.visible(2.2, true), null);
  const result = calculateDay(date(iso, city.id), { ...city, horizon: terrainProfiles(100, rays, [2]) },
    ['itim-bet-shemesh-5785'])['itim-bet-shemesh-5785'];
  assert.equal(result.set, sun.set);
  close(result.graShema, sun.rise + (result.set - sun.rise) / 4, .001);
  assert.notEqual(result.rise, sun.rise);
  assert.equal(result.rt, sun.pm(16.02));
  const friday = calculateDay({ ...date(iso, city.id), candles: true }, city, ['itim-bet-shemesh-5785']);
  assert.equal(friday['itim-bet-shemesh-5785'].candles, sun.atElevation(250, false) - 40 * MINUTE);
});

test('Or HaChaim uses the local optical sunrise without changing its astronomical day', () => {
  for (const [id, iso] of [['jerusalem', '2026-06-30'], ['melbourne', '2026-12-25']]) {
    const city = location(id);
    const referenceDay = date(iso, id);
    const withoutTerrain = timesOn(iso, id, 'or-hachaim');
    assert.equal(withoutTerrain.rise, null);
    const skyline = 5;
    const place = { ...city, horizon: new Map([[0, Array(720).fill(skyline)]]) };
    const result = calculateDay(referenceDay, place, ['or-hachaim'])['or-hachaim'];
    const sun = solarDay(iso, place);
    // An elevated ridge refracts the sunlight less than the flat-horizon approximation.
    assert.ok(result.rise > sun.visible(0, true));
    assert.equal(result.dawn, withoutTerrain.dawn);
    assert.equal(result.shema, withoutTerrain.shema);
    const dayLength = sun.setHigh - sun.riseHigh;
    const expandedStart = sun.riseHigh - dayLength / 10;
    const expandedEnd = sun.setHigh + dayLength / 10;
    close(result.dawn, expandedStart, .001);
    close(result.tallit, result.dawn + dayLength / 120, .001);
    close(result.rt, expandedEnd, .001);
    close(result.shema, expandedStart + (expandedEnd - expandedStart) / 4, .001);
    close(result.tefila, sun.riseHigh + dayLength / 3, .001);
    close(result.plag, result.night - dayLength * 75 / 720, .001);
    const fastDay = calculateDay({ ...referenceDay, kind: 'fast' }, place, ['or-hachaim']);
    assert.equal(fastDay['or-hachaim'].fastEnd, sun.setHigh + 20 * MINUTE);
  }
});

test('Or HaChaim misheyakir is relative to the chosen dawn and uses the independent daylight basis', () => {
  const city = location('jerusalem');
  const iso = '2026-12-21';
  const sun = solarDay(iso, city);
  const profile = saveCustomMethod({ id: 'custom-maor-dawn', base: 'or-hachaim', name: 'Maor dawn', rules: { dawn: 'angle:18' } });
  const result = timesOn(iso, city.id, profile.id);
  assert.equal(result.dawn, sun.am(18));
  close(result.tallit, result.dawn + (sun.setHigh - sun.riseHigh) / 120, .001);
});

test('Or HaChaim nightfall uses the displayed sunset and measures minutes by its separate daylight basis', () => {
  const city = location('jerusalem');
  const iso = '2026-12-21';
  const sun = solarDay(iso, city);
  const profile = saveCustomMethod({ id: 'custom-maor-sunset', base: 'or-hachaim', name: 'Maor sunset', rules: { set: 'flat' } });
  const result = timesOn(iso, city.id, profile.id);
  const baseDay = sun.setHigh - sun.riseHigh;
  assert.equal(result.set, sun.set);
  close(result.night, sun.set + baseDay * 13.5 / 720, .001);
  close(result.rt, sun.set + baseDay / 10, .001);
  close(result.graShema, sun.riseHigh + baseDay / 4, .001);
});

test('Or HaChaim starts at twenty minutes for candles and supports the forty-minute Jerusalem option', () => {
  const city = location('jerusalem');
  assert.ok(candleChoices(city, 20).regional.includes(40));
  const iso = '2026-11-27';
  for (const id of ['jerusalem', 'haifa', 'tel-aviv', 'beer-sheva']) {
    const result = timesOn(iso, id, 'or-hachaim');
    assert.equal(result.candles, result.set - 20 * MINUTE);
  }
  const alternative = calculateDay(date(iso, city.id), { ...city, candleOverride: 40 }, ['or-hachaim'])['or-hachaim'];
  assert.equal(alternative.candles, alternative.set - 40 * MINUTE);
});

test('Maaseh Nissim rules apply the published fractions without archival offsets', () => {
  const iso = '2026-06-20';
  const city = location('jerusalem');
  const sun = solarDay(iso, city);
  const result = timesOn(iso, city.id, 'eliyahu-rules');
  assert.equal(result.rise, sun.riseHigh);
  assert.equal(result.set, sun.setHigh);
  assert.equal(result.night, sun.setHigh + 28 * MINUTE);
  close(result.dawn, result.rise - (result.set - result.rise) / 8, .001);
  close(result.tefila, result.dawn + (result.night - result.dawn) / 3, .001);
  close(result.plag, result.night - (result.night - result.dawn) * 1.25 / 12, .001);
  assert.notEqual(timesOn(iso, city.id, 'eliyahu').rise, result.rise);
});

test('Maaseh Nissim places both chatzot times half an hour before the mincha clock time', () => {
  for (const [city, iso] of [['haifa', '2026-01-20'], ['tiberias', '2026-09-22'], ['tel-aviv', '2026-06-20']]) {
    const result = timesOn(iso, city, 'eliyahu-rules');
    close(result.noon, result.rise + (result.set - result.rise) / 2, .001);
    close(result.midnight - 720 * MINUTE, result.mincha - 30 * MINUTE, .001);
  }
});

test('Displayed minute marks are half-minute intervals and Itim horizons keep quarter-minute precision', () => {
  const start = Date.parse('2026-12-02T06:59:00Z');
  const display = (offset, id, method, seconds = false) =>
    formatProfileTime(start + offset * 1000, 'UTC', seconds, id, method);
  assert.equal(display(29.99, 'shema', 'gra'), '06:59.');
  assert.equal(display(30, 'shema', 'gra'), '06:59:');
  assert.equal(display(59.99, 'shema', 'gra'), '06:59:');
  assert.equal(display(37, 'shema', 'gra', true), '06:59:37');
  assert.equal(display(41, 'rise', 'itim-jerusalem'), '06:59:45');
  assert.equal(display(41, 'shema', 'itim-jerusalem'), '06:59:');
  assert.equal(display(21, 'rtFixed', 'itim'), '06:59.');
  assert.equal(display(52, 'rt-elevated-72', 'itim'), '06:59:');
  assert.equal(display(56, 'rtFixed', 'itim-jerusalem'), '07:00');
  assert.equal(display(53, 'night-fixed-20', 'itim'), '07:00');
  const city = location('jerusalem');
  const candles = (offset, afterDark, place) =>
    formatProfileTime(start + offset * 1000, 'UTC', false, 'candles', 'itim', afterDark, place);
  assert.equal(candles(44, false, city), '06:59:');
  assert.equal(candles(56, false, city), '07:00');
  assert.equal(candles(56, true, city), '06:59:');
  assert.equal(candles(56, false, { ...city, candleOverride: 25.5 }), '06:59:');
});

test('Chabad uses published visible horizons and applies true horizons to proportional hours', () => {
  const city = location('jerusalem');
  const iso = '2026-03-21';
  const sun = solarDay(iso, city);
  const result = timesOn(iso, city.id, 'tanya');
  const start = sun.am(1.583), end = sun.pm(1.583);
  assert.equal(result.rise, sun.rise);
  assert.equal(result.set, sun.set);
  assert.equal(result.dawn, sun.am(16.9));
  assert.equal(result.tallit, sun.am(10.2));
  assert.equal(result.night, sun.pm(6));
  close(result.shema, start + (end - start) / 4, .001);
  close(result.mincha, start + (end - start) * 6.5 / 12, .001);
  close(result.noon, (start + end) / 2, .001);
  // Published Chabad of Baka calendar for March 20–21, 2026.
  assert.equal(formatTime(result.havdalah, city.tz), '18:27');
  const friday = timesOn('2026-03-20', city.id, 'tanya');
  close(friday.candles, Date.parse('2026-03-20T17:11:00+02:00'), 90);
  const london = location('london');
  const midsummer = '2026-06-21';
  const londonSun = solarDay(midsummer, london);
  assert.equal(londonSun.am(16.9), null);
  close(timesOn(midsummer, 'london', 'tanya').dawn,
    (solarDay('2026-06-20', london).pm(1.583) + londonSun.am(1.583)) / 2, .001);
});

test('Ateret Torah uses distinct Israel and diaspora endpoints only for the proportional day', () => {
  for (const [id, offset] of [['jerusalem', 25], ['nyc', 40]]) {
    const city = location(id);
    const iso = '2026-11-28';
    const result = timesOn(iso, id, 'ateret');
    const sun = solarDay(iso, city);
    const dawn = sun.rise - (sun.set - sun.rise) / 10;
    const end = sun.set + offset * MINUTE;
    close(result.shema, dawn + (end - dawn) / 4, .001);
    close(result.mincha, dawn + (end - dawn) * 6.5 / 12, .001);
    assert.equal(result.havdalah, sun.pm(8.5));
  }
});

test('Ateret Torah omits afternoon times computed beyond sunset on short winter days', () => {
  const city = location('tromso');
  for (const [iso, minchaSmallAvailable] of [['2026-01-17', false], ['2026-01-22', true]]) {
    const sun = solarDay(iso, city);
    const result = timesOn(iso, city.id, 'ateret');
    const start = sun.rise - (sun.set - sun.rise) / 10;
    const dayLength = sun.set + 40 * MINUTE - start;
    assert.ok(Number.isFinite(sun.rise) && Number.isFinite(sun.set));
    close(result.mincha, start + dayLength * 13 / 24, .001);
    assert.ok(start + dayLength * 43 / 48 > sun.set);
    assert.equal(result.plag, null);
    if (minchaSmallAvailable) {
      const expected = start + dayLength * 19 / 24;
      assert.ok(expected <= sun.set);
      close(result.minchaSmall, expected, .001);
    } else {
      assert.ok(start + dayLength * 19 / 24 > sun.set);
      assert.equal(result.minchaSmall, null);
    }
  }
});

test('When Erev Pesach is Shabbat, the calendar puts burning on Friday and eating on Shabbat', () => {
  const friday = date('2025-04-11');
  const shabbat = date('2025-04-12');
  assert.equal(friday.chametzEat, false);
  assert.equal(friday.chametzBurn, true);
  assert.equal(shabbat.chametzEat, true);
  assert.equal(shabbat.chametzBurn, false);
  assert.equal(timesOn(friday.iso, 'jerusalem', 'gra').chametzEat, null);
  assert.equal(timesOn(shabbat.iso, 'jerusalem', 'gra').chametzBurn, null);
});
