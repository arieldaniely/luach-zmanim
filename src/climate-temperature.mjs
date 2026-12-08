import * as climate from '../assets/temperature-normals.mjs';

const { climateLatitudes, climateMinimumCelsius, climateTemperatureGrid, climateCellIndices } = climate;

const longitudeCount = 192;
const longitudeStep = 360 / longitudeCount;
const monthSize = climateCellIndices?.length ?? climateLatitudes.length * longitudeCount;
const cellOffsets = climateCellIndices && new Map(climateCellIndices.map((cell, offset) => [cell, offset]));
let temperatures;

const interpolate = (a, b, fraction) => a + (b - a) * fraction;

function latitudeBand(latitude) {
  const last = climateLatitudes.length - 1;
  if (latitude >= climateLatitudes[0]) return [0, 0];
  if (latitude <= climateLatitudes[last]) return [last - 1, 1];
  let north = 0, south = last;
  while (south - north > 1) {
    const middle = Math.floor((north + south) / 2);
    if (latitude > climateLatitudes[middle]) south = middle;
    else north = middle;
  }
  return [north, (climateLatitudes[north] - latitude) / (climateLatitudes[north] - climateLatitudes[south])];
}

function spatialTemperature(month, north, west, latitudeFraction, longitudeFraction) {
  temperatures ??= atob(climateTemperatureGrid);
  const east = (west + 1) % longitudeCount;
  const offset = month * monthSize;
  const cell = index => {
    const column = cellOffsets ? cellOffsets.get(index) : index;
    return column === undefined ? NaN : temperatures.charCodeAt(offset + column);
  };
  const row = index => interpolate(
    cell(index + west), cell(index + east), longitudeFraction,
  );
  return climateMinimumCelsius + interpolate(row(north * longitudeCount), row((north + 1) * longitudeCount), latitudeFraction) / 2;
}

function temperatureGridPosition(lat, lon) {
  const [north, latitudeFraction] = latitudeBand(lat);
  const longitude = ((lon % 360) + 360) % 360 / longitudeStep;
  const west = Math.floor(longitude);
  return { north, west, latitudeFraction, longitudeFraction: longitude - west };
}

export function temperatureGridCells({ lat, lon }) {
  const { north, west } = temperatureGridPosition(lat, lon);
  const east = (west + 1) % longitudeCount;
  return [north * longitudeCount + west, north * longitudeCount + east,
    (north + 1) * longitudeCount + west, (north + 1) * longitudeCount + east];
}

function monthCenter(date, shift) {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() + shift);
  const month = start.getUTCMonth();
  const next = new Date(start);
  next.setUTCMonth(month + 1);
  return [month, (start.valueOf() + next.valueOf()) / 2];
}

export function normalAirTemperature({ lat, lon }, civilDate, monthly = false) {
  const date = new Date(civilDate);
  date.setUTCHours(12, 0, 0, 0);
  if (![lat, lon, date.valueOf()].every(Number.isFinite)) return null;
  const { north, west, latitudeFraction, longitudeFraction } = temperatureGridPosition(lat, lon);
  const atMonth = month => spatialTemperature(month, north, west, latitudeFraction, longitudeFraction);
  if (monthly) return atMonth(date.getUTCMonth());
  const shift = date < monthCenter(date, 0)[1] ? -1 : 0;
  const [first, start] = monthCenter(date, shift);
  const [second, end] = monthCenter(date, shift + 1);
  return interpolate(atMonth(first), atMonth(second), (date - start) / (end - start));
}
