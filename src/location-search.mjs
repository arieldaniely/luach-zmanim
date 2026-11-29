const limit = 48;
const countryNames = ['he', 'en'].map(language => new Intl.DisplayNames(language, { type: 'region' }));

export function normalizePlaceName(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/['’׳"״]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function indexLocations(places) {
  const countries = new Map();
  return places.map(place => {
    const { country, region = '' } = place;
    if (country && !countries.has(country)) {
      countries.set(country, countryNames.map(names => names.of(country)).join(' '));
    }
    return {
      place,
      names: [place.name, ...place.aliases.split('|')].map(normalizePlaceName).filter(Boolean),
      region: normalizePlaceName([region, countries.get(country)].filter(Boolean).join(' ')),
    };
  });
}

export function searchLocations(indexes, query) {
  const search = normalizePlaceName(query);
  if (!search) return { matches: indexes[0].slice(0, limit).map(entry => entry.place), more: false };

  const words = search.split(' ');
  const ranks = [[], [], [], []];
  let count = 0;
  for (const index of indexes) {
    for (const { place, names, region } of index) {
      let rank;
      if (names.includes(search)) rank = 0;
      else if (names.some(name => name.startsWith(search))) rank = 1;
      else if (names.some(name => name.includes(search))) rank = 2;
      else if (words.length > 1 && names.some(name =>
        words.some(word => name.includes(word)) && words.every(word => name.includes(word) || region.includes(word)))) rank = 3;
      else continue;
      count += 1;
      if (ranks[rank].length < limit) ranks[rank].push(place);
    }
  }
  return { matches: ranks.flat().slice(0, limit), more: count > limit };
}
