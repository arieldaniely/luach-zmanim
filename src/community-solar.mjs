import { Body, GeoVector, Observer, SearchAltitude, SearchHourAngle } from '../assets/astronomy-engine.mjs';
import { horizonDip, horizonRefraction, standardAirTemperature } from './solar.mjs';

const DAY = 86_400_000;
const sunRadiusAtOneAu = 959.63 / 3600;
const parallax = 8.794 / 3600;
const dipMultiplier = 1.083;

export const communityTwilight = Object.freeze({
  dawn90Minutes: 18.971,
  dawn72Minutes: 15.219,
  gaonim18Minutes: 3.8215,
  night13AndHalfMinutes: 2.867,
  // Correct the fixed geometric angles for the observer used by SearchAltitude.
  tallit: Number((11.5 + parallax).toFixed(6)),
  night: Number((6.45 + parallax).toFixed(6)),
});

const observationPoints = new Map([
  ['jerusalem', { lat: 31.7884, lon: 35.2184, elevation: 796 }],
  ['tel-aviv', { lat: 32.0855, lon: 34.782 }],
  ['haifa', { lat: 32.806, lon: 35.0023, elevation: 81 }],
  ['beer-sheva', { lat: 31.252, lon: 34.778, elevation: 270 }],
]);

export function communityObservationPlace(location) {
  const point = observationPoints.get(location.id);
  return point ? { ...location, ...point, horizon: location.communityHorizon } : location;
}

// Effective near-horizon refraction at 15 °C, with a shared barometric
// height scale and a temperature response that includes the lower-air gradient.
function flatRefraction(elevation, temperature, morning) {
  const kelvin = Math.min(323.15, Math.max(233.15, temperature + 273.15));
  const atSeaLevel = morning ? 0.5643 : 0.5523;
  return atSeaLevel * Math.exp(-0.7123 * elevation / 8434.5) * (288.15 / kelvin) ** 2.3414;
}

export function communitySolarDay(sun, location, temperature = standardAirTemperature) {
  if (sun.noon === null) return sun;
  const { lat, lon, elevation = 0 } = location;
  const observer = new Observer(lat, lon, 0);
  const transit = (angle, start) => SearchHourAngle(Body.Sun, observer, angle, new Date(start)).time.date.valueOf();
  const noon = transit(0, sun.noon - DAY / 4);
  const morningStart = transit(12, noon - 3 * DAY / 4);
  const eveningEnd = transit(12, noon);
  const crossings = new Map();
  function crossing(depression, morning) {
    const key = depression + '/' + morning;
    if (!crossings.has(key)) {
      const start = morning ? morningStart : noon;
      const end = morning ? noon : eveningEnd;
      const result = SearchAltitude(Body.Sun, observer, morning ? 1 : -1, new Date(start), (end - start) / DAY, -depression);
      crossings.set(key, result?.date.valueOf() ?? null);
    }
    return crossings.get(key);
  }
  const radius = sunRadiusAtOneAu / GeoVector(Body.Sun, new Date(noon), true).Length();
  const morningRefraction = flatRefraction(elevation, temperature, true);
  const eveningRefraction = flatRefraction(elevation, temperature, false);
  const morningHorizon = radius + morningRefraction;
  const eveningHorizon = radius + eveningRefraction;
  const atElevation = (height, morning) =>
    crossing((morning ? morningHorizon : eveningHorizon) + dipMultiplier * horizonDip(height), morning);
  const optics = {
    radius,
    eyeHeight: 1.5,
    refraction: (angle, morning) => (morning ? morningRefraction : eveningRefraction) *
      horizonRefraction(angle) / horizonRefraction(0),
  };
  return {
    ...sun,
    noon,
    solarMidnight: morningStart,
    get nextNoon() { return transit(0, eveningEnd); },
    rise: crossing(morningHorizon, true),
    set: crossing(eveningHorizon, false),
    riseHigh: atElevation(elevation, true),
    setHigh: atElevation(elevation, false),
    atElevation,
    visible: (distance, morning, optical) => sun.visible(distance, morning, optical, optics),
    am: degrees => crossing(degrees, true),
    pm: degrees => crossing(degrees, false),
    apparentAm: degrees => crossing(morningHorizon + degrees, true),
    apparentPm: degrees => crossing(eveningHorizon + degrees, false),
    communityTwilight,
  };
}
