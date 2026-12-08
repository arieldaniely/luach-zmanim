import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

export function decodeAngles(encoded, bins) {
  const planes = brotliDecompressSync(encoded, { maxOutputLength: bins * 16 });
  if (planes.length !== bins * 16) throw new Error('Invalid offline skyline column');
  const raw = new DataView(new ArrayBuffer(8));
  return [0, 8].map(offset => {
    const values = new Float64Array(bins);
    let low = 0;
    let high = 0;
    for (let bin = 0; bin < bins; bin++) {
      let loDelta = 0;
      let hiDelta = 0;
      for (let b = 0; b < 4; b++) {
        loDelta |= planes[(offset + b) * bins + bin] << (b * 8);
        hiDelta |= planes[(offset + b + 4) * bins + bin] << (b * 8);
      }
      low ^= loDelta;
      high ^= hiDelta;
      raw.setInt32(0, low, true);
      raw.setInt32(4, high, true);
      values[bin] = raw.getFloat64(0, true);
    }
    return values;
  });
}

export function compiledHorizon(metadata, directory) {
  const views = new Map();
  function atEyeHeight(height) {
    if (!views.has(height)) {
      const data = metadata[height];
      const loaded = new Map();
      const rays = new Map();
      const bins = data?.bins;
      views.set(height, {
        lowest: data?.lowest ?? NaN,
        bearingStep: 360 / bins,
        angleAt(bearing, distance, isBlocked) {
          const file = data?.columns[distance];
          if (!file) return NaN;
          if (!loaded.has(file)) {
            loaded.set(file, decodeAngles(readFileSync(new URL(file, directory)), bins));
          }
          const [exact, rough] = loaded.get(file);
          const bin = (Math.round(bearing / 360 * bins) % bins + bins) % bins;
          if (!rays.has(bin)) {
            if (rays.size >= 8192) rays.delete(rays.keys().next().value);
            rays.set(bin, false);
          }
          if (!rays.get(bin) && isBlocked && Number.isFinite(rough[bin]) && isBlocked(rough[bin])) return rough[bin];
          rays.set(bin, true);
          return exact[bin];
        },
      });
    }
    return views.get(height);
  }
  return { ...atEyeHeight(1.7), atEyeHeight };
}
