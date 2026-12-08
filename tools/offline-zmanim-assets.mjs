import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { climateLatitudes, climateMinimumCelsius, climateTemperatureGrid } from '../assets/temperature-normals.mjs';
import { temperatureGridCells } from '../src/climate-temperature.mjs';
import { communityObservationPlace } from '../src/community-solar.mjs';
import { methods } from '../src/methods.mjs';
import { terrainCutoffs } from '../src/profile-rules.mjs';
import { offlineLocations, offlineTilePlan } from './offline-terrain-plan.mjs';

const stage = process.argv[2];
const cells = [...new Set(offlineLocations.flatMap(place => temperatureGridCells(communityObservationPlace(place))))]
  .sort((a, b) => a - b);
const source = Buffer.from(climateTemperatureGrid, 'base64');
const monthSize = source.length / 12;
const grid = Buffer.from(Array.from({ length: 12 }, (_, month) =>
  cells.map(cell => source[month * monthSize + cell])).flat());
mkdirSync(join(stage, 'assets'), { recursive: true });
writeFileSync(join(stage, 'assets/temperature-normals.mjs'), [
  '// Monthly NOAA PSL normals, using the original grid cells for the offline catalog.',
  'export const climateLatitudes = ' + JSON.stringify(climateLatitudes) + ';',
  'export const climateMinimumCelsius = ' + climateMinimumCelsius + ';',
  'export const climateCellIndices = ' + JSON.stringify(cells) + ';',
  'export const climateTemperatureGrid = ' + JSON.stringify(grid.toString('base64')) + ';',
].join('\n') + '\n');

const plan = offlineTilePlan(process.argv[3] === 'israel' ? offlineLocations.filter(place => place.israel) : offlineLocations);
writeFileSync(join(stage, 'terrain-plan.json'),
  JSON.stringify(Object.fromEntries([...plan].map(([key, rows]) => [key, [...rows]]))));
const mandatory = Object.fromEntries(offlineLocations.filter(place => !place.israel).map(place => {
  const eyes = { 1.7: new Set([0]), 1.5: new Set() };
  for (const method of methods) {
    const eye = method.solarModel === 'community' ? 1.5 : 1.7;
    for (const cutoff of terrainCutoffs(method.settings, place)) eyes[eye].add(cutoff);
  }
  return [place.id, Object.fromEntries(Object.entries(eyes).map(([eye, cuts]) => [eye, [...cuts]]))];
}));
writeFileSync(join(stage, 'foreign-places.json'), JSON.stringify(mandatory));
console.log(`${offlineLocations.length} locations, ${cells.length}/${monthSize} climate cells per month, ${plan.size} terrain tiles`);
