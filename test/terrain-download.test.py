import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('local_server', ROOT / 'tools' / 'local-server.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class TerrainDownloadTests(unittest.TestCase):
    def test_overlapping_areas_submit_each_tile_once_in_parallel(self):
        ranges = list(server.unique_tile_ranges([(7, 1, 1, 2, 3), (7, 1, 1, 3, 4)]))
        simultaneous = threading.Barrier(3)

        def fetch_tile(z, x, y):
            simultaneous.wait(timeout=5)
            return True

        server.cancel.clear()
        server.state.update(running=True, done=0, total=3, failed=0, message='')
        with patch.object(server, 'fetch_tile', side_effect=fetch_tile) as fetch:
            server.download(ranges)
        self.assertCountEqual([call.args for call in fetch.call_args_list], [(7, 1, 2), (7, 1, 3), (7, 1, 4)])
        self.assertEqual(server.state['done'], 3)
        self.assertFalse(server.state['running'])

    def test_local_setup_endpoints_and_origin_check(self):
        handler = server.partial(server.Handler, directory=str(ROOT))
        httpd = server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
        address = httpd.server_address
        base = f'http://{address[0]}:{address[1]}'
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        try:
            with tempfile.TemporaryDirectory() as folder:
                marker = Path(folder) / 'terrain' / '.setup-complete'
                with patch.object(server, 'TERRAIN', marker.parent), patch.object(server, 'SETUP_MARKER', marker):
                    with urlopen(base + '/setup.html') as response:
                        self.assertEqual(response.status, 200)
                        self.assertIn('text/html', response.headers['Content-Type'])
                        response.read()
                    for path, mime in (
                        ('/calendar-info.html', 'text/html'),
                        ('/src/calendar-info-page.mjs', 'text/javascript'),
                        ('/src/moon-blessing.mjs?v=2', 'text/javascript'),
                        ('/assets/astronomy-engine.mjs', 'text/javascript'),
                        ('/favicon.ico', 'image/svg+xml'),
                    ):
                        with self.subTest(path=path), urlopen(base + path) as response:
                            self.assertEqual(response.status, 200)
                            self.assertIn(mime, response.headers['Content-Type'])
                            if mime in ('text/html', 'text/javascript'):
                                self.assertEqual(response.headers['Cache-Control'], 'no-store')
                    stale = Request(base + '/src/calendar.mjs', headers={
                        'If-Modified-Since': 'Wed, 01 Jan 2098 00:00:00 GMT',
                    })
                    with urlopen(stale) as response:
                        self.assertEqual(response.status, 200)
                        self.assertIn(b'export function calendarDateLabel', response.read())
                    request = Request(base + '/api/terrain/finish', b'{}', {'Content-Type': 'application/json', 'Origin': base}, method='POST')
                    with urlopen(request) as response:
                        self.assertEqual(response.status, 200)
                    self.assertTrue(marker.exists())
                    request = Request(base + '/api/terrain/finish', b'{}', {'Origin': 'https://example.com'}, method='POST')
                    with self.assertRaises(HTTPError) as denied:
                        urlopen(request)
                    self.assertEqual(denied.exception.code, 403)
                    with self.assertRaises(HTTPError):
                        urlopen(base + '/src/%2e%2e/.git/config')
        finally:
            httpd.shutdown()
            httpd.server_close()

    def test_selected_areas_cover_actual_survey_tiles(self):
        places = [(31.778, 35.235, 800), (69.65, 18.956, 0), (0, 179.9, 0), (-82.9, -179.9, 4000)]
        script = """import { terrainSurvey } from './src/terrain-horizon.mjs';
const places = JSON.parse(process.argv[1]);
console.log(JSON.stringify(places.map(([lat, lon, elevation]) => {
  const s = terrainSurvey({lat, lon, elevation}); return [s.zoom, [...s.tiles.keys()]];
})));"""
        result = subprocess.run(['node', '--input-type=module', '-e', script, json.dumps(places)],
                                cwd=ROOT, capture_output=True, text=True, check=True)
        for (lat, lon, elevation), (zoom, tiles) in zip(places, json.loads(result.stdout)):
            ranges = list(server.tile_ranges([lat, lon, lat, lon]))
            for tile in tiles:
                x, y = map(int, tile.split('/'))
                self.assertTrue(any(z == zoom and x1 <= x <= x2 and y1 <= y <= y2
                                    for z, x1, x2, y1, y2 in ranges), (lat, lon, elevation, tile))

    def test_missing_tile_can_be_served_after_download(self):
        with tempfile.TemporaryDirectory() as folder:
            handler = server.partial(server.Handler, directory=folder)
            with server.ThreadingHTTPServer(('127.0.0.1', 0), handler) as httpd:
                host, port = httpd.server_address
                threading.Thread(target=httpd.serve_forever, daemon=True).start()
                try:
                    path = 'assets/terrain/11/1232/831.png'
                    url = f'http://{host}:{port}/{path}'
                    with urlopen(url) as response:
                        self.assertEqual(response.status, 204)
                        self.assertEqual(response.headers['Cache-Control'], 'no-store')
                        self.assertEqual(response.read(), b'')
                    tile = Path(folder) / path
                    tile.parent.mkdir(parents=True)
                    tile.write_bytes(b'test tile')
                    with urlopen(url) as response:
                        self.assertEqual(response.status, 200)
                        self.assertEqual(response.read(), b'test tile')
                    with self.assertRaises(HTTPError) as missing:
                        urlopen(f'http://{host}:{port}/assets/terrain/11/2048/831.png')
                    self.assertEqual(missing.exception.code, 404)
                finally:
                    httpd.shutdown()

    def test_existing_tiles_are_reused_and_failures_are_reported(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(server, 'TERRAIN', Path(folder)):
            existing = Path(folder) / '7' / '1' / '2.png'
            existing.parent.mkdir(parents=True)
            existing.write_bytes(b'existing')
            server.cancel.clear()
            server.state.update(running=True, done=0, total=2, failed=0, message='')
            with patch.object(server, 'urlopen', side_effect=OSError('offline')) as fetch:
                server.download([(7, 1, 1, 2, 3)])
            self.assertEqual(fetch.call_count, 1)
            self.assertEqual(existing.read_bytes(), b'existing')
            self.assertEqual(server.state['done'], 2)
            self.assertEqual(server.state['failed'], 1)
            self.assertFalse(server.state['running'])


if __name__ == '__main__':
    unittest.main()
