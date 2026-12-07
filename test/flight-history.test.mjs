import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { findPublicFlightRoute } from '../src/flight-history.mjs';

const origin = { icao: 'KJFK', lat: 40.64, lon: -73.78 };
const destination = { icao: 'LLBG', lat: 32.01, lon: 34.88 };
const ticket = Date.parse('2026-12-05T07:00:00Z');
const sample = {
  flight_id: 'abc123:2026-12-04T03:00:00Z', callsign: 'ELY008 ',
  start_airport_ident: origin.icao, end_airport_ident: destination.icao,
  start_ts: '2026-12-04T03:00:00Z', end_ts: '2026-12-04T13:00:00Z',
};
const start = Date.parse(sample.start_ts) / 1000;
const earlier = { ...sample, flight_id: 'def456:2026-12-03T03:00:00Z',
  start_ts: '2026-12-03T03:00:00Z', end_ts: '2026-12-03T13:00:00Z' };
const json = data => new Response(JSON.stringify(data));

test('public lookup combines distinct matching flights and caches the approximation', async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key), setItem: (key, value) => data.set(key, value),
  } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const trace = {
    ...sample,
    path: { type: 'MultiLineString', coordinates: [
      [[-67, 44, 30_000], [-49, 52, 36_000]],
      [[-5, 48, 38_000], [26, 36, 34_000]],
    ] },
    timestamps: [[start + 3600, start + 7200], [start + 21600, start + 32400]],
  };
  const calls = [];
  const request = async (url, options) => {
    calls.push(String(url));
    if (url instanceof URL) return new Response(await readFile(url, 'utf8'));
    if (url.endsWith('/query')) {
      const query = JSON.parse(options.body);
      assert.equal(query.include_path, false);
      assert.deepEqual(query.match.and[0].or.map(entry => entry.callsign_prefix),
        ['ELY8', 'ELY08', 'ELY008', 'ELY0008']);
      assert.deepEqual(query.match.and.slice(1).map(entry => entry.endpoint_within.mode), ['start', 'end']);
      return json({ flights: [
        { ...sample, flight_id: 'wrong-number', callsign: 'ELY800' },
        { ...sample, flight_id: 'wrong-direction', start_airport_ident: destination.icao },
        { ...sample, flight_id: 'duplicate' },
        sample,
        earlier,
      ] });
    }
    if (url.endsWith(encodeURIComponent(earlier.flight_id))) return json({
      ...trace, ...earlier,
      timestamps: trace.timestamps.map(segment => segment.map(time => time - 86400)),
    });
    assert.ok(url.endsWith('/duplicate') || url.endsWith(encodeURIComponent(sample.flight_id)));
    return json(trace);
  };
  const result = await findPublicFlightRoute('LY8', origin, destination, ticket, request);
  assert.equal(result.provider, 'adsb.aero');
  assert.equal(result.date, '2026-12-04');
  assert.equal(result.samples, 2);
  assert.equal(result.points.length, 149);
  assert.ok(Math.abs(result.points[29].elevation - 36_000 * 0.3048) < 1e-8);
  assert.equal((await findPublicFlightRoute('LY8', origin, destination, ticket, request)).provider, 'adsb.aero');
  assert.equal(calls.length, 4);
});

test('public lookup rejects poorly covered tracks and falls back on API errors', async () => {
  const sparse = await findPublicFlightRoute('ELY8', origin, destination, ticket, async url => {
    if (url.endsWith('/query')) return json({ flights: [sample] });
    return json({
      ...sample,
      path: { type: 'MultiLineString', coordinates: [[[-71, 45, 10000], [-70, 45, 16000], [-69, 45, 20000]]] },
      timestamps: [[start + 1800, start + 2000, start + 3000]],
    });
  });
  assert.equal(sparse, null);
  const unavailable = await findPublicFlightRoute('ELY8', destination, origin, ticket, async () => new Response('', { status: 503 }));
  assert.equal(unavailable, null);
});
