import { communityObservationPlace } from '../src/community-solar.mjs';
import { locations } from '../src/locations.mjs';
import { terrainSurvey } from '../src/terrain-horizon.mjs';

export const offlineLocations = locations;

const radians = Math.PI / 180;
const earthRadius = 6_371_000;
const blocksPerTile = 32;
const latitudeAtBlock = (y, width) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / width)));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function offlineTilePlan(places = offlineLocations) {
  const masks = new Map();
  for (const place of places) {
    for (const point of new Set([place, communityObservationPlace(place)])) {
      const { zoom, tiles, maxDistance } = terrainSurvey(point);
      const width = blocksPerTile * 2 ** zoom;
      const center = width * (point.lon + 180) / 360;
      const sinLat = Math.sin(point.lat * radians);
      const cosLat = Math.cos(point.lat * radians);
      // The raster traverses projected chords between geodesic points at most
      // 800 m apart. Within this catalog's latitudes (<70°), the latitude and
      // longitude legs to either endpoint sum to less than 2 km.
      if (Math.abs(point.lat) >= 70) throw new Error('Update terrain clipping for this latitude');
      const cosRadius = Math.cos((maxDistance + 2000) / earthRadius);
      const rows = new Map();
      const widestLatitude = Math.asin(sinLat / cosRadius);
      for (const key of tiles.keys()) {
        const id = zoom + '/' + key;
        if (!masks.has(id)) masks.set(id, new Uint32Array(blocksPerTile));
        const mask = masks.get(id);
        const [x, y] = key.split('/').map(Number);
        const baseX = x * blocksPerTile;
        const tileX = baseX + width * Math.round((center - baseX) / width);
        if (!rows.has(y)) {
          rows.set(y, Array.from({ length: blocksPerTile }, (_, row) => {
            const north = latitudeAtBlock(y * blocksPerTile + row, width);
            const south = latitudeAtBlock(y * blocksPerTile + row + 1, width);
            const lat = clamp(widestLatitude, south, north);
            // Minimize the longitude bound's cosine over the entire block row.
            const limit = (cosRadius - sinLat * Math.sin(lat)) / (cosLat * Math.cos(lat));
            const halfWidth = Math.acos(clamp(limit, -1, 1)) * width / (2 * Math.PI);
            return limit <= 1 ? [Math.floor(center - halfWidth), Math.floor(center + halfWidth)] : null;
          }));
        }
        for (const [row, interval] of rows.get(y).entries()) {
          if (!interval) continue;
          const low = Math.max(interval[0] - tileX, 0);
          const high = Math.min(interval[1] - tileX, blocksPerTile - 1);
          if (low <= high) mask[row] |= (0xffffffff >>> (31 - high)) & (0xffffffff << low);
        }
      }
    }
  }
  return masks;
}

export const offlineTileKeys = () => [...offlineTilePlan().keys()].sort();
