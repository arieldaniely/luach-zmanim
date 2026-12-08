import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalAirTemperature } from '../src/climate-temperature.mjs';
import { communityObservationPlace, communitySolarDay } from '../src/community-solar.mjs';
import { calendarDay, completePdfRange, dayNumber, fullMonthRange, hebrewDate, isoDate, monthPages, parseCalendarDate, yearMonths } from '../src/calendar.mjs';
import { candleChoices, locations } from '../src/locations.mjs';
import { calculateDay, calendarTimeSelection, communityCalendarTimes, currentProfileId, defaultTimes, formatProfileTime, methodMap, methods, saveCustomMethod, selectableMethods, timeMap } from '../src/methods.mjs';
import { profileFields, usesTerrain, validRule } from '../src/profile-rules.mjs';
import { dateInZone, formatTime, horizonRefraction, MINUTE, solarDay } from '../src/solar.mjs';
import { rasterHorizon, terrainProfiles, terrainSurvey, terrainTileSample } from '../src/terrain-horizon.mjs';

const location = id => locations.find(place => place.id === id);
const date = (iso, id = 'jerusalem') => calendarDay(dayNumber(iso), location(id));
const timesOn = (iso, id, method) => calculateDay(date(iso, id), location(id), [method])[method];
const close = (actual, expected, tolerance = 25) =>
  assert.ok(Math.abs(actual - expected) < tolerance * 1000, `${actual} differs from ${expected}`);

test('Display defaults include both opinions and saved time choices migrate', () => {
  const expected = ['dawn', 'tallit', 'rise', 'mgaShema', 'graShema', 'mgaTefila', 'graTefila',
    'noon', 'mincha', 'minchaSmall', 'plag', 'set', 'night', 'rt'];
  assert.deepEqual(defaultTimes, expected);
  assert.deepEqual(calendarTimeSelection(), expected);
  assert.deepEqual(calendarTimeSelection(['tallit', 'rise', 'shema', 'set', 'night', 'candles', 'havdalah', 'havdalahRt']), expected);
  assert.deepEqual(calendarTimeSelection(['shema', 'graShema', 'set', 'tefila', 'candles']),
    ['mgaShema', 'graShema', 'set', 'mgaTefila', 'graTefila', 'candles']);
});

test('Every profile provides separate Magen Avraham and Gra deadlines', () => {
  const day = date('2026-12-06');
  const values = calculateDay(day, location('jerusalem'), methods.map(method => method.id), defaultTimes);
  for (const [id, result] of Object.entries(values)) {
    for (const field of ['mgaShema', 'graShema', 'mgaTefila', 'graTefila']) {
      assert.ok(Number.isFinite(result[field]), `${id} ${field}`);
    }
    assert.ok(result.mgaShema < result.graShema, id);
    assert.ok(result.mgaTefila < result.graTefila, id);
  }
  for (const result of [values.gra, values.tanya]) {
    close(result.mgaShema, result.graShema - 36 * MINUTE, .001);
    close(result.mgaTefila, result.graTefila - 24 * MINUTE, .001);
  }
  const dawn = values['or-hachaim'].dawn;
  const expandedDay = values['or-hachaim'].rt - dawn;
  close(values['or-hachaim'].mgaShema, dawn + expandedDay / 4, .001);
  close(values['or-hachaim'].mgaTefila, dawn + expandedDay / 3, .001);
  assert.equal(values['or-hachaim'].graTefila, values['or-hachaim'].tefila);
});

test('Community calendar uses the local horizon while keeping proportional Gra hours in the plane', () => {
  const id = 'ofek-local';
  const { settings } = methodMap.get(id);
  const iso = '2026-12-04';
  assert.ok(selectableMethods().some(method => method.id === id));
  assert.equal(currentProfileId('itim'), id);
  assert.ok(communityCalendarTimes.every(field => timeMap.has(field)));
  const custom = { ...location('jerusalem'), id: 'custom', cityId: 'jerusalem' };
  const telAviv = location('tel-aviv');
  const unmapped = location('london');
  assert.equal(usesTerrain(settings, custom), true);
  assert.equal(usesTerrain(settings, unmapped), false);
  for (const [place, exclusion, elevated, minutes] of [[custom, 25, true, 40], [telAviv, 1, false, 22]]) {
    const horizon = new Map([[1, Array(720).fill(4)], [25, Array(720).fill(2)]]);
    const eyeHeights = new Set();
    horizon.atEyeHeight = height => {
      eyeHeights.add(height);
      return horizon;
    };
    const site = { ...place, horizon, communityHorizon: horizon };
    const sun = solarDay(iso, site);
    const calculated = calculateDay(calendarDay(dayNumber(iso), site), site, [id, 'gra'],
      ['rise-flat', 'set-flat', 'set-elevated', 'dawn-angle-90', 'tallit-angle-11.5', 'night-645', 'shema-mga-90']);
    const result = calculated[id];
    assert.ok(Number.isFinite(result.rise));
    assert.deepEqual([...eyeHeights], [1.5]);
    const observer = communityObservationPlace(site);
    const temperature = normalAirTemperature(observer, dayNumber(iso), true);
    const communitySun = communitySolarDay(solarDay(iso, observer, temperature), observer, temperature);
    assert.equal(result.rise, communitySun.visible(exclusion, true, true));
    assert.equal(result.dawn, result['dawn-angle-90']);
    assert.equal(result.tallit, result['tallit-angle-11.5']);
    assert.equal(result.night, result['night-645']);
    assert.equal(result.mgaShema, result['shema-mga-90']);
    assert.equal(result.set, elevated ? result['set-elevated'] : result['set-flat']);
    assert.equal(result.candles, result.set - minutes * MINUTE);
    assert.equal(result.graShema, result['rise-flat'] + (result['set-flat'] - result['rise-flat']) / 4);
    assert.equal(calculated.gra['set-flat'], sun.set);
    close(result.noon, sun.noon, 10);
  }
  const shabbat = '2026-12-05';
  const result = timesOn(shabbat, 'tel-aviv', id);
  assert.equal(result.havdalahRt, result.set + 72 * MINUTE);
});

test('Monthly climate normals interpolate across years, hemispheres and longitudes', () => {
  const temperature = (place, iso) => normalAirTemperature(place, dayNumber(iso));
  const north = location('jerusalem');
  const south = location('sydney');
  const january = '2026-01-16';
  const july = '2026-07-16';
  assert.equal(temperature({ lat: 88.542, lon: 0 }, january), -31);
  assert.ok(temperature(north, july) > temperature(north, january));
  assert.ok(temperature(south, july) < temperature(south, january));
  assert.equal(temperature({ lat: -15, lon: -1 }, july), temperature({ lat: -15, lon: 359 }, july));
  assert.ok(Math.abs(temperature(north, '2025-12-31') - temperature(north, '2026-01-01')) < 1);
});

test('Climate changes optical crossings without changing geometric twilight', () => {
  const iso = '2026-07-16';
  const place = communityObservationPlace(location('jerusalem'));
  const temperature = normalAirTemperature(place, dayNumber(iso), true);
  const standard = communitySolarDay(solarDay(iso, place), place);
  const climate = communitySolarDay(solarDay(iso, place, temperature), place, temperature);
  const times = calculateDay(date(iso), place, ['ofek-local'], ['rise-flat'])['ofek-local'];
  assert.ok(climate.rise > standard.rise);
  assert.ok(climate.set < standard.set);
  assert.ok(climate.setHigh < standard.setHigh);
  assert.notEqual(climate.apparentAm(18.971), standard.apparentAm(18.971));
  assert.equal(climate.am(19.75), standard.am(19.75));
  assert.equal(times['rise-flat'], climate.rise);
});

test('Community astronomical times depend on the site coordinates rather than its ID', () => {
  const place = location('jerusalem');
  const otherId = { ...communityObservationPlace(place), id: 'custom', cityId: place.id };
  const fields = ['rise-flat', 'set-flat', 'set-elevated', 'dawn', 'noon', 'graShema', 'mgaShema', 'mincha'];
  for (const iso of ['2026-04-15', '2026-06-24', '2026-09-30', '2026-12-05']) {
    const first = calculateDay(date(iso), place, ['ofek-local'], fields)['ofek-local'];
    const second = calculateDay(date(iso), otherId, ['ofek-local'], fields)['ofek-local'];
    for (const key of fields) {
      assert.ok(Number.isFinite(first[key]), key);
      assert.equal(first[key], second[key], key);
    }
  }
  assert.equal(timesOn('2026-06-21', 'tromso', 'ofek-local').rise, null);
  assert.equal(timesOn('2026-06-21', 'tromso', 'ofek-local').dawn, null);
});

test('Community rounding keeps fixed sunset offsets and uses column-specific strict directions', () => {
  const minute = Date.parse('2026-08-12T18:30:00Z');
  const display = (field, offset, strict = false) =>
    formatProfileTime(minute + offset * 1000, 'UTC', false, field, 'ofek-local', false, undefined, strict);
  assert.equal(display('set-flat', 54), '18:31:00');
  assert.equal(display('night-fixed-20', 54), '18:31');
  assert.equal(display('night-fixed-20', 54, true), '18:30');
  assert.equal(display('rtFixed', 54, true), '18:31');
  assert.equal(display('plag', 54, true), '18:31');
  assert.equal(formatProfileTime(minute + 54_875, 'UTC', true, 'noon', 'ofek-local'), '18:30:54');
  assert.equal(formatProfileTime(minute + 54_875, 'UTC', true, 'noon', 'gra'), '18:30:55');
});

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

test('Monthly pages keep exact inclusive dates across civil and Hebrew year boundaries', () => {
  const ends = (system, first, last) => monthPages(system, dayNumber(first), dayNumber(last))
    .map(({ start, end }) => [isoDate(start), isoDate(end)]);
  assert.deepEqual(ends('gregorian', '2026-12-30', '2027-02-02'), [
    ['2026-12-30', '2026-12-31'], ['2027-01-01', '2027-01-31'], ['2027-02-01', '2027-02-02'],
  ]);
  assert.deepEqual(ends('hebrew', '2026-09-10', '2026-09-13'), [
    ['2026-09-10', '2026-09-11'], ['2026-09-12', '2026-09-13'],
  ]);
  assert.deepEqual(ends('gregorian', '2028-02-29', '2028-02-29'), [['2028-02-29', '2028-02-29']]);
  assert.equal(parseCalendarDate('2028-02-29'), dayNumber('2028-02-29'));
  assert.ok(Number.isNaN(parseCalendarDate('2027-02-29')));
});

test('PDF monthly ranges expand to complete Gregorian and Hebrew months', () => {
  const civil = fullMonthRange('gregorian', dayNumber('2026-12-30'), dayNumber('2027-02-02'));
  assert.deepEqual([isoDate(civil.start), isoDate(civil.end)], ['2026-12-01', '2027-02-28']);
  const hebrew = fullMonthRange('hebrew', dayNumber('2026-09-10'), dayNumber('2026-09-13'));
  assert.deepEqual([isoDate(hebrew.start), isoDate(hebrew.end)], ['2026-08-14', '2026-10-11']);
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
  const festival = timesOn('2026-09-13', 'jerusalem', 'eliyahu');
  assert.equal(festival.havdalahRt, festival.set + 72 * MINUTE);
  assert.equal(timesOn('2026-09-12', 'jerusalem', 'eliyahu').havdalahRt, null);
  assert.equal(timesOn('2026-11-27', 'jerusalem', 'eliyahu').havdalahRt, null);
});

test('The terrain profile anchors fixed Rabbeinu Tam to its own sunset', () => {
  for (const city of ['jerusalem', 'tel-aviv']) {
    const place = location(city);
    const iso = '2026-12-05';
    const result = timesOn(iso, city, 'terrain-day');
    const sun = solarDay(iso, place);
    assert.equal(result.set, sun.setHigh);
    assert.equal(result.havdalahRt, result.set + 72 * MINUTE);
    assert.equal(result.rt, sun.pm(16));
  }
});

test('Calculated visible-sunrise columns use ridge refraction when a source value is unavailable', () => {
  // Mapzen Terrarium skyline from the catalog point, 1.7 m above terrain.
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/merkaz-shapira-horizon.json', import.meta.url), 'utf8'));
  const horizon = new Map();
  for (const { distances, angles } of fixture.profiles) {
    const skyline = Array(360 / fixture.bearingStep).fill(NaN);
    skyline.splice(fixture.firstBearing / fixture.bearingStep, angles.length, ...angles);
    for (const distance of distances) horizon.set(distance, skyline);
  }
  const place = location('il-1098');
  const day = date(fixture.date, place.id);
  const display = (instant, id) => formatProfileTime(instant, place.tz, false, id, 'terrain-day');

  const ids = [...horizon.keys()].filter(distance => distance <= 30).map(distance => 'rise-visible-' + distance);
  const values = calculateDay(day, { ...place, horizon }, ['gra'], ids).gra;
  for (const id of ids) assert.equal(display(values[id], id), '06:33:15', id);

  const distantIds = [35, 40, 45, 50, 55].map(distance => 'rise-visible-' + distance);
  const distantValues = calculateDay(day, { ...place, horizon }, ['gra'], distantIds).gra;
  const displayed = distantIds.map(id => display(distantValues[id], id));
  assert.deepEqual(displayed, ['06:33:15', '06:32:30', '06:31:45', '06:29:15', '06:27:30']);
  for (let index = 1; index < distantIds.length; index++) {
    assert.ok(distantValues[distantIds[index]] <= distantValues[distantIds[index - 1]]);
  }
  const next = date('2026-12-06', place.id);
  const fallback = calculateDay(next, { ...place, horizon }, ['terrain-day'], ['rise-visible-50'])['terrain-day'];
  const sun = solarDay(next.iso, { ...place, horizon });
  assert.ok(Number.isFinite(fallback.rise));
  assert.ok(Number.isFinite(fallback['rise-visible-50']));
  assert.equal(fallback.rise, sun.visible(0, true, true) ?? sun.rise);
  assert.equal(fallback['rise-visible-50'], sun.visible(50, true, true));
});

test('Jerusalem offers the Moab sunrise both as a time column and a profile rule', () => {
  const iso = '2026-12-05';
  const horizon = new Map([[25, Array(720).fill(1)]]);
  const place = { ...location('jerusalem'), horizon };
  const selected = saveCustomMethod({
    id: 'custom-test-jerusalem-moab', base: 'gra', name: 'Moab',
    rules: { rise: 'jerusalem-moab', daylightRise: 'jerusalem-moab' },
  });
  const settings = methodMap.get(selected.id).settings;
  const result = calculateDay(date(iso), place, ['terrain-day', selected.id], ['rise-moab']);
  const expected = solarDay(iso, place).visible(25, true, true);
  assert.equal(result['terrain-day']['rise-moab'], expected);
  assert.equal(result['terrain-day'].rise, solarDay(iso, place).rise);
  assert.equal(result[selected.id].rise, expected);
  assert.equal(usesTerrain(settings, place), true);
  const other = { ...location('il-1098'), horizon };
  const elsewhere = calculateDay(date(iso, other.id), other, [selected.id], ['rise-moab'])[selected.id];
  assert.equal(elsewhere['rise-moab'], null);
  assert.equal(elsewhere.rise, null);
  assert.equal(usesTerrain(settings, other), false);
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

test('Saved custom settings use the resolved base profile', () => {
  assert.equal(currentProfileId('eliyahu'), 'eliyahu-rules');
  assert.deepEqual(selectableMethods(), methods);
  const custom = saveCustomMethod({
    id: 'custom-terrain-dawn', base: 'terrain-day', name: 'Terrain dawn',
    rules: { dawn90: 'angle:16.02' },
  });
  assert.equal(custom.base, 'terrain-day');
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
    ['terrain-day', sun.rise, sun.set],
    ['or-hachaim', sun.riseHigh - 50_000, sun.setHigh - 15_000],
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
  const result = calculateDay(date(iso, city.id), { ...city, horizon },
    ['terrain-day'], ['set-flat'])['terrain-day'];
  assert.equal(result.set, sun.setHigh);
  close(result.graShema, sun.rise + (sun.set - sun.rise) / 4, .001);
});

test('A terrain exclusion samples the skyline at the cutoff instead of skipping to the next point', () => {
  const high = [49_900, 1_000];
  const low = [50_100, 100];
  const [from, to] = terrainProfiles(53, [[high], [low]], [0]).get(0);
  const [atCutoff, pastCutoff] = terrainProfiles(53, [[high, low], [[50_000, 1_000], low]], [50]).get(50);
  assert.ok(Math.abs(atCutoff - (from + to) / 2) < 1e-10);
  assert.ok(pastCutoff > atCutoff);
  assert.ok(atCutoff > to);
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
    const baseRise = sun.riseHigh - (id === 'jerusalem' ? 50_000 : 0);
    const baseSet = sun.setHigh - (id === 'jerusalem' ? 15_000 : 0);
    const dayLength = baseSet - baseRise;
    const expandedStart = baseRise - dayLength / 10;
    const expandedEnd = baseSet + dayLength / 10;
    close(result.dawn, expandedStart, .001);
    close(result.tallit, result.dawn + dayLength / 120, .001);
    close(result.rt, expandedEnd, .001);
    close(result.shema, expandedStart + (expandedEnd - expandedStart) / 4, .001);
    close(result.tefila, baseRise + dayLength / 3, .001);
    close(result.plag, result.night - dayLength * 75 / 720, .001);
    const fastDay = calculateDay({ ...referenceDay, kind: 'fast' }, place, ['or-hachaim']);
    assert.equal(fastDay['or-hachaim'].fastEnd, baseSet + 20 * MINUTE);
  }
});

test('Or HaChaim misheyakir is relative to the chosen dawn and uses the independent daylight basis', () => {
  const city = location('jerusalem');
  const iso = '2026-12-21';
  const sun = solarDay(iso, city);
  const profile = saveCustomMethod({ id: 'custom-maor-dawn', base: 'or-hachaim', name: 'Maor dawn', rules: { dawn: 'angle:18' } });
  const result = timesOn(iso, city.id, profile.id);
  assert.equal(result.dawn, sun.am(18));
  const baseline = timesOn(iso, city.id, 'or-hachaim');
  close(result.tallit - result.dawn, baseline.tallit - baseline.dawn, .001);
});

test('Or HaChaim nightfall uses the displayed sunset and measures minutes by its separate daylight basis', () => {
  const city = location('jerusalem');
  const iso = '2026-12-21';
  const sun = solarDay(iso, city);
  const profile = saveCustomMethod({ id: 'custom-maor-sunset', base: 'or-hachaim', name: 'Maor sunset', rules: { set: 'flat' } });
  const result = timesOn(iso, city.id, profile.id);
  const baseline = timesOn(iso, city.id, 'or-hachaim');
  const baseDay = (baseline.rt - baseline.dawn) / 1.2;
  assert.equal(result.set, sun.set);
  close(result.night, sun.set + baseDay * 13.5 / 720, .001);
  close(result.rt, sun.set + baseDay / 10, .001);
  assert.equal(result.graShema, baseline.graShema);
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

test('New calendar profiles apply their independent horizon and halachic rules', () => {
  const city = location('jerusalem');
  const summer = '2027-06-21';
  const winter = '2026-12-05';
  for (const iso of [summer, winter]) {
    const sun = solarDay(iso, city);
    const kisse = timesOn(iso, city.id, 'kisse-rahamim');
    const length = kisse.set - kisse.rise;
    close(kisse.dawn, kisse.rise - Math.max(72 * MINUTE, length / 10), .001);
    close(kisse.plag, kisse.set - length * 1.25 / 12, .001);
    close(kisse.rt, kisse.set + 72 * MINUTE, .001);
    const skyview = timesOn(iso, city.id, 'skyview');
    assert.equal(skyview.rise, sun.rise);
    assert.equal(skyview.set, sun.setHigh);
    assert.equal(skyview.dawn, sun.am(19.75));
    close(skyview.graShema, sun.rise + (sun.set - sun.rise) / 4, .001);
    const sepharad = timesOn(iso, city.id, 'skyview-sepharad');
    assert.equal(sepharad.mincha, sepharad.noon + 30 * MINUTE);
    const yeshiva = timesOn(iso, city.id, 'yeshiva');
    assert.equal(yeshiva.fastEnd, null);
    close(yeshiva.night, sun.set + Math.max(18 * MINUTE, (sun.set - sun.rise) / 40), .001);
    const place = { ...city, horizon: new Map([[0, Array(720).fill(4)]]) };
    const result = calculateDay(date(iso), place, ['tukoczinsky']).tukoczinsky;
    assert.equal(result.rise, solarDay(iso, place).visible(0, true, true));
    close(result.graShema, result.rise + (result.set - result.rise) / 4, .001);
  }
});

test('Published calendar samples stay within the verified display tolerances', () => {
  const samples = JSON.parse(readFileSync(new URL('./fixtures/zmanim-reference-samples.json', import.meta.url)));
  const seconds = clock => {
    const [hours, minutes, remaining = 0] = clock.split(':').map(Number);
    return hours * 3600 + minutes * 60 + remaining;
  };
  for (const { profile, rows, toleranceSeconds, columnToleranceSeconds = {} } of samples) {
    if (!['or-hachaim', 'or-hachaim-karvenu', 'eliyahu-online', 'skyview'].includes(profile)) continue;
    for (const { city, date: iso, values } of rows) {
      const place = location(city);
      const day = date(iso, city);
      const result = calculateDay(day, place, [profile])[profile];
      for (const [field, expected] of Object.entries(values)) {
        const actual = formatProfileTime(result[field], place.tz, false, field, profile, day.candlesAfterDark, place);
        const maxDifference = columnToleranceSeconds[field] ?? toleranceSeconds;
        assert.ok(Math.abs(seconds(actual) - seconds(expected)) <= maxDifference,
          `${profile} ${city} ${iso} ${field}: ${actual} vs ${expected}`);
      }
    }
  }
});

test('Displayed minute marks are half-minute intervals and terrain horizons keep quarter-minute precision', () => {
  const start = Date.parse('2026-12-02T06:59:00Z');
  const display = (offset, id, method, seconds = false) =>
    formatProfileTime(start + offset * 1000, 'UTC', seconds, id, method);
  assert.equal(display(29.99, 'shema', 'gra'), '06:59.');
  assert.equal(display(30, 'shema', 'gra'), '06:59:');
  assert.equal(display(59.99, 'shema', 'gra'), '06:59:');
  assert.equal(display(37, 'shema', 'gra', true), '06:59:37');
  assert.equal(display(41, 'rise', 'terrain-day'), '06:59:45');
  assert.equal(display(41, 'shema', 'terrain-day'), '06:59:');
  assert.equal(display(21, 'rtFixed', 'terrain-day'), '06:59.');
  assert.equal(display(52, 'rt-elevated-72', 'terrain-day'), '06:59:');
  assert.equal(display(56, 'rtFixed', 'terrain-day'), '07:00');
  assert.equal(display(53, 'night-fixed-20', 'terrain-day'), '07:00');
  const city = location('jerusalem');
  const candles = (offset, afterDark, place) =>
    formatProfileTime(start + offset * 1000, 'UTC', false, 'candles', 'terrain-day', afterDark, place);
  assert.equal(candles(44, false, city), '06:59:');
  assert.equal(candles(56, false, city), '07:00');
  assert.equal(candles(56, true, city), '06:59:');
  assert.equal(candles(56, false, { ...city, candleOverride: 25.5 }), '06:59:');
});

test('Calendar rounding modes override the profile and operate on the local minute', () => {
  const base = Date.parse('2026-12-05T06:59:00Z');
  const print = (mode, seconds, id = 'graShema', method = 'eliyahu-online') =>
    formatProfileTime(base + seconds * 1000, 'UTC', false, id, method, false, location('jerusalem'), mode);
  assert.equal(print('default', 37), '06:59:');
  assert.equal(print('default', 37, 'rise-next-flat'), '06:59:30');
  assert.equal(print('default', 52.5, 'set'), '07:00:00');
  assert.equal(print('seconds', 59.75), '06:59:59');
  assert.equal(print('minute-start-marks', 29.999, 'set'), '06:59.');
  assert.equal(print('minute-start-marks', 30), '06:59:');
  assert.equal(print('minute-start', 59.999), '06:59');
  assert.equal(print('minute-end', 0), '06:59');
  assert.equal(print('minute-end', 0.001), '07:00');
  assert.equal(print('nearest-minute', 29.999), '06:59');
  assert.equal(print('nearest-minute', 30), '07:00');
  assert.equal(print('nearest-five-seconds', 37.5), '06:59:40');
  assert.equal(print('nearest-quarter-minute', 37.5), '06:59:45');
  assert.equal(print('le-chumra', 59, 'graShema'), '06:59');
  assert.equal(print('le-chumra', 1, 'havdalah'), '07:00');
  assert.equal(print('profile', 37), '07:00');
  const historic = Date.parse('1910-06-21T03:00:00Z');
  assert.equal(formatProfileTime(historic, 'Asia/Jerusalem', false, 'set', 'gra', false, null, 'default'), '05:20:45');
});

test('Sunset offset modes retain the displayed gap when the sunset rounds into the next minute', () => {
  const sunset = Date.parse('2026-12-05T16:43:55Z');
  const city = { ...location('jerusalem'), candleOverride: 20 };
  const print = (mode, id, offset = 0, afterDark = false, method = 'gra') =>
    formatProfileTime(sunset + offset * MINUTE, 'UTC', false, id, method, afterDark, city, mode);
  for (const mode of ['sunset-offsets', 'sunset-offsets-marks']) {
    assert.equal(print(mode, 'set'), '16:44:00');
    assert.equal(print(mode, 'candles', -20), '16:24');
    assert.equal(print(mode, 'rt', 72), '17:56');
    assert.equal(print(mode, 'havdalahRt', 72), '17:56');
  }
  assert.equal(print('sunset-offsets', 'graShema'), '16:43');
  assert.equal(print('sunset-offsets-marks', 'graShema'), '16:43:');
  assert.equal(print('sunset-offsets-marks', 'candles', 50, true), '17:33:');
  assert.equal(print('sunset-offsets-marks', 'rt', 72, false, 'terrain-day'), '17:55:');
  assert.equal(print('default', 'rt', 72), '17:55:');
});

test('Profile rounding retains each selected method’s rule, including a custom override', () => {
  const city = location('jerusalem');
  const minute = Date.parse('2026-12-05T06:59:00Z');
  const custom = saveCustomMethod({
    id: 'custom-rounding-display', base: 'gra', name: 'Custom rounding', rules: { rounding: 'nearest-minute' },
  });
  const print = (method, time, seconds) =>
    formatProfileTime(minute + seconds * 1000, 'UTC', false, time, method, false, city, 'profile');
  assert.equal(print('gra', 'rise', 41), '06:59:');
  assert.equal(print('terrain-day', 'rise', 41), '06:59:45');
  assert.equal(print('or-hachaim-karvenu', 'rise', 41), '07:00');
  assert.equal(print('or-hachaim', 'set', 41), '06:59:30');
  assert.equal(print('or-hachaim', 'dawn', 41), '06:59');
  assert.equal(print('or-hachaim', 'night', 1), '07:00');
  assert.equal(print('yeshiva', 'shema', 41), '06:59');
  assert.equal(print('yeshiva', 'night', 1), '07:00');
  assert.equal(print(custom.id, 'rise', 41), '07:00');
  assert.equal(print('gra', 'rise', 41), '06:59:');
});

test('The strict display applies defined rounding directions and preserves the previous formatting of other times', () => {
  const minute = Date.parse('2026-12-05T06:59:00Z');
  const print = (seconds, field, method = 'terrain-day', chumra = true, exact = false) =>
    formatProfileTime(minute + seconds * 1000, 'UTC', exact, field, method, false, location('jerusalem'), chumra);
  for (const field of ['mgaShema', 'graTefila', 'set', 'candles', 'fastStart']) {
    assert.equal(print(55, field), '06:59', field);
  }
  for (const field of ['rise', 'dawn', 'tallit', 'mincha', 'minchaSmall', 'plag', 'night', 'havdalahRt']) {
    assert.equal(print(1, field), '07:00', field);
    assert.equal(print(0, field), '06:59', field);
  }
  assert.equal(print(55, 'dawn', 'gra'), '07:00');
  assert.equal(print(55, 'dawn', 'gra', false), '06:59:');
  assert.equal(print(55, 'mgaShema', 'or-hachaim-karvenu'), '06:59');
  assert.equal(print(1, 'havdalah', 'eliyahu-online'), '07:00');
  for (const method of ['terrain-day', 'gra', 'or-hachaim-karvenu']) {
    for (const field of ['noon', 'midnight', 'middle-watch']) {
      assert.equal(print(55, field, method), print(55, field, method, false));
    }
  }
  assert.equal(print(55, 'noon'), '06:59:');
  assert.equal(print(15, 'midnight', 'gra'), '06:59.');
  assert.equal(print(55, 'dawn', 'terrain-day', true, true), '06:59:55');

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

test('Optical horizon refraction stays bounded for negative angles and scales with elevation', () => {
  const seaZero = horizonRefraction(0, 0);
  assert.ok(seaZero > 0.55 && seaZero < 0.59);
  // Negative skyline angles must not blow up or turn negative.
  assert.equal(horizonRefraction(-1.5, 0), seaZero);
  assert.equal(horizonRefraction(-10, 0), seaZero);
  // Higher observer elevation has lower atmospheric pressure and therefore less refraction.
  assert.ok(horizonRefraction(0, 800) < seaZero);
  assert.ok(horizonRefraction(5, 2000) < horizonRefraction(5, 0));
});

test('Terrain survey extends beyond 110 km for high-elevation sites', () => {
  const lowSurvey = terrainSurvey(location('tel-aviv'));
  const highSurvey = terrainSurvey(location('mexico-city'));
  assert.equal(lowSurvey.maxDistance, 110_000);
  assert.ok(highSurvey.maxDistance > 150_000);
});

test('Raster skyline finds a single terrain pixel between coarse samples across the antimeridian', () => {
  const place = { lat: 0, lon: 179.99 };
  const zoom = 11;
  const tiles = new Map();
  for (const [distance, height] of [[14_500, 300], [20_000, 0]]) {
    const bearing = 89.9 * Math.PI / 180;
    const arc = distance / 6_371_000;
    const latitude = Math.asin(Math.sin(arc) * Math.cos(bearing)) * 180 / Math.PI;
    const longitude = place.lon + Math.atan2(Math.sin(bearing) * Math.sin(arc), Math.cos(arc)) * 180 / Math.PI;
    const [key, index] = terrainTileSample(latitude, longitude, zoom);
    if (!tiles.has(key)) tiles.set(key, new Uint8Array(256 * 256 * 4));
    const encoded = height + 32_768;
    tiles.get(key).set([encoded >> 8, encoded & 255, 0, 255], index);
  }
  const horizon = rasterHorizon(place, zoom, tiles, 25_000, 20);
  assert.ok(horizon.angleAt(89.9, 0) > 1);
  assert.ok(horizon.angleAt(89.9, 14.6) < 0);
  assert.ok(Number.isNaN(horizon.angleAt(90.5, 0)));
});

test('Le-chumra rounding floors deadlines, ceils starts/exits, and handles pre-1918 sub-minute offsets', () => {
  const chumra = saveCustomMethod({
    id: 'custom-test-chumra', base: 'gra', name: 'Chumra', rules: { rounding: 'le-chumra' },
  });
  const base = Date.parse('2026-12-02T06:59:00Z');
  assert.equal(formatProfileTime(base + 45_000, 'UTC', false, 'shema', chumra.id), '06:59');
  assert.equal(formatProfileTime(base + 45_000, 'UTC', false, 'candles', chumra.id, false), '06:59');
  assert.equal(formatProfileTime(base + 1_000, 'UTC', false, 'candles', chumra.id, true), '07:00');
  assert.equal(formatProfileTime(base + 1_000, 'UTC', false, 'havdalah', chumra.id), '07:00');
  assert.equal(formatProfileTime(base + 1_000, 'UTC', false, 'dawn', chumra.id), '07:00');
  assert.equal(formatProfileTime(base, 'UTC', false, 'havdalah', chumra.id), '06:59');
  assert.equal(formatProfileTime(base + 20_000, 'UTC', false, 'noon', chumra.id), '06:59');
  assert.equal(formatProfileTime(base + 40_000, 'UTC', false, 'noon', chumra.id), '07:00');
  // Pre-1918 Asia/Jerusalem had +02:20:40 offset (non-whole-minute): 03:00:00Z is 05:20:40 local.
  const historic = Date.parse('1910-06-21T03:00:00Z');
  assert.equal(formatProfileTime(historic, 'Asia/Jerusalem', false, 'shema', 'gra'), '05:20:');
  assert.equal(formatProfileTime(historic, 'Asia/Jerusalem', false, 'shema', chumra.id), '05:20');
  assert.equal(formatProfileTime(historic, 'Asia/Jerusalem', false, 'havdalah', chumra.id), '05:21');
});

test('fastEvening only permits sunset or before-sunset rules', () => {
  assert.equal(validRule('fastEvening', 'horizon'), true);
  assert.equal(validRule('fastEvening', 'before-set:15'), true);
  assert.equal(validRule('fastEvening', 'before-flat:10'), true);
  assert.equal(validRule('fastEvening', 'fixed-horizon:15'), false);
  assert.equal(validRule('fastEvening', 'angle:8.5'), false);
});
