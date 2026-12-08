import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { calendarDay, parseCalendarDate } from '../src/calendar.mjs';
import { normalAirTemperature } from '../src/climate-temperature.mjs';
import { communityObservationPlace } from '../src/community-solar.mjs';
import { calculateDay, formatProfileTime, methods, saveCustomMethod as saveSourceMethod } from '../src/methods.mjs';
import { terrainHorizonFromTiles } from '../src/terrain-horizon.mjs';
import { offlineLocations } from './offline-terrain-plan.mjs';

const [unpacked, cache] = process.argv.slice(2);
if (!unpacked || !cache) throw new Error('Usage: node tools/verify-offline-zmanim.mjs UNPACKED_ZIP TERRAIN_CACHE');
const fromPackage = path => import(pathToFileURL(resolve(unpacked, path)).href);
let networkRequests = 0;
globalThis.fetch = () => {
  networkRequests++;
  throw new Error('Network access during offline verification');
};
const { calculateZmanim, listLocations, listMethods, saveCustomMethod } = await fromPackage('offline/index.mjs');
const compactClimate = (await fromPackage('src/climate-temperature.mjs')).normalAirTemperature;
assert.deepEqual(listLocations(), offlineLocations);
assert.deepEqual(listMethods(), methods);
for (const place of offlineLocations.map(communityObservationPlace)) {
  for (let month = 0; month < 12; month++) {
    const date = Date.UTC(2026, month, 1);
    assert.equal(compactClimate(place, date, true), normalAirTemperature(place, date, true), place.id);
  }
}
console.log('Catalog and all monthly temperatures match the site.');

const readOriginal = `
import json, sys
from pathlib import Path
from PIL import Image
local, cache = map(Path, sys.argv[1:])
for key in json.load(sys.stdin):
    path = local / (key + ".png")
    with Image.open(path if path.is_file() else cache / (key + ".png")) as png:
        sys.stdout.buffer.write(png.convert("RGBA").tobytes())
`;

const originalHorizon = place => terrainHorizonFromTiles(place, (zoom, tiles) => {
  const keys = [...tiles.keys()];
  const tileBytes = 256 * 256 * 4;
  const result = spawnSync('python', ['-c', readOriginal, 'assets/terrain', cache], {
    input: JSON.stringify(keys.map(key => zoom + '/' + key)), maxBuffer: (keys.length + 1) * tileBytes,
  });
  if (result.error || result.status !== 0) throw new Error(String(result.error ?? result.stderr));
  assert.equal(result.stdout.length, keys.length * tileBytes);
  keys.forEach((key, i) => tiles.set(key, result.stdout.subarray(i * tileBytes, (i + 1) * tileBytes)));
});

const custom = {
  id: 'custom-offline-cutoff', base: 'ofek-local', name: 'Fractional cutoff',
  rules: { rise: 'terrain-optical:3.25', set: 'terrain:85.5' },
};
assert.ok(saveCustomMethod(custom));
assert.ok(saveSourceMethod(custom));
const methodIds = [...methods.map(method => method.id), custom.id];
const timeIds = ['dawn', 'tallit', 'rise', 'graShema', 'mincha', 'set', 'night', 'candles',
  'havdalah', 'chametzBurn', 'rise-visible-25', 'set-visible-40', 'moonrise-hoshana-rabbah'];
const dates = ['2026-03-27', '2026-06-20', '2026-09-25', '2026-12-11'];
for (const id of ['jerusalem', 'haifa', 'eilat', 'il-99', 'tromso', 'mexico-city', 'sydney', 'nyc', 'auckland']) {
  const place = offlineLocations.find(item => item.id === id);
  const community = communityObservationPlace(place);
  const horizon = await originalHorizon(place);
  const communityHorizon = community === place ? horizon : await originalHorizon(community);
  const sourcePlace = { ...place, horizon, communityHorizon };
  for (const date of dates) {
    const day = calendarDay(parseCalendarDate(date), place);
    const expected = calculateDay(day, sourcePlace, methodIds, timeIds);
    const actual = await calculateZmanim({ date, locationId: id, methodIds, timeIds });
    for (const method of methodIds) {
      for (const time of timeIds) {
        const label = [id, date, method, time].join(' ');
        const value = expected[method][time];
        assert.equal(actual.byMethod[method][time].value, Number.isFinite(value) ? value : null, label);
        if (Number.isFinite(value)) {
          assert.equal(actual.byMethod[method][time].local, formatProfileTime(
            value, place.tz, false, time, method, time === 'candles' && day.candlesAfterDark, place, 'default',
          ), label);
        }
      }
    }
  }
  console.log(id + ' matches the site using unmodified PNG rasters.');
}
assert.equal(networkRequests, 0);
