import { Body, Equator, Horizon, Illumination, KM_PER_AU, Observer, SearchRiseSet } from '../assets/astronomy-engine.mjs';
import { civilDayStart, MINUTE } from './solar.mjs';

const DAY = 1440 * MINUTE;
const RAD = Math.PI / 180;

function horizontal(body, date, observer) {
  const { ra, dec, dist } = Equator(body, date, observer, true, true);
  return { ...Horizon(date, observer, ra, dec), dist };
}

function brightEdgeAltitude(moon, date, observer) {
  const sun = horizontal(Body.Sun, date, observer);
  const moonAlt = moon.altitude * RAD;
  const sunAlt = sun.altitude * RAD;
  const bearing = (sun.azimuth - moon.azimuth) * RAD;
  const up = Math.sin(sunAlt) * Math.cos(moonAlt) - Math.cos(sunAlt) * Math.sin(moonAlt) * Math.cos(bearing);
  if (up >= 0) return 1;

  // Project the sunlight direction onto the lunar disc. The topmost sunlit
  // point is on the terminator or on its intersection with the visible limb.
  const sideways = Math.cos(sunAlt) * Math.sin(bearing);
  const toward = 2 * Illumination(Body.Moon, date).phase_fraction - 1;
  return toward >= 0
    ? toward / Math.hypot(toward, up)
    : Math.abs(sideways) / Math.hypot(sideways, up);
}

function litContact(fullContact, direction, observer) {
  const threshold = horizontal(Body.Moon, new Date(fullContact), observer).altitude;
  const clearance = instant => {
    const date = new Date(instant);
    const moon = horizontal(Body.Moon, date, observer);
    const radius = Math.asin(1738.1 / (moon.dist * KM_PER_AU)) / RAD;
    return moon.altitude - threshold - radius * (1 - brightEdgeAltitude(moon, date, observer));
  };
  if (clearance(fullContact) >= 0) return fullContact;
  let span = MINUTE;
  while (span <= 120 * MINUTE && clearance(fullContact + direction * span) < 0) span *= 2;
  if (span > 120 * MINUTE) return null;
  let low = 0;
  let high = span;
  while (high - low > 500) {
    const middle = (low + high) / 2;
    if (clearance(fullContact + direction * middle) < 0) low = middle;
    else high = middle;
  }
  return fullContact + direction * (low + high) / 2;
}

export function lunarHorizonContact(date, location, sun, previousSun, rising, elevated, hebrewDay, illuminated) {
  const start = hebrewDay ? previousSun.set : civilDayStart(date, location.tz);
  const end = hebrewDay ? sun.set : civilDayStart(date + DAY, location.tz);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;

  const elevation = elevated ? Math.max(0, location.elevation ?? 0) : 0;
  const observer = new Observer(location.lat, location.lon, elevation);
  const direction = rising ? 1 : -1;
  // A partially lit limb rises later and sets earlier than the complete disc.
  let startSearch = start - (illuminated && rising ? 120 * MINUTE : 0);
  const endSearch = end + (illuminated && !rising ? 120 * MINUTE : 0);
  while (startSearch < endSearch) {
    const full = SearchRiseSet(Body.Moon, observer, direction, new Date(startSearch),
      (endSearch - startSearch) / DAY, elevation)?.date.getTime();
    if (!Number.isFinite(full)) return null;
    const contact = illuminated ? litContact(full, direction, observer) : full;
    if (Number.isFinite(contact) && contact >= start && contact < end) return contact;
    startSearch = full + MINUTE;
  }
  return null;
}
