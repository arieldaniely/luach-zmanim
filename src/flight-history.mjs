import { blendHistoricalTracks } from './flight-zmanim.mjs';

const API = 'https://adsb.aero/api/v1';
const DAY = 86_400_000;
const CACHE_KEY = 'ofek:adsb-aero-routes:v2';

async function readJson(request, url, options) {
  const response = await request(url, options);
  if (!response.ok) throw new Error('Flight history unavailable');
  return response.json();
}

async function callsigns(number, request, includeNames = false) {
  const match = /^(?<airline>[A-Z]{3}|[A-Z0-9]{2})(?<digits>\d{1,4})(?<suffix>[A-Z]?)$/.exec(number);
  if (!match) return { candidates: [], names: new Map() };
  const { airline, digits, suffix } = match.groups;
  let operators = [airline];
  const names = new Map();
  if (airline.length === 2 || includeNames) {
    const response = await request(new URL('../assets/flight-airline-codes.csv', import.meta.url));
    if (!response.ok) throw new Error('Airline codes unavailable');
    for (const line of (await response.text()).split(/\r?\n/)) {
      const row = /^([^,]+),([^,]+)(?:,(.*))?$/.exec(line);
      if (!row || (airline !== row[1] && airline !== row[2])) continue;
      names.set(row[2], (row[3] || '').replace(/^"|"$/g, '').replaceAll('""', '"'));
    }
    if (airline.length === 2) operators = [...names.keys()];
  }
  const serial = String(Number(digits));
  const candidates = operators.flatMap(operator => Array.from({ length: 5 - serial.length },
    (_, index) => operator + serial.padStart(serial.length + index, '0') + suffix));
  return { candidates, names };
}

function callsignFilter(candidates) {
  const prefixes = candidates.map(callsign_prefix => ({ callsign_prefix }));
  return prefixes.length === 1 ? prefixes[0] : { or: prefixes };
}

export async function findRecentFlights(number, request = fetch) {
  const { candidates, names } = await callsigns(number, request, true);
  if (!candidates.length) return [];
  const result = await readJson(request, API + '/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({
      match: callsignFilter(candidates), window_days: 7, limit: 200, include_path: false,
    }),
  });
  return (result.flights ?? []).flatMap(flight => {
    const sign = flight.callsign?.trim().toUpperCase();
    const start = Date.parse(flight.start_ts);
    const end = Date.parse(flight.end_ts);
    if (!candidates.includes(sign) || !flight.start_airport_ident || !flight.end_airport_ident
        || !(end > start && end - start < 29 * 3_600_000 && end <= Date.now())) return [];
    return [{ start, end, origin: flight.start_airport_ident, destination: flight.end_airport_ident,
      airline: names.get(sign.slice(0, 3)) }];
  });
}

function routePoints(flight) {
  const start = Date.parse(flight.start_ts) / 1000;
  const duration = Date.parse(flight.end_ts) / 1000 - start;
  if (!(duration > 0 && duration <= 30 * 3600) || flight.path?.type !== 'MultiLineString'
      || !Array.isArray(flight.path.coordinates)) return [];
  const points = new Map();
  for (const [segmentIndex, segment] of flight.path.coordinates.entries()) {
    for (const [index, [lon, lat, altitude]] of segment.entries()) {
      const timestamp = flight.timestamps?.[segmentIndex]?.[index];
      const fraction = (timestamp - start) / duration;
      if (!Number.isFinite(timestamp) || !(fraction > 0 && fraction < 1)
          || !Number.isFinite(lon) || Math.abs(lon) > 180 || !Number.isFinite(lat) || Math.abs(lat) > 90) continue;
      const elevation = Number.isFinite(altitude) && altitude >= -2000 && altitude <= 65_000
        ? altitude * 0.3048 : undefined;
      points.set(timestamp, { lat, lon, fraction, elevation });
    }
  }
  const ordered = [...points.values()].sort((a, b) => a.fraction - b.fraction);
  const boundaries = [{ fraction: 0 }, ...ordered, { fraction: 1 }];
  // Allow gaps over oceans, but require observations across most of the trip.
  if (ordered.length < 3 || boundaries.some((point, index) =>
    index > 0 && point.fraction - boundaries[index - 1].fraction > 0.6)) return [];
  return ordered;
}

function readCache(now) {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '[]').filter(entry => entry.expires > now);
  } catch {
    return [];
  }
}

function saveResult(key, route) {
  const now = Date.now();
  const expires = now + (route ? 3 * DAY : 20 * 60_000);
  try {
    const remaining = readCache(now).filter(entry => entry.key !== key).slice(0, 11);
    localStorage.setItem(CACHE_KEY, JSON.stringify([{ key, route, expires }, ...remaining]));
  } catch {
    // The calculation still works when browser storage is unavailable.
  }
  return route;
}

export async function findPublicFlightRoute(number, origin, destination, departure, request = fetch) {
  const now = Date.now();
  const dayStart = new Date(Math.floor(departure / DAY) * DAY).toISOString();
  const cutoff = departure >= now ? undefined : dayStart;
  const key = [number, origin.icao, destination.icao, cutoff || 'recent'].join('/');
  const cached = readCache(now).find(entry => entry.key === key);
  if (cached) return cached.route;

  try {
    const { candidates } = await callsigns(number, request);
    if (!candidates.length) return null;
    const signal = AbortSignal.timeout(12_000);
    const endpoint = (mode, airport) => ({ endpoint_within: {
      mode, geometry: { type: 'Circle', coordinates: [airport.lon, airport.lat], radius: 60_000 },
    } });
    const result = await readJson(request, API + '/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        match: { and: [
          callsignFilter(candidates),
          endpoint('start', origin), endpoint('end', destination),
        ] },
        end_date: cutoff,
        window_days: 7,
        limit: 50,
        include_path: false,
      }),
    });
    const matches = (result.flights ?? []).filter(flight => candidates.includes(flight.callsign?.trim().toUpperCase())
      && flight.start_airport_ident === origin.icao && flight.end_airport_ident === destination.icao
      && typeof flight.flight_id === 'string' && Number.isFinite(Date.parse(flight.start_ts))
      && Date.parse(flight.end_ts) <= departure)
      .sort((a, b) => Date.parse(b.start_ts) - Date.parse(a.start_ts));
    const distinct = [];
    for (const match of matches) {
      const start = Date.parse(match.start_ts);
      if (distinct.some(flight => Math.abs(Date.parse(flight.start_ts) - start) < 30 * 60_000)) continue;
      distinct.push(match);
      if (distinct.length === 5) break;
    }
    const tracks = [];
    for (let i = 0; i < distinct.length && !signal.aborted; i += 2) {
      const batch = await Promise.allSettled(distinct.slice(i, i + 2).map(async match => {
        const flight = await readJson(request, API + '/flights/' + encodeURIComponent(match.flight_id), { signal });
        return { date: match.start_ts.slice(0, 10), points: routePoints(flight) };
      }));
      for (const result of batch) if (result.status === 'fulfilled' && result.value.points.length) tracks.push(result.value);
    }
    const route = blendHistoricalTracks(origin, destination, tracks, 'adsb.aero');
    return signal.aborted && !route ? null : saveResult(key, route);
  } catch {
    return null;
  }
}
