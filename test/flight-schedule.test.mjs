import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFlightSchedule, recentFlightSchedules } from '../src/flight-schedule.mjs';

const newYork = { icao: 'KJFK', tz: 'America/New_York' };
const telAviv = { icao: 'LLBG', tz: 'Asia/Jerusalem' };
const sample = (start, end) => ({ start: Date.parse(start), end: Date.parse(end),
  origin: newYork.icao, destination: telAviv.icao, airline: 'El Al Israel Airlines' });

test('gate estimates handle midnight, deduplicate observations, and project the arrival date', () => {
  const flights = [
    sample('2026-12-01T05:10Z', '2026-12-01T14:40Z'),
    sample('2026-12-01T05:11Z', '2026-12-01T14:41Z'),
    sample('2026-12-02T05:20Z', '2026-12-02T14:50Z'),
    sample('2026-12-03T05:13Z', '2026-12-03T14:43Z'),
  ];
  const [schedule] = recentFlightSchedules(flights, [newYork, telAviv]);
  assert.equal(schedule.count, 3);
  assert.equal(schedule.startTime, '23:58');
  assert.equal(schedule.endTime, '16:53');
  const result = applyFlightSchedule(schedule, '2026-12-08');
  assert.equal(result.departure, Date.parse('2026-12-09T04:58Z'));
  assert.equal(result.endDate, '2026-12-09');
  assert.equal(result.endTime, '16:53');
});

test('a gate estimate in a skipped local hour can be entered manually', () => {
  const result = applyFlightSchedule({ from: newYork, to: telAviv, startTime: '02:30', duration: 10 * 3600_000 },
    '2026-03-08');
  assert.equal(result, null);
});
