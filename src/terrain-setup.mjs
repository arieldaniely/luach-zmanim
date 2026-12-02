import { locations, loadWorldLocations } from './locations.mjs';
import { normalizePlaceName } from './location-search.mjs';

const $ = id => document.getElementById(id);
const selected = new Map();
let places = [];
const countryNames = new Intl.DisplayNames(['he'], { type: 'region' });

function options(element, values) {
  element.replaceChildren(...values.map(([value, label]) => new Option(label, value)));
}
function bounds(items) {
  return items.reduce(([south, west, north, east], p) =>
    [Math.min(south, p.lat), Math.min(west, p.lon), Math.max(north, p.lat), Math.max(east, p.lon)],
  [Infinity, Infinity, -Infinity, -Infinity]);
}
function updateRegions() {
  const regions = [...new Set(places.filter(p => p.country === $('country').value && p.region).map(p => p.region))].sort();
  options($('region'), regions.map(region => [region, region]));
}
function renderSelected() {
  $('chosen').replaceChildren(...[...selected.entries()].map(([id, place]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${place.name} ×`;
    button.onclick = () => { selected.delete(id); renderSelected(); };
    return button;
  }));
}
function renderResults() {
  const query = normalizePlaceName($('search').value);
  const matches = query.length < 2 ? [] : places.filter(p => normalizePlaceName([p.name, p.aliases, p.region, p.country].filter(Boolean).join(' ')).includes(query)).slice(0, 30);
  $('results').replaceChildren(...matches.map(place => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = [place.name, place.region, place.country].filter(Boolean).join(' · ');
    button.onclick = () => { selected.set(place.id, place); renderSelected(); };
    return button;
  }));
}
function changeScope() {
  const scope = $('scope').value;
  $('country-fields').hidden = !['country', 'region'].includes(scope);
  $('region-fields').hidden = scope !== 'region';
  $('city-fields').hidden = scope !== 'cities';
  $('box-fields').hidden = scope !== 'box';
}
function rectangles() {
  const scope = $('scope').value;
  if (scope === 'world') return [[-83, -180, 83, 180]];
  if (scope === 'box') {
    const ids = ['south', 'west', 'north', 'east'];
    if (ids.some(id => !$(id).value.trim())) throw new Error('יש למלא את כל גבולות האזור.');
    return [ids.map(id => Number($(id).value))];
  }
  if (scope === 'cities') {
    if (!selected.size) throw new Error('יש לבחור לפחות יישוב אחד.');
    if (selected.size > 100) throw new Error('אפשר לבחור עד 100 יישובים בכל הורדה.');
    return [...selected.values()].map(p => [p.lat, p.lon, p.lat, p.lon]);
  }
  const matches = places.filter(p => p.country === $('country').value && (scope !== 'region' || p.region === $('region').value));
  if (!matches.length) throw new Error('לא נמצאו יישובים לבחירה זו.');
  return [bounds(matches)];
}
async function post(action, data = {}) {
  const response = await fetch(`/api/terrain/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'הפעולה נכשלה');
  return result;
}
async function refresh() {
  try {
    const response = await fetch('/api/terrain/status', { cache: 'no-store' });
    const data = await response.json();
    $('start').disabled = data.running;
    $('cancel').disabled = !data.running;
    $('progress').max = Math.max(1, data.total);
    $('progress').value = data.done;
    if (data.total) $('status').textContent = `${data.done.toLocaleString('he')} מתוך עד ${data.total.toLocaleString('he')} אריחים נבדקו; שגיאות: ${data.failed.toLocaleString('he')}. ${data.message}`;
  } catch { $('error').textContent = 'לא ניתן להתחבר לשרת המקומי.'; }
}
$('scope').onchange = changeScope;
$('country').onchange = updateRegions;
$('search').oninput = renderResults;
$('start').onclick = async () => {
  $('error').textContent = '';
  try {
    const areas = rectangles();
    if ($('scope').value === 'world' && !confirm('הורדת כל העולם כוללת מיליוני קבצים ועלולה לדרוש מאות ג׳יגה־בייט. להמשיך?')) return;
    await post('start', { rectangles: areas });
    await refresh();
  } catch (error) { $('error').textContent = error.message; }
};
$('cancel').onclick = async () => { try { await post('cancel'); await refresh(); } catch (error) { $('error').textContent = error.message; } };
$('finish').onclick = async () => {
  if (!$('cancel').disabled && !confirm('ההורדה תימשך כל עוד השרת פתוח. לעבור ללוח?')) return;
  try { await post('finish'); location.href = '/'; } catch (error) { $('error').textContent = error.message; }
};
try {
  const world = await loadWorldLocations();
  places = [...locations.map(p => ({ ...p, country: p.israel ? 'IL' : p.country })), ...world].filter(p => Math.abs(p.lat) <= 83);
  const countries = [...new Set(places.map(p => p.country).filter(Boolean))].map(code => [code, `${countryNames.of(code) || code} (${code})`]).sort((a, b) => a[1].localeCompare(b[1], 'he'));
  options($('country'), countries);
  $('country').value = 'IL';
  updateRegions();
  $('catalog-status').textContent = 'מאגר המקומות המקומי נטען.';
} catch { $('catalog-status').textContent = 'לא ניתן לטעון את מאגר המקומות. אפשר לבחור אזור לפי קואורדינטות.'; }
changeScope();
await refresh();
setInterval(refresh, 1500);
