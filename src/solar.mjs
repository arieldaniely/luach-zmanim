// Solar coordinates from NOAA's published Meeus-based equations.
const RAD = Math.PI / 180;
const DAY = 86_400_000;
export const MINUTE = 60_000;
export const standardAirTemperature = 10;
const standardHorizon = 5 / 6;
export const horizonDip = elevation => Math.acos(6371 / (6371 + Math.max(0, elevation) / 1000)) / RAD;
const sin = angle => Math.sin(angle * RAD);
const cos = angle => Math.cos(angle * RAD);
const formatters = new Map();

// Sinclair below 15°, Bennett above it, scaled by local barometric pressure (~8434.5 m scale height at 10 °C).
// Clamped at h >= 0° because Sinclair's polynomial is only valid for non-negative apparent altitudes.
// Keller & Hall, Computers & Geosciences 26 (2000), doi:10.1016/S0098-3004(00)00058-3.
const temperatureScale = temperature => (273 + standardAirTemperature) / (273 + temperature);

export function horizonRefraction(angle, elevation = 0, temperature = standardAirTemperature) {
  const h = Math.max(0, angle);
  const pressureScale = Math.exp(-Math.max(0, elevation) / 8434.5);
  const seaLevel = h >= 15
    ? 1 / (60 * Math.tan((h + 7.31 / (h + 4.4)) * RAD))
    : (1010 / 283) * (0.1594 + h * (0.0196 + 0.00002 * h)) / (1 + h * (0.505 + 0.0845 * h));
  return seaLevel * pressureScale * temperatureScale(temperature);
}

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

export function civilDayStart(utcMidnight, zone) {
  const iso = new Date(utcMidnight).toISOString().slice(0, 10);
  let low = utcMidnight - DAY;
  let high = utcMidnight + DAY;
  while (high - low > 1) {
    const middle = Math.floor((high + low) / 2);
    if (dateInZone(middle, zone) < iso) low = middle;
    else high = middle;
  }
  return high;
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

export function solarDay(iso, location, temperature = standardAirTemperature) {
  const day = Date.parse(iso + 'T00:00:00Z');
  const { lon, tz } = location;
  const noon = [0, -1, 1].map(offset => transit(day + offset * DAY, lon))
    .find(candidate => dateInZone(candidate, tz) === iso) ?? null;
  return solarDayAtNoon(noon, location, temperature);
}

// The local solar day of a position has no dependency on a civil time zone.
// Use the nearest mean solar noon, then refine it with the equation of time.
export function solarDayAtPosition(timestamp, location) {
  const meanNoonOffset = (720 - 4 * location.lon) * MINUTE;
  const day = Math.round((timestamp - meanNoonOffset) / DAY) * DAY;
  return solarDayAtNoon(transit(day, location.lon), location);
}

function solarDayAtNoon(noon, location, temperature = standardAirTemperature) {
  const { lat, lon, elevation = 0 } = location;
  const absAltitude = timestamp => {
    const { equation, declination } = coordinates(timestamp);
    const angle = (timestamp / MINUTE % 1440 + 1440 + equation + 4 * lon) / 4;
    return Math.asin(sin(lat) * sin(declination) - cos(lat) * cos(declination) * cos(angle)) / RAD;
  };
  const cache = new Map();
  const halfDay = DAY / 2;
  function lowerTransit(morning) {
    const direction = morning ? -1 : 1;
    const estimate = noon + direction * halfDay;
    return estimate + (coordinates(noon).equation - coordinates(estimate).equation) * MINUTE;
  }
  function crossing(depression, morning) {
    if (noon === null) return null;
    const key = depression + '/' + morning;
    if (cache.has(key)) return cache.get(key);
    // Bracket the event between upper transit and the neighboring lower transit.
    const relativeNoon = lowerTransit(morning);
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
  const dip = horizonDip(elevation);
  const noonCoordinates = noon === null ? null : coordinates(noon);
  const apparentHorizon = noonCoordinates === null ? standardHorizon
    : 0.2666 / noonCoordinates.distance + 0.5694 * Math.exp(-Math.max(elevation, 0) / 10500) * temperatureScale(temperature);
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
  function visible(excluded, morning, optical = false, optics) {
    const terrain = location.horizon;
    const skyline = optics?.eyeHeight === undefined ? terrain : terrain?.atEyeHeight?.(optics.eyeHeight) ?? terrain;
    const raster = skyline?.angleAt ? skyline : null;
    const profile = skyline?.get?.(excluded);
    if ((!raster && !profile) || noon === null) return null;
    const key = 'visible/' + excluded + '/' + morning + '/' + optical + '/' + Boolean(optics);
    if (cache.has(key)) return cache.get(key);
    // No edge can cross while the limb is below even the lowest part of the horizon.
    const lowest = raster?.lowest ?? Math.min(...profile.filter(Number.isFinite));
    if (!Number.isFinite(lowest)) return null;
    const solarRadius = optics?.radius ?? (noonCoordinates ? 0.2666 / noonCoordinates.distance : 16 / 60);
    const refraction = angle => optics?.refraction(angle, morning) ?? horizonRefraction(angle, elevation, temperature);
    const maxOffset = optical ? solarRadius + refraction(0) + 0.1 : apparentHorizon;
    if (absAltitude(noon) + maxOffset < lowest) return null;
    const bound = crossing(maxOffset - lowest, morning);
    const clearance = timestamp => {
      const { altitude, azimuth } = position(timestamp);
      // At contact, the apparent upper limb altitude equals the apparent skyline altitude.
      const offset = angle => optical ? solarRadius + refraction(angle) : apparentHorizon;
      let angle;
      if (raster) {
        angle = raster.angleAt(azimuth, excluded, ridge => altitude + offset(ridge) < ridge);
      } else {
        const bearing = azimuth * profile.length / 360;
        const index = Math.floor(bearing);
        const next = profile[(index + 1) % profile.length];
        angle = profile[index] + (next - profile[index]) * (bearing - index);
      }
      return altitude + offset(angle) - angle;
    };
    // Sample at most one bearing bin per step at the Sun's near-horizon angular speed.
    const stepMillis = raster ? Math.min(4000, raster.bearingStep * DAY / 360) : 30_000;
    const step = stepMillis * (morning ? 1 : -1);
    const lower = lowerTransit(morning);
    let before = bound === null ? lower : morning ? Math.max(lower, bound - step) : Math.min(lower, bound - step);
    const initialClearance = clearance(before);
    if (!Number.isFinite(initialClearance) || initialClearance >= 0) return null;
    let result = null;
    for (let after = before + step; morning ? before < noon : before > noon; after += step) {
      if (morning ? after > noon : after < noon) after = noon;
      const currentClearance = clearance(after);
      if (!Number.isFinite(currentClearance)) break;
      if (currentClearance >= 0) {
        while (Math.abs(after - before) > 500) {
          const mid = (before + after) / 2;
          if (clearance(mid) < 0) before = mid;
          else after = mid;
        }
        result = (before + after) / 2;
        break;
      }
      before = after;
    }
    cache.set(key, result);
    return result;
  }
  return {
    noon, declination: noonCoordinates?.declination ?? null, visible,
    get solarMidnight() { return noon === null ? null : lowerTransit(true); },
    rise: crossing(standardHorizon, true),
    set: crossing(standardHorizon, false),
    riseHigh: crossing(standardHorizon + dip, true),
    setHigh: crossing(standardHorizon + dip, false),
    atElevation: (height, morning) => crossing(standardHorizon + horizonDip(height), morning),
    am: degrees => crossing(degrees, true),
    pm: degrees => crossing(degrees, false),
    apparentAm: degrees => crossing(apparentHorizon + degrees, true),
    apparentPm: degrees => crossing(apparentHorizon + degrees, false),
    nextNoon: noon === null ? null : transit(
      Math.round((noon - (720 - 4 * lon) * MINUTE) / DAY) * DAY + DAY, lon
    ),
  };
}

export function localSecondOfMinute(value, zone) {
  const secPart = formatter(zone, 'seconds').formatToParts(Math.floor(value / 1000) * 1000)
    .find(part => part.type === 'second');
  const wholeSecond = Number(secPart.value);
  const subSecond = ((value % 1000) + 1000) % 1000 / 1000;
  return wholeSecond + subSecond;
}

export function formatTime(value, zone, seconds = false) {
  if (!Number.isFinite(value)) return '—';
  if (seconds) return formatter(zone, 'seconds').format(Math.round(value / 1000) * 1000);
  return formatter(zone, 'time').format(Math.round(value / MINUTE) * MINUTE);
}
