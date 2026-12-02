import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { calendarDay, dayNumber } from '../src/calendar.mjs';
import { locations } from '../src/locations.mjs';
import { calculateDay } from '../src/methods.mjs';
import { solarDay } from '../src/solar.mjs';

// Install the reference engines in a separate directory and pass that directory here.
const directory = process.argv[2];
if (!directory) throw new Error('Pass the directory containing the reference node_modules');
const require = createRequire(resolve(directory, 'package.json'));
const { Body, Observer, SearchAltitude } = require('astronomy-engine');
const { ComplexZmanimCalendar, GeoLocation, DateTime } = require('kosher-zmanim');
const { Zmanim, GeoLocation: HebcalLocation } = await import(pathToFileURL(
  require.resolve('@hebcal/core/dist/esm/index')));
const DAY = 86_400_000;
const totals = new Map();
let dateLineCases = 0;

function compare(group, current, reference) {
  if (!totals.has(group)) totals.set(group, { errors: [], missingMismatch: 0 });
  const result = totals.get(group);
  if (Number.isFinite(current) && Number.isFinite(reference)) result.errors.push(Math.abs(current - reference) / 1000);
  else if (Number.isFinite(current) !== Number.isFinite(reference)) result.missingMismatch++;
}

const extended = [
  ...[72, 90, 96, 120].flatMap(minutes => [
    ['mga-' + minutes + 'f', 'getAlos' + minutes, 'getTzais' + minutes],
    ['mga-' + minutes + 's', 'getAlos' + minutes + 'Zmanis', 'getTzais' + minutes + 'Zmanis'],
  ]),
  ...[[16.1, '16Point1'], [18, '18'], [19.8, '19Point8'], [26, '26']].map(([value, name]) =>
    ['mga-angle-' + value, 'getAlos' + name + 'Degrees', 'getTzais' + name + 'Degrees']),
];
const times = ['shema', 'tefila', 'mincha', 'minchaSmall', 'plag'];
const names = ['SofZmanShma', 'SofZmanTfila', 'MinchaGedola', 'MinchaKetana', 'PlagHamincha'];
const cases = ['jerusalem', 'beit-shemesh', 'london', 'melbourne', 'tromso', 'nyc', 'auckland', 'tokyo', 'sao-paulo'];
const dates = ['2025-03-20', '2025-05-12', '2025-06-21', '2025-07-30', '2025-09-22', '2025-12-21'];
for (const city of cases) {
  const place = locations.find(item => item.id === city);
  if (!place) throw new Error('Unknown city ' + city);
  const observer = new Observer(place.lat, place.lon, 0);
  const hebcalLocation = new HebcalLocation(place.id, place.lat, place.lon, 0, place.tz);
  const external = new ComplexZmanimCalendar(new GeoLocation(place.id, place.lat, place.lon, Math.max(0, place.elevation), place.tz));
  external.setUseElevation(false);
  external.setAteretTorahSunsetOffset(place.israel ? 25 : 40);
  for (const date of dates) {
    external.setDate(DateTime.fromISO(date, { zone: place.tz }));
    const day = calendarDay(dayNumber(date), place);
    const result = calculateDay(day, place, ['gra', 'tanya', 'ateret', ...extended.map(([profile]) => profile)]);
    if (city === 'auckland') {
      const local = external.getSeaLevelSunrise()?.setZone(place.tz).toISODate();
      if (local !== date) dateLineCases++;
    } else {
      compare('KosherZmanim · Gra', result.gra.shema, external.getSofZmanShmaGRA()?.toMillis());
      compare('KosherZmanim · Gra', result.gra.tefila, external.getSofZmanTfilaGRA()?.toMillis());
      for (const [profile, suffix] of [['tanya', 'BaalHatanya'], ['ateret', 'AteretTorah']]) {
        for (const [index, field] of times.entries()) {
          compare('KosherZmanim · ' + profile, result[profile][field], external['get' + names[index] + suffix]()?.toMillis());
        }
      }
      for (const [profile, dawn, dusk] of extended) {
        const start = (profile === 'mga-72f' ? external.getAlos72() : external[dawn]())?.toMillis();
        const end = (profile === 'mga-72f' ? external.getTzais72() : external[dusk]())?.toMillis();
        compare('KosherZmanim · ' + profile, result[profile].dawn, start);
        compare('KosherZmanim · ' + profile, result[profile].rt, end);
        for (const [field, fraction] of [['shema', 1 / 4], ['tefila', 1 / 3]]) {
          compare('KosherZmanim · ' + profile, result[profile][field], start + (end - start) * fraction);
        }
      }
    }
    const sun = solarDay(date, place);
    const [year, month, dayOfMonth] = date.split('-').map(Number);
    const hebcal = new Zmanim(hebcalLocation, new Date(year, month - 1, dayOfMonth, 12), false);
    for (const skyline of [0, 2, 5]) {
      const terrainSun = solarDay(date, { ...place, horizon: new Map([[0, Array(720).fill(skyline)]]) });
      compare('Hebcal · visible sunrise', terrainSun.visible(0, true, true), hebcal.visibleSunrise(skyline)?.getTime());
      compare('Hebcal · visible sunset', terrainSun.visible(0, false, true), hebcal.visibleSunset(skyline)?.getTime());
    }
    for (const angle of [5 / 6, 1.583, 3.65, 6, 8.5, 10.2, 16.1, 16.9, 18, 19.75, 19.8, 26]) {
      for (const morning of [true, false]) {
        const start = new Date(sun.noon - (morning ? DAY / 2 : 0));
        const target = SearchAltitude(Body.Sun, observer, morning ? 1 : -1, start, 0.5, -angle);
        compare('Astronomy Engine · ' + (Math.abs(place.lat) >= 50 ? '50° and higher' : 'below 50°'),
          morning ? sun.am(angle) : sun.pm(angle), target?.date.valueOf());
      }
    }
  }
}

console.table(Object.fromEntries([...totals].map(([name, { errors, missingMismatch }]) => {
  errors.sort((first, second) => first - second);
  return [name, { matchesCompared: errors.length, missingMismatch,
    p95Seconds: errors[Math.ceil(errors.length * 0.95) - 1]?.toFixed(2), maxSeconds: errors.at(-1)?.toFixed(2) }];
})));
console.log('KosherZmanim · Auckland sunrise on the wrong local date: ' + dateLineCases + '/' + dates.length);
