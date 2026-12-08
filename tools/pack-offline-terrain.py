"""Store losslessly compressed Terrarium pixels in an indexed terrain pack."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import argparse
import json
import struct

import brotli
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MAGIC = b"OFEKDEM1"
MASK = (1 << 24) - 1


def encode(path, rows=None):
    with Image.open(path) as image:
        if image.size != (256, 256):
            raise ValueError(f"Unexpected raster size in {path}")
        rgba = np.asarray(image.convert("RGBA"))
    alpha = rgba[:, :, 3]
    if np.any((alpha != 0) & (alpha != 255)):
        raise ValueError(f"Unexpected partial transparency in {path}")
    rgb = rgba[:, :, :3].astype(np.int32)
    heights = (rgb[:, :, 0] << 16) | (rgb[:, :, 1] << 8) | rgb[:, :, 2]
    heights[alpha == 0] = 0
    if rows is not None:
        blocks = (np.asarray(rows, dtype=np.uint32)[:, None] >> np.arange(32, dtype=np.uint32)) & 1
        heights[blocks.repeat(8, axis=0).repeat(8, axis=1) == 0] = 0
    # A two-dimensional difference keeps smooth terrain and flat sea compact.
    vertical = np.diff(heights, axis=0, prepend=0).astype(np.int32)
    residual = np.diff(vertical, axis=1, prepend=0).astype(np.int32)
    residual = ((residual + (1 << 23)) & MASK) - (1 << 23)
    folded = (residual << 1) ^ (residual >> 31)
    planes = np.stack((folded, folded >> 8, folded >> 16)).astype(np.uint8).tobytes()
    return brotli.compress(planes, quality=5)


def tile_code(key):
    zoom, x, y = map(int, key.split("/"))
    return (zoom << 22) | (x << 11) | y


def build(plan, cache, output):
    keys = sorted(plan, key=tile_code)
    paths = []
    for key in keys:
        filename = key + ".png"
        path = ROOT / "assets/terrain" / filename
        if not path.is_file():
            path = cache / filename
        if not path.is_file():
            raise FileNotFoundError(f"Missing terrain tile {key}")
        paths.append(path)

    entries = []
    unique = {}
    with output.open("w+b") as target, ThreadPoolExecutor(max_workers=8) as pool:
        target.write(MAGIC + struct.pack("<I", len(keys)))
        target.seek(12 + len(keys) * 12)
        # Bound completed work waiting behind a slow tile.
        for start in range(0, len(keys), 128):
            batch = keys[start:start + 128]
            for key, packed in zip(batch, pool.map(encode, paths[start:start + 128], map(plan.get, batch))):
                digest = sha256(packed).digest()
                if digest not in unique:
                    unique[digest] = (target.tell(), len(packed))
                    target.write(packed)
                entries.append((tile_code(key), *unique[digest]))
        target.seek(12)
        for entry in entries:
            target.write(struct.pack("<III", *entry))
    print(f"{len(keys)} tiles, {len(unique)} unique, {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("keys", type=Path)
    parser.add_argument("cache", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    build(json.loads(args.keys.read_text(encoding="utf-8")), args.cache, args.output)
