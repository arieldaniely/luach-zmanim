"""Fill a build cache with the exact Terrarium tiles selected by the JS engine."""
from concurrent.futures import ThreadPoolExecutor
from http.client import IncompleteRead
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen
import argparse
import json
import subprocess
import time

ROOT = Path(__file__).resolve().parent.parent
SOURCE = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/"
PNG = b"\x89PNG\r\n\x1a\n"


def download(key, cache):
    path = cache / (key + ".png")
    for candidate in (ROOT / "assets/terrain" / (key + ".png"), path):
        if candidate.is_file():
            with candidate.open("rb") as source:
                if source.read(8) == PNG:
                    return None
    request = Request(SOURCE + key + ".png", headers={"User-Agent": "Ofek-Offline/1.0"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=20) as response:
                data = response.read()
            if not data.startswith(PNG):
                raise ValueError("Terrain response is not a PNG")
            path.parent.mkdir(parents=True, exist_ok=True)
            temp = path.with_suffix(".part")
            temp.write_bytes(data)
            temp.replace(path)
            return None
        except (URLError, OSError, IncompleteRead, ValueError) as error:
            if attempt == 2:
                return f"{key}: {error}"
            time.sleep(2 ** attempt)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--workers", type=int, default=24)
    args = parser.parse_args()
    keys = json.loads(subprocess.check_output([
        "node", "--input-type=module", "-e",
        "import { offlineTileKeys } from './tools/offline-terrain-plan.mjs';"
        "console.log(JSON.stringify(offlineTileKeys()));",
    ], cwd=ROOT))
    failures = 0
    print(f"Checking {len(keys)} terrain tiles", flush=True)
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        for index, failure in enumerate(pool.map(lambda key: download(key, args.cache), keys), 1):
            if failure:
                failures += 1
                print(failure, flush=True)
            if index % 500 == 0:
                print(f"{index}/{len(keys)} checked, {failures} failed", flush=True)
    print(f"{len(keys) - failures}/{len(keys)} tiles available", flush=True)
    return bool(failures)


if __name__ == "__main__":
    raise SystemExit(main())
