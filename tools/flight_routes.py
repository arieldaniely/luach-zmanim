"""Optional route lookups for the local Ofek server."""
import csv
from contextlib import closing
from datetime import datetime, timezone
import json
import math
import os
from pathlib import Path
import re
import sqlite3
from threading import Lock
import time
from urllib.error import URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / '.local-build' / 'flight-routes.sqlite3'
OPEN_SKY = 'https://opensky-network.org/api'
TOKEN_URL = 'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token'
AERO_API = 'https://aeroapi.flightaware.com/aeroapi'
DAY = 86_400
REQUEST_ERRORS = (OSError, URLError, ValueError, TypeError, KeyError, AttributeError)
FLIGHT_NUMBER = re.compile(r'([A-Z]{3}|[A-Z0-9]{2})(\d{1,4})([A-Z]?)')
LOCK = Lock()
token = None
token_expires = 0


def request_json(url, headers=None, data=None):
    request = Request(url, data=data, headers={'Accept': 'application/json', **(headers or {})})
    with urlopen(request, timeout=4) as response:
        return json.load(response)


def utc_iso(timestamp):
    return datetime.fromtimestamp(timestamp, timezone.utc).isoformat().replace('+00:00', 'Z')


def coordinates(lat, lon):
    if type(lat) in (int, float) and type(lon) in (int, float) and -90 <= lat <= 90 and -180 <= lon <= 180:
        return {'lat': lat, 'lon': lon}
    return None


def planned_route(key, number, origin, destination, departure):
    if not -DAY < departure - time.time() < 10 * DAY:
        return None
    headers = {'x-apikey': key}
    tolerance = 3 * 3600
    query = urlencode({'start': utc_iso(departure - tolerance), 'end': utc_iso(departure + tolerance), 'max_pages': 1})
    flights = request_json(f'{AERO_API}/flights/{quote(number)}?{query}', headers).get('flights', [])
    matches = []
    for flight in flights:
        if (flight.get('cancelled') or not flight.get('fa_flight_id') or not flight.get('scheduled_out')
                or (flight.get('origin') or {}).get('code_icao') != origin
                or (flight.get('destination') or {}).get('code_icao') != destination):
            continue
        scheduled = datetime.fromisoformat(flight['scheduled_out']).timestamp()
        if abs(scheduled - departure) < tolerance:
            matches.append((abs(scheduled - departure), flight))
    if not matches:
        return None
    match = min(matches, key=lambda item: item[0])[1]
    route = request_json(f"{AERO_API}/flights/{quote(match['fa_flight_id'], safe='')}/route", headers)
    points = [point for fix in route.get('fixes') or []
              if (point := coordinates(fix.get('latitude'), fix.get('longitude')))]
    if not points:
        return None
    result = {'source': 'planned', 'points': points}
    altitude = match.get('filed_altitude')
    if type(altitude) in (int, float) and 10 <= altitude <= 600:
        result['cruise'] = altitude * 30.48
    return result


def open_sky_headers(client, secret):
    global token, token_expires
    if time.monotonic() >= token_expires:
        data = urlencode({'grant_type': 'client_credentials', 'client_id': client, 'client_secret': secret}).encode()
        response = request_json(TOKEN_URL, {'Content-Type': 'application/x-www-form-urlencoded'}, data)
        token = response['access_token']
        token_expires = time.monotonic() + max(0, int(response['expires_in']) - 30)
    return {'Authorization': 'Bearer ' + token}


def callsign_matches(number, callsign):
    flight = FLIGHT_NUMBER.fullmatch(number)
    received = re.fullmatch(r'([A-Z]{3})(\d{1,4})([A-Z]?)', (callsign or '').strip().upper())
    if received is None or int(flight[2]) != int(received[2]) or flight[3] != received[3]:
        return False
    prefix = flight[1]
    if len(prefix) == 3:
        return prefix == received[1]
    with (ROOT / 'assets' / 'flight-airline-codes.csv').open(encoding='utf8', newline='') as stream:
        return any(row[:2] == [prefix, received[1]] for row in csv.reader(stream))


def normalize_track(flight, track):
    start, end = flight['firstSeen'], flight['lastSeen']
    if not 0 < end - start <= 30 * 3600:
        return []
    # Preserve the reported elapsed time through gaps in receiver coverage.
    by_time = {}
    for row in track.get('path') or []:
        if len(row) < 6:
            continue
        seen, lat, lon, altitude, _, on_ground = row[:6]
        point = coordinates(lat, lon)
        if not point or type(seen) not in (int, float) or not start < seen < end or on_ground:
            continue
        if type(altitude) in (int, float) and math.isfinite(altitude) and -600 <= altitude <= 20_000:
            point['elevation'] = altitude
        point['fraction'] = (seen - start) / (end - start)
        by_time[seen] = point
    points = [by_time[seen] for seen in sorted(by_time)]
    if len(points) < 3 or points[0]['fraction'] > 0.35 or points[-1]['fraction'] < 0.65:
        return []
    return points


def historical_route(client, secret, number, origin, destination, departure):
    headers = open_sky_headers(client, secret)
    end = int(min(time.time() - DAY, departure) // DAY * DAY)
    if time.time() - end > 25 * DAY:
        return None
    query = urlencode({'airport': origin, 'begin': end - 7 * DAY, 'end': end})
    flights = request_json(f'{OPEN_SKY}/flights/departure?{query}', headers)
    matches = [flight for flight in flights if flight.get('estDepartureAirport') == origin
               and flight.get('estArrivalAirport') == destination and callsign_matches(number, flight.get('callsign'))
               and re.fullmatch(r'[a-f0-9]{6}', flight.get('icao24') or '')]
    tracks, starts = [], []
    for flight in sorted(matches, key=lambda item: item['firstSeen'], reverse=True):
        start = flight['firstSeen']
        if any(abs(start - seen) < 1800 for seen in starts):
            continue
        starts.append(start)
        if len(starts) > 5:
            break
        query = urlencode({'icao24': flight['icao24'], 'time': (flight['firstSeen'] + flight['lastSeen']) // 2})
        try:
            track = request_json(f'{OPEN_SKY}/tracks/all?{query}', headers)
            points = normalize_track(flight, track)
        except REQUEST_ERRORS:
            continue
        fractions = [0, *(point['fraction'] for point in points), 1]
        if points and all(end - start <= 0.6 for start, end in zip(fractions, fractions[1:])):
            tracks.append({'date': utc_iso(start)[:10], 'points': points})
    return {'source': 'historical', 'tracks': tracks} if len(tracks) >= 2 else None


def cached_lookup(kind, key, loader, ttl):
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(CACHE, isolation_level=None)) as cache:
        cache.execute('CREATE TABLE IF NOT EXISTS routes (kind TEXT, key TEXT, expires REAL, route TEXT, PRIMARY KEY (kind, key))')
        now = time.time()
        cache.execute('DELETE FROM routes WHERE expires <= ?', (now,))
        row = cache.execute('SELECT route FROM routes WHERE kind = ? AND key = ?', (kind, key)).fetchone()
        if row:
            return json.loads(row[0])
        try:
            route = loader()
        except REQUEST_ERRORS:
            route = None
        expires = now + (ttl if route else 1800)
        cache.execute('INSERT INTO routes VALUES (?, ?, ?, ?)', (kind, key, expires, json.dumps(route)))
        return route


def lookup_flight_route(data):
    number, origin, destination, departure = (data.get(field) for field in ('number', 'origin', 'destination', 'departure'))
    search = data.get('search', 'all')
    if not (search in ('all', 'planned', 'historical') and isinstance(number, str) and FLIGHT_NUMBER.fullmatch(number)
            and all(isinstance(code, str) and re.fullmatch(r'[A-Z]{4}', code) for code in (origin, destination))
            and origin != destination and type(departure) is int and 0 < departure < 4_102_444_800_000):
        raise ValueError('Invalid flight details')
    departure //= 1000
    key = '/'.join((number, origin, destination))
    aero_key = os.getenv('FLIGHTAWARE_API_KEY')
    client, secret = os.getenv('OPENSKY_CLIENT_ID'), os.getenv('OPENSKY_CLIENT_SECRET')
    # Keep credentials and request quotas server-side. Repeated requests share the lookup.
    with LOCK:
        if aero_key and search != 'historical':
            planned = cached_lookup(
                'planned', f'{key}/{departure // 3600}',
                lambda: planned_route(aero_key, number, origin, destination, departure), 900,
            )
            if planned:
                return planned
        if client and secret and search != 'planned':
            historical_key = key if departure >= time.time() else f'{key}/{departure // DAY}'
            return cached_lookup(
                'historical-blend', historical_key,
                lambda: historical_route(client, secret, number, origin, destination, departure), 3 * DAY,
            )
    return None
