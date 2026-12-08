import { formatter, dateInZone, horizonDip, MINUTE, solarDayAtPosition, sunOverEarth } from './solar.mjs';

const RAD = Math.PI / 180;
const DAY = 1440 * MINUTE;
const CRUISE_METERS = 36_000 * 0.3048;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const angle = degrees => ({ label: degrees + '°', degrees });
const offset = (minutes, seasonal = false) => ({
  label: minutes + (seasonal ? ' דקות זמניות' : ' דקות קבועות'), minutes, seasonal,
});
const earlyDawn = rule => ({ ...rule, label: rule.label + ' · לחומרא בלבד', early: true });
const dawnMethods = {
  '16': angle(16), '16.013': angle(16.013), '16.1': angle(16.1), '16.9': angle(16.9), '18': angle(18), '19.75': angle(19.75),
  '19.8': angle(19.8), '26': earlyDawn(angle(26)), fixed72: offset(72), seasonal72: offset(72, true),
  fixed90: offset(90), seasonal90: offset(90, true), fixed96: offset(96),
  seasonal96: offset(96, true), fixed120: earlyDawn(offset(120)), seasonal120: earlyDawn(offset(120, true)),
};
export const flightMethods = {
  dawn: dawnMethods,
  mga: {
    '16.1': dawnMethods['16.1'], '18': dawnMethods['18'], '19.75': dawnMethods['19.75'],
    '19.8': dawnMethods['19.8'], fixed72: dawnMethods.fixed72, seasonal72: dawnMethods.seasonal72,
    fixed90: dawnMethods.fixed90, seasonal90: dawnMethods.seasonal90, fixed96: dawnMethods.fixed96,
    seasonal96: dawnMethods.seasonal96, fixed120: { ...offset(120), label: '120 דקות קבועות · להשוואה' },
    '16.1-8.5': { label: 'עלות 16.1° עד צאת 8.5°', startDegrees: 16.1, endDegrees: 8.5 },
    '16.1-3.7': { label: 'עלות 16.1° עד צאת 3.7°', startDegrees: 16.1, endDegrees: 3.7 },
    '16.1-3.8': { label: 'עלות 16.1° עד צאת 3.8°', startDegrees: 16.1, endDegrees: 3.8 },
    ateret: { label: 'עטרת תורה · 72 זמניות עד 40 קבועות', startSeasonal: 72, endMinutes: 40 },
  },
  tallit: {
    ...Object.fromEntries([11.5, 11, 10.2, 9.5, 7.65].map(degrees => [degrees, angle(degrees)])),
    seasonal66: offset(66, true),
  },
  night: {
    ...Object.fromEntries([3.7, 3.8, 6, 6.45, 7.083, 8.083, 8.5, 16.1, 19.75].map(degrees => [degrees, angle(degrees)])),
    '4.9': { degrees: 4.9, label: '4.9° · גבול יום מוקדם לחומרא', early: true },
    seasonal13_5: offset(13.5, true), fixed18: offset(18), seasonal18: offset(18, true),
    fixed30: offset(30), fixed35: offset(35), fixed40: offset(40), fixed72: offset(72), seasonal72: offset(72, true),
  },
};
export const flightDefaults = {
  altitude: 'ground', dawn: '16.1', mga: '16.1', tallit: '11.5', night: '8.5',
  mincha: 'later', plag: 'set',
};
const horizonLabels = { flat: 'גובה פני הים', terrain: 'גובה הקרקע', apparent: 'אופק המטוס' };
const horizonModes = {
  ground: ['flat'], terrain: ['terrain'], air: ['apparent'], both: ['flat', 'apparent'],
  all: ['flat', 'terrain', 'apparent'],
};

function selectedMethods(category, key) {
  const methods = flightMethods[category];
  if (key === 'flight') return [methods[category === 'dawn' ? '16.1' : '8.5'], methods.fixed72];
  return key === 'all' ? Object.values(methods) : [methods[key]];
}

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

function airborneWindow(departure, arrival, timing = {}) {
  const duration = arrival - departure;
  const outbound = timing.outbound ?? Math.min(15 * MINUTE, duration * 0.15);
  const inbound = timing.inbound ?? Math.min(10 * MINUTE, duration * 0.1);
  if (!Number.isFinite(outbound + inbound) || Math.min(outbound, inbound) < 0 || outbound + inbound >= duration) {
    throw new RangeError('זמני ההסעה צריכים להשאיר זמן בין ההמראה לנחיתה.');
  }
  return [departure + outbound, arrival - inbound];
}

export function createFlightPath(origin, destination, departure, arrival, route, timing) {
  const duration = arrival - departure;
  if (!Number.isFinite(duration) || duration <= 0 || duration > 30 * 60 * MINUTE) {
    throw new RangeError('יש להזין טיסה באורך של עד 30 שעות, עם הגעה אחרי היציאה.');
  }
  const [airborneStart, airborneEnd] = airborneWindow(departure, arrival, timing);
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
  return { source: 'historical', provider, samples: tracks.length, date: tracks[0].date, points, tracks };
}

// Standard-atmosphere dip over an unobstructed sea horizon, using the Sweer
// model implemented by Astronomy Engine. Use the mean radius of the Earth.
function apparentDip(elevation) {
  const height = Math.max(0, elevation);
  const refractionIndex = 0.175 * (1 - (0.0065 / 283.15) * height / 3) ** 3.256;
  return Math.sqrt(2 * height / (6_371_000 * (1 - refractionIndex))) / RAD;
}

// Relative zmanim are reached when the aircraft clock reaches the zman at its
// position below. The local day boundaries move as the aircraft travels.
function extendedDay(rule, start, end) {
  const seasonalMinute = (end - start) / 720;
  const morning = (rule.startSeasonal ?? rule.minutes) * (rule.startSeasonal || rule.seasonal ? seasonalMinute : MINUTE);
  const evening = (rule.endMinutes ?? rule.minutes) * (rule.seasonal ? seasonalMinute : MINUTE);
  return [start - morning, end + evening];
}

function localFlightTimes(path, departure, arrival, add, mgaMethod) {
  const targets = new Map();
  const targetAt = timestamp => {
    if (targets.has(timestamp)) return targets.get(timestamp);
    const { lat, lon } = path(timestamp);
    const position = { lat, lon };
    const day = solarDayAtPosition(timestamp, position);
    const night = solarDayAtPosition(timestamp + 6 * 60 * MINUTE, position);
    const events = { midnight: night.solarMidnight };
    if (day.rise !== null && day.set !== null) {
      const hour = (day.set - day.rise) / 12;
      for (const [id, hours] of [['graShema', 3], ['graTefila', 4], ['noon', 6], ['mincha', 6.5],
        ['minchaSmall', 9.5], ['plag', 10.75]]) events[id] = day.rise + hours * hour;
    }
    if (mgaMethod) {
      const rule = flightMethods.mga[mgaMethod];
      const startDegrees = rule.startDegrees ?? rule.degrees;
      const endDegrees = rule.endDegrees ?? rule.degrees;
      const boundaries = startDegrees !== undefined ? [day.am(startDegrees), day.pm(endDegrees)]
        : day.rise !== null && day.set !== null ? extendedDay(rule, day.rise, day.set) : [];
      const [start, end] = boundaries;
      if (Number.isFinite(start)) events.dawn = start;
      if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
        events.mgaShema = start + (end - start) / 4;
        events.mgaTefila = start + (end - start) / 3;
      }
    }
    targets.set(timestamp, events);
    return events;
  };

  let start = departure;
  let previous = targetAt(start);
  for (const [id, time] of Object.entries(previous)) {
    if (time === start) add(id, start);
  }
  while (start < arrival) {
    const end = Math.min(start + MINUTE / 2, arrival);
    const next = targetAt(end);
    for (const [id, target] of Object.entries(next)) {
      const before = start - previous[id];
      const after = end - target;
      // A discontinuity at the local solar date boundary does not mark a zman.
      if (!(before < 0 && after >= 0 && after - before < 2 * 60 * MINUTE)) continue;
      let left = start;
      let right = end;
      while (right - left > 500) {
        const middle = (left + right) / 2;
        const zman = targetAt(middle)[id];
        if (!Number.isFinite(zman)) {
          left = right = NaN;
          break;
        }
        if (middle >= zman) right = middle;
        else left = middle;
      }
      add(id, (left + right) / 2);
    }
    start = end;
    previous = next;
  }
}

export function calculateFlightZmanim(path, departure, arrival, options = {}) {
  const { dawn, tallit, night, mga, altitude, mincha, plag } = { ...flightDefaults, ...options };
  const horizons = horizonModes[altitude];
  const morningAltitude = options.groundMorning === false;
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
      values.set(timestamp, { altitude: Math.asin(clamp(sinAltitude, -1, 1)) / RAD,
        elevation: point.elevation, groundElevation: point.groundElevation });
    }
    return values.get(timestamp);
  }

  function findCrossings(degrees, horizon = 'flat') {
    const key = degrees + '/' + horizon;
    if (crossings.has(key)) return crossings.get(key);
    const result = [];
    const clearance = timestamp => {
      const { altitude, elevation, groundElevation } = solar(timestamp);
      if (horizon === 'terrain' && !Number.isFinite(groundElevation)) throw new Error('Terrain elevation is unavailable');
      const dip = horizon === 'terrain' ? horizonDip(groundElevation)
        : horizon === 'apparent' ? apparentDip(elevation) : horizon === 'geometric' ? horizonDip(elevation) : 0;
      return altitude + degrees + dip;
    };
    function scan(start, finish, step) {
      let previousTime = start;
      let previous = clearance(start);
      for (let time = Math.min(start + step, finish); previousTime < finish; time = Math.min(time + step, finish)) {
        const current = clearance(time);
        if (step > 5_000 && Math.abs(previous) < 0.05 && Math.abs(current) < 0.05) {
          scan(previousTime, time, 5_000);
        } else if ((current >= 0) !== (previous >= 0)) {
          const above = current >= 0;
          let before = previousTime;
          let after = time;
          while (after - before > 500) {
            const middle = (before + after) / 2;
            if ((clearance(middle) >= 0) === above) after = middle;
            else before = middle;
          }
          result.push({ time: (before + after) / 2, rising: above });
        }
        previous = current;
        previousTime = time;
      }
    }
    scan(beginning, departure, MINUTE);
    scan(departure, arrival, MINUTE / 2);
    scan(arrival, end, MINUTE);
    crossings.set(key, result);
    return result;
  }

  const events = [];
  const compare = Object.values({ dawn, tallit, night, mga }).includes('all') || horizons.length > 1 || plag === 'both';
  const show = id => !options.events || options.events.includes(id);
  const add = (id, time, method) => {
    if (show(id) && time >= departure && time <= arrival) events.push(method ? { id, time, method } : { id, time });
  };

  function daysBetween(boundaries) {
    const days = [];
    for (let i = 1; i < boundaries.length; i += 1) {
      const start = boundaries[i - 1];
      const end = boundaries[i];
      if (start.rising && !end.rising) days.push([start.time, end.time]);
    }
    return days;
  }

  function offsetBoundaries(rule, daylight, days) {
    if (!rule.seasonal) return daylight.map(({ time, rising }) => ({
      time: time + (rising ? -1 : 1) * rule.minutes * MINUTE, rising,
    }));
    return days.flatMap(([start, end]) => {
      const shift = (end - start) * rule.minutes / 720;
      return [{ time: start - shift, rising: true }, { time: end + shift, rising: false }];
    });
  }

  // Geometric twilight angles are measured from the horizontal plane. The
  // option for morning angles below the aircraft horizon is separate.
  const referenceDaylight = findCrossings(5 / 6, altitude === 'terrain' ? 'terrain' : 'flat');
  const referenceDays = daysBetween(referenceDaylight);
  for (const [category, key, rising] of [['dawn', dawn, true], ['tallit', tallit, true], ['night', night, false]]) {
    if (category === 'dawn' && options.localMga) continue;
    if (!show(category) && !show('earlyNight') && !(category === 'night' && show('plag'))) continue;
    for (const rule of selectedMethods(category, key)) {
      const crossings = rule.degrees === undefined ? offsetBoundaries(rule, referenceDaylight, referenceDays)
        : findCrossings(rule.degrees, morningAltitude && rising ? 'geometric' : 'flat');
      const id = category === 'night' && rule.early ? 'earlyNight' : category;
      for (const event of crossings) if (event.rising === rising) add(id, event.time,
        compare || key === 'flight' || rule.early ? rule.label : undefined);
      if (category === 'night' && !rule.early && plag !== 'set') {
        const evenings = crossings.filter(event => !event.rising);
        for (const [i, [start, end]] of referenceDays.entries()) {
          const nextRise = referenceDays[i + 1]?.[0] ?? end + DAY / 2;
          const nightfall = evenings.find(event => event.time >= end && event.time < nextRise);
          if (nightfall) add('plag', nightfall.time - (end - start) * 75 / 720,
            compare ? 'לפני צאת · ' + rule.label : undefined);
        }
      }
    }
  }

  for (const horizon of horizons) {
    const daylight = findCrossings(5 / 6, horizon);
    const method = horizons.length > 1 ? horizonLabels[horizon] : undefined;
    for (const { time, rising } of daylight) add(rising ? 'rise' : 'set', time, method);
    if (options.relativeTimes === 'local') continue;
    for (const [start, end] of daysBetween(daylight)) {
      const hour = (end - start) / 12;
      const noon = start + 6 * hour;
      add('graShema', start + 3 * hour, method);
      add('graTefila', start + 4 * hour, method);
      add('noon', noon, method);
      const addMincha = (rule, elapsed) => {
        if (noon + elapsed < end) add('mincha', noon + elapsed,
          [method, mincha === 'all' ? rule : undefined].filter(Boolean).join(' · '));
      };
      if (mincha === 'seasonal' || mincha === 'all') addMincha('חצי שעה זמנית', hour / 2);
      if (mincha === 'fixed' || mincha === 'all') addMincha('30 דקות קבועות', 30 * MINUTE);
      if (mincha === 'later' || mincha === 'all') addMincha('לפי המאוחר', Math.max(hour / 2, 30 * MINUTE));
      add('minchaSmall', start + 9.5 * hour, method);
      if (plag !== 'night') add('plag', start + 10.75 * hour,
        plag === 'both' ? [method, 'לפני השקיעה'].filter(Boolean).join(' · ') : method);
    }
  }
  if (options.relativeTimes === 'local') localFlightTimes(path, departure, arrival, add, options.localMga);
  for (const rule of options.relativeTimes !== 'local' && (show('mgaShema') || show('mgaTefila')) ? selectedMethods('mga', mga) : []) {
    let days;
    if (rule.startDegrees !== undefined) {
      const starts = findCrossings(rule.startDegrees).filter(event => event.rising);
      const ends = findCrossings(rule.endDegrees).filter(event => !event.rising);
      days = daysBetween([...starts, ...ends].sort((a, b) => a.time - b.time));
    } else if (rule.degrees !== undefined) {
      days = daysBetween(findCrossings(rule.degrees));
    } else {
      days = referenceDays.map(([start, end]) => extendedDay(rule, start, end));
    }
    for (const [start, end] of days) {
      const hour = (end - start) / 12;
      add('mgaShema', start + 3 * hour, compare ? rule.label : undefined);
      add('mgaTefila', start + 4 * hour, compare ? rule.label : undefined);
    }
  }
  return events.sort((a, b) => a.time - b.time);
}

export function withHistoricalVariation(events, simulations) {
  if (!simulations.length) return events;
  const group = list => {
    const groups = new Map();
    for (const event of list) {
      const key = event.id + '/' + (event.method ?? '');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(event);
    }
    return groups;
  };
  const groups = simulations.map(group);
  const central = group(events);
  const keys = new Set([...central.keys(), ...groups.flatMap(items => [...items.keys()])]);
  const result = [];
  for (const key of keys) {
    const matches = groups.map(items => items.get(key) ?? []);
    const reference = central.get(key) ?? [];
    const present = matches.filter(items => items.length > 0).length;
    const multiple = Math.max(reference.length, ...matches.map(items => items.length)) > 1;
    const times = matches.flatMap(items => items.map(event => event.time)).sort((a, b) => a - b);
    const historical = { present, total: simulations.length, multiple,
      range: times.length && !multiple ? [times[0], times.at(-1)] : null };
    if (reference.length) {
      result.push(...reference.map(event => ({ ...event, historical })));
    } else {
      result.push({ ...matches.find(items => items.length)[0], time: times[Math.floor(times.length / 2)], historical, sampleOnly: true });
    }
  }
  return result.sort((a, b) => a.time - b.time);
}
