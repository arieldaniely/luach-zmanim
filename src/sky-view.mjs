import { RAD, skyAt, surfaceVector } from './sky-ephemeris.mjs';
import { eclipseEvents, lunarEclipseAt, solarEclipseAt } from './sky-eclipses.mjs';
import { civilDayStart, dateInZone, formatTime, MINUTE } from './solar.mjs';

const $ = id => document.getElementById(id);
const DAY = 24 * 60 * MINUTE;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const degrees = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat('he-IL', { style: 'percent' });

export async function texture(name, extension = 'webp') {
  const image = new Image();
  image.src = new URL('../assets/sky/' + name + '.' + extension, import.meta.url);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

export function sphere(canvas, map, latitude, longitude, sunlight, ambient, pin, shadow, zoom = 1, focus = null) {
  const context = canvas.getContext('2d');
  const size = canvas.width;
  const center = size / 2;
  const radius = (center - 8) * zoom;
  const frame = context.createImageData(size, size);
  const front = surfaceVector(latitude, longitude);
  // With north up and the observer looking toward the center, east is screen right.
  const right = [-Math.sin(longitude * RAD), Math.cos(longitude * RAD), 0];
  const up = surfaceVector(latitude + 90, longitude);
  const centerX = center - (focus ? radius * dot(focus, right) : 0);
  const centerY = center + (focus ? radius * dot(focus, up) : 0);
  const light = [dot(sunlight, right), dot(sunlight, up), dot(sunlight, front)];
  for (let row = 0; row < size; row += 1) {
    const y = (centerY - row - 0.5) / radius;
    for (let column = 0; column < size; column += 1) {
      const x = (column + 0.5 - centerX) / radius;
      const depthSquared = 1 - x * x - y * y;
      if (depthSquared <= 0) continue;
      const z = Math.sqrt(depthSquared);
      const normalX = x * right[0] + y * up[0] + z * front[0];
      const normalY = x * right[1] + y * up[1] + z * front[1];
      const normalZ = y * up[2] + z * front[2];
      const u = Math.atan2(normalY, normalX) / (2 * Math.PI) + 0.5;
      const v = 0.5 - Math.asin(clamp(normalZ, -1, 1)) / Math.PI;
      const texel = 4 * (Math.min(map.height - 1, Math.floor(v * map.height)) * map.width
        + Math.floor(u * map.width) % map.width);
      const index = 4 * (row * size + column);
      const incidence = x * light[0] + y * light[1] + z * light[2];
      const shade = ambient + (1 - ambient) * Math.sqrt(Math.max(0, incidence));
      const distance = shadow ? Math.hypot(x - shadow.x, y - shadow.y) : Infinity;
      const penumbra = shadow ? clamp((shadow.penumbra - distance) / (shadow.penumbra - shadow.umbra), 0, 1) : 0;
      const umbra = shadow ? clamp((shadow.umbra - distance) * 14, 0, 1) : 0;
      const shadowShade = 1 - 0.67 * penumbra;
      for (let channel = 0; channel < 3; channel += 1) {
        const tint = channel === 0 ? 0.63 : channel === 1 ? 0.23 : 0.12;
        frame.data[index + channel] = map.data[texel + channel] * shade * shadowShade * (1 - umbra * (1 - tint));
      }
      frame.data[index + 3] = 255 * Math.min(1, depthSquared * radius / 2);
    }
  }
  context.putImageData(frame, 0, 0);
  if (pin && dot(pin, front) > 0) {
    const x = centerX + radius * dot(pin, right);
    const y = centerY - radius * dot(pin, up);
    context.beginPath();
    context.arc(x, y, 5, 0, 2 * Math.PI);
    context.fillStyle = '#ffcf76';
    context.strokeStyle = '#101926';
    context.lineWidth = 2;
    context.fill();
    context.stroke();
  }
  return (vector, height = 0) => {
    const scale = 1 + Math.max(0, height);
    const depth = dot(vector, front) * scale;
    const x = dot(vector, right) * scale;
    const y = dot(vector, up) * scale;
    if (depth <= 0 && x * x + y * y < 1) return null;
    return { x: centerX + radius * x, y: centerY - radius * y };
  };
}

function drawSolarDisc(canvas, moon) {
  const context = canvas.getContext('2d');
  const center = canvas.width / 2;
  const radius = center - 10;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.beginPath();
  context.arc(center, center, radius, 0, 2 * Math.PI);
  context.clip();
  const light = context.createRadialGradient(center, center, 0, center, center, radius);
  light.addColorStop(0, '#fff9cd');
  light.addColorStop(1, '#ffba60');
  context.fillStyle = light;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.beginPath();
  context.arc(center + moon.x * radius, center - moon.y * radius, moon.radius * radius, 0, 2 * Math.PI);
  context.fillStyle = '#091327';
  context.fill();
  context.restore();
}

function skyPosition(id, { altitude, azimuth }) {
  const marker = $('sky-' + id + '-marker');
  marker.hidden = altitude < -20;
  marker.classList.toggle('below-horizon', altitude < 0);
  marker.style.left = (3 + azimuth / 360 * 94) + '%';
  marker.style.top = (68 - altitude * (altitude >= 0 ? 60 / 90 : 0.75)) + '%';
  $('sky-' + id + '-position').textContent = (altitude >= 0 ? 'מעל האופק' : 'מתחת לאופק')
    + ' · גובה ' + degrees.format(altitude) + '° · אזימוט ' + degrees.format(azimuth) + '°';
}

function drawPaths(start, end, place) {
  const paths = { sun: '', moon: '' };
  const previous = {};
  for (let index = 0; index <= 288; index += 1) {
    const positions = skyAt(start + (end - start) * index / 288, place);
    for (const body of ['sun', 'moon']) {
      const { altitude, azimuth } = positions[body];
      if (altitude < -20) {
        previous[body] = undefined;
        continue;
      }
      const x = (3 + azimuth / 360 * 94) * 10;
      const y = (68 - altitude * (altitude >= 0 ? 60 / 90 : 0.75)) * 10;
      const move = previous[body] === undefined || Math.abs(azimuth - previous[body]) > 180;
      paths[body] += (move ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1);
      previous[body] = azimuth;
    }
  }
  for (const body of ['sun', 'moon']) {
    $('sky-' + body + '-path').setAttribute('d', paths[body]);
    $('sky-' + body + '-path-below').setAttribute('d', paths[body]);
  }
}

function trackColor(altitude) {
  if (altitude <= -12) return '#142e51';
  if (altitude <= 0) return '#d09b66';
  if (altitude <= 8) return '#eed2a6';
  return '#8eafd0';
}

let instance;
export async function skyView() {
  instance ??= Promise.all([texture('earth'), texture('moon')]).then(maps => createView(...maps))
    .catch(error => {
      instance = undefined;
      throw error;
    });
  return instance;
}

function createView(earthMap, moonMap) {
  const globe = $('sky-globe');
  const moonCanvas = $('sky-moon');
  const solarFigure = $('sky-solar-eclipse');
  const solarCanvas = $('sky-sun-disc');
  const method = $('sky-method');
  const event = $('sky-event');
  const slider = $('sky-minute');
  let model;
  let latitude;
  let longitude;
  let timestamp;
  let start;
  let end;
  let eclipses;
  let pendingFrame = 0;
  let drag;

  function draw() {
    pendingFrame = 0;
    if (!$('sky-dialog').open) return;
    const { sun, moon, sunlight, up, moonDirection, litFraction } = skyAt(timestamp, model.place);
    sphere(globe, earthMap, latitude, longitude, sunlight, 0.12, up);
    const face = moonDirection.map(component => -component);
    // Project the Earth-facing hemisphere using the approximate celestial north.
    const moonLat = Math.asin(face[2]) / RAD;
    const moonLon = Math.atan2(face[1], face[0]) / RAD;
    // In the Moon's texture coordinates the mean Earth-facing point is (0°, 0°).
    const lightInMoonFrame = [dot(sunlight, face), dot(sunlight, surfaceVector(0, moonLon + 90)),
      dot(sunlight, surfaceVector(moonLat + 90, moonLon))];
    const eclipse = eclipses.find(item => item.begin <= timestamp && timestamp <= item.finish);
    const lunarShadow = eclipse?.type === 'lunar' ? lunarEclipseAt(timestamp, eclipse.observer) : null;
    const solarMoon = eclipse?.type === 'solar' ? solarEclipseAt(timestamp, eclipse.observer) : null;
    solarFigure.hidden = !solarMoon;
    moonCanvas.closest('figure').hidden = Boolean(solarMoon);
    const types = { partial: 'חלקי', total: 'מלא', annular: 'טבעתי', penumbral: 'חצי־צל' };
    const visibility = details => details.visible ? '' : ' · מתחת לאופק במיקום זה';
    if (solarMoon) {
      drawSolarDisc(solarCanvas, solarMoon);
      $('sky-solar-description').textContent = 'ליקוי חמה ' + types[eclipse.kind] + ' · כיסוי מרבי ' +
        percent.format(eclipse.obscuration) + visibility(solarMoon);
      solarCanvas.setAttribute('aria-label', $('sky-solar-description').textContent);
    } else {
      sphere(moonCanvas, moonMap, 0, 0, lightInMoonFrame, 0.045, null, lunarShadow);
    }
    const phase = lunarShadow ? 'ליקוי ירח ' + types[eclipse.kind] + visibility(lunarShadow)
      : percent.format(litFraction) + ' מפני הירח הפונים אלינו מוארים';
    $('sky-lit').textContent = phase;
    moonCanvas.setAttribute('aria-label', 'מופע הירח · ' + phase);
    skyPosition('sun', sun);
    skyPosition('moon', moon);
    const daylight = clamp((sun.altitude + 7) / 16, 0, 1);
    const twilight = clamp(1 - Math.abs(sun.altitude + 2) / 10, 0, 1);
    const panorama = $('sky-panorama');
    panorama.style.setProperty('--daylight', (daylight * 100) + '%');
    panorama.style.setProperty('--twilight', (twilight * 100) + '%');
    panorama.style.setProperty('--stars', clamp((-sun.altitude - 6) / 9, 0, 1));
  }

  function queueDraw() {
    if (!pendingFrame) pendingFrame = requestAnimationFrame(draw);
  }

  function setTime(instant) {
    timestamp = instant;
    slider.value = Math.round((instant - start) / MINUTE);
    const localDate = dateInZone(instant, model.place.tz);
    const clock = formatTime(instant, model.place.tz, model.seconds)
      + (localDate === model.iso ? '' : ' · ' + new Intl.DateTimeFormat('he-IL', {
        timeZone: model.place.tz, day: 'numeric', month: 'long',
      }).format(instant));
    $('sky-clock').value = clock;
    slider.setAttribute('aria-valuetext', clock);
    queueDraw();
  }

  function endpoint(instant) {
    const date = dateInZone(instant, model.place.tz);
    const time = formatTime(instant, model.place.tz);
    return time + (date === model.iso ? '' : date < model.iso ? ' · יום קודם' : ' · למחרת');
  }

  function selectEvent(id, fallbackTime) {
    const entries = [...model.methods.find(item => item.id === method.value).events, ...eclipses]
      .sort((a, b) => a.instant - b.instant);
    event.replaceChildren(new Option('שעה חופשית', ''),
      ...entries.map(entry => new Option(entry.label + ' · ' + formatTime(entry.instant, model.place.tz, model.seconds), entry.id)));
    const entry = entries.find(item => item.id === id);
    event.value = entry?.id ?? '';
    setTime(entry?.instant ?? fallbackTime);
  }

  function resetCamera() {
    latitude = model.place.lat;
    longitude = model.place.lon;
    queueDraw();
  }

  function rotate(deltaX, deltaY) {
    longitude -= deltaX;
    latitude = clamp(latitude + deltaY, -90, 90);
    queueDraw();
  }

  $('sky-reset').addEventListener('click', resetCamera);
  globe.addEventListener('pointerdown', pointer => {
    if (pointer.button !== 0 || !pointer.isPrimary) return;
    globe.setPointerCapture(pointer.pointerId);
    drag = { x: pointer.clientX, y: pointer.clientY };
  });
  globe.addEventListener('pointermove', pointer => {
    if (!drag || !globe.hasPointerCapture(pointer.pointerId)) return;
    rotate((pointer.clientX - drag.x) * 0.55, (pointer.clientY - drag.y) * 0.55);
    drag = { x: pointer.clientX, y: pointer.clientY };
  });
  globe.addEventListener('lostpointercapture', () => { drag = undefined; });
  globe.addEventListener('keydown', key => {
    const offsets = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] };
    if (!Object.hasOwn(offsets, key.key)) return;
    key.preventDefault();
    rotate(...offsets[key.key]);
  });

  method.addEventListener('change', () => selectEvent(event.value, timestamp));
  event.addEventListener('change', () => {
    if (event.value) selectEvent(event.value, timestamp);
  });
  slider.addEventListener('input', () => {
    event.value = '';
    setTime(Math.min(end, start + slider.valueAsNumber * MINUTE));
  });

  return function open(next) {
    model = next;
    const utcMidnight = Date.parse(model.iso + 'T00:00:00Z');
    const midnight = civilDayStart(utcMidnight, model.place.tz);
    const lastMinute = civilDayStart(utcMidnight + DAY, model.place.tz) - MINUTE;
    drawPaths(midnight, lastMinute + MINUTE, model.place);
    const instants = model.methods.flatMap(item => item.events.map(entry => entry.instant));
    start = Math.floor(Math.min(midnight, ...instants) / MINUTE) * MINUTE;
    end = Math.ceil(Math.max(lastMinute, ...instants) / MINUTE) * MINUTE;
    eclipses = eclipseEvents(start, end, model.place);
    slider.max = (end - start) / MINUTE;
    const shades = Array.from({ length: 49 }, (_, index) =>
      trackColor(skyAt(start + (end - start) * index / 48, model.place).sun.altitude));
    slider.style.setProperty('--sky-track', 'linear-gradient(90deg, ' + shades.join(', ') + ')');
    $('sky-start').textContent = endpoint(start);
    $('sky-end').textContent = endpoint(end);
    method.replaceChildren(...model.methods.map(item => new Option(item.label, item.id)));
    method.value = model.selectedMethod;
    selectEvent(model.selectedEvent ?? eclipses[0]?.id ?? 'set', midnight + 12 * 60 * MINUTE);
    resetCamera();
  };
}
