"""Build the static location catalogs from the source files listed in README.md."""

import argparse
from collections import Counter, defaultdict
import gzip
from itertools import chain
import json
import math
from pathlib import Path
import re
import string
import struct
import unicodedata
from zipfile import ZipFile

import osmium
from pyproj import Transformer


ROOT = Path(__file__).resolve().parents[1]
HEBREW = re.compile(r"[א-ת]")
ARABIC = re.compile(r"[\u0620-\u064a]")
CYRILLIC = re.compile(r"[\u0400-\u04ff]")
ELEVATION = re.compile(r"-?\d+(?:\.\d+)?\s*(?:m)?")
LOCAL_KINDS = {
    "city": "", "town": "", "village": "", "hamlet": "hamlet",
    "suburb": "suburb", "neighbourhood": "suburb", "quarter": "suburb",
    "farm": "farm", "isolated_dwelling": "hamlet",
}
REGIONAL_BOUNDS = (29.45, 34.15, 33.43, 35.94)
COUNCIL_NAMES = {
    "שערי תקוה": ["שערי תקווה", "שער שומרון", "שער השומרון"],
    "עץ אפרים": ["שער שומרון", "שער השומרון"],
}


def normalized(value):
    value = "".join(
        c for c in unicodedata.normalize("NFD", value.casefold())
        if not unicodedata.combining(c) and c not in "'’׳\"״"
    )
    return " ".join(re.sub(r"[^\w]+", " ", value).split())


def locality_key(value):
    return normalized(value.removesuffix(" (שבט)"))


def dedup_keys(values):
    names = {normalized(value) for value in values if not (ARABIC.search(value) or CYRILLIC.search(value))}
    return (names | {name.replace("קריית ", "קרית ") for name in names}) - {""}


def aliases(name, values):
    seen = {normalized(name)}
    result = []
    for value in values:
        value = " ".join(value.split())
        key = normalized(value)
        if key and key not in seen:
            seen.add(key)
            result.append(value.replace("|", " "))
    return "|".join(result)


def distance_squared(a, b, c, d):
    return (a - c) ** 2 + ((b - d) * math.cos(math.radians((a + c) / 2))) ** 2


def legacy_places():
    pattern = re.compile(r"\['([^']+)','([^']+)',(-?[\d.]+),(-?[\d.]+),[^\n]+")
    text = (ROOT / "src/locations.mjs").read_text(encoding="utf-8").split("export const locations")[0]
    for line in text.splitlines():
        match = pattern.search(line)
        if match:
            identifier, name, lat, lon = match.groups()
            legacy_alias = line.split("'")[-2]
            yield identifier, name, float(lat), float(lon), legacy_alias


class Terrain:
    def __init__(self, directory):
        self.directory = directory
        self.tile = None
        self.data = None

    def elevation(self, lat, lon):
        south, west = math.floor(lat), math.floor(lon)
        tile = f"N{south:02}E{west:03}"
        if tile != self.tile:
            self.tile = tile
            with gzip.open(self.directory / f"{tile}.hgt.gz", "rb") as source:
                self.data = source.read()
            self.side = math.isqrt(len(self.data) // 2)
        row = round((south + 1 - lat) * (self.side - 1))
        column = round((lon - west) * (self.side - 1))
        metres = struct.unpack_from(">h", self.data, 2 * (row * self.side + column))[0]
        return metres if -500 <= metres <= 9000 else 0


class RegionalMap(osmium.SimpleHandler):
    def __init__(self, missing):
        super().__init__()
        self.places = []
        self.missing = missing
        self.recovered = {}

    def add(self, element, identifier, coords):
        tags = element.tags
        native = tags.get("name", "")
        name = tags.get("name:he") or native
        if not HEBREW.search(name):
            return
        locality = locality_key(name)
        official = self.missing.get(locality)
        if not official and ARABIC.search(native) and not HEBREW.search(native):
            return
        if name.strip() in {"מאחז", "מאחז לא חוקי", "חווה", "גבעה"}:
            return
        place = tags.get("place")
        kind = LOCAL_KINDS.get(place)
        if tags.get("natural") in {"peak", "hill"}:
            kind = "hill"
        elif tags.get("landuse") == "farmyard" or name.startswith(("חוות ", "חווה ")):
            kind = "farm"
        elif kind is None and place == "locality" and name.startswith(("גבעת ", "גבעה ", "מצפה ")):
            kind = "hamlet"
        elif kind is None and official and tags.get("historic") not in {"ruins", "archaeological_site"}:
            kind = ""
        if kind is None:
            return
        points = [(point.lat, point.lon) for point in coords() if point.valid()]
        if not points:
            return
        south, west = map(min, zip(*points))
        north, east = map(max, zip(*points))
        lat, lon = (south + north) / 2, (west + east) / 2
        min_lat, min_lon, max_lat, max_lon = REGIONAL_BOUNDS
        if not (min_lat <= lat <= max_lat and min_lon <= lon <= max_lon):
            return

        other_names = [tags.get(key, "") for key in (
            "name", "name:en", "name:ar", "alt_name", "alt_name:he", "short_name")]
        other_names = [value for entry in other_names for value in entry.split(";")]
        height = tags.get("ele", "")
        elevation = round(float(height.strip().removesuffix("m"))) if ELEVATION.fullmatch(height) else None
        region = tags.get("addr:city", "") or tags.get("addr:place", "")
        if normalized(region) == normalized(name):
            region = ""
        self.places.append((identifier, name.strip(), lat, lon, elevation, other_names, region, kind))
        if official and locality not in self.recovered:
            official_id, official_name, official_aliases, official_region = official
            self.recovered[locality] = (
                official_id, official_name, lat, lon, elevation,
                [name, *official_aliases, *other_names], official_region, kind,
            )

    def node(self, node):
        self.add(node, f"osm-n{node.id}", lambda: (node.location,))

    def way(self, way):
        self.add(way, f"osm-w{way.id}", lambda: (node.location for node in way.nodes))


def regional_catalog(directory, legacy):
    records = json.loads((directory / "gov-records.json").read_text(encoding="utf-8"))["result"]["records"]
    transform = Transformer.from_crs(2039, 4326, always_xy=True)
    cbs = {}
    for filename in ("cbs-records.json", "cbs-current.json"):
        rows = json.loads((directory / filename).read_text(encoding="utf-8"))["result"]["records"]
        elevation_field = next(key for key in rows[0] if key.startswith("גובה ממוצע"))
        for row in rows:
            coordinates = str(row.get("קואורדינטות") or "")
            if len(coordinates) in {10, 12} and coordinates.isdecimal():
                middle = len(coordinates) // 2
                scale = 10 if middle == 5 else 1
                cbs[int(row["סמל יישוב"])] = (
                    int(coordinates[:middle]) * scale, int(coordinates[middle:]) * scale, row[elevation_field],
                    row["שם יישוב"], row.get("שם יישוב באנגלית") or row.get("תעתיק") or "",
                )
    government = []
    missing = {}
    for row in records:
        name = " ".join(row["name_in_hebrew"].split())
        code = row["symbol_number"]
        identifier = f"il-{code}"
        names = [row[key] or "" for key in ("name_in_english", "name_in_arabic", "name_in_russian")]
        region = "יהודה ושומרון" if 3500 <= code < 4000 else ""
        x, y = row.get("X"), row.get("Y")
        height = None
        if (not x or not y) and code in cbs:
            x, y, height, cbs_name, cbs_english = cbs[code]
            names.extend([cbs_name, cbs_english])
        if not x or not y:
            missing[locality_key(name)] = (identifier, name, names, region)
            continue
        lon, lat = transform.transform(x, y)
        min_lat, min_lon, max_lat, max_lon = REGIONAL_BOUNDS
        if not (min_lat <= lat <= max_lat and min_lon <= lon <= max_lon):
            missing[locality_key(name)] = (identifier, name, names, region)
            continue
        kind = "farm" if name.startswith(("חוות ", "חווה ")) else ""
        government.append((identifier, name, lat, lon, height, names, region, kind))

    government_codes = {row["symbol_number"] for row in records}
    for code, (x, y, height, name, english) in cbs.items():
        if code in government_codes:
            continue
        lon, lat = transform.transform(x, y)
        min_lat, min_lon, max_lat, max_lon = REGIONAL_BOUNDS
        if min_lat <= lat <= max_lat and min_lon <= lon <= max_lon:
            region = "יהודה ושומרון" if 3500 <= code < 4000 else ""
            government.append((f"il-{code}", name.strip(), lat, lon, height, [english], region, ""))

    osm = RegionalMap(missing)
    osm.apply_file(str(directory / "region.osm.pbf"), locations=True)
    original = defaultdict(list)
    for _, name, lat, lon, alias in legacy:
        for key in dedup_keys([name, *alias.split("|")]):
            original[key].append((lat, lon))
    used = defaultdict(list, {key: list(points) for key, points in original.items()})
    seen_ids = set()
    rows = []
    for identifier, name, lat, lon, height, other_names, region, kind in (
        government + list(osm.recovered.values()) + osm.places
    ):
        names = dedup_keys([name, *other_names])
        if kind not in {"farm", "hill", "suburb"} and any(
            distance_squared(lat, lon, x, y) < 0.06 ** 2 for key in names for x, y in original[key]
        ):
            continue
        if not identifier.startswith("il-") and any(
            distance_squared(lat, lon, x, y) < 0.014 ** 2 for key in names for x, y in used[key]
        ):
            continue
        if identifier in seen_ids:
            continue
        seen_ids.add(identifier)
        for key in names:
            used[key].append((lat, lon))
        if "קרית " in name:
            other_names.append(name.replace("קרית ", "קריית "))
        elif "קריית " in name:
            other_names.append(name.replace("קריית ", "קרית "))
        other_names.extend(COUNCIL_NAMES.get(name, []))
        rows.append([identifier, name, lat, lon, height, aliases(name, other_names), region, kind])

    terrain = Terrain(directory)
    for row in sorted(rows, key=lambda row: (math.floor(row[2]), math.floor(row[3]))):
        if not isinstance(row[4], (int, float)) or not -500 <= row[4] <= 9000:
            row[4] = terrain.elevation(row[2], row[3])
        row[2:4] = [round(value, 5) for value in row[2:4]]
    print("Government entries without coordinates:", [missing[key][1] for key in missing.keys() - osm.recovered.keys()])
    print("Regional catalog by source and type:", Counter((row[0].split("-")[0], row[-1]) for row in rows))
    return sorted(rows, key=lambda row: (row[1], row[0]))


def geoname_rows(directory, name):
    with ZipFile(directory / f"{name}.zip") as archive, archive.open(f"{name}.txt") as source:
        for raw in source:
            yield raw.decode("utf-8").rstrip("\r\n").split("\t")


def supplemental_geonames(directory):
    # These populated places and boroughs are absent from the cities500 extract.
    for country, identifier in (("AR", "3844053"), ("AZ", "585793"), ("CA", "13732693")):
        yield next(row for row in geoname_rows(directory, country) if row[0] == identifier)


def world_catalog(directory, legacy):
    communities = {}
    for line in (ROOT / "tools/location-community-names.tsv").read_text(encoding="utf-8").splitlines():
        if line and not line.startswith("#"):
            country, admin, english, hebrew = line.split("\t")
            communities[(country, admin, normalized(english))] = hebrew
    regions = {}
    for line in (directory / "admin1CodesASCII.txt").read_text(encoding="utf-8").splitlines():
        code, name, _, _ = line.split("\t")
        regions[code] = name

    known = [(name, lat, lon, [normalized(value) for value in [name, *alt.split("|")]])
             for _, name, lat, lon, alt in legacy]
    found = set()
    seen = set()
    chosen = []
    for record in chain(geoname_rows(directory, "cities500"), supplemental_geonames(directory)):
        (identifier, native, english, alternate, lat, lon, _, feature, country, _,
         admin, *_, population, elevation, dem, timezone, _) = record
        if identifier in seen or country in {"IL", "PS"} or not timezone or len(country) != 2:
            continue
        seen.add(identifier)
        population = int(population or 0)
        options = [native, english, *alternate.split(",")]
        hebrew = [name for name in options if HEBREW.search(name) and len(name) <= 70]
        city_keys = {normalized(english), normalized(native)}
        keys = [(country, admin, key) for key in city_keys] + [(country, "", key) for key in city_keys]
        selection = next((key for key in keys if key in communities), None)
        if not selection and not hebrew and population < 10_000 and not feature.startswith("PPLA") and feature != "PPLC":
            continue
        lat, lon = float(lat), float(lon)
        if any(distance_squared(lat, lon, x, y) < 0.035 ** 2 and (
            name in hebrew or any(alias in city_keys or any(alias.startswith(key + " ") for key in city_keys)
                                  for alias in legacy_names)
        ) for name, x, y, legacy_names in known):
            if selection:
                found.add(selection)
            continue
        if selection:
            found.add(selection)
        name = communities[selection] if selection else (hebrew or [native])[0]
        names = aliases(name, [native, english, *hebrew[:4], *(
            value for value in alternate.split(",") if value and value.isascii()
            and len(value) > 3 and all(c in string.ascii_letters + " .'-" for c in value)
        )][:8])
        height = int(elevation or dem or 0)
        if not -500 <= height <= 9000:
            height = 0
        region = regions.get(f"{country}.{admin}", "")
        chosen.append((bool(selection), population, [
            int(identifier), name, lat, lon, height, timezone, names, country, region,
        ]))

    print("Community-name entries matched:", len(found), "of", len(communities))
    print("Unmatched names:", sorted(set(communities) - found))
    return [row for _, _, row in sorted(chosen, key=lambda item: (-item[0], -item[1], item[2][0]))]


def write_catalog(filename, variable, rows):
    with (ROOT / "src" / filename).open("w", encoding="utf-8", newline="\n") as target:
        target.write(f"// Generated by tools/build-locations.py. Sources and licenses are in README.md.\nexport const {variable} = [\n")
        for row in rows:
            target.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + ",\n")
        target.write("];\n")
    print(f"{filename}: {len(rows):,} locations")


def write_world_catalog(rows):
    path = ROOT / "src/locations-world.json.gz"
    with path.open("wb") as target, gzip.GzipFile(fileobj=target, mode="wb", mtime=0) as archive:
        archive.write(json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    print(f"{path.name}: {len(rows):,} locations")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path, help="Directory containing the downloaded source files")
    args = parser.parse_args()
    legacy = list(legacy_places())
    write_world_catalog(world_catalog(args.sources, legacy))
    write_catalog("locations-regional.mjs", "regionalPlaces", regional_catalog(args.sources, legacy))
