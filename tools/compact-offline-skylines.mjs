import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeAngles } from '../offline/skyline.mjs';
import { encodeAngles } from './compile-offline-skylines.mjs';
import { offlineLocations } from './offline-terrain-plan.mjs';

const rad = Math.PI / 180;
const declinationLimit = Math.sin(25 * rad);

function extrema(a, b, from, through) {
  const first = a * Math.sin(from) + b * Math.cos(from);
  const last = a * Math.sin(through) + b * Math.cos(through);
  let low = Math.min(first, last);
  let high = Math.max(first, last);
  const peak = Math.atan2(a, b);
  if (peak >= from && peak <= through) high = Math.hypot(a, b);
  const valley = peak + (peak > 0 ? -Math.PI : Math.PI);
  if (valley >= from && valley <= through) low = -Math.hypot(a, b);
  return [low, high];
}

export function solarBearingMask(place, bins, lowest, highest) {
  if (Math.abs(place.lat) >= 60) return new Uint8Array(bins).fill(1);
  // The NOAA obliquity polynomial stays within 25° for civil years 0001–9999.
  // Visible scans start at most a step before the lowest-limb crossing. Three
  // degrees cover solar radius, the two refraction models and that extra step.
  // A degree above the tallest ridge covers the last full scan step and the
  // binary search, whose endpoints are no more than four seconds apart.
  const from = (lowest - 3) * rad;
  const through = Math.min(90, highest + 1) * rad;
  const sinLat = Math.sin(place.lat * rad);
  const cosLat = Math.cos(place.lat * rad);
  const halfBin = Math.PI / bins;
  return Uint8Array.from({ length: bins }, (_, bin) => {
    const cosBearing = Math.cos(bin * 2 * Math.PI / bins);
    // sin(declination) = sin(lat) sin(alt) + cos(lat) cos(alt) cos(az).
    // Widen the cosine by half a bin in radians to include rounding endpoints.
    const [low] = extrema(sinLat, cosLat * (cosBearing - halfBin), from, through);
    const [, high] = extrema(sinLat, cosLat * (cosBearing + halfBin), from, through);
    return low <= declinationLimit && high >= -declinationLimit;
  });
}

export function compactColumns(place, data, columns) {
  let highest = -Infinity;
  for (const arrays of columns.values()) {
    for (const angles of arrays) {
      for (const angle of angles) if (Number.isFinite(angle)) highest = Math.max(highest, angle);
    }
  }
  if (!Number.isFinite(highest)) return columns;
  const mask = solarBearingMask(place, data.bins, data.lowest, highest);
  const needsRough = new Uint8Array(data.bins);
  for (const [exact, rough] of columns.values()) {
    for (let bin = 0; bin < data.bins; bin++) {
      const lower = rough[bin];
      const upper = exact[bin];
      // The solar limb clearance decreases as the ridge rises, except at
      // the Sinclair-to-Bennett switch at 15°. Where the rough test can
      // disagree with the final trace, keep it for every cutoff in that bin
      // so the engine warms the ray cache at the same points as the site.
      if (Number.isFinite(lower) && (!(lower <= upper) || (lower < 15 && upper >= 15))) needsRough[bin] = 1;
    }
  }
  for (const arrays of columns.values()) {
    for (const [i, angles] of arrays.entries()) {
      const missing = i === 0 ? NaN : -Infinity;
      for (let bin = 0; bin < angles.length; bin++) {
        if (!mask[bin] || (i === 1 && !needsRough[bin])) angles[bin] = missing;
      }
    }
  }
  return columns;
}

if (process.argv[2] && import.meta.filename.endsWith('compact-offline-skylines.mjs') &&
    process.argv[1]?.endsWith('compact-offline-skylines.mjs')) {
  const [source, output, only, limit] = process.argv.slice(2);
  if (!output) throw new Error('Usage: node tools/compact-offline-skylines.mjs COMPILED OUTPUT [city,city]');
  mkdirSync(output, { recursive: true });
  for (const place of offlineLocations.filter(place => !place.israel && (!only || only === 'all' || only.split(',').includes(place.id)))) {
    const metadata = JSON.parse(readFileSync(join(source, place.id + '.json')));
    for (const eye of [1.7, 1.5]) {
      const data = metadata[eye];
      const columns = new Map(Object.entries(data.columns).filter(([key]) => !limit || key === '0').map(([key, file]) =>
        [key, decodeAngles(readFileSync(join(source, file)), data.bins)]));
      for (const [key, angles] of compactColumns(place, data, columns)) {
        writeFileSync(join(output, data.columns[key]), encodeAngles(angles));
      }
      data.columns = Object.fromEntries([...columns.keys()].map(key => [key, data.columns[key]]));
    }
    writeFileSync(join(output, place.id + '.json'), JSON.stringify(metadata));
  }
}
