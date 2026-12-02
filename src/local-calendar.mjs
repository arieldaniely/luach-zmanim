import { HebrewCalendar, HDate, DailyLearning, getLeyningOnDate } from './hebcal-local.mjs';

const dayMs = 86400000;
const asDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const isoFromHDate = hd => { const d = hd.greg(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
const plain = text => text.replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g, '');
const localize = text => plain(text).replace('Dirshu Amud HaYomi:', 'עמוד יומי דרשו:')
  .replace('Kitzur Shulchan Arukh', 'קיצור שולחן ערוך').replace('Book I,', 'ספר א׳,')
  .replace('Book II,', 'ספר ב׳,').replace(/Day (\d+): Positive Commandment (\d+)/, 'יום $1: מצוות עשה $2')
  .replace(/Day (\d+): Negative Commandment (\d+)/, 'יום $1: מצוות לא תעשה $2');
export const learningNames = {
  dafyomi: 'dafYomi', yerushalmi: 'yerushalmi-vilna', mishnayomi: 'mishnaYomi',
  dailyRambam1: 'rambam1', dailyRambam3: 'rambam3', dailyPsalms: 'psalms',
  nachYomi: 'nachYomi', pirkeiAvot: 'pirkeiAvotSummer', amudYomi: 'dirshuAmudYomi',
  dafWeekly: 'dafWeekly', perekYomi: 'perekYomi', yerushalmiSchottenstein: 'yerushalmi-schottenstein',
  tanakhYomi: 'tanakhYomi', seferMitzvot: 'seferHaMitzvot',
  arukhHashulchan: 'arukhHaShulchanYomi', kitzur: 'kitzurShulchanAruch',
  dafHalacha: 'dirshuDafHalacha', chofetzChaim: 'chofetzChaim',
  shemiratHalashon: 'shemiratHaLashon', tanya: 'tanyaYomi',
};

export function localEvents(start, end, israel) {
  return HebrewCalendar.calendar({ start: asDate(start), end: asDate(end), il: israel,
    sedrot: true, shabbatMevarchim: true, molad: true }).map(event => {
    const cats = event.getCategories();
    return { date: isoFromHDate(event.getDate()), category: cats[0],
      subcat: cats.includes('modern') ? 'modern' : cats.includes('shabbat') ? 'shabbat' : '',
      title_orig: event.getDesc(), hebrew: plain(event.render('he')), memo: event.memo };
  });
}

export function localLearning(start, end, israel, ids) {
  const result = [];
  for (let n = Date.parse(start + 'T00:00:00Z'); n <= Date.parse(end + 'T00:00:00Z'); n += dayMs) {
    const date = new Date(n).toISOString().slice(0, 10);
    const hd = new HDate(asDate(date));
    for (const id of ids) {
      if (!learningNames[id]) continue;
      try {
        const event = DailyLearning.lookup(learningNames[id], hd, israel);
        if (event) result.push({ date, category: id, hebrew: localize(event.render('he')) });
      } catch { /* Some cycles have a limited published date range. */ }
    }
  }
  return result;
}

export function localReadings(start, end, israel) {
  const result = [];
  for (let n = Date.parse(start + 'T00:00:00Z'); n <= Date.parse(end + 'T00:00:00Z'); n += dayMs) {
    const date = new Date(n).toISOString().slice(0, 10);
    const reading = getLeyningOnDate(new HDate(asDate(date)), israel);
    if (reading && (reading.haftara || reading.type === 'holiday')) result.push({
      date, category: reading.type === 'parsha' ? 'parashat' : 'reading', hebrew: '',
      leyning: { torah: reading.type === 'holiday' ? reading.summary : undefined,
        haftarah: reading.haftara, haftarah_sephardic: reading.sephardic },
    });
  }
  return result;
}
