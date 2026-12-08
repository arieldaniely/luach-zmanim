import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { calendarDay, parseCalendarDate } from '../src/calendar.mjs';
import { calculateDay, methods, timeMap } from '../src/methods.mjs';
import { loadOfflineHorizon } from '../offline/terrain.mjs';
import { offlineLocations } from './offline-terrain-plan.mjs';

const [unpacked, fullTerrain] = process.argv.slice(2);
if (!unpacked || !fullTerrain) throw new Error('Usage: node tools/verify-compact-zmanim.mjs UNPACKED FULL_TERRAIN_PACK');
globalThis.fetch = () => assert.fail('Network access in the offline package');
const { calculateZmanim, terrainCoverage } = await import(pathToFileURL(resolve(unpacked, 'offline/index.mjs')).href);
const baseTimes = ['rise', 'set', 'dawn', 'tallit', 'graShema', 'mincha', 'night', 'candles', 'havdalah'];
const dates = [
  '0001-06-21', '1000-12-20', '1900-03-23', '2000-06-21',
  '2026-03-27', '2026-06-20', '2026-09-25', '2026-12-11', '9999-06-21',
];
let comparisons = 0;
for (const place of offlineLocations.filter(place => !place.israel)) {
  const terrain = terrainCoverage(place.id);
  assert.equal(terrain.format, 'skyline');
  assert.ok(terrain.exclusionsKmByEyeHeight['1.7'].includes(0));
  const full = { ...place, horizon: await loadOfflineHorizon(place, fullTerrain) };
  for (const date of dates) {
    const day = calendarDay(parseCalendarDate(date), place);
    for (const community of [false, true]) {
      const methodIds = methods.filter(m => (m.solarModel === 'community') === community).map(m => m.id);
      const cutoffs = terrain.exclusionsKmByEyeHeight[community ? '1.5' : '1.7'];
      const variants = cutoffs.flatMap(distance => ['rise-visible-' + distance, 'set-visible-' + distance])
        .filter(id => timeMap.has(id));
      const timeIds = [...baseTimes, ...variants];
      const values = await calculateZmanim({ date, locationId: place.id, methodIds, timeIds });
      const reference = calculateDay(day, full, methodIds, timeIds);
      for (const method of methodIds) {
        for (const time of timeIds) {
          const label = [place.id, date, method, time].join(' ');
          assert.equal(values.byMethod[method][time].unavailable, undefined, label);
          const value = reference[method][time];
          assert.equal(values.byMethod[method][time].value, Number.isFinite(value) ? value : null, label);
          comparisons++;
        }
      }
    }
  }
  const missing = [0.2, 0.5, 55].find(distance => !terrain.exclusionsKmByEyeHeight['1.7'].includes(distance));
  if (missing !== undefined) {
    const time = 'rise-visible-' + missing;
    const values = await calculateZmanim({ date: '2026-12-11', locationId: place.id, timeIds: [time] });
    assert.equal(values.byMethod.gra[time].unavailable, 'terrain-exclusion-not-packed', place.id);
  }
  console.log(place.id + ' matches the full terrain pack.');
}
assert.equal(terrainCoverage('jerusalem').format, 'raster');
console.log(comparisons + ' exact time comparisons');
