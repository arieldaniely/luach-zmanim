import { readFileSync } from 'node:fs';
import { calendarDay, parseCalendarDate } from '../src/calendar.mjs';
import { communityObservationPlace } from '../src/community-solar.mjs';
import { indexLocations, searchLocations } from '../src/location-search.mjs';
import { locations } from '../src/locations.mjs';
import {
  calculateDay, currentProfileId, defaultTimeRounding, formatProfileTime, methodMap,
  saveCustomMethod, timeMap, timeRoundingModes, times,
} from '../src/methods.mjs';
import { terrainCutoffs } from '../src/profile-rules.mjs';
import { maximumExclusion } from '../src/terrain-horizon.mjs';
import { compiledHorizon } from './skyline.mjs';
import { loadOfflineHorizon } from './terrain.mjs';

const places = new Map(locations.map(place => [place.id, Object.freeze(place)]));
const baseTimeIds = times.filter(item => !item.calculate).map(item => item.id);
let searchIndex;
const skylineDirectory = new URL('../skylines/', import.meta.url);
let skylineManifest;

function skylines() {
  if (!skylineManifest) {
    try {
      skylineManifest = JSON.parse(readFileSync(new URL('index.json', skylineDirectory), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      skylineManifest = {};
    }
  }
  return skylineManifest;
}

function covers(data, eye, cutoff) {
  return !data || Object.hasOwn(data[eye]?.columns ?? {}, cutoff);
}

export function terrainCoverage(locationId) {
  if (!places.has(locationId)) throw new RangeError('Unknown offline location: ' + locationId);
  const data = skylines()[locationId];
  if (!data) return { format: 'raster', maximumExclusionKm: maximumExclusion };
  return { format: 'skyline',
    exclusionsKmByEyeHeight: Object.fromEntries([1.7, 1.5].map(eye =>
      [eye, Object.keys(data[eye]?.columns ?? {}).map(Number).sort((a, b) => a - b)])) };
}

export const listLocations = () => [...places.values()];
export const findLocations = query => searchLocations([searchIndex ??= indexLocations(listLocations())], query);
export const listMethods = () => structuredClone([...methodMap.values()]);
export const listTimes = () => structuredClone(times.map(({ calculate, applies, ...metadata }) => metadata));
export { saveCustomMethod };

function localTime(value, item, place, day, methodId, rounding) {
  if (!Number.isFinite(value)) return null;
  if (item.duration) {
    const seconds = Math.round(value * 60);
    return rounding === 'seconds'
      ? Math.floor(seconds / 60) + ' דק׳ ' + seconds % 60 + ' שנ׳'
      : Math.round(value) + ' דק׳';
  }
  return formatProfileTime(value, place.tz, false, item.id, methodId,
    item.id === 'candles' && day.candlesAfterDark, place, rounding);
}

export function createZmanimCalculator({ terrainPack = new URL('../terrain.bin', import.meta.url) } = {}) {
  let lastPlaceId;
  let horizons;
  function horizonFor(key, place, cache) {
    if (!cache.has(key)) {
      const skyline = skylines()[place.id];
      const request = skyline ? Promise.resolve(compiledHorizon(skyline, skylineDirectory)) : loadOfflineHorizon(place, terrainPack);
      cache.set(key, request.catch(error => {
        cache.delete(key);
        throw error;
      }));
    }
    return cache.get(key);
  }

  return async function calculateZmanim({
    date: iso, locationId, methodIds = ['gra'], timeIds = baseTimeIds,
    candleOverride, rounding = defaultTimeRounding,
  }) {
    const date = parseCalendarDate(iso);
    if (!Number.isFinite(date)) throw new RangeError('Expected a date in YYYY-MM-DD format');
    const place = places.get(locationId);
    if (!place) throw new RangeError('Unknown offline location: ' + locationId);
    if (!Array.isArray(methodIds) || !methodIds.length) throw new RangeError('Choose at least one method');
    if (!Array.isArray(timeIds)) throw new TypeError('timeIds must be an array');
    if (!timeRoundingModes.has(rounding)) throw new RangeError('Unknown rounding mode: ' + rounding);
    if (candleOverride !== undefined && (!Number.isFinite(candleOverride) || candleOverride < 0 || candleOverride > 120)) {
      throw new RangeError('Candle offset must be between 0 and 120 minutes');
    }
    const selected = [...new Set(methodIds.map(id => methodMap.has(id) ? id : currentProfileId(id)))];
    const items = [...new Set(timeIds)].map(id => {
      if (!timeMap.has(id)) throw new RangeError('Unknown time: ' + id);
      return timeMap.get(id);
    });
    const day = calendarDay(date, place);
    const skyline = skylines()[locationId];
    const groups = new Map();
    const unavailableMethods = new Map();
    for (const id of selected) {
      const method = methodMap.get(id);
      if (!method) throw new RangeError('Unknown calculation method: ' + id);
      const model = method.solarModel ?? 'default';
      const eye = model === 'community' ? 1.5 : 1.7;
      const requires = terrainCutoffs(method.settings, place);
      const missing = requires.filter(cutoff => !covers(skyline, eye, cutoff));
      if (missing.length) {
        unavailableMethods.set(id, missing);
        continue;
      }
      if (!groups.has(model)) {
        const missingTimes = new Set();
        let needsTerrain = false;
        for (const item of items) {
          if (!item.terrain || (item.locationId && item.locationId !== locationId) || (item.applies && !item.applies(day))) continue;
          if (item.terrainCutoffs.some(cutoff => !covers(skyline, eye, cutoff))) missingTimes.add(item.id);
          else needsTerrain = true;
        }
        groups.set(model, { ids: [], missingTimes, needsTerrain });
      }
      const group = groups.get(model);
      group.ids.push(id);
      group.needsTerrain ||= requires.length > 0;
    }
    const models = new Set([...groups].filter(([, group]) => group.needsTerrain).map(([model]) => model));
    if (lastPlaceId !== locationId) {
      lastPlaceId = locationId;
      horizons = new Map();
    }
    const cache = horizons;
    const community = communityObservationPlace(place);
    const separate = community !== place;
    const [horizon, communityHorizon] = await Promise.all([
      models.has('default') || (!separate && models.has('community')) ? horizonFor('standard', place, cache) : undefined,
      separate && models.has('community') ? horizonFor('community', community, cache) : undefined,
    ]);
    const calculationPlace = { ...place, candleOverride, horizon, communityHorizon };
    const calculated = {};
    const missingTimes = new Map();
    for (const group of groups.values()) {
      const available = items.filter(item => !group.missingTimes.has(item.id)).map(item => item.id);
      Object.assign(calculated, calculateDay(day, calculationPlace, group.ids, available));
      for (const id of group.ids) missingTimes.set(id, group.missingTimes);
    }
    const byMethod = Object.fromEntries(selected.map(id => [
      id, Object.fromEntries(items.map(item => {
        const value = calculated[id]?.[item.id];
        const unavailable = unavailableMethods.has(id) || missingTimes.get(id)?.has(item.id);
        return [item.id, {
          value: Number.isFinite(value) ? value : null,
          unit: item.duration ? 'minutes' : 'epoch-ms',
          local: localTime(value, item, calculationPlace, day, id, rounding),
          ...(unavailable && { unavailable: 'terrain-exclusion-not-packed' }),
        }];
      })),
    ]));
    return { date: iso, location: place, day, terrain: terrainCoverage(locationId), byMethod };
  };
}

export const calculateZmanim = createZmanimCalculator();
