import { readFileSync } from 'node:fs';
import { calendarDay, dayNumber } from '../src/calendar.mjs';
import { locations } from '../src/locations.mjs';
import { calculateDay, formatProfileTime, methodMap, saveCustomMethod } from '../src/methods.mjs';
import { validRule } from '../src/profile-rules.mjs';
import { formatTime, solarDay } from '../src/solar.mjs';

const args = process.argv.slice(2);
const checkMinuteRounding = args.includes('--rounding');
const [file = new URL('../test/fixtures/zmanim-reference-samples.json', import.meta.url), target] =
  args.filter(argument => argument !== '--rounding');
const groups = JSON.parse(readFileSync(file, 'utf8'));
const cities = new Map(locations.map(place => [place.id, place]));
const presentationModes = new Set(['profile', 'minute', 'minute-floor', 'quarter', 'seconds']);

function clock(value) {
  const parts = /^(\d{1,2}):(\d{2})(?::(\d{2})|([.:]))?$/.exec(value);
  if (!parts) return null;
  const [, hours, minutes, seconds, half] = parts;
  const elapsed = Number(seconds ?? (half === ':' ? 45 : half === '.' ? 15 : 0));
  return (Number(hours) * 60 + Number(minutes)) * 60 + elapsed;
}

function record(map, key, difference, tolerance) {
  const entry = map.get(key) ?? { compared: 0, exact: 0, unavailable: 0, outside: 0, biasSeconds: 0, absSeconds: 0, maxSeconds: 0 };
  entry.compared++;
  if (difference === null) {
    entry.unavailable++;
  } else {
    entry.exact += Number(difference === 0);
    entry.biasSeconds += difference;
    entry.absSeconds += Math.abs(difference);
    entry.maxSeconds = Math.max(entry.maxSeconds, Math.abs(difference));
    entry.outside += Number(Math.abs(difference) > tolerance);
  }
  map.set(key, entry);
}

const differenceFrom = (measured, expected) => measured === null ? null : (measured - expected + 129600) % 86400 - 43200;

function recordOrHachaimDay(map, values) {
  const { set, graShema, shema, tefila, dawn, night } = values;
  if (![set, graShema, shema, tefila, dawn, night].every(Boolean)) return;
  const sunset = clock(set);
  const gra = clock(graShema);
  // Gra Shema is three quarters of a daylight span before sunset.
  const daylight = (sunset - gra) * 4 / 3;
  const sunrise = sunset - daylight;
  const hypotheses = [
    ['Dawn, 72 seasonal minutes before sunrise', dawn, sunrise - daylight / 10],
    ['MGA Shema, expanded daylight', shema, gra - daylight / 20],
    ['Tefila, four seasonal hours from sunrise', tefila, sunrise + daylight / 3],
    ['Night, 13.5 seasonal minutes from printed sunset', night, sunset + daylight * 13.5 / 720],
  ];
  for (const [label, printed, calculated] of hypotheses) record(map, label, clock(printed) - calculated, 60);
}

function recordOrHachaimNight(models, intervals, values, place, date, zone, quarterSunset) {
  if (!values.set || !values.graShema || !values.night) return;
  const sun = solarDay(date, place);
  const sunset = clock(values.set);
  const gra = clock(values.graShema);
  const printedNight = clock(values.night);
  const span = (rise, set) => Number.isFinite(rise) && Number.isFinite(set) ? (set - rise) / 1000 : NaN;
  const flatLength = span(sun.rise, sun.set);
  const highLength = span(sun.riseHigh, sun.setHigh);
  const localSeconds = instant => Number.isFinite(instant)
    ? clock(formatTime(Math.floor(instant / 1000) * 1000, zone, true)) + (instant % 1000 + 1000) % 1000 / 1000
    : NaN;
  const sourceLength = (sunset - gra) * 4 / 3;
  const seasonal = duration => duration * 13.5 / 720;
  const hypotheses = [
    ['Flat sunset and flat day', localSeconds(sun.set) + seasonal(flatLength)],
    ['Elevated sunset and elevated day', localSeconds(sun.setHigh) + seasonal(highLength)],
    ['Printed sunset and flat day', sunset + seasonal(flatLength)],
    ['Printed sunset and inferred Gra day', sunset + seasonal(sourceLength)],
    ['Printed sunset and day extended before sunrise', sunset + seasonal(sourceLength * 1.1)],
    ['Printed sunset and day extended on both sides', sunset + seasonal(sourceLength * 1.2)],
    ['Printed sunset and fixed 13.5 minutes', sunset + 13.5 * 60],
    ['Itim LaBina 111/602: flat sunset and 18 seasonal minutes', localSeconds(sun.set) + flatLength * 18 / 720],
  ];
  for (const [name, time] of hypotheses) {
    for (const [label, round] of [['floor', Math.floor], ['nearest', Math.round], ['ceil', Math.ceil]]) {
      record(models, name + ' · ' + label, Number.isFinite(time) ? round(time / 60) * 60 - printedNight : null, 60);
    }
  }

  // A displayed time specifies a bin. Check whether any sunset and nightfall
  // in their respective bins satisfy the formula.
  // Gra Shema is allowed a full minute of uncertainty in either direction.
  const resolution = quarterSunset ? 15 : 60;
  const fromSunset = (set, graShema) => set + seasonal((set - graShema) * 4 / 3);
  const bounds = { floor: [0, 1], nearest: [-0.5, 0.5], ceil: [-1, 0] };
  for (const [sunsetRound, [minSet, maxSet]] of Object.entries(bounds)) {
    const earliest = fromSunset(sunset + minSet * resolution, gra + 60);
    const latest = fromSunset(sunset + maxSet * resolution, gra - 60);
    for (const [nightRound, [minNight, maxNight]] of Object.entries(bounds)) {
      const error = Math.max(0, printedNight + minNight * 60 - latest, earliest - (printedNight + maxNight * 60));
      record(intervals, 'Sunset ' + sunsetRound + ', nightfall ' + nightRound, error, 0);
    }
  }
}

for (const [index, group] of groups.entries()) {
  const { label, source, profile, presentation = 'minute', toleranceSeconds, columnToleranceSeconds = {}, rows, rules } = group;
  if (target && profile !== 'eliyahu') continue;
  let calculatedProfile = target ?? profile;
  if (rules) {
    if (!Object.entries(rules).every(([key, rule]) => validRule(key, rule))) throw new Error('Invalid column rules: ' + label);
    const comparison = saveCustomMethod({ id: 'custom-reference-' + index, base: calculatedProfile, name: label, rules });
    if (!comparison) throw new Error('Invalid column profile: ' + label);
    calculatedProfile = comparison.id;
  }
  if (!methodMap.has(calculatedProfile) ||
      ![toleranceSeconds, ...Object.values(columnToleranceSeconds)].every(value => Number.isFinite(value) && value >= 0)) {
    throw new Error('Invalid group: ' + label);
  }
  const totals = new Map();
  const fields = new Map();
  const roundingComparison = new Map();
  const dayComparison = new Map();
  const maorNightModels = new Map();
  const maorNightIntervals = new Map();
  const exceptions = [];
  for (const { city, date, values, zone, columnPresentation = {} } of rows) {
    const place = cities.get(city);
    if (!place) throw new Error('Unknown city: ' + city);
    const day = calendarDay(dayNumber(date), place);
    const calculated = calculateDay(day, place, [calculatedProfile], Object.keys(values))[calculatedProfile];
    for (const [field, printedTime] of Object.entries(values)) {
      const tolerance = columnToleranceSeconds[field] ?? toleranceSeconds;
      const expected = clock(printedTime);
      if (expected === null) throw new Error('Invalid printed time: ' + printedTime);
      const instant = calculated[field];
      const columnMode = columnPresentation[field] ?? presentation;
      const mode = target === 'eliyahu-online' || (profile === 'or-hachaim' && ['minute', 'quarter'].includes(columnMode))
        ? 'profile' : columnMode;
      if (!presentationModes.has(mode)) throw new Error('Unknown presentation for ' + field + ': ' + mode);
      const referenceQuarter = columnMode === 'quarter';
      let visibleInstant = instant;
      if (Number.isFinite(instant)) {
        if (referenceQuarter) visibleInstant = Math.round(instant / 15_000) * 15_000;
        if (mode === 'minute-floor') visibleInstant = Math.floor(instant / 60_000) * 60_000;
      }
      const printed = mode === 'profile'
        ? formatProfileTime(instant, zone ?? place.tz, false, field, calculatedProfile, day.candlesAfterDark, place)
        : formatTime(visibleInstant, zone ?? place.tz, referenceQuarter || mode === 'seconds');
      const measured = clock(printed);
      const difference = differenceFrom(measured, expected);
      record(totals, city, difference, tolerance);
      record(fields, field, difference, tolerance);
      if (checkMinuteRounding && (columnMode === 'minute' || columnMode === 'minute-floor')) {
        for (const [label, round] of [['floor', Math.floor], ['nearest', Math.round], ['ceil', Math.ceil]]) {
          const rounded = Number.isFinite(instant) ? round(instant / 60_000) * 60_000 : null;
          const displayed = formatTime(rounded, zone ?? place.tz);
          record(roundingComparison, field + ' · ' + label, differenceFrom(clock(displayed), expected), tolerance);
        }
      }
      if (difference === null || Math.abs(difference) > tolerance) {
        exceptions.push({ city, date, field, printedTime, calculated: printed, difference });
      }
    }
    if (checkMinuteRounding && profile === 'or-hachaim') {
      recordOrHachaimDay(dayComparison, values);
      recordOrHachaimNight(maorNightModels, maorNightIntervals, values, place, date, zone ?? place.tz,
        columnPresentation.set === 'quarter');
    }
  }
  const summarize = map => Object.fromEntries([...map].map(([name, { biasSeconds, absSeconds, ...values }]) => {
    const observed = Math.max(1, values.compared - values.unavailable);
    return [name, { ...values, maxSeconds: +values.maxSeconds.toFixed(1), meanSignedSeconds: +(biasSeconds / observed).toFixed(1),
      ...(map === roundingComparison ? { meanAbsSeconds: +(absSeconds / observed).toFixed(1) } : {}) }];
  }));
  console.log(label + (target ? ' · ' + target : '') + '\n' + source);
  console.table(summarize(totals));
  console.table(summarize(fields));
  if (roundingComparison.size) console.table(summarize(roundingComparison));
  if (dayComparison.size) {
    console.log('Or HaChaim: formulas using the source sunset and Gra Shema as inputs');
    console.table(summarize(dayComparison));
  }
  if (maorNightModels.size) {
    console.log('Or HaChaim: nightfall by sunset, daylight basis and rounding');
    console.table(summarize(maorNightModels));
    console.log('Or HaChaim: source sunset and Gra Shema precision bounds');
    console.table(Object.fromEntries([...maorNightIntervals].map(([label, { compared, exact, outside, maxSeconds }]) =>
      [label, { compared, consistent: exact, outside, maxExcessSeconds: +maxSeconds.toFixed(1) }])));
  }
  if (exceptions.length) {
    console.table(exceptions);
    process.exitCode = 1;
  }
}
