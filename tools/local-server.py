"""Local-only static server and optional terrain download manager."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
from urllib.request import Request, urlopen
import json
import math
import os
import threading
import webbrowser

ROOT = Path(__file__).resolve().parent.parent
TERRAIN = ROOT / 'assets' / 'terrain'
SETUP_MARKER = TERRAIN / '.setup-complete'
ADDRESS = ('127.0.0.1', 8765)
SOURCE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png'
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
    # Expand the observer area by more than the 110 km survey radius.
    s = max(-85.05, south - 1.1)
    n = min(85.05, north + 1.1)
    padding = min(180, 1.1 / max(.01, math.cos(math.radians(max(abs(south), abs(north)) + 1))))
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


def download(ranges):
    try:
        for z, x1, x2, y1, y2 in ranges:
            for x in range(x1, x2 + 1):
                for y in range(y1, y2 + 1):
                    if cancel.is_set():
                        state['message'] = 'ההורדה הופסקה. אפשר להמשיך מאוחר יותר.'
                        return
                    target = TERRAIN / str(z) / str(x) / f'{y}.png'
                    if not target.is_file():
                        try:
                            request = Request(SOURCE.format(z, x, y), headers={'User-Agent': 'Ofek-Offline/1.0'})
                            with urlopen(request, timeout=20) as response:
                                content = response.read()
                            if not content.startswith(b'\x89PNG\r\n\x1a\n'):
                                raise ValueError('Invalid PNG')
                            target.parent.mkdir(parents=True, exist_ok=True)
                            tmp = target.with_suffix('.part')
                            tmp.write_bytes(content)
                            os.replace(tmp, target)
                        except Exception:
                            state['failed'] += 1
                    state['done'] += 1
        state['message'] = 'ההורדה הסתיימה.' if not state['failed'] else 'ההורדה הסתיימה עם שגיאות. אפשר לנסות שוב; קבצים קיימים לא יורדו שוב.'
    finally:
        state['running'] = False


class Handler(SimpleHTTPRequestHandler):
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
            return self.json_response(dict(state))
        # Do not expose repository metadata, tools or local configuration.
        if path != '/' and path not in ('/index.html', '/style.css', '/favicon.svg', '/setup.html') and not (path.startswith('/src/') or path.startswith('/assets/')):
            self.send_error(404)
            return
        if '\\' in path or any(part.startswith('.') for part in path.split('/') if part):
            self.send_error(404)
            return
        super().do_GET()

    def do_POST(self):
        origin = self.headers.get('Origin', '')
        if origin != f'http://{ADDRESS[0]}:{ADDRESS[1]}':
            return self.json_response({'error': 'Invalid origin'}, 403)
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if length < 1 or length > 100000:
                raise ValueError('Invalid request size')
            data = json.loads(self.rfile.read(length))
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
            ranges = [item for rect in rectangles for item in tile_ranges([float(v) for v in rect])]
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
        server = ThreadingHTTPServer(ADDRESS, handler)
    except OSError as error:
        print(f'Could not start server on {ADDRESS[0]}:{ADDRESS[1]}: {error}')
        return 1
    url = f'http://{ADDRESS[0]}:{ADDRESS[1]}/'
    print(f'Serving {ROOT}\nOpen {url}\nPress Ctrl+C to stop the server.', flush=True)
    webbrowser.open(url if SETUP_MARKER.exists() else url + 'setup.html')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        cancel.set()
        server.server_close()
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
