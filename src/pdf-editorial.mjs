import { localEvents, localLearning, localReadings, modernName } from './local-calendar.mjs';
const stripVowels = text => text.replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g, '');

export function summarizePrintEditorial(items, includeModern = true) {
  const dates = new Map();
  for (const item of items) {
    if (typeof item.hebrew !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) continue;
    const modern = item.subcat === 'modern';
    if (modern && (!includeModern || !modernName(item.title_orig))) continue;
    if (!dates.has(item.date)) dates.set(item.date, { events: [], notes: [], readings: [] });
    const entry = dates.get(item.date);
    const name = modern ? modernName(item.title_orig) : stripVowels(item.hebrew);
    if (item.category === 'dafyomi') entry.study = name;
    if (item.category === 'parashat') entry.parasha = name;
    if (item.category === 'mevarchim') {
      entry.events.push(name.startsWith('שבת ') ? name : 'שבת ' + name);
    }
    if (item.category === 'molad') entry.notes.push(name);
    if (item.category === 'holiday' || item.category === 'roshchodesh') {
      const candles = /^Chanukah: ([1-8]) Candles?$/.exec(item.title_orig);
      if (candles) entry.notes.push('הערב ' + name);
      else if (!entry.events.includes(name)) entry.events.push(name);
      if (item.category === 'roshchodesh' || (candles && candles[1] !== '1') ||
          /^(?:Chanukah: 8th Day|Purim|Shushan Purim)\b/.test(item.title_orig)) entry.noTachanun = true;
    }
    if (item.leyning) entry.readings.push(...item.leyning.map(({ label, text }) => ({ label, text })));
  }
  return dates;
}

let cached;
export function loadPrintEditorial(start, end, israel, walled = false, includeModern = true) {
  const key = JSON.stringify([start, end, israel, walled, includeModern]);
  if (cached?.key === key) return cached.promise;
  const promise = Promise.resolve().then(() => summarizePrintEditorial([
    ...localEvents(start, end, israel), ...localLearning(start, end, israel, ['dafyomi']),
    ...localReadings(start, end, israel, walled),
  ], includeModern));
  cached = { key, promise };
  return promise;
}
