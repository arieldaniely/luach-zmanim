import { hebrewNumber } from './calendar.mjs?v=8';
import { localEvents, localLearning, localReadings } from './local-calendar.mjs';

const books = {
  Genesis: 'בראשית', Exodus: 'שמות', Leviticus: 'ויקרא', Numbers: 'במדבר', Deuteronomy: 'דברים',
  Joshua: 'יהושע', Judges: 'שופטים', 'I Samuel': 'שמואל א׳', 'II Samuel': 'שמואל ב׳',
  'I Kings': 'מלכים א׳', 'II Kings': 'מלכים ב׳', Isaiah: 'ישעיהו', Jeremiah: 'ירמיהו', Ezekiel: 'יחזקאל',
  Hosea: 'הושע', Joel: 'יואל', Amos: 'עמוס', Obadiah: 'עובדיה', Jonah: 'יונה', Micah: 'מיכה',
  Nahum: 'נחום', Habakkuk: 'חבקוק', Zephaniah: 'צפניה', Haggai: 'חגי', Zechariah: 'זכריה', Malachi: 'מלאכי',
  'Song of Songs': 'שיר השירים', Ruth: 'רות', Lamentations: 'איכה', Ecclesiastes: 'קהלת', Esther: 'אסתר',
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
      entry.events.push(name.startsWith('שבת ') ? name : 'שבת ' + name);
    }
    if (item.category === 'molad') entry.notes.push(name);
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
export function loadPrintEditorial(start, end, israel) {
  const key = JSON.stringify([start, end, israel]);
  if (cached?.key === key) return cached.promise;
  const promise = Promise.resolve().then(() => summarizePrintEditorial([
    ...localEvents(start, end, israel), ...localLearning(start, end, israel, ['dafyomi']),
    ...localReadings(start, end, israel),
  ]));
  cached = { key, promise };
  return promise;
}
