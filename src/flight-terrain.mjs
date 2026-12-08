import { MINUTE } from './solar.mjs';
import { loadTerrainTiles, terrainTileElevation, terrainTileSample } from './terrain-horizon.mjs';

// Keep the requests bounded on long flights. Interpolate the heights in time
// so sunrise and sunset searches see a continuous elevation profile.
export async function addFlightTerrain(paths, departure, arrival, fetcher = fetch) {
  const zoom = 7;
  const tiles = new Map();
  const intervals = Math.ceil((arrival - departure) / (MINUTE / 2));
  const step = (arrival - departure) / intervals;
  const samples = paths.map(path => Array.from({ length: intervals + 1 }, (_, i) => {
    const point = path(departure + i * step);
    if (Math.abs(point.lat) > 85.05) throw new Error('Flight exceeds terrain coverage');
    const tile = terrainTileSample(point.lat, point.lon, zoom);
    tiles.set(tile[0], null);
    return tile;
  }));
  await loadTerrainTiles(zoom, tiles, fetcher, AbortSignal.timeout(20_000));
  return paths.map((path, i) => {
    const heights = samples[i].map(point => {
      const height = terrainTileElevation(tiles, point, -12_000);
      if (!Number.isFinite(height)) throw new Error('Missing terrain along flight');
      // Water surfaces and flat horizons below sea level use zero dip.
      return Math.max(0, height);
    });
    return timestamp => {
      const index = Math.max(0, Math.min(intervals, (timestamp - departure) / step));
      const left = Math.min(intervals - 1, Math.floor(index));
      const fraction = index - left;
      return { ...path(timestamp), groundElevation: heights[left] + fraction * (heights[left + 1] - heights[left]) };
    };
  });
}
