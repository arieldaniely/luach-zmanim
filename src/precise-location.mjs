import { normalizePlaceName } from './location-search.mjs';

async function readJson(endpoint, params, signal) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params);
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]) });
  if (!response.ok) throw Object.assign(new Error('Location lookup failed'), { status: response.status });
  return response.json();
}

async function photon(endpoint, params, signal) {
  const url = 'https://photon.komoot.io/' + endpoint;
  try {
    return await readJson(url, { ...params, lang: 'he' }, signal);
  } catch (error) {
    if (error.status !== 400) throw error;
    return readJson(url, { ...params, lang: 'default' }, signal);
  }
}

const countryNames = new Intl.DisplayNames('he', { type: 'region' });

function addressFromFeature(feature) {
  const [lon, lat] = feature.geometry?.coordinates ?? [];
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) >= 90 || Math.abs(lon) > 180) return null;
  const { name, street, housenumber, district, locality, city, town, village, municipality, country, countrycode } =
    feature.properties ?? {};
  const streetAddress = street ? [street, housenumber].filter(Boolean).join(' ') : '';
  const settlements = [city, town, village, municipality, locality].filter(Boolean);
  const localName = settlements[0];
  const countryLabel = /^[a-z]{2}$/i.test(countrycode) ? countryNames.of(countrycode.toUpperCase()) : country;
  const label = [...new Set([streetAddress, name, district, localName, countryLabel].filter(Boolean))].join(', ');
  return { lat, lon, label, name: streetAddress || name || localName, localName, settlements, countrycode };
}

export async function findAddresses(query, bias, signal) {
  const { features } = await photon('api', { q: query, limit: 8, lat: bias.lat, lon: bias.lon, zoom: 10 }, signal);
  return (features ?? []).map(addressFromFeature).filter(item => item?.label);
}

export function deviceCoordinates() {
  return new Promise((resolve, reject) => {
    if (!globalThis.isSecureContext || !navigator.geolocation) {
      reject(new Error('Geolocation unavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }), reject,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  });
}

function cityDefaults(address, coordinates, places) {
  const names = new Set((address?.settlements ?? []).concat(address?.name ?? '').map(normalizePlaceName).filter(Boolean));
  let city;
  let bestDistance = Infinity;
  for (const place of places) {
    const delta = (place.lon - coordinates.lon + 540) % 360 - 180;
    const distance = 111 * Math.hypot(place.lat - coordinates.lat, delta * Math.cos(coordinates.lat * Math.PI / 180));
    const sameName = [place.name, ...place.aliases.split('|')].some(name => names.has(normalizePlaceName(name)));
    if (distance >= bestDistance || (names.size ? !sameName || distance > 40 : distance > 1)) continue;
    bestDistance = distance;
    city = place;
  }
  return city;
}

export async function lookupElevation({ lat, lon }, signal) {
  try {
    const { elevation } = await readJson('https://api.open-meteo.com/v1/elevation', { latitude: lat, longitude: lon }, signal);
    return Number.isFinite(elevation?.[0]) ? elevation[0] : null;
  } catch {
    return null;
  }
}

export async function resolvePreciseLocation(coordinates, address, places, signal) {
  const { lat, lon } = coordinates;
  const reverse = address ? Promise.resolve(address) : photon('reverse', { lat, lon, limit: 1 }, signal)
    .then(({ features }) => features?.[0] && addressFromFeature(features[0])).catch(() => null);
  const height = lookupElevation(coordinates, signal);
  const identified = await reverse;
  const city = cityDefaults(identified, coordinates, places);
  const country = identified?.countrycode?.toUpperCase();
  const localZone = city?.tz ?? (country === 'IL' ? 'Asia/Jerusalem' : null);
  const [elevation, tz] = await Promise.all([height, localZone ?? readJson('https://api.open-meteo.com/v1/forecast', {
    latitude: lat, longitude: lon, timezone: 'auto', forecast_days: 1, current: 'temperature_2m',
  }, signal).then(result => result.timezone).catch(() => null)]);
  const israel = city?.israel ?? (country === 'IL' || (!country && tz === 'Asia/Jerusalem'));
  return {
    lat, lon, tz, elevation,
    name: (identified?.name || city?.name || 'מיקום לפי קואורדינטות').slice(0, 70),
    cityId: city?.id, cityName: city?.name ?? identified?.localName,
    israel, walled: city?.walled ?? false, candles: city?.candles ?? (israel ? 20 : 18),
  };
}
