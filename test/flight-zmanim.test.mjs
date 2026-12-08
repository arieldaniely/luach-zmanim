import test from 'node:test';
import assert from 'node:assert/strict';
import { blendHistoricalTracks, createFlightPath, calculateFlightZmanim, localFlightInstants,
  withHistoricalVariation } from '../src/flight-zmanim.mjs';
import { Body, Observer, SearchAltitude, SearchRiseSet } from '../assets/astronomy-engine.mjs';
import { MINUTE, solarDay } from '../src/solar.mjs';
import { flightProfileOptions, flightProfiles } from '../src/flight-profiles.mjs';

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

test('known taxi durations set the airborne interval and must leave time in the air', () => {
  const destination = { ...equator, lon: 20 };
  const path = createFlightPath(equator, destination, 0, 4 * hour, undefined,
    { outbound: 30 * MINUTE, inbound: 20 * MINUTE });
  assert.equal(path(30 * MINUTE), equator);
  assert.ok(path(31 * MINUTE).lon > 0);
  assert.ok(path(219 * MINUTE).lon < 20);
  assert.equal(path(220 * MINUTE), destination);
  assert.throws(() => createFlightPath(equator, destination, 0, hour, undefined,
    { outbound: 40 * MINUTE, inbound: 20 * MINUTE }), RangeError);
});

test('the documented flight baseline limits results to published rules and displays both dawn and night definitions', () => {
  const start = Date.parse('2026-03-20T00:00Z');
  const day = solarDay('2026-03-20', equator);
  const events = calculateFlightZmanim(() => equator, start, start + 24 * hour, flightProfileOptions(flightProfiles.ofek));
  assert.equal(events.length, 7);
  const at = (id, method) => events.find(event => event.id === id && event.method === method).time;
  assert.ok(Math.abs(at('dawn', '16.1°') - day.am(16.1)) < 1000);
  assert.ok(Math.abs(at('night', '8.5°') - day.pm(8.5)) < 1000);
  assert.equal(at('dawn', '72 דקות קבועות'), at('rise') - 72 * MINUTE);
  assert.equal(at('night', '72 דקות קבועות'), at('set') + 72 * MINUTE);
  assert.ok(Math.abs(at('tallit') - day.am(11.5)) < 1000);
  assert.ok(!events.some(event => event.id.endsWith('Shema') || event.id === 'plag'));
});

test('the aircraft horizon comparison is limited to sunrise and the dawn variants keep the other flight times', () => {
  const start = Date.parse('2026-03-20T00:00Z');
  const day = solarDay('2026-03-20', equator);
  const calculate = id => calculateFlightZmanim(() => ({ ...equator, elevation: 11_000 }), start, start + 24 * hour,
    flightProfileOptions(flightProfiles[id]));
  const visible = calculate('visible-rise');
  assert.deepEqual(visible.map(event => event.id), ['rise', 'rise']);
  assert.ok(Math.abs(visible[1].time - day.rise) < 1000);
  const otherTimes = calculate('model').filter(event => event.id !== 'dawn');
  for (const [id, degrees] of [['itim-16', 16], ['itim-1975', 19.75]]) {
    const events = calculate(id);
    assert.deepEqual(events.filter(event => event.id !== 'dawn'), otherTimes);
    assert.ok(Math.abs(events.find(event => event.id === 'dawn').time - day.am(degrees)) < 1000);
  }
});

test('a westbound daytime flight still offers prayer times when the dawn crossing is outside the flight', () => {
  const from = { lat: 32.0114, lon: 34.8867, elevation: 12.5 };
  const to = { lat: 40.639447, lon: -73.779317, elevation: 4 };
  const start = Date.parse('2026-12-07T09:05+02:00');
  const end = Date.parse('2026-12-07T13:55-05:00');
  const path = createFlightPath(from, to, start, end);
  const events = calculateFlightZmanim(path, start, end, flightProfileOptions(flightProfiles['itim-16']));
  assert.ok(!events.some(event => event.id === 'dawn'));
  for (const id of ['graTefila', 'noon', 'mincha']) assert.ok(events.some(event => event.id === id), id);
});

test('each local MGA flight profile uses the published day boundaries for its three- and four-hour deadlines', () => {
  const start = Date.parse('2026-12-07T00:00Z');
  const place = { ...equator, lat: 40 };
  const day = solarDay('2026-12-07', place);
  const span = day.set - day.rise;
  for (const [id, dawn, end] of [
    ['mga-16.1', day.am(16.1), day.pm(16.1)],
    ['mga-19.75', day.am(19.75), day.pm(19.75)],
    ['mga-fixed72', day.rise - 72 * MINUTE, day.set + 72 * MINUTE],
    ['mga-seasonal72', day.rise - span / 10, day.set + span / 10],
    ['mga-seasonal90', day.rise - span / 8, day.set + span / 8],
    ['mga-ateret40', day.rise - span / 10, day.set + 40 * MINUTE],
  ]) {
    const events = calculateFlightZmanim(() => place, start, start + 24 * hour, flightProfileOptions(flightProfiles[id]));
    const at = name => events.find(event => event.id === name)?.time;
    assert.equal(events.filter(event => event.id === 'dawn').length, 1, id);
    assert.ok(Math.abs(at('dawn') - dawn) < 1_000, id);
    assert.ok(Math.abs(at('mgaShema') - (dawn + (end - dawn) / 4)) < 1_000, id);
    assert.ok(Math.abs(at('mgaTefila') - (dawn + (end - dawn) / 3)) < 1_000, id);
    assert.ok(Math.abs(at('graShema') - (day.rise + span / 4)) < 1_000, id);
  }
});

test('local Gra deadlines stay within the MyZmanim JFK–TLV December 2026 reference window', () => {
  const from = { lat: 40.639447, lon: -73.779317, elevation: 4 };
  const to = { lat: 32.0114, lon: 34.8867, elevation: 12.5 };
  const start = Date.parse('2026-12-07T23:55:00-05:00');
  const end = Date.parse('2026-12-08T10:05:30-05:00');
  const path = createFlightPath(from, to, start, end, undefined, { outbound: 0, inbound: 0 });
  const events = calculateFlightZmanim(path, start, end, flightProfileOptions(flightProfiles.model));
  for (const [id, earliest, latest] of [
    ['dawn', '02:59', '03:43'], ['rise', '03:55', '04:47'], ['graShema', '05:04', '05:43'],
    ['graTefila', '05:27', '06:04'], ['noon', '06:12', '06:53'], ['mincha', '06:24', '07:07'],
    ['plag', '08:36', '09:13'], ['set', '09:26', '09:57'],
  ]) {
    const actual = events.find(event => event.id === id)?.time;
    assert.ok(actual >= Date.parse('2026-12-08T' + earliest + '-05:00') &&
      actual <= Date.parse('2026-12-08T' + latest + '-05:00'), id);
  }
  assert.ok(!events.some(event => event.id === 'mgaShema' || event.id === 'midnight' || event.id === 'night'));
  const later = Date.parse('2026-12-08T10:39:00-05:00');
  const laterPath = createFlightPath(from, to, start, later, undefined, { outbound: 0, inbound: 0 });
  const night = calculateFlightZmanim(laterPath, start, later, flightProfileOptions(flightProfiles.model))
    .find(event => event.id === 'night')?.time;
  assert.ok(night >= Date.parse('2026-12-08T10:05:00-05:00') &&
    night <= Date.parse('2026-12-08T10:27:00-05:00'));
});

test('the local profile matches the TLV–DXB evening reference and handles a window with no zmanim', () => {
  const from = { lat: 32.0114, lon: 34.8867, elevation: 12.5 };
  const to = { lat: 25.2528, lon: 55.3644, elevation: 19 };
  const calculate = (takeoff, landing) => {
    const start = Date.parse('2026-12-07T' + takeoff + '+02:00');
    const end = Date.parse('2026-12-07T' + landing + '+02:00');
    const path = createFlightPath(from, to, start, end, undefined, { outbound: 0, inbound: 0 });
    return calculateFlightZmanim(path, start, end, flightProfileOptions(flightProfiles.model));
  };
  const nearSunset = calculate('16:55', '20:10:30');
  assert.deepEqual(nearSunset.map(event => event.id), ['night']);
  assert.ok(nearSunset[0].time >= Date.parse('2026-12-07T16:55+02:00') &&
    nearSunset[0].time <= Date.parse('2026-12-07T17:38+02:00'));
  assert.deepEqual(calculate('17:45', '21:00'), []);
  const late = calculate('19:35', '22:50:30');
  assert.deepEqual(late.map(event => event.id), ['midnight']);
  assert.ok(late[0].time >= Date.parse('2026-12-07T21:58+02:00') &&
    late[0].time <= Date.parse('2026-12-07T22:33+02:00'));
});

test('terrain height changes sunrise, sunset and minute-based methods independently of aircraft height', () => {
  const start = Date.parse('2026-03-20T00:00Z');
  const path = () => ({ ...equator, elevation: 11_000, groundElevation: 2000 });
  const events = options => calculateFlightZmanim(path, start, start + 24 * hour, options);
  const compared = events({ altitude: 'all' });
  const times = id => compared.filter(event => event.id === id).map(event => event.method);
  assert.deepEqual(times('rise'), ['אופק המטוס', 'גובה הקרקע', 'גובה פני הים']);
  assert.deepEqual(times('set'), times('rise').reverse());
  const ground = events({ altitude: 'terrain', dawn: 'fixed72' });
  assert.equal(ground.find(e => e.id === 'rise').time - ground.find(e => e.id === 'dawn').time, 72 * MINUTE);
  assert.throws(() => calculateFlightZmanim(() => equator, start, start + 24 * hour, { altitude: 'terrain' }), /Terrain/);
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
  const ground = events({ altitude: 'ground', groundMorning: true });
  const air = events({ altitude: 'air', groundMorning: false });
  const mixed = events({ altitude: 'air', groundMorning: true });
  assert.ok(air.dawn < ground.dawn && air.tallit < ground.tallit && air.rise < ground.rise);
  assert.equal(mixed.dawn, ground.dawn);
  assert.equal(mixed.tallit, ground.tallit);
  assert.equal(mixed.mgaShema, air.mgaShema);
  assert.equal(mixed.mgaShema, ground.mgaShema);
  assert.equal(mixed.night, ground.night);
  assert.equal(mixed.rise, air.rise);
});

test('solar crossings agree with Astronomy Engine at sea level and at cruise altitude', () => {
  for (const [iso, lat, lon] of [
    ['2026-03-20', 0, 0], ['2026-12-07', 32.0114, 34.8867], ['2026-06-20', 64.15, -21.94],
  ]) {
    const start = Date.parse(iso + 'T00:00Z');
    const height = 11_000;
    const flat = new Observer(lat, lon, 0);
    const aircraft = new Observer(lat, lon, height);
    const events = calculateFlightZmanim(() => ({ lat, lon, elevation: height }), start, start + 24 * hour,
      { altitude: 'both' });
    for (const [id, direction] of [['rise', 1], ['set', -1]]) {
      for (const [observer, dip, method] of [[flat, 0, 'גובה פני הים'], [aircraft, height, 'אופק המטוס']]) {
        const expected = SearchRiseSet(Body.Sun, observer, direction, new Date(start), 1, dip);
        const actual = events.find(event => event.id === id && event.method === method);
        assert.ok(expected ? Math.abs(actual?.time - expected.date.getTime()) < 90_000 : !actual, iso + ' ' + id + ' ' + method);
      }
    }
    for (const [id, direction, angle] of [['dawn', 1, -16.1], ['tallit', 1, -11.5], ['night', -1, -8.5]]) {
      const expected = SearchAltitude(Body.Sun, flat, direction, new Date(start), 1, angle);
      const actual = events.find(event => event.id === id);
      assert.ok(expected ? Math.abs(actual?.time - expected.date.getTime()) < 30_000 : !actual, iso + ' ' + id);
    }
  }
});

test('timed methods use sea-level crossings and do not change the independently selected MGA day', () => {
  const start = Date.parse('2026-12-07T00:00Z');
  const loc = { ...equator, lat: 40, elevation: 11_000 };
  const calculate = options => calculateFlightZmanim(() => loc, start, start + 24 * hour, options);
  const baseline = Object.fromEntries(calculate({}).map(event => [event.id, event.time]));
  const events = calculate({ altitude: 'air', dawn: 'all', mga: 'fixed72', night: 'seasonal72', mincha: 'all' });
  const time = (id, method) => events.find(event => event.id === id && (!method || event.method === method)).time;
  assert.equal(time('dawn', '72 דקות קבועות'), baseline.rise - 72 * MINUTE);
  assert.equal(time('dawn', '72 דקות זמניות'), baseline.rise - (baseline.set - baseline.rise) / 10);
  assert.equal(time('night'), baseline.set + (baseline.set - baseline.rise) / 10);
  assert.equal(time('mgaShema'), baseline.graShema - 36 * MINUTE);
  assert.equal(time('mincha', 'לפי המאוחר'), Math.max(time('mincha', 'חצי שעה זמנית'), time('mincha', '30 דקות קבועות')));
  assert.ok(time('rise') < baseline.rise);
  assert.ok(time('set') > baseline.set);
  const ateret = calculate({ mga: 'ateret' }).find(event => event.id === 'mgaShema');
  const morning = baseline.rise - (baseline.set - baseline.rise) / 10;
  const evening = baseline.set + 40 * MINUTE;
  assert.equal(ateret.time, morning + (evening - morning) / 4);
});

test('eastbound and westbound paths change the time between the same twilight crossings', () => {
  const start = Date.parse('2026-03-20T02:00Z');
  const end = start + 8 * hour;
  const interval = lon => {
    const path = createFlightPath(equator, { ...equator, lon }, start, end);
    const events = calculateFlightZmanim(path, start, end);
    return events.find(event => event.id === 'rise').time - events.find(event => event.id === 'tallit').time;
  };
  assert.ok(interval(45) < interval(0));
  assert.ok(interval(-45) > interval(0));
});

test('historical variation retains missing events and avoids pairing repeated crossings', () => {
  const event = (id, time) => ({ id, time });
  const events = withHistoricalVariation([event('rise', 15), event('set', 40)], [
    [event('rise', 10), event('set', 35), event('set', 40), event('night', 55)],
    [event('rise', 20), event('set', 45)],
  ]);
  assert.deepEqual(events[0].historical, { range: [10, 20], present: 2, total: 2, multiple: false });
  assert.deepEqual(events[1].historical, { range: null, present: 2, total: 2, multiple: true });
  assert.ok(events[2].sampleOnly);
  assert.equal(events[2].historical.present, 1);
});

test('polar days can lack events', () => {
  const start = Date.parse('2026-06-20T00:00Z');
  const end = start + 24 * hour;
  assert.deepEqual(calculateFlightZmanim(() => ({ ...equator, lat: 89 }), start, end), []);
});
