// Install geo-tz in a scratch directory and pass the path to its Node entry point.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const [source, geoTz] = process.argv.slice(2);
if (!source || !geoTz) throw new Error('Usage: node tools/build-flight-airports.mjs airports.csv path/to/geo-tz/dist/find-all.js');
const { find } = await import(pathToFileURL(resolve(geoTz)));
const records = (await readFile(source, 'utf8')).replace(/^\uFEFF/, '')
  .match(/(?:[^"\r\n]|"(?:[^"]|"")*")+/g)
  .map(line => Array.from((line + ',').matchAll(/(?:"((?:[^"]|"")*)"|([^,]*)),/g),
    ([, quoted, plain]) => quoted === undefined ? plain : quoted.replaceAll('""', '"')));
const keys = records.shift();
const types = ['large_airport', 'medium_airport', 'small_airport'];
const airports = [];
for (const record of records) {
  const a = Object.fromEntries(keys.map((key, index) => [key, record[index] || '']));
  if (!types.includes(a.type) || (!a.iata_code && a.scheduled_service !== 'yes' && a.type === 'small_airport')) continue;
  const lat = Number(a.latitude_deg);
  const lon = Number(a.longitude_deg);
  if (!a.latitude_deg || !a.longitude_deg || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
  const tz = find(lat, lon)[0];
  if (!tz) continue;
  airports.push([a.ident, a.iata_code, a.icao_code || a.gps_code, a.name, a.municipality, a.iso_country,
    +lat.toFixed(5), +lon.toFixed(5), Math.round((Number(a.elevation_ft) || 0) * 0.3048), tz, types.indexOf(a.type)]);
}
airports.sort((a, b) => a[10] - b[10] || a[0].localeCompare(b[0], 'en'));
await writeFile(new URL('../assets/flight-airports.json', import.meta.url),
  '[\n' + airports.map(row => JSON.stringify(row)).join(',\n') + '\n]\n');
console.log(`Wrote ${airports.length} airports`);
