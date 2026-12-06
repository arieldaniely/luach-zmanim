import { HebrewCalendar, HDate, DailyLearning, getLeyningOnDate } from './hebcal-local.mjs';
import { hebrewNumber } from './calendar.mjs';
import { describeReading } from './reading-names.mjs';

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

const modernNames = new Map([
  ["Yom HaAtzma'ut", 'יום העצמאות'], ['Yom HaZikaron', 'יום הזיכרון'],
  ['Yom HaShoah', 'יום הזיכרון לשואה ולגבורה'], ['Yom Yerushalayim', 'יום ירושלים'],
  ['General Kaddish Day', 'יום הקדיש הכללי'],
]);
export const modernName = title => modernNames.get(title);

// Hebcal's minor category also includes community observances and calendrical markers.
const minorObservances = new Set([
  'Birkat Hachamah',
  'Erev Purim', 'Lag BaOmer', 'Leil Selichot', 'Pesach Sheni', 'Purim', 'Purim Katan',
  'Purim Meshulash', 'Shushan Purim', 'Shushan Purim Katan', "Tu B'Av", 'Tu BiShvat',
  'Chanukah: 8th Day',
]);
const chanukahCandles = /^Chanukah: ([1-8]) Candles?$/;

const calendarNames = new Map([
  ['Rosh Hashana II', 'ב׳ של ראש השנה'], ['Yom Kippur', 'יום הכיפורים'],
  ['Erev Yom Kippur', 'ערב יום הכיפורים'], ['Erev Sukkot', 'ערב סוכות'],
  ['Sukkot I', 'חג הסוכות'], ['Sukkot II', 'יום טוב שני של סוכות'],
  ['Sukkot VII (Hoshana Raba)', 'הושענא רבה'], ['Pesach I', 'חג הפסח'],
  ['Pesach II', 'יום טוב שני של פסח'], ['Pesach VII', 'שביעי של פסח'],
  ['Pesach VIII', 'אחרון של פסח'], ['Shavuot I', 'חג השבועות'], ['Shavuot', 'חג השבועות'],
  ['Shavuot II', 'יום טוב שני של שבועות'], ["Asara B'Tevet", 'צום עשרה בטבת'],
  ['Tzom Tammuz', 'צום י״ז בתמוז'], ['Shabbat HaChodesh', 'שבת החודש'],
  ['Leil Selichot', 'תחילת סליחות לאשכנזים'], ['Chanukah: 8th Day', 'זאת חנוכה'],
]);
const festivalDays = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳'];

function eventName(title, fallback, hdate, israel) {
  if (/^Rosh Hashana \d+$/.test(title)) return 'א׳ של ראש השנה';
  if (israel && title === 'Shmini Atzeret') return 'שמיני עצרת ושמחת תורה';
  if (israel && title === 'Simchat Torah') return 'שמיני עצרת ושמחת תורה';
  if (/^(Sukkot|Pesach) .*\(CH''M\)$/.test(title)) {
    const prefix = hdate.getDay() === 6 ? 'שבת' : festivalDays[hdate.getDate() - (israel ? 16 : 17)] + ' של';
    return prefix + ' חול המועד ' +
      (title.startsWith('Sukkot') ? 'סוכות' : 'פסח');
  }
  const candle = chanukahCandles.exec(title);
  if (candle) return 'הדלקת נר ' + hebrewNumber(Number(candle[1])) + ' של חנוכה';
  return (calendarNames.get(title) ?? fallback)
    .replace(/^ראש חדש /, 'ראש חודש ').replace(/ חשון(?=$| )/g, ' חשוון')
    .replace(/^\((.*) \((נדחה|מוקדם)$/, '$1 ($2)');
}

export function localEvents(start, end, israel) {
  return HebrewCalendar.calendar({ start: asDate(start), end: asDate(end), il: israel,
    sedrot: true, shabbatMevarchim: true, molad: true }).flatMap(event => {
    const cats = event.getCategories();
    const subcat = cats.includes('modern') ? 'modern' : cats.includes('shabbat') ? 'shabbat' : '';
    const hdate = event.getDate();
    const title = event.getDesc();
    if (cats.includes('minor') && !minorObservances.has(title) && !chanukahCandles.test(title)) return [];
    const hebrew = subcat === 'modern' ? modernName(title) : eventName(title, plain(event.render('he')), hdate, israel);
    if (!hebrew) return [];
    const item = { date: isoFromHDate(hdate), category: cats[0], subcat,
      title_orig: title, hebrew, memo: event.memo };
    if (title === "Asara B'Tevet" && hdate.getFullYear() >= 5709) {
      return [item, { ...item, title_orig: 'General Kaddish Day',
        subcat: 'modern', hebrew: modernName('General Kaddish Day') }];
    }
    return [item];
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

export function localReadings(start, end, israel, walled = false) {
  const result = [];
  for (let n = Date.parse(start + 'T00:00:00Z'); n <= Date.parse(end + 'T00:00:00Z'); n += dayMs) {
    const date = new Date(n).toISOString().slice(0, 10);
    const hd = new HDate(asDate(date));
    const leyning = getLeyningOnDate(hd, israel, true)
      .flatMap(reading => describeReading(reading, hd, walled, plain));
    if (leyning.length) result.push({ date, category: 'reading', hebrew: '', leyning });
  }
  return result;
}
