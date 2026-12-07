import test from 'node:test';
import assert from 'node:assert/strict';
import { blendHistoricalTracks, createFlightPath, calculateFlightZmanim, localFlightInstants } from '../src/flight-zmanim.mjs';
import { MINUTE, solarDay } from '../src/solar.mjs';

const hour = 60 * MINUTE;
const equator = { lat: 0, lon: 0, tz: 'UTC', elevation: 0 };

test('historical approximation needs two flights and averages across the date line', () => {
  const east = { ...equator, lon: 170 };
  const west = { ...equator, lon: -170 };
  const tracks = [
    { date: '2026-12-06', points: [{ lat: 10, lon: 179, fraction: 0.5, elevation: 10_000 }] },
    { date: '2026-12-04', points: [{ lat: 12, lon: -179, fraction: 0.5, elevation: 12_000 }] },
  ];
  assert.equal(blendHistoricalTracks(east, west, tracks.slice(0, 1), 'test'), null);
  const middle = blendHistoricalTracks(east, west, tracks, 'test').points[74];
  assert.ok(Math.abs(middle.lon) > 179.9);
  assert.ok(middle.lat > 10 && middle.lat < 12);
  assert.equal(middle.elevation, 11_000);
});

test('ticket times use the airport zone and recognize daylight-saving gaps and folds', () => {
  assert.deepEqual(localFlightInstants('2026-12-07', '23:30', 'America/New_York'), [Date.parse('2026-12-08T04:30Z')]);
  assert.deepEqual(localFlightInstants('2026-07-08', '06:15', 'Asia/Jerusalem'), [Date.parse('2026-07-08T03:15Z')]);
  assert.deepEqual(localFlightInstants('2026-03-08', '02:30', 'America/New_York'), []);
  assert.deepEqual(localFlightInstants('2026-11-01', '01:30', 'America/New_York'),
    [Date.parse('2026-11-01T05:30Z'), Date.parse('2026-11-01T06:30Z')]);
  assert.deepEqual(localFlightInstants('2026-06-06', '12:30', 'Asia/Kolkata'), [Date.parse('2026-06-06T07:00Z')]);
});

test('the great-circle fallback crosses the date line and reaches cruise altitude', () => {
  const origin = { lat: 0, lon: 170, elevation: 20 };
  const destination = { lat: 0, lon: -170, elevation: 40 };
  const start = 0;
  const end = 4 * hour;
  const path = createFlightPath(origin, destination, start, end);
  assert.equal(path(start), origin);
  assert.equal(path(end), destination);
  assert.ok(Math.abs(path(122.5 * MINUTE).lon) > 179.9);
  assert.equal(path(122.5 * MINUTE).elevation, 36_000 * 0.3048);
  assert.throws(() => createFlightPath(origin, destination, end, start), RangeError);
});

test('planned route follows its fixes and historical fixes retain their timing and altitude', () => {
  const destination = { ...equator, lon: 20 };
  const start = 0;
  const end = 4 * hour;
  const fix = { lat: 20, lon: 10, elevation: 10_000, fraction: 0.25 };
  const planned = createFlightPath(equator, destination, start, end, { source: 'planned', points: [fix] });
  assert.ok(Math.abs(planned(122.5 * MINUTE).lat - 20) < 1e-8);
  const historical = createFlightPath(equator, destination, start, end, { source: 'historical', points: [fix] });
  assert.ok(Math.abs(historical(68.75 * MINUTE).lat - 20) < 1e-8);
  assert.equal(historical(68.75 * MINUTE).elevation, 10_000);
});

test('a stationary path matches the existing solar engine and uses distinct Gra and MGA days', () => {
  const start = Date.parse('2026-03-20T00:00Z');
  const end = start + 24 * hour;
  const day = solarDay('2026-03-20', equator);
  const events = Object.fromEntries(calculateFlightZmanim(() => equator, start, end)
    .map(event => [event.id, event.time]));
  for (const [name, reference] of [
    ['rise', day.rise], ['set', day.set], ['dawn', day.am(16.1)], ['tallit', day.am(11.5)], ['night', day.pm(8.5)],
    ['graShema', day.rise + (day.set - day.rise) / 4],
    ['mgaShema', day.am(16.1) + (day.pm(16.1) - day.am(16.1)) / 4],
  ]) assert.ok(Math.abs(events[name] - reference) < 1000, name);
});

test('ground dawn and tallit are independent of the general altitude setting', () => {
  const start = Date.parse('2026-06-20T00:00Z');
  const end = start + 24 * hour;
  const aircraft = { ...equator, elevation: 11_000 };
  const events = options => Object.fromEntries(calculateFlightZmanim(() => aircraft, start, end, options)
    .map(event => [event.id, event.time]));
  const ground = events({ altitude: 'ground', groundMorning: false });
  const air = events({ altitude: 'air', groundMorning: false });
  const mixed = events({ altitude: 'air', groundMorning: true });
  assert.ok(air.dawn < ground.dawn && air.tallit < ground.tallit && air.rise < ground.rise);
  assert.equal(mixed.dawn, ground.dawn);
  assert.equal(mixed.tallit, ground.tallit);
  assert.equal(mixed.mgaShema, air.mgaShema);
  assert.equal(mixed.rise, air.rise);
});

test('polar days can lack events', () => {
  const start = Date.parse('2026-06-20T00:00Z');
  const end = start + 24 * hour;
  assert.deepEqual(calculateFlightZmanim(() => ({ ...equator, lat: 89 }), start, end), []);
});
