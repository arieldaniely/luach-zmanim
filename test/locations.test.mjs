import assert from 'node:assert/strict';
import test from 'node:test';
import { indexLocations, searchLocations } from '../src/location-search.mjs';
import { locations } from '../src/locations.mjs';

test('location search finds local names, farms and hilltop communities', () => {
  const index = indexLocations(locations);
  const first = query => searchLocations([index], query).matches[0];
  assert.equal(locations.filter(place => place.name === 'ירושלים').length, 1);
  assert.equal(first('Jerusalem').candles, 40);
  assert.equal(first('Tel Aviv – Yafo').id, 'tel-aviv');
  assert.equal(first('חוות נְאוֹת').kind, 'farm');
  assert.equal(first('Givat Asaf').name, 'גבעת אסף');
  assert.equal(first('גבעת אסף').tz, 'Asia/Jerusalem');
  assert.equal(first('עין גב').israel, true);
});

test('location search disambiguates by country and limits broad results', () => {
  const index = indexLocations([
    { id: 'london', name: 'לונדון', aliases: 'London', country: 'GB' },
    { id: 'geo-6058560', name: 'לונדון', aliases: 'London', country: 'CA', region: 'Ontario' },
    ...Array.from({ length: 50 }, (_, i) => ({ id: 'sample-' + i, name: 'London ' + i, aliases: '' })),
  ]);
  const broad = searchLocations([index], 'London');
  assert.equal(broad.matches[0].id, 'london');
  assert.equal(broad.more, true);
  assert.equal(broad.matches.length, 48);
  assert.equal(searchLocations([index], 'לונדון קנדה').matches[0].id, 'geo-6058560');
  assert.equal(searchLocations([index], 'London Ontario').matches[0].id, 'geo-6058560');
});
