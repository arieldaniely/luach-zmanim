import { MINUTE, solarDay } from './solar.mjs';

// Eastern horizon elevations at bearings 60°–120° in 5° steps, from Mapzen Terrain Tiles.
// Sampled from the Ashdod preset, excluding terrain within 3 km.
const easternHorizon = [.31, .45, .54, .61, .62, .76, .69, .76, .75, .85, .88, .86, .89];
const horizon = new Map([[3, Array.from({ length: 360 }, (_, bearing) => {
  const sample = Math.min(12, Math.max(0, (bearing - 60) / 5));
  const index = Math.floor(sample);
  return easternHorizon[index] + (easternHorizon[Math.ceil(sample)] - easternHorizon[index]) * (sample - index);
})]]);

export function eliyahuAshdodHorizon(day, location, usePrintedEdition) {
  const sun = solarDay(day.iso, { ...location, horizon });
  const visible = sun.visible(3, true);
  if (!usePrintedEdition) return { rise: visible ?? sun.riseHigh, set: sun.setHigh };
  return {
    // Residual against the published Ashdod calendar, checked on separate dates.
    rise: visible === null ? sun.riseHigh : visible + MINUTE / 2,
    // One-minute coastal sunset adjustment checked against the online Ashdod calendar.
    set: sun.setHigh === null ? null : sun.setHigh - MINUTE,
  };
}
