import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { terrainHorizonFromTiles } from '../src/terrain-horizon.mjs';

const cells = 256 * 256;

function readExactly(fd, size, offset) {
  const buffer = Buffer.allocUnsafe(size);
  let read = 0;
  while (read < size) {
    const count = readSync(fd, buffer, read, size - read, offset + read);
    if (!count) throw new Error('Incomplete offline terrain pack');
    read += count;
  }
  return buffer;
}

function decodeTile(payload) {
  const planes = brotliDecompressSync(payload, { maxOutputLength: 3 * cells });
  if (planes.length !== 3 * cells) throw new Error('Invalid offline terrain tile');
  const above = new Int32Array(256);
  const rgba = new Uint8Array(4 * cells);
  let vertical = 0;
  for (let i = 0; i < cells; i++) {
    const x = i & 255;
    const folded = planes[i] | (planes[i + cells] << 8) | (planes[i + 2 * cells] << 16);
    const residual = (folded >>> 1) ^ -(folded & 1);
    vertical = (x ? vertical : 0) + residual;
    const height = above[x] = (above[x] + vertical) & 0xffffff;
    rgba[4 * i] = height >>> 16;
    rgba[4 * i + 1] = height >>> 8;
    rgba[4 * i + 2] = height;
    rgba[4 * i + 3] = height ? 255 : 0;
  }
  return rgba;
}

function readIndex(fd) {
  const header = readExactly(fd, 12, 0);
  if (header.toString('ascii', 0, 8) !== 'OFEKDEM1') throw new Error('Unknown offline terrain format');
  const count = header.readUInt32LE(8);
  const end = fstatSync(fd).size;
  const headerSize = 12 + count * 12;
  if (headerSize > end) throw new Error('Incomplete offline terrain index');
  const entries = readExactly(fd, count * 12, 12);
  const index = new Map();
  for (let i = 0; i < entries.length; i += 12) {
    const key = entries.readUInt32LE(i);
    const offset = entries.readUInt32LE(i + 4);
    const length = entries.readUInt32LE(i + 8);
    if (index.has(key) || offset < headerSize || !length || offset + length > end) {
      throw new Error('Invalid offline terrain index');
    }
    index.set(key, { offset, length });
  }
  return index;
}

export async function loadOfflineHorizon(place, pack) {
  const fd = openSync(pack, 'r');
  try {
    const index = readIndex(fd);
    return await terrainHorizonFromTiles(place, (zoom, tiles) => {
      const decoded = new Map();
      for (const key of tiles.keys()) {
        const [x, y] = key.split('/').map(Number);
        const entry = index.get((zoom << 22) | (x << 11) | y);
        if (!entry) throw new Error('Offline terrain tile missing: ' + zoom + '/' + key);
        if (!decoded.has(entry.offset)) {
          const pixels = decodeTile(readExactly(fd, entry.length, entry.offset));
          decoded.set(entry.offset, pixels);
        }
        tiles.set(key, decoded.get(entry.offset));
      }
    });
  } finally {
    closeSync(fd);
  }
}
