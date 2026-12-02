import { localEvents, localLearning } from './local-calendar.mjs';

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
  ...[['amudYomi','עמוד יומי · דרשו'], ['dafWeekly','דף שבועי'], ['perekYomi','פרק משניות יומי'],
    ['yerushalmiSchottenstein','ירושלמי · שוטנשטיין'], ['tanakhYomi','תנ״ך יומי'],
    ['seferMitzvot','ספר המצוות לרמב״ם'], ['arukhHashulchan','ערוך השולחן יומי'],
    ['kitzur','קיצור שולחן ערוך יומי'], ['dafHalacha','דף היומי בהלכה · דרשו'],
    ['chofetzChaim','חפץ חיים יומי'], ['shemiratHalashon','שמירת הלשון'], ['tanya','תניא יומי']]
    .map(([id, label]) => ({ id, label, kind: 'study' })),
];
export const observanceMap = new Map(observances.map(item => [item.id, item]));
export const defaultObservances = ['parashat', 'specialShabbat', 'modern', 'dafyomi'];
export const observanceCredit = 'חישובי לוח ולימוד באמצעות ספריות Hebcal, הפועלות מקומית.';

const modernNames = {
  "Yom HaAtzma'ut": 'יום העצמאות', 'Yom HaZikaron': 'יום הזיכרון',
  'Yom HaShoah': 'יום השואה', 'Yom Yerushalayim': 'יום ירושלים',
};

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

export async function loadObservances(request) {
  return groupObservances([...localEvents(request.start, request.end, request.israel),
    ...localLearning(request.start, request.end, request.israel, request.ids)], request.ids);
}
