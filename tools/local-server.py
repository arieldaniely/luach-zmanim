"""Local-only static server and optional terrain download manager."""
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from functools import partial
from http.client import IncompleteRead
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
from urllib.request import Request, urlopen
import json
import math
import os
import re
import threading
import webbrowser

ROOT = Path(__file__).resolve().parent.parent
TERRAIN = ROOT / 'assets' / 'terrain'
SETUP_MARKER = TERRAIN / '.setup-complete'
HOST = "127.0.0.1"
DEFAULT_PORT = 8765
SOURCE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png'
DOWNLOAD_WORKERS = 12
MAX_SURVEY_DISTANCE = 200_000
EARTH_RADIUS = 6_371_000
TILE_PATH = re.compile(r'/assets/terrain/(7|8|9|10|11)/([0-9]{1,4})/([0-9]{1,4})\.png')
state = {'running': False, 'done': 0, 'total': 0, 'failed': 0, 'message': ''}
lock = threading.Lock()
cancel = threading.Event()


def tile_ranges(rect):
    south, west, north, east = rect
    if not (-83 <= south <= north <= 83 and -180 <= west <= east <= 180):
        raise ValueError('Invalid coordinates')
    # The application chooses zoom by observer latitude. Include every zoom
    # that could be selected in this latitude interval, including boundaries.
    def zoom(lat):
        return max(7, 11 + math.ceil(math.log2(math.cos(math.radians(lat)))))
    low = min(zoom(south), zoom(north))
    high = zoom(0 if south <= 0 <= north else min((south, north), key=abs))
    # Cover the maximum terrainSurvey radius, including high-elevation sites.
    angular = MAX_SURVEY_DISTANCE / EARTH_RADIUS
    latitude_padding = math.degrees(angular)
    s = max(-85.05, south - latitude_padding)
    n = min(85.05, north + latitude_padding)
    extreme_latitude = math.radians(max(abs(south), abs(north)))
    padding = math.degrees(math.asin(math.sin(angular) / math.cos(extreme_latitude)))
    w, e = west - padding, east + padding
    segments = [(-180, 180)] if e - w >= 360 else ([(w + 360, 180), (-180, e)] if w < -180 else ([(w, 180), (-180, e - 360)] if e > 180 else [(w, e)]))
    def y(lat, size):
        return max(0, min(size - 1, int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * size / 2)))
    for z in range(low, high + 1):
        size = 2 ** z
        for left, right in segments:
            x1 = max(0, min(size - 1, int((left + 180) / 360 * size)))
            x2 = max(0, min(size - 1, int((right + 180) / 360 * size)))
            yield z, x1, x2, y(n, size), y(s, size)


def unique_tile_ranges(ranges):
    """Merge overlapping row intervals without storing every tile in memory."""
    columns = {}
    for z, x1, x2, y1, y2 in ranges:
        for x in range(x1, x2 + 1):
            columns.setdefault((z, x), []).append((y1, y2))
    for (z, x), rows in columns.items():
        ordered = iter(sorted(rows))
        start, end = next(ordered)
        for y1, y2 in ordered:
            if y1 > end + 1:
                yield z, x, x, start, end
                start = y1
            end = max(end, y2)
        yield z, x, x, start, end


def fetch_tile(z, x, y):
    target = TERRAIN / str(z) / str(x) / f'{y}.png'
    tmp = target.with_suffix('.part')
    try:
        if target.is_file():
            return True
        request = Request(SOURCE.format(z, x, y), headers={'User-Agent': 'Ofek-Offline/1.0'})
        with urlopen(request, timeout=20) as response:
            content = response.read()
        if not content.startswith(b'\x89PNG\r\n\x1a\n'):
            return False
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp.write_bytes(content)
        os.replace(tmp, target)
        return True
    except (OSError, IncompleteRead):
        return False


def download(ranges):
    tiles = ((z, x, y) for z, x1, x2, y1, y2 in ranges
             for x in range(x1, x2 + 1) for y in range(y1, y2 + 1))
    message = 'הורדת האריחים נכשלה. אפשר לנסות שוב.'
    try:
        with ThreadPoolExecutor(max_workers=DOWNLOAD_WORKERS) as pool:
            pending = set()
            while True:
                while len(pending) < DOWNLOAD_WORKERS and not cancel.is_set():
                    tile = next(tiles, None)
                    if tile is None:
                        break
                    pending.add(pool.submit(fetch_tile, *tile))
                if not pending:
                    break
                finished, pending = wait(pending, return_when=FIRST_COMPLETED)
                failed = sum(not future.result() for future in finished)
                with lock:
                    state['done'] += len(finished)
                    state['failed'] += failed
        if cancel.is_set():
            message = 'ההורדה הופסקה. אפשר להמשיך מאוחר יותר.'
        elif state['failed']:
            message = 'ההורדה הסתיימה עם שגיאות. אפשר לנסות שוב; קבצים קיימים לא יורדו שוב.'
        else:
            message = 'ההורדה הסתיימה.'
    finally:
        with lock:
            state.update(running=False, message=message)


class ModuleHTTPRequestHandler(SimpleHTTPRequestHandler):
    """Ensure JavaScript modules and modern web assets always have valid MIME types on Windows."""

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".mjs": "text/javascript; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".webp": "image/webp",
        ".wasm": "application/wasm",
    }


def bind_server(handler):
    for port in (*range(DEFAULT_PORT, DEFAULT_PORT + 16), 0):
        try:
            return ThreadingHTTPServer((HOST, port), handler)
        except OSError:
            continue
    raise OSError(f"Could not bind a local port on {HOST}")


class Handler(ModuleHTTPRequestHandler):
    def end_headers(self):
        path = urlsplit(self.path).path
        if path == '/' or path.endswith(('.html', '.js', '.mjs', '.css')):
            self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def json_response(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == '/api/terrain/status':
            with lock:
                snapshot = dict(state)
            return self.json_response(snapshot)
        super().do_GET()

    def send_head(self):
        path = unquote(urlsplit(self.path).path)
        if path == '/favicon.ico':
            self.send_response(302)
            self.send_header('Location', '/favicon.svg')
            self.end_headers()
            return None
        # Do not expose repository metadata, tools or local configuration.
        public_pages = ('/', '/index.html', '/calendar-info.html', '/flight.html', '/style.css', '/favicon.svg', '/setup.html')
        if path not in public_pages and not path.startswith(('/src/', '/assets/')):
            self.send_error(404)
            return None
        if '\\' in path or any(part.startswith('.') for part in path.split('/') if part):
            self.send_error(404)
            return None
        tile = TILE_PATH.fullmatch(path)
        if tile:
            zoom, x, y = map(int, tile.groups())
            if max(x, y) < 2 ** zoom and not Path(self.translate_path(path)).is_file():
                # A local cache miss is normal. Recheck next time in case setup downloads the tile.
                self.send_response(204)
                self.send_header('Cache-Control', 'no-store')
                self.end_headers()
                return None
        return super().send_head()

    def do_POST(self):
        origin = self.headers.get('Origin', '')
        host, port = self.server.server_address
        local_flight_request = self.path == '/api/flight/route' and origin == f'http://localhost:{port}'
        if origin != f'http://{host}:{port}' and not local_flight_request:
            return self.json_response({'error': 'Invalid origin'}, 403)
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if length < 1 or length > 100000:
                raise ValueError('Invalid request size')
            data = json.loads(self.rfile.read(length))
            if self.path == '/api/flight/route':
                from flight_routes import lookup_flight_route
                if not isinstance(data, dict):
                    raise ValueError('Invalid flight details')
                return self.json_response({'route': lookup_flight_route(data)})
            if self.path == '/api/terrain/finish':
                TERRAIN.mkdir(parents=True, exist_ok=True)
                SETUP_MARKER.touch()
                return self.json_response({'ok': True})
            if self.path == '/api/terrain/cancel':
                cancel.set()
                return self.json_response({'ok': True})
            if self.path != '/api/terrain/start':
                return self.json_response({'error': 'Unknown action'}, 404)
            rectangles = data['rectangles']
            if not isinstance(rectangles, list) or not 1 <= len(rectangles) <= 100:
                raise ValueError('Choose 1 to 100 areas')
            ranges = list(unique_tile_ranges(
                item for rect in rectangles for item in tile_ranges([float(v) for v in rect])))
            total = sum((x2 - x1 + 1) * (y2 - y1 + 1) for _, x1, x2, y1, y2 in ranges)
            with lock:
                if state['running']:
                    return self.json_response({'error': 'הורדה כבר מתבצעת'}, 409)
                state.update(running=True, done=0, total=total, failed=0, message='')
                cancel.clear()
                threading.Thread(target=download, args=(ranges,), daemon=True).start()
            self.json_response({'ok': True, 'total': total})
        except (KeyError, TypeError, ValueError, json.JSONDecodeError) as error:
            self.json_response({'error': str(error)}, 400)


def main():
    handler = partial(Handler, directory=str(ROOT))
    try:
        server = bind_server(handler)
    except OSError as error:
        print(f"Could not start server: {error}")
        return 1
    host, port = server.server_address
    url = f"http://{host}:{port}/"
    print(f"Serving {ROOT}\nOpen {url}\nPress Ctrl+C to stop the server.", flush=True)
    webbrowser.open(url if SETUP_MARKER.exists() else url + 'setup.html')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        cancel.set()
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
