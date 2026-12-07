import { formatter, dateInZone, horizonDip, MINUTE, sunOverEarth } from './solar.mjs';

const RAD = Math.PI / 180;
const DAY = 1440 * MINUTE;
const CRUISE_METERS = 36_000 * 0.3048;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// A wall time may have zero or two matching instants at a clock change.
export function localFlightInstants(date, time, zone) {
  const wall = Date.parse(date + 'T' + time + ':00Z');
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^\d\d:\d\d$/.test(time) ||
      !Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 16) !== date + 'T' + time) return [];
  const local = instant => dateInZone(instant, zone) + 'T' + formatter(zone, 'time').format(instant);
  const offsets = new Set([-36, -12, 0, 12, 36].map(hours => {
    const sample = wall + hours * 60 * MINUTE;
    return Date.parse(local(sample) + ':00Z') - sample;
  }));
  return [...offsets].map(offset => wall - offset)
    .filter(instant => local(instant) === date + 'T' + time).sort((a, b) => a - b);
}

function unitVector({ lat, lon }) {
  const latitude = lat * RAD;
  const longitude = lon * RAD;
  return [Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude)];
}

function flightLeg(from, to) {
  const a = unitVector(from);
  const b = unitVector(to);
  const dot = clamp(a.reduce((sum, value, i) => sum + value * b[i], 0), -1, 1);
  let tangent = b.map((value, i) => value - dot * a[i]);
  let length = Math.hypot(...tangent);
  const angle = Math.atan2(length, dot);
  if (length < 1e-12) {
    // Antipodal endpoints admit many shortest paths. Use a stable perpendicular.
    const axis = Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const projection = axis.reduce((sum, value, i) => sum + value * a[i], 0);
    tangent = axis.map((value, i) => value - projection * a[i]);
    length = Math.hypot(...tangent);
  }
  return {
    angle,
    at(fraction) {
      const phase = fraction * angle;
      const [x, y, z] = a.map((value, i) => value * Math.cos(phase) + tangent[i] / length * Math.sin(phase));
      return { lat: Math.atan2(z, Math.hypot(x, y)) / RAD, lon: Math.atan2(y, x) / RAD };
    },
  };
}

function airborneWindow(departure, arrival) {
  const duration = arrival - departure;
  return [departure + Math.min(15 * MINUTE, duration * 0.15), arrival - Math.min(10 * MINUTE, duration * 0.1)];
}

export function createFlightPath(origin, destination, departure, arrival, route) {
  const duration = arrival - departure;
  if (!Number.isFinite(duration) || duration <= 0 || duration > 30 * 60 * MINUTE) {
    throw new RangeError('יש להזין טיסה באורך של עד 30 שעות, עם הגעה אחרי היציאה.');
  }
  const [airborneStart, airborneEnd] = airborneWindow(departure, arrival);
  const airborne = airborneEnd - airborneStart;
  const profile = (fraction, cruise) => {
    const climb = Math.min(20 * MINUTE / airborne, 0.4);
    const descent = Math.min(30 * MINUTE / airborne, 0.6);
    if (fraction < climb) return origin.elevation + (cruise - origin.elevation) * fraction / climb;
    if (fraction > 1 - descent) {
      return destination.elevation + (cruise - destination.elevation) * (1 - fraction) / descent;
    }
    return cruise;
  };
  const routePoints = route?.points ?? [];
  const historical = route?.source === 'historical';
  const cruise = route?.cruise ?? CRUISE_METERS;
  const waypoints = [origin, ...routePoints.map(point => ({
    ...point,
    elevation: point.elevation ?? (historical ? profile(point.fraction, cruise) : undefined),
  })), destination];
  let distance = 0;
  const legs = waypoints.slice(1).map((end, i) => {
    const start = waypoints[i];
    const leg = flightLeg(start, end);
    const previousDistance = distance;
    distance += leg.angle;
    return { ...leg, start, end, previousDistance, distance };
  });
  return timestamp => {
    if (timestamp <= airborneStart) return origin;
    if (timestamp >= airborneEnd) return destination;
    const fraction = (timestamp - airborneStart) / airborne;
    let low = 0;
    let high = legs.length - 1;
    const endFraction = leg => historical ? leg.end.fraction ?? 1 : distance ? leg.distance / distance : 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (fraction <= endFraction(legs[middle])) high = middle;
      else low = middle + 1;
    }
    const leg = legs[low];
    const startFraction = low ? endFraction(legs[low - 1]) : 0;
    const interval = endFraction(leg) - startFraction;
    const progress = interval > 0 ? clamp((fraction - startFraction) / interval, 0, 1) : 0;
    const startAltitude = leg.start.elevation;
    const endAltitude = leg.end.elevation;
    const elevation = historical && Number.isFinite(startAltitude) && Number.isFinite(endAltitude)
      ? startAltitude + (endAltitude - startAltitude) * progress
      : profile(fraction, cruise);
    return { ...leg.at(progress), elevation };
  };
}

export function blendHistoricalTracks(origin, destination, tracks, provider) {
  if (tracks.length < 2) return null;
  const start = 0;
  const end = 10 * 60 * MINUTE;
  const [takeoff, landing] = airborneWindow(start, end);
  const from = { elevation: 0, ...origin };
  const to = { elevation: 0, ...destination };
  const paths = tracks.map(track => createFlightPath(from, to, start, end, { source: 'historical', points: track.points }));
  // Compare equal fractions of airborne time and average positions on the sphere.
  // Averaging longitude directly would send date-line tracks across the wrong ocean.
  const points = Array.from({ length: 149 }, (_, index) => {
    const fraction = (index + 1) / 150;
    const instant = takeoff + fraction * (landing - takeoff);
    const samples = paths.map(path => path(instant));
    const [x, y, z] = samples.map(unitVector).reduce(([a, b, c], [d, e, f]) => [a + d, b + e, c + f], [0, 0, 0]);
    const heights = samples.map(point => point.elevation).sort((a, b) => a - b);
    const middle = Math.floor(heights.length / 2);
    const elevation = heights.length % 2 ? heights[middle] : (heights[middle - 1] + heights[middle]) / 2;
    return { fraction, lat: Math.atan2(z, Math.hypot(x, y)) / RAD, lon: Math.atan2(y, x) / RAD, elevation };
  });
  return { source: 'historical', provider, samples: tracks.length, date: tracks[0].date, points };
}

export function calculateFlightZmanim(path, departure, arrival, { dawn = 16.1, altitude = 'air', groundMorning = true } = {}) {
  const values = new Map();
  const crossings = new Map();
  const beginning = departure - 2 * DAY;
  const end = arrival + 2 * DAY;
  function solar(timestamp) {
    if (!values.has(timestamp)) {
      const point = path(timestamp);
      const sun = sunOverEarth(timestamp);
      const sinAltitude = Math.sin(point.lat * RAD) * Math.sin(sun.latitude * RAD)
        + Math.cos(point.lat * RAD) * Math.cos(sun.latitude * RAD) * Math.cos((point.lon - sun.longitude) * RAD);
      values.set(timestamp, { altitude: Math.asin(clamp(sinAltitude, -1, 1)) / RAD, dip: horizonDip(point.elevation) });
    }
    return values.get(timestamp);
  }

  function findCrossings(degrees, elevated) {
    const key = degrees + '/' + elevated;
    if (crossings.has(key)) return crossings.get(key);
    const result = [];
    const clearance = timestamp => {
      const { altitude, dip } = solar(timestamp);
      return altitude + degrees + (elevated ? dip : 0);
    };
    let previous = clearance(beginning) >= 0;
    for (let time = beginning + MINUTE; time <= end; time += MINUTE) {
      const above = clearance(time) >= 0;
      if (above !== previous) {
        let before = time - MINUTE;
        let after = time;
        while (after - before > 500) {
          const middle = (before + after) / 2;
          if ((clearance(middle) >= 0) === above) after = middle;
          else before = middle;
        }
        result.push({ time: (before + after) / 2, rising: above });
      }
      previous = above;
    }
    crossings.set(key, result);
    return result;
  }

  const events = [];
  const add = (id, time) => {
    if (time >= departure && time <= arrival) events.push({ id, time });
  };
  const useAltitude = altitude === 'air';
  const morningAltitude = useAltitude && !groundMorning;
  const daylight = findCrossings(5 / 6, useAltitude);
  const mgaDay = findCrossings(dawn, useAltitude);
  for (const { time, rising } of daylight) add(rising ? 'rise' : 'set', time);
  for (const { time, rising } of findCrossings(dawn, morningAltitude)) if (rising) add('dawn', time);
  for (const { time, rising } of findCrossings(11.5, morningAltitude)) if (rising) add('tallit', time);
  for (const { time, rising } of findCrossings(8.5, useAltitude)) if (!rising) add('night', time);

  function proportionalTimes(boundaries, hours) {
    for (let i = 1; i < boundaries.length; i += 1) {
      const start = boundaries[i - 1];
      const finish = boundaries[i];
      if (!start.rising || finish.rising || finish.time - start.time >= DAY) continue;
      const seasonalHour = (finish.time - start.time) / 12;
      for (const [id, hour] of hours) add(id, start.time + hour * seasonalHour);
    }
  }
  proportionalTimes(daylight, [['graShema', 3], ['graTefila', 4], ['noon', 6], ['mincha', 6.5],
    ['minchaSmall', 9.5], ['plag', 10.75]]);
  proportionalTimes(mgaDay, [['mgaShema', 3], ['mgaTefila', 4]]);
  return events.sort((a, b) => a.time - b.time);
}
