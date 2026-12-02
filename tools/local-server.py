"""Serve the application on loopback using only the Python standard library."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser

ROOT = Path(__file__).resolve().parent.parent
ADDRESS = ("127.0.0.1", 8765)


def main():
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT))
    try:
        server = ThreadingHTTPServer(ADDRESS, handler)
    except OSError as error:
        print(f"Could not start server on {ADDRESS[0]}:{ADDRESS[1]}: {error}")
        return 1
    url = f"http://{ADDRESS[0]}:{ADDRESS[1]}/"
    print(f"Serving {ROOT}\nOpen {url}\nPress Ctrl+C to stop the server.", flush=True)
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
