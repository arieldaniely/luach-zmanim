const radians = Math.PI / 180;
const earthRadius = 6_371_000;
// Standard terrestrial refraction coefficient (k ≈ 0.13) raises distant skyline ridges slightly.
const terrestrialRefraction = 0.13;
const tileSize = 256;
const remoteTerrariumBase = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';
const moduleUrl = new URL(import.meta.url);
const hasLocalTerrain = ['127.0.0.1', 'localhost', '[::1]'].includes(moduleUrl.hostname);
export const horizonDistances = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 16, 20, 25, 30, 35, 40, 45, 50, 55];
export const maximumExclusion = 100;

function pixel(latitude, longitude, width) {
  const north = Math.asinh(Math.tan(Math.max(-85.05, Math.min(85.05, latitude)) * radians));
  const x = ((longitude + 180) / 360 * width + width) % width;
  return [Math.floor(x), Math.floor((1 - north / Math.PI) * width / 2)];
}

const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
const latitudeAtTile = (y, count) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / count)));

export function terrainTileSample(latitude, longitude, zoom) {
  const [x, y] = pixel(latitude, longitude, tileSize * 2 ** zoom);
  return [Math.floor(x / tileSize) + '/' + Math.floor(y / tileSize),
    ((y % tileSize) * tileSize + x % tileSize) * 4];
}

function destination(lat, lon, bearing, distance) {
  const angular = distance / earthRadius;
  const latitude = Math.asin(Math.sin(lat) * Math.cos(angular) +
    Math.cos(lat) * Math.sin(angular) * Math.cos(bearing));
  const longitude = lon + Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(lat),
    Math.cos(angular) - Math.sin(lat) * Math.sin(latitude));
  return [latitude / radians, longitude / radians];
}

function horizonAngle(observer, ground, distance) {
  const angular = distance / earthRadius;
  const radius = earthRadius + ground;
  const curvatureDrop = 2 * radius * Math.sin(angular / 2) ** 2 * (1 - terrestrialRefraction);
  const vertical = ground - observer - curvatureDrop;
  return Math.atan2(vertical, radius * Math.sin(angular)) / radians;
}

function horizonOnRay(observer, distances, heights, cutoff) {
  let angle = -Infinity;
  for (let index = 0; index < heights.length; index++) {
    const distance = distances[index];
    const ground = heights[index];
    if (distance < cutoff || !Number.isFinite(ground)) continue;
    const current = horizonAngle(observer, ground, distance);
    // Include the skyline immediately beyond the cutoff even when it falls
    // between samples on a descending ridge.
    const previous = distances[index - 1];
    if (previous < cutoff && distance > cutoff && Number.isFinite(heights[index - 1])) {
      const from = horizonAngle(observer, heights[index - 1], previous);
      const fraction = (cutoff - previous) / (distance - previous);
      angle = Math.max(angle, from + (current - from) * fraction);
    }
    angle = Math.max(angle, current);
  }
  return Number.isFinite(angle) ? angle : NaN;
}

export function terrainProfiles(observer, rays, distances = horizonDistances) {
  const samples = rays.map(ray => ({
    distances: ray.map(([distance]) => distance),
    heights: ray.map(([, height]) => height),
  }));
  return new Map(distances.map(excluded => [excluded, samples.map(ray =>
    horizonOnRay(observer, ray.distances, ray.heights, excluded * 1000))]));
}

export function terrainSurvey(place) {
  if (Math.abs(place.lat) > 83) throw new Error('Terrain latitude is outside the coverage area');
  // Lower tile zoom near the poles keeps the 110 km survey bounded in size.
  const zoom = Math.max(7, 11 + Math.ceil(Math.log2(Math.cos(place.lat * radians))));
  const tiles = new Map();
  const elevation = Math.max(0, place.elevation ?? 0);
  const seaHorizon = Math.sqrt(2 * earthRadius * elevation / (1 - terrestrialRefraction));
  const maxDistance = Math.min(200_000, Math.max(110_000, Math.ceil(seaHorizon + 40_000)));
  const latitude = place.lat * radians;
  const angularRadius = maxDistance / earthRadius;
  const longitudeRadius = Math.asin(Math.sin(angularRadius) / Math.cos(latitude)) / radians;
  const count = 2 ** zoom;
  const west = Math.floor((place.lon + 180 - longitudeRadius) / 360 * count);
  const east = Math.floor((place.lon + 180 + longitudeRadius) / 360 * count);
  const [, north] = pixel(place.lat + angularRadius / radians, place.lon, count);
  const [, south] = pixel(place.lat - angularRadius / radians, place.lon, count);
  for (let x = west; x <= east; x++) {
    const left = 360 * x / count - 180;
    const right = left + 360 / count;
    const delta = (place.lon - clamp(place.lon, left, right)) * radians;
    const nearestLatitude = Math.atan2(Math.sin(latitude), Math.cos(latitude) * Math.cos(delta));
    for (let y = north; y <= south; y++) {
      const nearest = clamp(nearestLatitude, latitudeAtTile(y + 1, count), latitudeAtTile(y, count));
      const dot = Math.sin(latitude) * Math.sin(nearest) + Math.cos(latitude) * Math.cos(nearest) * Math.cos(delta);
      if (dot >= Math.cos(angularRadius) - 1e-12) tiles.set((x % count + count) % count + '/' + y, null);
    }
  }
  return { zoom, tiles, maxDistance, center: terrainTileSample(place.lat, place.lon, zoom) };
}

export async function loadTerrainTiles(zoom, tiles, fetcher = fetch, deadline) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = tileSize;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const controller = new AbortController();
  const { signal } = controller;
  const queue = [...tiles.keys()];
  const allowRemote = typeof navigator === 'undefined' || navigator.onLine !== false;
  try {
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (queue.length && !signal.aborted) {
        const key = queue.pop();
        const tile = zoom + '/' + key + '.png';
        const options = { signal: AbortSignal.any([signal, deadline ?? AbortSignal.timeout(15_000)]) };
        let response = hasLocalTerrain
          ? await fetcher(new URL('../assets/terrain/' + tile, moduleUrl), options).catch(() => null)
          : null;
        if ((!response?.ok || response.status === 204) && allowRemote && !options.signal.aborted) {
          response = await fetcher(remoteTerrariumBase + tile, options).catch(() => null);
        }
        if (!response?.ok || response.status === 204) throw new Error('Elevation tile unavailable: ' + zoom + '/' + key);
        const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
        context.clearRect(0, 0, tileSize, tileSize);
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        tiles.set(key, context.getImageData(0, 0, tileSize, tileSize).data);
      }
    }));
  } finally {
    controller.abort();
  }
}

export function terrainTileElevation(tiles, [key, index], minimum = -500) {
  const colors = tiles.get(key);
  if (!colors || colors[index + 3] === 0) return NaN;
  const height = colors[index] * 256 + colors[index + 1] + colors[index + 2] / 256 - 32768;
  return height < minimum ? NaN : height;
}

// Traverse each straight projected segment through grid cells, in the order
// encountered. Entry and exit are fractions along the same segment.
function walkRaster(x0, y0, x1, y1, size, visit) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  const strideX = dx ? size / Math.abs(dx) : Infinity;
  const strideY = dy ? size / Math.abs(dy) : Infinity;
  let x = Math.floor(x0 / size);
  let y = Math.floor(y0 / size);
  let tx = dx ? ((x + (sx > 0 ? 1 : 0)) * size - x0) / dx : Infinity;
  let ty = dy ? ((y + (sy > 0 ? 1 : 0)) * size - y0) / dy : Infinity;
  let entry = 0;
  while (entry < 1) {
    const exit = Math.min(tx, ty, 1);
    if (exit > entry) visit(x, y, entry, exit);
    if (tx < ty) {
      x += sx;
      tx += strideX;
    } else {
      y += sy;
      ty += strideY;
    }
    entry = exit;
  }
}

const blockSize = 8;
const blocksPerTile = tileSize / blockSize;
const minDistance = 50;
const curvature = 1 - terrestrialRefraction;
const roughDistances = [200, 600, 1200, 2400, 4000, 6000, 9000, 13_000, 18_000,
  24_000, 32_000, 42_000, 55_000, 72_000, 95_000, 125_000, 160_000];

export function rasterHorizon(place, zoom, tiles, maxDistance, observer) {
  const count = 2 ** zoom;
  const width = count * tileSize;
  const lat = place.lat * radians;
  const lon = place.lon * radians;
  const maxima = new Map();
  const rays = new Map();
  // Trace at roughly half a native pixel across the most distant part of the survey.
  const degreesPerBin = earthRadius * 2 * Math.PI * Math.cos(lat) / width / maxDistance / radians / 2;
  const bins = Math.ceil(360 / degreesPerBin);

  function tileKey(x, y) {
    return (x % count + count) % count + '/' + y;
  }

  function roughSkyline(bearing) {
    return [...roughDistances.filter(distance => distance < maxDistance), maxDistance].map(distance => {
      const [latitude, longitude] = destination(lat, lon, bearing, distance);
      const ground = terrainTileElevation(tiles, terrainTileSample(latitude, longitude, zoom));
      return [distance, Number.isFinite(ground) ? horizonAngle(observer, ground, distance) : -Infinity];
    });
  }

  function blockMaximum(key, blockX, blockY) {
    const colors = tiles.get(key);
    if (!colors) return -Infinity;
    let cache = maxima.get(key);
    if (!cache) {
      cache = new Float32Array(blocksPerTile * blocksPerTile).fill(NaN);
      maxima.set(key, cache);
    }
    const index = blockY * blocksPerTile + blockX;
    if (Number.isNaN(cache[index])) {
      let highest = -Infinity;
      for (let row = blockY * blockSize; row < (blockY + 1) * blockSize; row++) {
        let pixelIndex = (row * tileSize + blockX * blockSize) * 4;
        const end = pixelIndex + blockSize * 4;
        for (; pixelIndex < end; pixelIndex += 4) {
          if (colors[pixelIndex + 3]) {
            const height = colors[pixelIndex] * 256 + colors[pixelIndex + 1] + colors[pixelIndex + 2] / 256 - 32768;
            if (height >= -500 && height > highest) highest = height;
          }
        }
      }
      cache[index] = highest;
    }
    return cache[index];
  }

  function trace(bearing) {
    function project(distance) {
      const [latitude, longitude] = destination(lat, lon, bearing, distance);
      const mercator = Math.asinh(Math.tan(clamp(latitude, -85.05, 85.05) * radians));
      return [(longitude + 180) / 360 * width, (1 - mercator / Math.PI) * width / 2];
    }

    const peaks = [];
    let bestSlope = -Infinity;
    let far = maxDistance;
    let [x0, y0] = project(far);
    while (far > minDistance) {
      // Project short geodesic segments so that raster traversal follows the
      // curved ray, including across tile edges and the antimeridian.
      const near = Math.max(minDistance, far - 800);
      const [x1, y1] = project(near);
      walkRaster(x0, y0, x1, y1, blockSize, (bx, by, from, to) => {
        const tileX = Math.floor(bx / blocksPerTile);
        const tileY = Math.floor(by / blocksPerTile);
        const key = tileKey(tileX, tileY);
        const height = blockMaximum(key, bx - tileX * blocksPerTile, by - tileY * blocksPerTile);
        if (!Number.isFinite(height)) return;
        const closest = far + (near - far) * to;
        const furthest = far + (near - far) * from;
        // Positive height contributions peak at the near edge. For a negative
        // contribution use the far edge, while bounding curvature at the near edge.
        const vertical = (height - observer) / (earthRadius + height);
        const edge = (vertical >= 0 ? closest : furthest) / earthRadius;
        const bound = vertical / Math.sin(edge) - curvature * Math.tan(closest / earthRadius / 2);
        if (bound <= bestSlope) return;
        const boxX = tileX * tileSize;
        const boxY = tileY * tileSize;
        const cellX = fraction => x0 + (x1 - x0) * fraction - boxX;
        const cellY = fraction => y0 + (y1 - y0) * fraction - boxY;
        walkRaster(cellX(from), cellY(from), cellX(to), cellY(to), 1, (x, y, entry, exit) => {
          if (x < 0 || y < 0 || x >= tileSize || y >= tileSize) return;
          const ground = terrainTileElevation(tiles, [key, (y * tileSize + x) * 4]);
          if (!Number.isFinite(ground)) return;
          const cellFar = furthest + (closest - furthest) * entry;
          const cellNear = furthest + (closest - furthest) * exit;
          // The maximum of the angular slope can lie inside a cell below the
          // observer, where the height deficit and curvature balance.
          const heightRatio = (ground - observer) / (earthRadius + ground);
          const peak = heightRatio < 0
            ? earthRadius * Math.acos(curvature / (curvature - heightRatio))
            : cellNear;
          const angular = clamp(peak, cellNear, cellFar) / earthRadius;
          const slope = heightRatio / Math.sin(angular) - curvature * Math.tan(angular / 2);
          if (slope > bestSlope) {
            const previous = peaks.at(-1);
            if (previous?.ground === ground && Math.abs(previous.near - cellFar) < 1e-6) {
              previous.near = cellNear;
              previous.peak = peak;
              previous.slope = slope;
            } else {
              peaks.push({ near: cellNear, far: cellFar, peak, ground, outer: bestSlope, slope });
            }
            bestSlope = slope;
          }
        });
      });
      far = near;
      x0 = x1;
      y0 = y1;
    }
    return peaks;
  }

  function exactAngle(peaks, cutoff) {
    let low = 0;
    let high = peaks.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (peaks[mid].far > cutoff) low = mid + 1;
      else high = mid;
    }
    if (low === 0) return NaN;
    const { near, far, peak, ground, outer, slope } = peaks[low - 1];
    if (cutoff <= near) return Math.atan(slope) / radians;
    return Math.max(Math.atan(outer) / radians, horizonAngle(observer, ground, clamp(peak, cutoff, far)));
  }

  function roughAngle(samples, cutoff) {
    let lower = -Infinity;
    for (const [distance, angle] of samples) {
      if (distance >= cutoff && angle > lower) lower = angle;
    }
    return lower;
  }

  return {
    bearingStep: 360 / bins,
    lowest: horizonAngle(observer, -500, maxDistance),
    bearingBins: bins,
    compileRay(bin, exclusions, write) {
      const bearing = bin * 2 * Math.PI / bins;
      const peaks = trace(bearing);
      const rough = roughSkyline(bearing);
      for (const excluded of exclusions) {
        const cutoff = excluded * 1000;
        write(bin, excluded, exactAngle(peaks, cutoff), roughAngle(rough, cutoff));
      }
    },
    angleAt(bearing, excluded, isBlocked) {
      if (!Number.isFinite(excluded) || excluded < 0 || excluded > maximumExclusion) return NaN;
      const bin = (Math.round(bearing / 360 * bins) % bins + bins) % bins;
      const rayBearing = bin * 2 * Math.PI / bins;
      if (!rays.has(bin)) {
        if (rays.size >= 8192) rays.delete(rays.keys().next().value);
        rays.set(bin, {});
      }
      const cutoff = excluded * 1000;
      const ray = rays.get(bin);
      if (!ray.peaks && isBlocked) {
        ray.rough ??= roughSkyline(rayBearing);
        const lower = roughAngle(ray.rough, cutoff);
        // A single sampled obstruction can prove the limb is still hidden.
        // Any possible visibility is always checked against the raster.
        if (Number.isFinite(lower) && isBlocked(lower)) return lower;
      }
      return exactAngle(ray.peaks ??= trace(rayBearing), cutoff);
    },
  };
}

export async function loadTerrainHorizon(place, fetcher = fetch) {
  return terrainHorizonFromTiles(place, (zoom, tiles) => loadTerrainTiles(zoom, tiles, fetcher));
}

export async function terrainHorizonFromTiles(place, loadTiles) {
  const { zoom, tiles, center, maxDistance } = terrainSurvey(place);
  await loadTiles(zoom, tiles);
  const modelElevation = terrainTileElevation(tiles, center);
  const ground = place.id === 'custom' || !Number.isFinite(modelElevation) ? place.elevation : modelElevation;
  const defaultEyeHeight = 1.7;
  const views = new Map();
  function atEyeHeight(height) {
    if (!views.has(height)) views.set(height, rasterHorizon(place, zoom, tiles, maxDistance, ground + height));
    return views.get(height);
  }
  return { ...atEyeHeight(defaultEyeHeight), atEyeHeight };
}
