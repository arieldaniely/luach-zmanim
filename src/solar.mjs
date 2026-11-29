// Solar coordinates from NOAA's published Meeus-based equations.
const RAD = Math.PI / 180;
const DAY = 86_400_000;
export const MINUTE = 60_000;
const sin = angle => Math.sin(angle * RAD);
const cos = angle => Math.cos(angle * RAD);
const formatters = new Map();

export function formatter(zone, kind = 'date') {
  const key = zone + '/' + kind;
  if (!formatters.has(key)) {
    const options = kind === 'date'
      ? { year: 'numeric', month: '2-digit', day: '2-digit' }
      : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        ...(kind === 'seconds' ? { second: '2-digit' } : {}) };
    formatters.set(key, new Intl.DateTimeFormat('en-CA', { timeZone: zone, ...options }));
  }
  return formatters.get(key);
}

export function dateInZone(timestamp, zone) {
  const parts = formatter(zone).formatToParts(timestamp);
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type).value).join('-');
}

function coordinates(timestamp) {
  const t = (timestamp / DAY + 2440587.5 - 2451545) / 36525;
  const longitude = (280.46646 + t * (36000.76983 + 0.0003032 * t)) % 360;
  const anomaly = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const center = sin(anomaly) * (1.914602 - t * (0.004817 + 0.000014 * t))
    + sin(2 * anomaly) * (0.019993 - 0.000101 * t) + sin(3 * anomaly) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const apparent = longitude + center - 0.00569 - 0.00478 * sin(omega);
  const obliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - 0.001813 * t))) / 60) / 60
    + 0.00256 * cos(omega);
  const y = Math.tan(obliquity * RAD / 2) ** 2;
  const equation = 4 / RAD * (y * sin(2 * longitude) - 2 * eccentricity * sin(anomaly)
    + 4 * eccentricity * y * sin(anomaly) * cos(2 * longitude)
    - y * y / 2 * sin(4 * longitude) - 1.25 * eccentricity ** 2 * sin(2 * anomaly));
  const distance = 1.000001018 * (1 - eccentricity ** 2) / (1 + eccentricity * cos(anomaly + center));
  return { equation, declination: Math.asin(sin(obliquity) * sin(apparent)) / RAD, distance };
}

function transit(day, longitude) {
  const meanNoon = day + (720 - 4 * longitude) * MINUTE;
  return meanNoon - coordinates(meanNoon - coordinates(meanNoon).equation * MINUTE).equation * MINUTE;
}

export function sunOverEarth(timestamp) {
  const { equation, declination } = coordinates(timestamp);
  const minutes = (timestamp / MINUTE % 1440 + 1440) % 1440;
  const longitude = 180 - (minutes + equation) / 4;
  return { latitude: declination, longitude: (longitude + 540) % 360 - 180 };
}

export function solarDay(iso, location) {
  const day = Date.parse(iso + 'T00:00:00Z');
  const { lat, lon, tz, elevation = 0 } = location;
  const noon = [0, -1, 1].map(offset => transit(day + offset * DAY, lon))
    .find(candidate => dateInZone(candidate, tz) === iso) ?? null;
  const absAltitude = timestamp => {
    const { equation, declination } = coordinates(timestamp);
    const angle = (timestamp / MINUTE % 1440 + 1440 + equation + 4 * lon) / 4;
    return Math.asin(sin(lat) * sin(declination) - cos(lat) * cos(declination) * cos(angle)) / RAD;
  };
  const cache = new Map();
  function crossing(depression, morning) {
    if (noon === null) return null;
    const key = depression + '/' + morning;
    if (cache.has(key)) return cache.get(key);
    // Bracket the event between upper transit and the neighboring lower transit.
    const relativeNoon = noon + (morning ? -12 : 12) * 60 * MINUTE;
    let low = 0;
    let high = Math.abs(relativeNoon - noon);
    const direction = morning ? -1 : 1;
    if (absAltitude(noon) + depression < 0 || absAltitude(relativeNoon) + depression > 0) {
      cache.set(key, null);
      return null;
    }
    for (let iteration = 0; iteration < 24; iteration += 1) {
      const middle = (low + high) / 2;
      if (absAltitude(noon + direction * middle) + depression > 0) low = middle;
      else high = middle;
    }
    const result = noon + direction * (low + high) / 2;
    cache.set(key, result);
    return result;
  }
  const dip = Math.acos(6356.9 / (6356.9 + Math.max(0, elevation) / 1000)) / RAD;
  const noonCoordinates = noon === null ? null : coordinates(noon);
  const apparentHorizon = noonCoordinates === null ? 5 / 6
    : 0.2666 / noonCoordinates.distance + 0.5694 * Math.exp(-Math.max(elevation, 0) / 10500);
  const positions = new Map();
  function position(timestamp) {
    if (!positions.has(timestamp)) {
      const { equation, declination } = coordinates(timestamp);
      const angle = (timestamp / MINUTE % 1440 + 1440 + equation + 4 * lon) / 4 - 180;
      const altitude = Math.asin(sin(lat) * sin(declination) + cos(lat) * cos(declination) * cos(angle)) / RAD;
      const azimuth = (Math.atan2(sin(angle), cos(angle) * sin(lat) - Math.tan(declination * RAD) * cos(lat)) / RAD + 180) % 360;
      positions.set(timestamp, { altitude, azimuth });
    }
    return positions.get(timestamp);
  }
  function visible(excluded, morning) {
    const profile = location.horizon?.get(excluded);
    if (!profile || noon === null) return null;
    const clearance = timestamp => {
      const { altitude, azimuth } = position(timestamp);
      const index = Math.floor(azimuth);
      const angle = profile[index] + (profile[(index + 1) % 360] - profile[index]) * (azimuth - index);
      return altitude + apparentHorizon - angle;
    };
    const step = 4 * MINUTE * (morning ? 1 : -1);
    let before = noon - step * 180;
    if (clearance(before) >= 0) return null;
    for (let after = before + step; morning ? after <= noon : after >= noon; after += step) {
      if (clearance(after) >= 0) {
        while (Math.abs(after - before) > 500) {
          const mid = (before + after) / 2;
          if (clearance(mid) < 0) before = mid;
          else after = mid;
        }
        return (before + after) / 2;
      }
      before = after;
    }
    return null;
  }
  return {
    noon, declination: noonCoordinates?.declination ?? null, visible,
    rise: crossing(5 / 6, true),
    set: crossing(5 / 6, false),
    riseHigh: crossing(5 / 6 + dip, true),
    setHigh: crossing(5 / 6 + dip, false),
    am: degrees => crossing(degrees, true),
    pm: degrees => crossing(degrees, false),
    apparentAm: degrees => crossing(apparentHorizon + degrees, true),
    apparentPm: degrees => crossing(apparentHorizon + degrees, false),
    nextNoon: noon === null ? null : transit(
      Math.round((noon - (720 - 4 * lon) * MINUTE) / DAY) * DAY + DAY, lon
    ),
  };
}

export function formatTime(value, zone, seconds = false) {
  if (value === null || value === undefined) return '—';
  if (seconds) return formatter(zone, 'seconds').format(Math.round(value / 1000) * 1000);
  return formatter(zone, 'time').format(Math.round(value / MINUTE) * MINUTE);
}
