import { solarDay, MINUTE } from './solar.mjs';
import { eliyahuAshdodHorizon } from './eliyahu-ashdod.mjs';
import { eliyahuCityHorizon, eliyahuJerusalem } from './eliyahu-jerusalem.mjs';
import { timeVariants } from './zmanim-variants.mjs';

const kosher = 'https://kosherjava.com/zmanim/docs/api/com/kosherjava/zmanim/ComprehensiveZmanimCalendar.html';
const at = (instant, delta) => Number.isFinite(instant) && Number.isFinite(delta) ? instant + delta : null;
const fixed = (instant, minutes) => at(instant, minutes * MINUTE);
const length = (from, to) => from !== null && to !== null ? to - from : NaN;
const hour = (from, to) => length(from, to) / 12;
const later = (noon, shaah) => at(noon, Math.max(30 * MINUTE, shaah / 2));
const hours = (start, end, count) => at(start, hour(start, end) * count);

function makeDay(sun, day, location, options) {
  const { rise, set, dawn, tallit, night, havdalah, rt, fast, candleBase = set,
    candleMinutes = location.candles, eveningStart = set, morningEnd = set,
    morningStart = rise, afternoonStart = rise, afternoonEnd = set,
    tefila = hours(morningStart, morningEnd, 4),
    plag = hours(afternoonStart, afternoonEnd, 10.75),
    mincha = hours(afternoonStart, afternoonEnd, 6.5),
    minchaSmall = hours(afternoonStart, afternoonEnd, 9.5),
  } = options;
  const candleOffset = location.candleOverride ?? candleMinutes;
  return {
    dawn, dawn90: options.dawn90 ?? sun.am(19.75), tallit, rise, noon: options.noon ?? sun.noon, set, night, rt,
    shema: hours(morningStart, morningEnd, 3), tefila,
    graShema: options.graShema ?? hours(rise, set, 3), graTefila: options.graTefila ?? hours(rise, set, 4),
    mincha, minchaSmall, plag,
    musaf: hours(rise, set, 7),
    midnight: sun.nextNoon !== null && sun.noon !== null ? (sun.noon + sun.nextNoon) / 2 : null,
    candles: day.candles ? fixed(candleBase, -candleOffset) : day.candlesAfterDark ? havdalah ?? null : null,
    havdalah: day.havdalah ? havdalah ?? null : null,
    havdalahRt: day.shabbat && day.havdalah ? rt ?? null : null,
    fastStart: day.kind === 'fast' ? dawn ?? null : null,
    fastEvening: day.fastTomorrow ? eveningStart : day.kippurTomorrow ? fixed(candleBase, -candleOffset) : null,
    fastEnd: day.yomKippur ? havdalah ?? null : ['fast', 'longFast'].includes(day.kind) ? fast ?? null : null,
    chametzEat: day.chametz ? tefila : null,
    chametzBurn: day.chametz ? hours(morningStart, morningEnd, 5) : null,
    rtFixed: fixed(sun.set, 72), rtSeasonal: at(sun.set, length(sun.rise, sun.set) / 10),
    rtDegrees: sun.pm(16.1), stars85: sun.pm(8.5), stars928: sun.pm(9.28),
  };
}

const common = sun => ({
  rise: sun.rise, set: sun.set, dawn: sun.am(16.1), tallit: sun.am(11.5), night: sun.pm(8.5),
  havdalah: sun.pm(8.5), fast: sun.pm(6.45), rt: fixed(sun.set, 72),
});
const sources = {
  kosher: [kosher, 'תיעוד KosherJava'],
  astronomy: ['https://gml.noaa.gov/grad/solcalc/calcdetails.html', 'משוואות השמש וקירוב האופק'],
};
const methods = [];
function method(id, name, subtitle, detail, refs, calculate) {
  methods.push({ id, name, subtitle, detail, refs, calculate });
}

method('gra', 'הגר״א', 'מזריחה עד שקיעה', 'שעות זמניות מהנץ עד השקיעה במישור. זמני הדמדומים הנלווים הם 16.1° לעלות, 11.5° למשיכיר, 8.5° לצאת, 6.45° לסיום צום ו־72 דקות קבועות לר״ת.', [sources.kosher],
  sun => common(sun));

method('mga-angle-local', 'מג״א 19.75° · צאת 6.45°', 'חישוב מקומי במעלות', 'עלות השחר ומג״א ב־19.75° בשני קצות היום. משיכיר 11.5° ברוב הערים ו־10.5° במודיעין עילית ובזכרון יעקב. מנחה גדולה המאוחר מבין חצי שעה קבועה וחצי שעה זמנית אחרי חצות. צאת 6.45°, מוצאי שבת ב־8.5° ור״ת ב־16.1°. הנץ במישור, ושקיעה בתיקון גובה גאומטרי מחוץ לבני ברק.', [sources.kosher, sources.astronomy],
  (sun, day, location) => ({
    ...common(sun), dawn: sun.am(19.75), tallit: sun.am(['modiin-illit', 'zichron'].includes(location.id) ? 10.5 : 11.5),
    morningStart: sun.am(19.75), morningEnd: sun.pm(19.75), mincha: later(sun.noon, hour(sun.rise, sun.set)),
    set: location.id === 'bnei-brak' ? sun.set : sun.setHigh,
    night: sun.pm(6.45), rt: sun.pm(16.1),
  }));

method('mga-fixed-apparent', 'מג״א 72 קבועות · תיקון שבירה', 'זוויות ביחס לאופק מחושב',
  'עלות 72 ו־90 נמדדות ב־15.2193° וב־18.9712° ביחס לאופק המתוקן. מג״א נספר מ־72 דקות קבועות לפני הנץ ועד 72 קבועות אחרי השקיעה. צאת יומיומי ב־3.8217° ור״ת ב־15.2193° ביחס לאותו אופק. רדיוס השמש ושבירה אטמוספירית משמשים לקירוב האופק.', [sources.astronomy, sources.kosher], sun => {
    const rise = sun.apparentAm(0), set = sun.apparentPm(0);
    return {
      ...common(sun), rise, set, dawn: sun.apparentAm(15.2193), dawn90: sun.apparentAm(18.9712),
      morningStart: fixed(rise, -72), morningEnd: fixed(set, 72),
      night: sun.apparentPm(3.8217), rt: sun.apparentPm(15.2193),
    };
  });

method('seasonal-strict', '72 זמניות · מנחה לחומרא', 'לפי אורך היום ומנהג ספרדי', 'עלות ומג״א 72 דקות זמניות, משיכיר 66 זמניות, פלג 75 זמניות לפני צאת של 13.5 זמניות. מנחה גדולה מחצות בתוספת המאוחר מבין 30 דקות קבועות וזמניות. צאת הצום 20 דקות וצאת שבת 30 דקות. נץ ושקיעה מתוקנים לגובה גאומטרי.', [sources.kosher, sources.astronomy],
  sun => {
    const rise = sun.riseHigh, set = sun.setHigh;
    const shaah = hour(rise, set);
    const dawn = at(rise, -1.2 * shaah), rt = at(set, 1.2 * shaah), night = at(set, .225 * shaah);
    return {
      rise, set, dawn, rt, night, tallit: at(rise, -1.1 * shaah), morningStart: dawn, morningEnd: rt,
      mincha: later(sun.noon, shaah), plag: at(night, -1.25 * shaah), fast: fixed(set, 20), havdalah: fixed(set, 30),
    };
  });

export function defaultCandleMinutes(location, methodId) {
  return methodId === 'eliyahu' && location.id !== 'jerusalem' && location.id !== 'custom'
    ? 30 : location.candles;
}

method('eliyahu', 'הרב מרדכי אליהו', 'מעשה ניסים · שחזור', 'עלות השחר בקירוב שמינית היום לפני הנץ, שעות מג״א מעלות השחר עד צאת הכוכבים בחול, וחצות באמצע בין הנץ לשקיעה. מנחה גדולה 30 דקות קבועות אחרי חצות. בירושלים החישוב מכויל ללוח תשפ״ג. בתל אביב–יפו, בחיפה ובטבריה משמשים תיקוני אופק עונתיים, ובאשדוד נץ לפי תוואי השטח ותיקון מקומי לשקיעה. בשאר המקומות הנץ והשקיעה נאמדים לפי האופק הגאומטרי והגובה המקומי. מחוץ לירושלים צאת הכוכבים בחול ובשבת נאמדים לפי זוויות שמש, וברירת המחדל להדלקת נרות ביישובים המובנים היא 30 דקות, לפי zman.info.', [
  ['https://harav.org/luach/', 'לוח הרב אליהו תשפ״ג, עמוד 2'],
  ['https://harav.org/torat-harav/smeared-various-sabbath-72/', 'שיעור הרב על עלות השחר'],
  ['https://harav.org/books/mahamar_mordechay_shabat_1_25/', 'מאמר מרדכי, פרק כ״ה'],
  ['https://harav.org/books/yemot_hachol_25/', 'מאמר מרדכי לימות החול, תפילת מנחה'],
  ['https://harav.org/books/mahamar_mordechay_shabat_41/', 'מאמר מרדכי, צאת השבת'],
  ['https://zman.info/mekorot.php', 'כללי מעשה ניסים, מאת הרב ניסים כצ׳ורי'],
], (sun, day, location) => {
  if (location.id === 'jerusalem') return eliyahuJerusalem(sun, day);
  const horizon = location.id === 'ashdod' ? eliyahuAshdodHorizon(day, location) : eliyahuCityHorizon(day, location);
  const { rise, set } = horizon ?? { rise: sun.riseHigh, set: sun.setHigh };
  const daylight = hour(rise, set);
  const noon = at(rise, 6 * daylight);
  const dawn = at(rise, -1.5 * daylight);
  // Solar depressions checked against published zman.info times for the three cities.
  const night = set === null ? null : sun.pm(6.4);
  const shabbatEnd = set === null ? null : sun.pm(8.5);
  const havdalah = day.yomKippur && location.israel ? fixed(set, 35) : shabbatEnd;
  const seasonalHour = hour(dawn, night);
  return {
    rise, set, noon, dawn, night, havdalah, rt: fixed(set, 72), fast: night,
    candleMinutes: defaultCandleMinutes(location, 'eliyahu'),
    tallit: at(rise, -1.11 * daylight), morningStart: dawn, morningEnd: night,
    mincha: fixed(noon, 30), minchaSmall: at(night, -2.5 * seasonalHour),
    plag: at(night, -1.25 * seasonalHour),
  };
});

method('angular-ashkenaz', 'אשכנזי · דמדומים במעלות', 'עלות 19.75° ונץ ושקיעה במישור', 'עלות ראשונה ומג״א ב־19.75°. משיכיר 11.5°. מנחה גדולה המאוחר מבין 30 דקות קבועות וזמניות. נץ ושקיעה במישור. צאת לערבית ומוצאי שבת ב־8.5°, סיום צום 6.45° ור״ת 72 דקות קבועות.', [sources.kosher],
  sun => ({ ...common(sun), dawn: sun.am(19.75), morningStart: sun.am(19.75), morningEnd: sun.pm(19.75),
    mincha: later(sun.noon, hour(sun.rise, sun.set)) }));

method('seasonal-sepharad', 'ספרדי · דקות זמניות', 'מנחה גדולה בחצי שעה קבועה', '72 זמניות לעלות ולר״ת, משיכיר 66 זמניות, מג״א מעלות עד ר״ת, מנחה גדולה 30 דקות קבועות, פלג 75 זמניות לפני צאת של 13.5 זמניות. צאת שבת 30 דקות וסיום צום 20 דקות. הנץ מחושב לפי גובה גאומטרי.', [sources.kosher, sources.astronomy],
  sun => ({ ...methods.find(item => item.id === 'seasonal-strict').calculate(sun), mincha: fixed(sun.noon, 30) }));

method('tuk', 'הגרי״מ טוקצ׳ינסקי', 'עלות במעלות · שקיעה לפי גובה', 'עלות ומג״א ב־19.75°, מנחה גדולה לחומרא, שקיעה מתוקנת לגובה ומוצאי שבת ב־8.5°. הנץ מחושב במישור. יתר זמני הדמדומים לפי הפרופיל האשכנזי.', [sources.kosher, sources.astronomy],
  sun => ({
    ...common(sun), set: sun.setHigh, dawn: sun.am(19.75), morningStart: sun.am(19.75), morningEnd: sun.pm(19.75),
    mincha: later(sun.noon, hour(sun.rise, sun.setHigh)), rt: fixed(sun.setHigh, 72),
  }));

function extended(sun, dawn, night) {
  return { ...common(sun), dawn, morningStart: dawn, morningEnd: night, afternoonStart: dawn, afternoonEnd: night, rt: night };
}
for (const minutes of [72, 90, 96, 120]) {
  method('mga-' + minutes + 'f', 'מג״א · ' + minutes + ' קבועות', 'יום מורחב בדקות שעון',
    'היום לצורך השעות הזמניות מתחיל ' + minutes + ' דקות לפני הזריחה ומסתיים ' + minutes + ' דקות אחרי השקיעה. זמני הדמדומים וההבדלה הנלווים לפי פרופיל הגר״א.', [sources.kosher],
    sun => extended(sun, fixed(sun.rise, -minutes), fixed(sun.set, minutes)));
  method('mga-' + minutes + 's', 'מג״א · ' + minutes + ' זמניות', 'יום מורחב לפי אורך היום',
    'נוספים ' + minutes + ' דקות זמניות לכל צד של יום הזריחה–שקיעה. זמני הדמדומים וההבדלה הנלווים לפי פרופיל הגר״א.', [sources.kosher],
    sun => {
      const extension = hour(sun.rise, sun.set) * minutes / 60;
      return extended(sun, at(sun.rise, -extension), at(sun.set, extension));
    });
}
for (const degrees of [16.1, 18, 19.8, 26]) {
  method('mga-angle-' + degrees, 'מג״א · ' + degrees + '°', 'יום מורחב לפי זווית שמש',
    'חלוקת היום מעלות השחר עד לצאת המקביל באותה זווית (' + degrees + '° מתחת לאופק). זמני הדמדומים וההבדלה הנלווים לפי פרופיל הגר״א.', [sources.kosher],
    sun => extended(sun, sun.am(degrees), sun.pm(degrees)));
}

method('ateret', 'עטרת תורה', 'הרב יוסף הררי־רפול', 'עלות השחר 72 דקות זמניות לפני הנץ. היום לחישוב השעות הזמניות מסתיים 40 דקות קבועות אחרי השקיעה, כברירת המחדל המתועדת ב־KosherJava.', [sources.kosher],
  sun => {
    const dawn = at(sun.rise, -length(sun.rise, sun.set) / 10), night = fixed(sun.set, 40);
    return { ...extended(sun, dawn, night), havdalah: night, rt: fixed(sun.set, 72) };
  });

method('tanya', 'בעל התניא', 'נץ ושקיעה אמיתיים', 'לפי היישום המתועד ב־KosherJava, נץ ושקיעה אמיתיים ב־1.583°, עלות השחר ב־16.9° וצאת יומיומי ב־6°. משיכיר, נרות וצאת שבת מוצגים לפי ברירות המחדל הכלליות של הלוח.', [
  ['https://kosherjava.com/tag/baal-hatanya/', 'הגדרות בעל התניא ב־KosherJava'], sources.kosher,
], sun => ({
  ...common(sun), rise: sun.am(1.583), set: sun.pm(1.583), candleBase: sun.set, dawn: sun.am(16.9), night: sun.pm(6),
}));

export { methods };
export const methodMap = new Map(methods.map(item => [item.id, item]));

export const times = [
  ['dawn', 'עלות השחר', 'בוקר'], ['dawn90', 'עלות השחר · 90 במעלות', 'בוקר'],
  ['tallit', 'טלית ותפילין', 'בוקר'], ['rise', 'הנץ החמה', 'בוקר'],
  ['shema', 'סוף ק״ש לפי השיטה', 'בוקר'], ['graShema', 'סוף ק״ש מזריחה לשקיעה', 'בוקר'],
  ['tefila', 'סוף תפילה לפי השיטה', 'בוקר'], ['graTefila', 'סוף תפילה מזריחה לשקיעה', 'בוקר'],
  ['noon', 'חצות היום', 'צהריים'], ['mincha', 'מנחה גדולה', 'צהריים'],
  ['musaf', 'סוף שבע שעות · מוסף', 'צהריים'], ['minchaSmall', 'מנחה קטנה', 'צהריים'],
  ['plag', 'פלג המנחה', 'צהריים'], ['set', 'שקיעה', 'ערב'], ['night', 'צאת הכוכבים', 'ערב'],
  ['rt', 'רבנו תם לפי השיטה', 'ערב'], ['midnight', 'חצות הלילה הבא', 'ערב'], ['rtFixed', 'ר״ת · 72 קבועות במישור', 'ערב'],
  ['rtSeasonal', 'ר״ת · 72 זמניות במישור', 'ערב'], ['rtDegrees', 'ר״ת · 16.1°', 'ערב'],
  ['stars85', 'צאת · 8.5°', 'ערב'], ['stars928', 'צאת · 9.28° (חזון איש)', 'ערב'],
  ['candles', 'הדלקת נרות', 'שבת וחג'], ['havdalah', 'צאת שבת וחג', 'שבת וחג'],
  ['havdalahRt', 'מוצאי שבת רבנו תם', 'שבת וחג'],
  ['fastStart', 'תחילת צום בבוקר', 'שבת וחג'], ['fastEvening', 'תחילת צום בערב', 'שבת וחג'],
  ['fastEnd', 'סיום צום', 'שבת וחג'], ['chametzEat', 'סוף אכילת חמץ', 'שבת וחג'],
  ['chametzBurn', 'סוף ביעור חמץ', 'שבת וחג'],
].map(([id, name, group]) => ({ id, name, group })).concat(timeVariants);
export const timeMap = new Map(times.map(item => [item.id, item]));
export const defaultTimes = ['tallit', 'rise', 'shema', 'set', 'night', 'candles', 'havdalah', 'havdalahRt'];
export const disclaimer = 'לוח עצמאי המציג שחזור חישובי של שיטות שפורסמו. אין קשר לעורכי הלוחות, למכונים או לבעלי השיטות. לשימוש מעשי יש לבדוק בלוח המקומי המוסמך.';
export const onlyEvent = new Set(['candles', 'havdalah', 'havdalahRt', 'fastStart', 'fastEvening', 'fastEnd', 'chametzEat', 'chametzBurn']);

export function calculateDay(day, location, selected, timeIds = []) {
  const sun = solarDay(day.iso, location);
  const variants = {};
  for (const id of timeIds) {
    const calculate = timeMap.get(id)?.calculate;
    if (calculate) variants[id] = calculate(sun);
  }
  return Object.fromEntries(selected.map(id =>
    [id, { ...makeDay(sun, day, location, methodMap.get(id).calculate(sun, day, location)), ...variants }]));
}
