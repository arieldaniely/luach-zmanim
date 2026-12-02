const radians = Math.PI / 180;
const earthRadius = 6_371_000;
const tileSize = 256;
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
  const vertical = ground - observer - 2 * radius * Math.sin(angular / 2) ** 2;
  return Math.atan2(vertical, radius * Math.sin(angular)) / radians;
}

export function terrainProfiles(observer, rays, distances = horizonDistances) {
  return new Map(distances.map(excluded => [excluded, rays.map(ray => {
    let angle = -Infinity;
    for (const [distance, ground] of ray) {
      if (distance > excluded * 1000 && Number.isFinite(ground)) {
        angle = Math.max(angle, horizonAngle(observer, ground, distance));
      }
    }
    return Number.isFinite(angle) ? angle : NaN;
  })]));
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

  const bearingCount = 720;
  const rays = Array.from({ length: bearingCount }, (_, index) => {
    const bearing = index * 2 * Math.PI / bearingCount;
    const ray = [];
    for (let distance = 50; distance <= 110_000; distance += distance < 2000 ? 65 : distance < 12_000 ? 200 : 450) {
      const [lat, lon] = destination(place.lat * radians, place.lon * radians, bearing, distance);
      ray.push([distance, sample(lat, lon)]);
    }
    return ray;
  });
  const center = sample(place.lat, place.lon);
  return { zoom, tiles, rays, center };
}

export async function loadTerrainHorizon(place, fetcher = fetch) {
  const { zoom, tiles, rays, center } = terrainSurvey(place);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = tileSize;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const signal = AbortSignal.timeout(15_000);
  const queue = [...tiles.keys()];
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (queue.length) {
      const key = queue.pop();
      const response = await fetcher('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/' + zoom + '/' + key + '.png',
        { signal, referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error('Elevation tile returned ' + response.status);
      const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
      context.clearRect(0, 0, tileSize, tileSize);
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      tiles.set(key, context.getImageData(0, 0, tileSize, tileSize).data);
    }
  }));
  const elevation = ([key, index]) => {
    const colors = tiles.get(key);
    const height = colors[index] * 256 + colors[index + 1] + colors[index + 2] / 256 - 32768;
    return colors[index + 3] === 0 || height < -500 ? NaN : height;
  };
  const modelElevation = elevation(center);
  const ground = place.id === 'custom' || !Number.isFinite(modelElevation) ? place.elevation : modelElevation;
  const observer = ground + 1.7;
  const sampled = rays.map(ray => ray.map(([distance, point]) => [distance, elevation(point)]));
  const profiles = new Map();
  return { get(excluded) {
    if (!profiles.has(excluded) && Number.isFinite(excluded) && excluded >= 0 && excluded <= maximumExclusion) {
      profiles.set(excluded, terrainProfiles(observer, sampled, [excluded]).get(excluded));
    }
    return profiles.get(excluded);
  } };
}
