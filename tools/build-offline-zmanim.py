"""Build the standalone Ofek ZIP from the current sources and Terrarium cache."""
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile
import argparse
import json
import os
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
MODULES = """
calendar climate-temperature community-solar eliyahu-ashdod eliyahu-jerusalem
hebcal-local location-search locations locations-regional lunar-horizon methods
profile-rules solar terrain-horizon zmanim-variants
""".split()


def run(*command):
    subprocess.run(command, cwd=ROOT, check=True)


def add_skylines(archive, source, mandatory_cutoffs, budget):
    place_ids = list(mandatory_cutoffs)
    catalog = {place: json.loads((source / (place + ".json")).read_text(encoding="utf-8"))
               for place in place_ids}
    selected = {place: {} for place in place_ids}
    room = budget - archive.fp.tell() - 8000

    def entry_cost(filename):
        name = "skylines/" + filename
        return (source / filename).stat().st_size + 120 + 2 * len(name)

    def add(place, eye, distance, mandatory=False):
        nonlocal room
        if distance in selected[place].get(eye, {}).get("columns", {}):
            return
        data = catalog[place][eye]
        file = data["columns"][distance]
        cost = entry_cost(file)
        if cost > room:
            if mandatory:
                raise ValueError("The default skyline for all foreign locations does not fit the budget")
            return
        room -= cost
        view = selected[place].setdefault(eye, {"bins": data["bins"], "lowest": data["lowest"], "columns": {}})
        view["columns"][distance] = file
        archive.write(source / file, "skylines/" + file, compress_type=ZIP_STORED)

    for place, eye_cutoffs in mandatory_cutoffs.items():
        for eye, cutoffs in eye_cutoffs.items():
            for cutoff in cutoffs:
                add(place, eye, str(cutoff), mandatory=True)
    for eye, distance in [("1.5", "0")] + [(eye, str(distance)) for distance in
            [3, 5, 2, 10, 25, 0.2, 0.5, 1, 4, 6, 7, 8, 9, 12, 15, 16, 20, 30, 35, 40, 45, 50, 55]
            for eye in ["1.7", "1.5"]]:
        available = [place for place in place_ids if distance in catalog[place][eye]["columns"]
                     and (eye == "1.7" or distance == "0" or eye in selected[place])]
        available.sort(key=lambda place: entry_cost(catalog[place][eye]["columns"][distance]))
        for place in available:
            add(place, eye, distance)
    archive.writestr("skylines/index.json", json.dumps(selected, separators=(",", ":")))
    for eye in ("1.7", "1.5"):
        print(f"{eye} m foreign skyline columns: {sum(len(place.get(eye, {}).get('columns', {})) for place in selected.values())}")


def build(cache, output, terrain_pack=None, skylines=None, budget=30_000_000):
    with TemporaryDirectory(prefix="ofek-zmanim-") as temp:
        stage = Path(temp)
        run("node", "tools/offline-zmanim-assets.mjs", stage, "israel" if skylines else "all")
        if terrain_pack:
            run(sys.executable, "tools/subset-offline-terrain.py",
                terrain_pack, stage / "terrain-plan.json", stage / "terrain.bin")
        else:
            run(sys.executable, "tools/pack-offline-terrain.py",
                stage / "terrain-plan.json", cache, stage / "terrain.bin")
        files = [("README.md", ROOT / "docs/offline-zmanim.md"), ("LICENSE", ROOT / "LICENSE")]
        names = [f"src/{name}.mjs" for name in MODULES] + [
            "assets/astronomy-engine.mjs", "offline/index.mjs", "offline/terrain.mjs", "offline/skyline.mjs", "offline/cli.mjs",
        ]
        names.extend(str(path.relative_to(ROOT).as_posix()) for path in sorted((ROOT / "assets").glob("hebcal-*-LICENSE.txt")))
        files.extend((name, ROOT / name) for name in names)
        files.append(("assets/temperature-normals.mjs", stage / "assets/temperature-normals.mjs"))
        output.parent.mkdir(parents=True, exist_ok=True)
        with NamedTemporaryFile(dir=output.parent, suffix=".tmp", delete=False) as placeholder:
            temporary_zip = Path(placeholder.name)
        try:
            with ZipFile(temporary_zip, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
                for name, path in files:
                    archive.write(path, name)
                archive.write(stage / "terrain.bin", "terrain.bin", compress_type=ZIP_STORED)
                if skylines:
                    mandatory_cutoffs = json.loads((stage / "foreign-places.json").read_text(encoding="utf-8"))
                    add_skylines(archive, skylines, mandatory_cutoffs, budget)
            if skylines and temporary_zip.stat().st_size > budget:
                raise ValueError(f"Package exceeds the {budget:,}-byte budget")
            os.replace(temporary_zip, output)
        finally:
            temporary_zip.unlink(missing_ok=True)
    print(f"{output}: {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--terrain-cache", type=Path, default=ROOT / ".local-build/offline-terrain")
    parser.add_argument("--output", type=Path, default=ROOT / "offline-zmanim.zip")
    parser.add_argument("--terrain-pack", type=Path, help="Reuse the tiles of an existing terrain.bin")
    parser.add_argument("--skylines", type=Path, help="Package compiled foreign skylines and Israeli tiles")
    parser.add_argument("--budget", type=int, default=30_000_000, help="Hard ZIP limit with --skylines")
    args = parser.parse_args()
    build(args.terrain_cache.resolve(), args.output.resolve(),
          args.terrain_pack.resolve() if args.terrain_pack else None,
          args.skylines.resolve() if args.skylines else None, args.budget)
