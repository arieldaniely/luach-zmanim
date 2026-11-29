// Lunar ephemeris adapted from Zayit earthwidget/EarthEphemeris.kt and EarthRenderingConstants.kt.
// Copyright (C) 2025 Elie Gambache. Ported to JavaScript for Ofek on 2026-11-29.
// Powered by the technologies that drive Zayit — https://zayitapp.com/
// GNU AGPL v3 with additional terms: ../assets/sky/ZAYIT-LICENSE.txt
import { sunOverEarth } from './solar.mjs';

export const RAD = Math.PI / 180;
const DAY = 86_400_000;
const clamp = value => Math.max(-1, Math.min(1, value));
const normalize = degrees => (degrees % 360 + 360) % 360;
const sin = degrees => Math.sin(degrees * RAD);
const cos = degrees => Math.cos(degrees * RAD);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function surfaceVector(latitude, longitude) {
  return [cos(latitude) * cos(longitude), cos(latitude) * sin(longitude), sin(latitude)];
}

function moonOverEarth(timestamp) {
  const days = timestamp / DAY + 2440587.5 - 2451545;
  const t = days / 36525;
  const meanLongitude = normalize(218.3164477 + 481267.88123421 * t);
  const anomaly = normalize(134.9633964 + 477198.8675055 * t);
  const elongation = normalize(297.8501921 + 445267.1114034 * t);
  const solarAnomaly = normalize(357.5291092 + 35999.0502909 * t);
  const argument = normalize(93.272095 + 483202.0175233 * t);
  const longitude = meanLongitude + 6.289 * sin(anomaly) + 1.274 * sin(2 * elongation - anomaly)
    + 0.658 * sin(2 * elongation) + 0.214 * sin(2 * anomaly)
    - 0.186 * sin(solarAnomaly) - 0.114 * sin(2 * argument);
  const latitude = 5.128 * sin(argument) + 0.281 * sin(anomaly + argument) + 0.278 * sin(anomaly - argument);
  const obliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - 0.001813 * t))) / 60) / 60;
  const rightAscension = Math.atan2(sin(longitude) * cos(obliquity) - Math.tan(latitude * RAD) * sin(obliquity),
    cos(longitude)) / RAD;
  const declination = Math.asin(clamp(sin(latitude) * cos(obliquity)
    + cos(latitude) * sin(obliquity) * sin(longitude))) / RAD;
  const sidereal = normalize(280.46061837 + 360.98564736629 * days + t * t * (0.000387933 - t / 38710000));
  return surfaceVector(declination, rightAscension - sidereal);
}

export function skyAt(timestamp, place) {
  const up = surfaceVector(place.lat, place.lon);
  const east = [-sin(place.lon), cos(place.lon), 0];
  const north = [-sin(place.lat) * cos(place.lon), -sin(place.lat) * sin(place.lon), cos(place.lat)];
  const { latitude, longitude } = sunOverEarth(timestamp);
  const sunlight = surfaceVector(latitude, longitude);
  const moon = moonOverEarth(timestamp);
  // Correct for lunar parallax using the mean Earth–Moon distance in Earth radii.
  const localMoon = moon.map((component, index) => component * 60.3 - up[index]);
  function horizontal(vector) {
    const altitude = Math.asin(clamp(dot(vector, up) / Math.hypot(...vector))) / RAD;
    const azimuth = normalize(Math.atan2(dot(vector, east), dot(vector, north)) / RAD);
    return { altitude, azimuth };
  }
  return { sun: horizontal(sunlight), moon: horizontal(localMoon), sunlight, up, moonDirection: moon,
    litFraction: (1 - clamp(dot(sunlight, moon))) / 2 };
}
