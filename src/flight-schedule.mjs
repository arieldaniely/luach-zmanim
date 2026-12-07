import { dateInZone, formatTime, MINUTE } from './solar.mjs';
import { localFlightInstants } from './flight-zmanim.mjs';

const median = values => {
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
};

function typicalClock(instants, zone) {
  const minutes = instants.map(instant => {
    const [hour, minute] = formatTime(instant, zone).split(':').map(Number);
    return hour * 60 + minute;
  });
  const anchor = minutes[0];
  const typical = Math.round(anchor + median(minutes.map(value => (value - anchor + 2160) % 1440 - 720)));
  return formatTime((typical + 1440) % 1440 * MINUTE, 'UTC');
}

export function recentFlightSchedules(flights, airports) {
  const byIcao = new Map(airports.filter(airport => airport.icao).map(airport => [airport.icao, airport]));
  const groups = new Map();
  for (const flight of [...flights].sort((a, b) => b.start - a.start)) {
    if (flight.origin === flight.destination || !byIcao.has(flight.origin) || !byIcao.has(flight.destination)) continue;
    const key = flight.origin + '/' + flight.destination;
    const group = groups.get(key) ?? [];
    if (group.length < 5 && !group.some(sample => Math.abs(sample.start - flight.start) < 30 * MINUTE)) group.push(flight);
    groups.set(key, group);
  }
  return [...groups.values()].map(flightsOnRoute => {
    const first = flightsOnRoute[0];
    const from = byIcao.get(first.origin);
    const to = byIcao.get(first.destination);
    const departures = flightsOnRoute.map(flight => flight.start - 15 * MINUTE);
    const arrivals = flightsOnRoute.map(flight => flight.end + 10 * MINUTE);
    return {
      from, to, airline: first.airline, count: flightsOnRoute.length,
      startTime: typicalClock(departures, from.tz),
      endTime: typicalClock(arrivals, to.tz),
      duration: median(arrivals.map((instant, index) => instant - departures[index])),
    };
  }).sort((a, b) => b.count - a.count);
}

export function applyFlightSchedule(schedule, date) {
  const [departure] = localFlightInstants(date, schedule.startTime, schedule.from.tz);
  if (!Number.isFinite(departure)) return null;
  const arrival = Math.round((departure + schedule.duration) / MINUTE) * MINUTE;
  return { departure, arrival, endDate: dateInZone(arrival, schedule.to.tz),
    endTime: formatTime(arrival, schedule.to.tz) };
}
