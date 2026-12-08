"""Copy an exact tile subset from an existing indexed terrain pack."""
from pathlib import Path
import json
import struct
import sys


def subset(source_path, plan_path, target_path):
    plan = json.loads(Path(plan_path).read_text(encoding="utf-8"))
    keys = sorted((z << 22) | (x << 11) | y for z, x, y in (map(int, key.split("/")) for key in plan))
    with Path(source_path).open("rb") as source, Path(target_path).open("wb") as target:
        magic, count = struct.unpack("<8sI", source.read(12))
        if magic != b"OFEKDEM1":
            raise ValueError("Unknown terrain pack format")
        source_entries = {key: (offset, length)
                          for key, offset, length in struct.iter_unpack("<III", source.read(count * 12))}
        target.write(struct.pack("<8sI", magic, len(keys)))
        target.seek(12 + len(keys) * 12)
        offsets = {}
        entries = []
        for key in keys:
            offset, length = source_entries[key]
            if offset not in offsets:
                source.seek(offset)
                packed = source.read(length)
                if len(packed) != length:
                    raise EOFError(f"Terrain tile {key} is incomplete")
                offsets[offset] = target.tell()
                target.write(packed)
            entries.append((key, offsets[offset], length))
        target.seek(12)
        for entry in entries:
            target.write(struct.pack("<III", *entry))


if __name__ == "__main__":
    subset(*sys.argv[1:])
