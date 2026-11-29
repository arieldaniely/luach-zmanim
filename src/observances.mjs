export const observances = [
  { id: 'parashat', label: 'פרשת השבוע', parameter: 's', kind: 'calendar' },
  { id: 'specialShabbat', label: 'שבתות מיוחדות', parameter: 'ss', kind: 'calendar' },
  { id: 'modern', label: 'מועדים בישראל', parameter: 'mod', kind: 'calendar' },
  { id: 'dafyomi', label: 'דף יומי בבלי', parameter: 'F', kind: 'study' },
  { id: 'yerushalmi', label: 'דף יומי ירושלמי · וילנא', parameter: 'yyomi', kind: 'study' },
  { id: 'mishnayomi', label: 'משנה יומית', parameter: 'myomi', kind: 'study' },
  { id: 'dailyRambam1', label: 'רמב״ם · פרק אחד', parameter: 'dr1', kind: 'study' },
  { id: 'dailyRambam3', label: 'רמב״ם · שלושה פרקים', parameter: 'dr3', kind: 'study' },
  { id: 'dailyPsalms', label: 'תהילים יומי', parameter: 'dps', kind: 'study' },
  { id: 'nachYomi', label: 'נ״ך יומי', parameter: 'nyomi', kind: 'study' },
  { id: 'pirkeiAvot', label: 'פרקי אבות', parameter: 'dpa', kind: 'study' },
];
export const observanceMap = new Map(observances.map(item => [item.id, item]));
export const defaultObservances = ['parashat', 'specialShabbat', 'modern', 'dafyomi'];
export const observanceCredit = 'פרשות, מועדים ולימוד יומי באדיבות Hebcal.com, ברישיון CC BY 4.0. התצוגה מותאמת באופק.';

const modernNames = {
  "Yom HaAtzma'ut": 'יום העצמאות', 'Yom HaZikaron': 'יום הזיכרון',
  'Yom HaShoah': 'יום השואה', 'Yom Yerushalayim': 'יום ירושלים',
};

export function observanceUrl({ start, end, israel, ids }) {
  const url = new URL('https://www.hebcal.com/hebcal');
  url.search = new URLSearchParams({
    v: '1', cfg: 'json', lg: 'he', leyning: 'off', start, end, i: israel ? 'on' : 'off',
  }).toString();
  for (const id of ids) url.searchParams.set(observanceMap.get(id).parameter, 'on');
  return url;
}

export function groupObservances(items, selected) {
  const dates = new Map();
  for (const item of items) {
    let id = item.category;
    if (item.category === 'holiday' && item.subcat === 'modern') id = 'modern';
    if (item.category === 'holiday' && item.subcat === 'shabbat') id = 'specialShabbat';
    if (id === 'nachyomi') id = 'nachYomi';
    if (id === 'pirkeiAvotSummer') id = 'pirkeiAvot';
    if (!selected.includes(id)) continue;
    if (id === 'modern' && !Object.hasOwn(modernNames, item.title_orig)) continue;
    const name = id === 'modern' ? modernNames[item.title_orig] : item.hebrew || item.title;
    if (typeof name !== 'string' || !name) continue;
    if (!dates.has(item.date)) dates.set(item.date, []);
    dates.get(item.date).push({ id, name });
  }
  return dates;
}

export async function loadObservances(request, fetcher = fetch) {
  const response = await fetcher(observanceUrl(request), {
    signal: AbortSignal.timeout(12000), referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error('Calendar API returned ' + response.status);
  const { items } = await response.json();
  if (!Array.isArray(items)) throw new Error('Unexpected calendar response');
  return groupObservances(items, request.ids);
}
