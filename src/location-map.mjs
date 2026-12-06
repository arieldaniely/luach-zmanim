const tileSize = 256;
const latitudeLimit = 85.05112878;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const wrap = (value, period) => ((value % period) + period) % period;

function toWorld({ lat, lon }, size) {
  const radians = clamp(lat, -latitudeLimit, latitudeLimit) * Math.PI / 180;
  return [
    (lon + 180) / 360 * size,
    (1 - Math.asinh(Math.tan(radians)) / Math.PI) * size / 2,
  ];
}

function fromWorld([x, y], size) {
  return {
    lat: Number((Math.atan(Math.sinh(Math.PI * (1 - 2 * y / size))) * 180 / Math.PI).toFixed(6)),
    lon: Number((wrap(x, size) / size * 360 - 180).toFixed(6)),
  };
}

export function mountLocationMap(panel, start, select, onMove) {
  const viewport = panel.querySelector('.location-map-viewport');
  const layer = panel.querySelector('.location-map-tiles');
  const output = panel.querySelector('output');
  const notice = panel.querySelector('.map-tile-status');
  const zoomIn = panel.querySelector('[data-zoom="1"]');
  const zoomOut = panel.querySelector('[data-zoom="-1"]');
  const tiles = new Map();
  let zoom = 14;
  const size = () => tileSize * 2 ** zoom;
  let center = toWorld(start, size());
  let frame = 0;
  let drag;

  function render() {
    frame = 0;
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) return;
    const [cx, cy] = center;
    const left = cx - width / 2;
    const top = cy - height / 2;
    const count = 2 ** zoom;
    const visible = new Set();
    for (let y = Math.max(0, Math.floor(top / tileSize)); y < Math.min(count, Math.ceil((top + height) / tileSize)); y++) {
      for (let x = Math.floor(left / tileSize); x < Math.ceil((left + width) / tileSize); x++) {
        const key = zoom + '/' + x + '/' + y;
        visible.add(key);
        let image = tiles.get(key);
        if (!image) {
          image = document.createElement('img');
          image.alt = '';
          image.draggable = false;
          image.addEventListener('load', () => { notice.hidden = true; });
          image.addEventListener('error', () => {
            if (image.isConnected && ![...tiles.values()].some(tile => tile.naturalWidth)) notice.hidden = false;
          });
          image.src = 'https://tile.openstreetmap.org/' + zoom + '/' + wrap(x, count) + '/' + y + '.png';
          layer.append(image);
          tiles.set(key, image);
        }
        image.style.transform = 'translate(' + (x * tileSize - left) + 'px,' + (y * tileSize - top) + 'px)';
      }
    }
    for (const [key, image] of tiles) {
      if (visible.has(key)) continue;
      image.remove();
      tiles.delete(key);
    }
    const { lat, lon } = fromWorld(center, size());
    output.value = lat.toFixed(6) + ', ' + lon.toFixed(6);
    zoomIn.disabled = zoom === 19;
    zoomOut.disabled = zoom === 2;
  }

  function queue() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function move(dx, dy) {
    const width = size();
    center = [wrap(center[0] + dx, width), clamp(center[1] + dy, 0, width)];
    onMove();
    queue();
  }

  function changeZoom(step) {
    const point = fromWorld(center, size());
    zoom = clamp(zoom + step, 2, 19);
    center = toWorld(point, size());
    queue();
  }

  zoomIn.addEventListener('click', () => changeZoom(1));
  zoomOut.addEventListener('click', () => changeZoom(-1));
  panel.querySelector('[data-map-select]').addEventListener('click', () => select(fromWorld(center, size())));
  viewport.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('a')) return;
    viewport.focus({ preventScroll: true });
    viewport.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, moved: false };
  });
  viewport.addEventListener('pointermove', event => {
    if (!drag || !viewport.hasPointerCapture(event.pointerId)) return;
    const dx = drag.x - event.clientX;
    const dy = drag.y - event.clientY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    move(dx, dy);
    drag = { x: event.clientX, y: event.clientY, moved: true };
  });
  viewport.addEventListener('pointerup', event => {
    if (!drag || !viewport.hasPointerCapture(event.pointerId) || drag.moved) return;
    const rect = viewport.getBoundingClientRect();
    move(event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
  });
  viewport.addEventListener('lostpointercapture', () => { drag = null; });
  viewport.addEventListener('keydown', event => {
    if (event.target !== viewport) return;
    const shifts = { ArrowLeft: [-64, 0], ArrowRight: [64, 0], ArrowUp: [0, -64], ArrowDown: [0, 64] };
    if (Object.hasOwn(shifts, event.key)) move(...shifts[event.key]);
    else if (event.key === '+' || event.key === '=') changeZoom(1);
    else if (event.key === '-') changeZoom(-1);
    else if (event.key === 'Enter') select(fromWorld(center, size()));
    else return;
    event.preventDefault();
  });
  const observer = new ResizeObserver(queue);
  observer.observe(viewport);
  return {
    recenter(point) { center = toWorld(point, size()); queue(); },
    dispose() { observer.disconnect(); cancelAnimationFrame(frame); },
  };
}
