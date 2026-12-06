import {
  Body, Equator, GeoMoon, GeoVector, Horizon, KM_PER_AU, Observer, RotateVector, Rotation_EQJ_EQD,
  SearchGlobalSolarEclipse, SearchLocalSolarEclipse, SearchLunarEclipse,
} from '../assets/astronomy-engine.mjs';

const DAY = 86_400_000;
const MINUTE = 60_000;
const sunRadius = 695700;
const moonRadius = 1737.4;
// Match Astronomy Engine's effective shadow radius, including the atmosphere.
const earthShadowRadius = 6371 + 88;
const vector = ({ x, y, z }) => [x, y, z];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function project(direction, offset) {
  const [x, y, z] = direction;
  const ra = Math.atan2(y, x);
  const dec = Math.atan2(z, Math.hypot(x, y));
  const right = [Math.sin(ra), -Math.cos(ra), 0];
  const up = [-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), Math.cos(dec)];
  return { x: dot(offset, right), y: dot(offset, up) };
}

function altitude(body, timestamp, observer) {
  const date = new Date(timestamp);
  const { ra, dec } = Equator(body, date, observer, true, true);
  return Horizon(date, observer, ra, dec, 'normal').altitude;
}

export function eclipseEvents(start, end, place) {
  const observer = new Observer(place.lat, place.lon, place.elevation ?? 0);
  const searchFrom = new Date(start - DAY);
  const events = [];
  function include(id, label, body, begin, peak, finish, kind, obscuration) {
    const first = Math.max(start, begin);
    const last = Math.min(end, finish);
    if (first >= last) return;
    const closest = Math.max(first, Math.min(last, peak));
    const samples = [first, closest, last];
    for (let time = first + 5 * MINUTE; time < last; time += 5 * MINUTE) samples.push(time);
    samples.sort((a, b) => Math.abs(a - peak) - Math.abs(b - peak));
    const visible = samples.find(time => altitude(body, time, observer) >= 0);
    if (visible === undefined && body === Body.Sun) return;
    events.push({
      id, label: label + (visible === peak ? ' · שיא' : visible === undefined ? ' · מתחת לאופק' : ''),
      type: id === 'eclipse-solar' ? 'solar' : 'lunar', begin, finish, kind, obscuration, observer,
      instant: visible ?? closest,
    });
  }
  const lunar = SearchLunarEclipse(searchFrom);
  const lunarPeak = lunar.peak.date.getTime();
  const lunarDuration = lunar.sd_penum * MINUTE;
  include('eclipse-lunar', 'ליקוי ירח', Body.Moon, lunarPeak - lunarDuration, lunarPeak,
    lunarPeak + lunarDuration, lunar.kind, lunar.obscuration);

  const global = SearchGlobalSolarEclipse(searchFrom);
  if (global.peak.date.getTime() < end + DAY) {
    const solar = SearchLocalSolarEclipse(searchFrom, observer);
    include('eclipse-solar', 'ליקוי חמה', Body.Sun, solar.partial_begin.time.date.getTime(),
      solar.peak.time.date.getTime(), solar.partial_end.time.date.getTime(), solar.kind, solar.obscuration);
  }
  return events;
}

export function solarEclipseAt(timestamp, observer) {
  const date = new Date(timestamp);
  const sun = Equator(Body.Sun, date, observer, true, true);
  const moon = Equator(Body.Moon, date, observer, true, true);
  const sunAngle = Math.asin(sunRadius / (sun.dist * KM_PER_AU));
  const moonAngle = Math.asin(moonRadius / (moon.dist * KM_PER_AU));
  const position = project(vector(sun.vec), vector(moon.vec).map(component => component / moon.dist / Math.tan(sunAngle)));
  return { ...position, radius: Math.tan(moonAngle) / Math.tan(sunAngle),
    visible: Horizon(date, observer, sun.ra, sun.dec, 'normal').altitude >= 0 };
}

export function lunarEclipseAt(timestamp, observer) {
  const date = new Date(timestamp);
  const moon = GeoMoon(date);
  const rotation = Rotation_EQJ_EQD(moon.t);
  const direction = vector(RotateVector(rotation, moon));
  const antiSun = vector(RotateVector(rotation, GeoVector(Body.Sun, date, true))).map(value => -value);
  const ratio = dot(direction, antiSun) / dot(antiSun, antiSun);
  const offset = antiSun.map((value, index) => (ratio * value - direction[index]) * KM_PER_AU / moonRadius);
  return {
    ...project(direction, offset),
    umbra: (earthShadowRadius - ratio * (sunRadius - earthShadowRadius)) / moonRadius,
    penumbra: (earthShadowRadius + ratio * (sunRadius + earthShadowRadius)) / moonRadius,
    visible: altitude(Body.Moon, timestamp, observer) >= 0,
  };
}
