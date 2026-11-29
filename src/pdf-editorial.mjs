import { hebrewNumber } from './calendar.mjs?v=8';

const books = {
  Genesis: 'בראשית', Exodus: 'שמות', Leviticus: 'ויקרא', Numbers: 'במדבר', Deuteronomy: 'דברים',
  Joshua: 'יהושע', Judges: 'שופטים', 'I Samuel': 'שמואל א׳', 'II Samuel': 'שמואל ב׳',
  'I Kings': 'מלכים א׳', 'II Kings': 'מלכים ב׳', Isaiah: 'ישעיהו', Jeremiah: 'ירמיהו', Ezekiel: 'יחזקאל',
  Hosea: 'הושע', Joel: 'יואל', Amos: 'עמוס', Obadiah: 'עובדיה', Jonah: 'יונה', Micah: 'מיכה',
  Nahum: 'נחום', Habakkuk: 'חבקוק', Zephaniah: 'צפניה', Haggai: 'חגי', Zechariah: 'זכריה', Malachi: 'מלאכי',
};
const englishBook = new RegExp('\\b(' + Object.keys(books).join('|') + ') (?=\\d)', 'g');
const stripVowels = text => text.replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g, '');
const scripture = value => value.split(' | ')[0].replace(englishBook, (_, book) => books[book] + ' ')
  .replace(/\d+/g, digits => hebrewNumber(Number(digits)))
  .replace(/-/g, '–');

export function summarizePrintEditorial(items) {
  const dates = new Map();
  for (const item of items) {
    if (typeof item.hebrew !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) continue;
    if (!dates.has(item.date)) dates.set(item.date, { events: [], notes: [] });
    const entry = dates.get(item.date);
    const name = stripVowels(item.hebrew);
    if (item.category === 'dafyomi') entry.study = name;
    if (item.category === 'parashat') entry.parasha = name;
    if (item.category === 'mevarchim') {
      entry.events.push('שבת ' + name);
      if (typeof item.memo === 'string') entry.notes.push(stripVowels(item.memo));
    }
    if (item.category === 'holiday' || item.category === 'roshchodesh') {
      if (/^Chanukah: [1-8] Candles?$/.test(item.title_orig)) entry.notes.push('הערב: ' + name);
      else entry.events.push(name);
      if (item.category === 'roshchodesh' || /^(?:Chanukah|Purim|Shushan Purim)\b/.test(item.title_orig)) entry.noTachanun = true;
    }
    const reading = item.leyning;
    if (typeof reading?.haftarah === 'string' && (!entry.haftarah || item.category === 'parashat')) {
      entry.haftarah = scripture(reading.haftarah);
      entry.haftarahSephardic = typeof reading.haftarah_sephardic === 'string' ? scripture(reading.haftarah_sephardic) : '';
    }
    if (item.category !== 'parashat' && typeof reading?.torah === 'string') entry.torah = scripture(reading.torah);
  }
  return dates;
}

let cached;
export function loadPrintEditorial(start, end, israel, fetcher = fetch) {
  const url = new URL('https://www.hebcal.com/hebcal');
  url.search = new URLSearchParams({
    v: '1', cfg: 'json', lg: 'he', start, end, i: israel ? 'on' : 'off', s: 'on', ss: 'on',
    maj: 'on', min: 'on', nx: 'on', mvch: 'on', mf: 'on', F: 'on',
  });
  if (cached?.key === url.href) return cached.promise;
  const promise = (async () => {
    const response = await fetcher(url, { signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('Print calendar data could not be loaded');
    const { items } = await response.json();
    if (!Array.isArray(items)) throw new Error('Unexpected calendar data');
    return summarizePrintEditorial(items);
  })().catch(error => {
    if (cached?.promise === promise) cached = undefined;
    throw error;
  });
  cached = { key: url.href, promise };
  return promise;
}
