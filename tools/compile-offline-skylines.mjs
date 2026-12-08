import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { brotliCompressSync, constants } from 'node:zlib';
import { loadOfflineHorizon } from '../offline/terrain.mjs';
import { horizonDistances } from '../src/terrain-horizon.mjs';
import { offlineLocations } from './offline-terrain-plan.mjs';

const priorities = [0, 3, 5, 2, 10, 25, ...horizonDistances.filter(n => ![0, 2, 3, 5, 10, 25].includes(n)), 0.2, 0.5];

export function encodeAngles(arrays) {
  const bins = arrays[0].length;
  const packed = Buffer.allocUnsafe(bins * 16);
  const raw = new DataView(new ArrayBuffer(8));
  for (const [series, angles] of arrays.entries()) {
    let lo = 0;
    let hi = 0;
    for (let bin = 0; bin < bins; bin++) {
      raw.setFloat64(0, angles[bin], true);
      const nextLo = raw.getUint32(0, true);
      const nextHi = raw.getUint32(4, true);
      const low = lo ^ nextLo;
      const high = hi ^ nextHi;
      for (let b = 0; b < 4; b++) {
        packed[(8 * series + b) * bins + bin] = low >>> (8 * b);
        packed[(8 * series + 4 + b) * bins + bin] = high >>> (8 * b);
      }
      lo = nextLo;
      hi = nextHi;
    }
  }
  return brotliCompressSync(packed, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } });
}

async function compile(place, source, output, distances) {
  const raster = await loadOfflineHorizon(place, source);
  const metadata = {};
  for (const eye of [1.7, 1.5]) {
    const { bearingBins: bins, lowest, compileRay } = raster.atEyeHeight(eye);
    const columns = new Map(distances.map(distance => [distance, [new Float64Array(bins), new Float64Array(bins)]]));
    const write = (bin, distance, exact, rough) => {
      const [angles, bounds] = columns.get(distance);
      angles[bin] = exact;
      bounds[bin] = rough;
    };
    for (let bin = 0; bin < bins; bin++) compileRay(bin, distances, write);
    const assets = {};
    for (const [distance, angles] of columns) {
      const file = `${place.id}-${eye}-${distance}.br`;
      await writeFile(join(output, file), encodeAngles(angles));
      assets[distance] = file;
    }
    metadata[eye] = { bins, lowest, columns: assets };
  }
  await writeFile(join(output, place.id + '.json'), JSON.stringify(metadata));
  console.log(place.id + ' skyline compiled');
}

if (!isMainThread) {
  const { places, source, output, distances } = workerData;
  for (const place of places) await compile(place, source, output, distances);
} else if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const [source, output, scope = 'abroad', limit = String(priorities.length)] = process.argv.slice(2);
  const places = offlineLocations.filter(place => scope === 'abroad' ? !place.israel : scope.split(',').includes(place.id));
  if (!source || !output || !places.length) throw new Error('Usage: node tools/compile-offline-skylines.mjs TERRAIN_PACK OUTPUT [abroad|city,city] [CUTOFF_COUNT]');
  await mkdir(output, { recursive: true });
  const groups = Array.from({ length: Math.min(6, availableParallelism(), places.length) }, () => []);
  places.forEach((place, i) => groups[i % groups.length].push(place));
  await Promise.all(groups.map(places => new Promise((fulfill, reject) => {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { places, source, output, distances: priorities.slice(0, Number(limit)) },
    });
    worker.on('error', reject);
    worker.on('exit', code => code === 0 ? fulfill() : reject(new Error('Skyline worker exited with code ' + code)));
  })));
}
