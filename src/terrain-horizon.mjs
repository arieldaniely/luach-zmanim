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
  const width = tileSize * 2 ** zoom;
  const tiles = new Map();
  function sample(lat, lon) {
    const [x, y] = pixel(lat, lon, width);
    const key = Math.floor(x / tileSize) + '/' + Math.floor(y / tileSize);
    if (!tiles.has(key)) tiles.set(key, null);
    return [key, ((y % tileSize) * tileSize + x % tileSize) * 4];
  }

  const elevation = Math.max(0, place.elevation ?? 0);
  const seaHorizon = Math.sqrt(2 * earthRadius * elevation / (1 - terrestrialRefraction));
  const maxDistance = Math.min(200_000, Math.max(110_000, Math.ceil(seaHorizon + 40_000)));
  const sampleDistances = [];
  for (let distance = 50; distance <= maxDistance; distance += distance < 2000 ? 65 : distance < 12_000 ? 200 : 450) {
    sampleDistances.push(distance);
    // Keep the original samples and also resolve ridges at the common long
    // exclusions. A 450 m interval there can skip several terrain pixels.
    if (distance >= 29_550 && distance < 60_000) {
      for (let offset = 75; offset < 450; offset += 75) sampleDistances.push(distance + offset);
    }
  }
  // At 50 km, a quarter-degree bearing step covers about 218 m instead of 436 m.
  const bearingCount = 1440;
  const rays = Array.from({ length: bearingCount }, (_, index) => {
    const bearing = index * 2 * Math.PI / bearingCount;
    const ray = [];
    for (const distance of sampleDistances) {
      const [lat, lon] = destination(place.lat * radians, place.lon * radians, bearing, distance);
      ray.push([distance, sample(lat, lon)]);
    }
    return ray;
  });
  const center = sample(place.lat, place.lon);
  return { zoom, tiles, rays, center, sampleDistances };
}

export async function loadTerrainHorizon(place, fetcher = fetch) {
  const { zoom, tiles, rays, center, sampleDistances } = terrainSurvey(place);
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
        const options = { signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) };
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
  const elevation = ([key, index]) => {
    const colors = tiles.get(key);
    const height = colors[index] * 256 + colors[index + 1] + colors[index + 2] / 256 - 32768;
    return colors[index + 3] === 0 || height < -500 ? NaN : height;
  };
  const modelElevation = elevation(center);
  const ground = place.id === 'custom' || !Number.isFinite(modelElevation) ? place.elevation : modelElevation;
  const observer = ground + 1.7;
  // Retain a compact height array per bearing and share distances across rays.
  const sampled = rays.map(ray => Float32Array.from(ray, ([, point]) => elevation(point)));
  const profiles = new Map();
  return { get(excluded) {
    if (!profiles.has(excluded) && Number.isFinite(excluded) && excluded >= 0 && excluded <= maximumExclusion) {
      profiles.set(excluded, sampled.map(heights => horizonOnRay(observer, sampleDistances, heights, excluded * 1000)));
    }
    return profiles.get(excluded);
  } };
}
