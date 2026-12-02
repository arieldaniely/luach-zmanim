import { formatTime, solarDay, MINUTE } from './solar.mjs';
import { at, candleRule, hour, profileFields, profileTimes, validRule } from './profile-rules.mjs';
import { timeVariants } from './zmanim-variants.mjs';

const sources = {
  kosher: ['https://kosherjava.com/zmanim/docs/api/com/kosherjava/zmanim/ComprehensiveZmanimCalendar.html', 'נוסחאות KosherJava'],
  astronomy: ['https://gml.noaa.gov/grad/solcalc/calcdetails.html', 'NOAA · חישוב השמש והאופק'],
  gra: ['https://he.wikisource.org/wiki/שולחן_ערוך_אורח_חיים_רלג_א#ביאור_הגר"א', 'ביאור הגר״א, או״ח רל״ג'],
  mga: ['https://www.sefaria.org/Magen_Avraham.58.1', 'מגן אברהם, או״ח נ״ח ס״ק א׳'],
  mincha: ['https://www.sefaria.org/Mishnah_Berurah.233.14', 'משנה ברורה, או״ח רל״ג ס״ק י״ד'],
  pesachim: ['https://www.sefaria.org/Pesachim.94a', 'פסחים צ״ד ע״א · שיעורי מיל'],
  itim: ['https://itimlabina.co.il/developers/lists', 'עתים לבינה · הגדרות הזמנים'],
  itimJerusalem: ['https://itimlabina.co.il/calendar/daily', 'עתים לבינה · לוח ירושלים'],
  itimBetShemesh: ['https://itimlabina.co.il/pdfs/זמן%20ציצית%20בבית%20שמש.pdf#page=3', 'עתים לבינה · הסבר הלוח לבית שמש, תשפ״ה'],
  itimRounding: ['https://itimlabina.co.il/articles/אפשרויות_העיגול_באתר', 'עתים לבינה · כללי העיגול'],
  tanya: ['https://www.chabad.org/library/article_cdo/aid/3209349/jewish/About-Our-Zmanim-Calculations.htm', 'חב״ד · הגדרות זמני היום'],
  tanyaCode: ['https://kosherjava.com/tag/baal-hatanya/', 'KosherJava · נוסחאות ופירושים בחב״ד'],
  tuk: ['https://www.nli.org.il/he/books/NNL_ALEPH990011987790205171/NLI', 'הגרי״מ טוקצ׳ינסקי · בין השמשות'],
};
const defaults = {
  rise: 'flat', set: 'flat', noon: 'transit', midnight: 'transits-mid',
  daylightRise: 'displayed-horizon', daylightSet: 'displayed-horizon', rounding: 'half-minute-marks',
  dawn: 'angle:16.1', dawn90: 'angle:19.75', tallit: 'angle:11.5', night: 'angle:8.5', rt: 'fixed-horizon:72',
  morningStart: 'horizon', morningEnd: 'horizon', afternoonStart: 'horizon', afternoonEnd: 'horizon',
  shema: 'morning-range', tefila: 'morning-range', mincha: 'afternoon-range', musaf: 'daylight-range',
  minchaSmall: 'afternoon-range', plag: 'afternoon-range',
  candles: 'local-candles', havdalah: 'angle:8.5', 'festival-end': 'havdalah', 'festival-lighting': 'sacred-end',
  fastStart: 'dawn', fastEvening: 'horizon', fast: 'angle:6.45', longFast: 'fast', kippurStart: 'candles', kippur: 'havdalah',
  chametzEat: 'morning-range', chametzBurn: 'morning-range',
  ...Object.fromEntries(profileFields.filter(field => field.dependsOn).map(field => [field.key, 'horizon'])),
};
const groups = {
  documented: 'בסיסי חישוב מתועדים',
  mga: 'חלופות מגן אברהם',
  local: 'שילובים מקומיים ומודלים אסטרונומיים',
};
export const methods = [];
function method(id, name, category, subtitle, detail, refs, settings = {}) {
  methods.push({ id, name, group: groups[category], subtitle, detail, refs, settings: Object.freeze({ ...defaults, ...settings }) });
}

method('gra', 'הגר״א · יום מנץ לשקיעה', 'documented', 'יום מישורי ושעות זמניות',
  'המחלוקת על י״ב שעות היום עוסקת בגבולות היום. בפרופיל זה הן נמדדות מנץ לשקיעה. שימוש באופק מישורי, ערכי הדמדומים ומנהגי שבת וצום הם הגדרות לוח שניתן לשנות.', [sources.gra, sources.mincha, sources.itim]);

method('tanya', 'בעל התניא · לפי לוח חב״ד', 'documented', 'הנץ והשקיעה האמיתיים כבסיס לשעות הזמניות',
  'הנץ והשקיעה המוצגים הם במישור, כפי שמפרסם חב״ד. השעות הזמניות וחצות מחושבים לפי נץ ושקיעה אמיתיים ב־1.583°. עלות 16.9°, ובאין חצייה משתמשים בחצות הלילה כשאפשר לחשב אותו. משיכיר 10.2°, צאת חול וסיום צומות 6°, וצאת שבת, חג ויום כיפור 8.5°. רבנו תם ועלות נוספת הם זמני השוואה של אופק.',
  [sources.tanya, sources.tanyaCode], {
    dawn: 'chabad-dawn:16.9', tallit: 'angle:10.2', night: 'angle:6', fast: 'night',
    morningStart: 'angle:1.583', morningEnd: 'angle:1.583',
    afternoonStart: 'angle:1.583', afternoonEnd: 'angle:1.583', musaf: 'morning-range',
    noon: 'morning-mid', midnight: 'angle-night-mid:1.583', candles: 'local-candles-flat',
  });

method('ateret', 'עטרת תורה · 25 בארץ / 40 בחו״ל', 'documented', 'יום מורחב שאינו סימטרי',
  'לפי התיעוד של חכם יוסף הררי־רפול, היום לצורך שמע, תפילה ומנחה מתחיל 72 דקות זמניות לפני הנץ ומסתיים 25 דקות קבועות אחרי השקיעה בארץ ישראל ו־40 בחו״ל. קצה היום משמש בסיס לחישוב. צאת חול ושבת, חצות, משיכיר, מוסף, צומות, נרות ורבנו תם הם הגדרות משלימות של אופק.',
  [sources.kosher], {
    dawn: 'seasonal-horizon:72', morningStart: 'dawn', morningEnd: 'ateret-end',
    afternoonStart: 'dawn', afternoonEnd: 'ateret-end', minchaSmall: 'afternoon-until-set', plag: 'afternoon-until-set',
  });

method('eliyahu', 'הרב מרדכי אליהו · מעשה ניסים', 'documented', 'שחזור לוח תשפ״ג בירושלים וקירובים מקומיים',
  'יום שמע, תפילה ומנחה נמדד מעלות השחר עד צאת שלושה כוכבים בינוניים. חצות הוא אמצע נץ–שקיעה ומנחה גדולה 30 דקות אחריו. בירושלים האופק וערכים עונתיים כוילו ללוח תשפ״ג וכוללים תיקוני עיגול. בכמה ערים נוספו תיקוני אופק מקומיים. מחוץ לירושלים, 6.4° לצאת חול ו־8.5° לצאת שבת הם קירובים של אופק. רבנו תם ב־72 דקות קבועות משחזר את תצוגת הלוח שנבדק.',
  [
    ['https://harav.org/luach/', 'לוח הרב אליהו תשפ״ג'],
    ['https://zman.info/mekorot.php', 'כללי מעשה ניסים · הרב ניסים כצ׳ורי'],
    ['https://harav.org/books/yemot_hachol_25/', 'מאמר מרדכי לימות החול · תפילת מנחה'],
    ['https://harav.org/books/mahamar_mordechay_shabat_41/', 'מאמר מרדכי · צאת השבת'],
  ], {
    rise: 'eliyahu-horizon', set: 'eliyahu-horizon', noon: 'daylight-mid',
    dawn: 'eliyahu-dawn', tallit: 'eliyahu-tallit', night: 'eliyahu-night',
    morningStart: 'dawn', morningEnd: 'night', afternoonStart: 'dawn', afternoonEnd: 'night',
    mincha: 'fixed-noon:30', minchaSmall: 'eliyahu-afternoon', plag: 'eliyahu-afternoon',
    candles: 'eliyahu-candles', havdalah: 'eliyahu-havdalah', fast: 'night', kippur: 'eliyahu-kippur',
  });

const itimBasis = {
  daylightRise: 'flat', daylightSet: 'flat', noon: 'flat-mid', midnight: 'flat-mid-plus-12',
  rounding: 'itim-rounding', dawn: 'angle:19.75', tallit: 'angle:11.5', night: 'angle:6.45', rt: 'angle:16',
  morningStart: 'dawn', morningEnd: 'angle:19.75', mincha: 'later-flat:30',
  minchaSmall: 'daylight-range', plag: 'daylight-range',
};
method('itim-jerusalem', 'עתים לבינה · כללי אופק ירושלים', 'documented', 'נץ בניכוי 25 ק״מ, שעות לפי המישור',
  'תצורת ההשוואה לירושלים מבוססת על עמודות עתים לבינה. לנץ המוצג משמש אומדן תוואי שטח בניכוי 25 ק״מ. בסיס הגר״א וחצות מחושבים במישור. ק״ש ותפילה בפרופיל הן העמודות הסימטריות של 90 במעלות. צאת חול בפרופיל הוא עמודת 6.45°, ורבנו תם במעלות הוא 16°. כללי העיגול מוצגים בנפרד. נקודת התצפית ונתוני הגובה באופק עשויים להיות שונים מאלה ששימשו את הלוח.',
  [sources.itimJerusalem, sources.itim, sources.itimRounding],
  { ...itimBasis, rise: 'terrain:25', set: 'elevated', dawn90: 'angle:16' });

method('itim-bet-shemesh-5785', 'עתים לבינה · בית שמש תשפ״ה', 'documented', 'נץ נראה ושקיעה כאילו בעיר מישורית',
  'מבוסס על דוגמת בית שמש תשפ״ה. עלות א׳ 19.75°, עלות ב׳ 16.02°, משיכיר 11.5°, וצאת חול 3.65°. שמע לחומרא מחושב מעלות א׳ עד צאת 6.45°, ותפילה לפי גבולות 19.75°. בבחירת בית שמש, לנץ משמש אומדן אופק מנקודה בחזון עובדיה ברמה ג׳, בגובה 410 מטר ובניכוי 2 ק״מ. נקודת התצפית המדויקת של הלוח המודפס לא פורסמה בביאור. בבחירת מיקום אחר, הנץ מחושב בניכוי 2 ק״מ באותו מיקום. השקיעה כוללת תיקון של 20 שניות לפי שבוע הדוגמה.',
  [sources.itimBetShemesh, sources.itimRounding, ['https://www.openstreetmap.org/node/10908652555', 'נקודת הייחוס הנבחרת בחזון עובדיה']], {
    ...itimBasis, rise: 'itim-rbs-g', set: 'itim-rbs-g-set', daylightSet: 'displayed-horizon',
    dawn90: 'angle:16.02', night: 'angle:3.65', candles: 'local-candles-elevated',
    shema: 'custom-range', shemaStart: 'dawn', shemaEnd: 'angle:6.45',
    havdalah: 'angle:8.5',
  });

const angular = {
  dawn: 'angle:19.75', morningStart: 'dawn', morningEnd: 'angle:19.75', mincha: 'later-flat:30',
};
method('mga-angle-local', 'מג״א 19.75° · צאת חול 6.45°', 'local', 'נץ במישור ושקיעה עם חריג מקומי',
  'שילוב של אופק עם גבולות סימטריים לשמע ותפילה, צאת חול נפרד ושקיעה לפי גובה למעט בני ברק. גם כאשר צאת חול הוא 6.45°, סוף יום מג״א בפרופיל נשאר 19.75°.',
  [sources.itim, sources.astronomy], { ...angular, set: 'local-set', tallit: 'local-tallit', night: 'angle:6.45', rt: 'angle:16.1' });

method('mga-fixed-apparent', 'מג״א 72 קבועות · אופק עם שבירה', 'local', 'יום מג״א בדקות, דמדומים ביחס לאופק מחושב',
  'היסטים של 72 דקות קבועות קובעים את גבולות מג״א. הזוויות 15.2193°, 18.9712° ו־3.8217° נמדדות מתחת לאופק המחושב עם שבירה ורדיוס שמש. זו הגדרה אסטרונומית של אופק.',
  [sources.astronomy, sources.kosher], {
    rise: 'apparent', set: 'apparent', dawn: 'from-apparent:15.2193', dawn90: 'from-apparent:18.9712',
    morningStart: 'fixed-horizon:72', morningEnd: 'fixed-horizon:72', night: 'from-apparent:3.8217', rt: 'from-apparent:15.2193',
  });

const seasonal = {
  rise: 'elevated', set: 'elevated', dawn: 'seasonal-horizon:72', tallit: 'seasonal-horizon:66',
  morningStart: 'dawn', morningEnd: 'rt', night: 'seasonal-horizon:13.5', rt: 'seasonal-horizon:72',
  plag: 'plag-night:75', fast: 'fixed-horizon:20', havdalah: 'fixed-horizon:30',
};
const seasonalDetail = 'כללי דקות זמניות, זמני מנחה ומנהגי ערב בשילוב של אופק. בסיס הדקות הזמניות הוא יום הנץ–שקיעה בפרופיל, הכולל תיקון גובה.';
method('seasonal-strict', '72 זמניות · מנחה לפי המאוחר', 'local', 'חצי שעה זמנית עם מינימום 30 דקות',
  seasonalDetail, [sources.itim, sources.astronomy], { ...seasonal, mincha: 'later-daylight:30' });
method('seasonal-sepharad', '72 זמניות · מנחה ב־30 קבועות', 'local', 'פלג לפי צאת של 13.5 דקות זמניות',
  seasonalDetail, [sources.itim, sources.astronomy], { ...seasonal, mincha: 'fixed-noon:30' });
method('angular-ashkenaz', '19.75° · נץ ושקיעה במישור', 'local', 'גבולות סימטריים לשמע ותפילה',
  'שילוב של אופק. עלות וסוף היום לשמע ותפילה הם ב־19.75°, ושעות מנחה קטנה ופלג מבוססות על נץ–שקיעה.', [sources.itim], angular);
method('tuk', '19.75° · שקיעה עם תיקון גובה', 'local', 'גרסה קודמת שהוצגה על שם הגרי״מ טוקצ׳ינסקי',
  'הפרופיל משמר את החישוב הקודם של אופק. לוח הגרי״מ טוקצ׳ינסקי נבנה לאופק ירושלים. נץ מישורי ותיקון גובה גאומטרי לבדם אינם משחזרים את טבלאותיו.', [sources.tuk, sources.astronomy],
  { ...angular, set: 'elevated', mincha: 'later-daylight:30' });

const extended = rule => ({
  dawn: rule, rt: rule, morningStart: 'dawn', morningEnd: 'rt', afternoonStart: 'dawn', afternoonEnd: 'rt',
});
const extendedDetail = 'חלוקה ל־12 חלקים של יום המורחב בשני קצותיו. צאת חול, צאת שבת, משיכיר, נרות ומנהגי צום הם הגדרות משלימות של אופק.';
for (const minutes of [72, 90, 96, 120]) {
  method('mga-' + minutes + 'f', 'מג״א · ' + minutes + ' קבועות', 'mga', 'הרחבת יום לפי דקות שעון',
    extendedDetail, [sources.mga, sources.pesachim, sources.kosher], extended('fixed-horizon:' + minutes));
  method('mga-' + minutes + 's', 'מג״א · ' + minutes + ' זמניות', 'mga', 'הרחבת יום לפי אורך נץ–שקיעה',
    extendedDetail, [sources.mga, sources.pesachim, sources.kosher], extended('seasonal-horizon:' + minutes));
}
for (const degrees of [16.1, 18, 19.8, 26]) {
  method('mga-angle-' + degrees, 'מג״א · ' + degrees + '°', 'mga', 'הרחבת יום סימטרית לפי זווית השמש',
    extendedDetail, [sources.mga, sources.kosher], extended('angle:' + degrees));
}

const builtins = new Map(methods.map(item => [item.id, item]));
export const methodMap = new Map(builtins);

export function saveCustomMethod(input) {
  if (!input || typeof input.id !== 'string' || !/^custom-[a-z0-9-]{1,60}$/.test(input.id)) return null;
  const base = builtins.get(input.base);
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 70) : '';
  if (!base || !name || !input.rules || typeof input.rules !== 'object' || Array.isArray(input.rules)) return null;
  const rules = Object.fromEntries(Object.entries(input.rules).filter(([key, rule]) =>
    validRule(key, rule) && base.settings[key] !== rule));
  const record = { id: input.id, base: base.id, name, rules };
  methodMap.set(record.id, {
    id: record.id, name: name + ' · מותאם', group: 'פרופילים שלי', subtitle: 'בסיס · ' + base.name,
    detail: 'שילוב אישי. מקור פרופיל הבסיס חל על ההגדרות שנלקחו ממנו.',
    refs: base.refs, settings: Object.freeze({ ...base.settings, ...rules }), custom: record,
  });
  return record;
}

export function defaultCandleMinutes(location, methodId) {
  return candleRule(methodMap.get(methodId).settings.candles, location).minutes;
}

export const times = [
  ['dawn', 'עלות השחר', 'בוקר'], ['dawn90', 'עלות נוספת לפי הפרופיל', 'בוקר'],
  ['tallit', 'טלית ותפילין', 'בוקר'], ['rise', 'הנץ החמה', 'בוקר'],
  ['shema', 'סוף ק״ש לפי השיטה', 'בוקר'], ['graShema', 'סוף ק״ש מזריחה לשקיעה', 'בוקר'],
  ['tefila', 'סוף תפילה לפי השיטה', 'בוקר'], ['graTefila', 'סוף תפילה מזריחה לשקיעה', 'בוקר'],
  ['noon', 'חצות היום', 'צהריים'], ['mincha', 'מנחה גדולה', 'צהריים'],
  ['musaf', 'סוף שבע שעות · מוסף', 'צהריים'], ['minchaSmall', 'מנחה קטנה', 'צהריים'],
  ['plag', 'פלג המנחה', 'צהריים'], ['set', 'שקיעה', 'ערב'], ['night', 'צאת הכוכבים', 'ערב'],
  ['rt', 'רבנו תם לפי השיטה', 'ערב'], ['midnight', 'חצות הלילה הבא', 'ערב'], ['rtFixed', 'ר״ת · 72 קבועות במישור', 'ערב'],
  ['rtSeasonal', 'ר״ת · 72 זמניות במישור', 'ערב'], ['rtDegrees', 'ר״ת · 16.1°', 'ערב'],
  ['stars85', 'צאת · 8.5°', 'ערב'], ['stars928', 'צאת · 9.28° (קירוב בלוח עתים לבינה)', 'ערב'],
  ['candles', 'הדלקת נרות', 'שבת וחג'], ['havdalah', 'צאת שבת וחג', 'שבת וחג'],
  ['havdalahRt', 'מוצאי שבת רבנו תם', 'שבת וחג'],
  ['fastStart', 'תחילת צום בבוקר', 'שבת וחג'], ['fastEvening', 'תחילת צום בערב', 'שבת וחג'],
  ['fastEnd', 'סיום צום', 'שבת וחג'], ['chametzEat', 'סוף אכילת חמץ', 'שבת וחג'],
  ['chametzBurn', 'סוף ביעור חמץ', 'שבת וחג'],
].map(([id, name, group]) => ({ id, name, group })).concat(timeVariants);
export const timeMap = new Map(times.map(item => [item.id, item]));
export const defaultTimes = ['tallit', 'rise', 'shema', 'set', 'night', 'candles', 'havdalah', 'havdalahRt'];
export const disclaimer = 'לוח עצמאי להשוואת זמני היום. פרופילים כוללים כללים מתועדים, קירובים ושילובים אישיים. לשימוש מעשי יש לבדוק בלוח המקומי המוסמך.';
export const onlyEvent = new Set(['candles', 'havdalah', 'havdalahRt', 'fastStart', 'fastEvening', 'fastEnd', 'chametzEat', 'chametzBurn']);

export function formatProfileTime(value, zone, seconds, timeId, methodId, afterDark = false) {
  const settings = methodMap.get(methodId)?.settings;
  if (!Number.isFinite(value) || seconds || settings?.rounding === 'nearest-minute') {
    return formatTime(value, zone, seconds);
  }
  if (settings?.rounding === 'itim-rounding') {
    const horizon = ['rise', 'set'].includes(timeId) || /^(?:rise|set)-(?:flat|elevated|visible-\d+)$/.test(timeId);
    const quarterMinute = 15_000;
    if (horizon) return formatTime(Math.round(value / quarterMinute) * quarterMinute, zone, true);
    const fixedAfterSunset = ['rt', 'havdalahRt'].includes(timeId) && settings.rt.startsWith('fixed-');
    if ((timeId === 'candles' && !afterDark) || ['rtFixed', 'rt-elevated-72'].includes(timeId) || fixedAfterSunset) {
      return formatTime(Math.floor(Math.round(value / quarterMinute) * quarterMinute / MINUTE) * MINUTE, zone);
    }
  }
  const minute = Math.floor(value / MINUTE) * MINUTE;
  // The calendar shows one mark in the first half of a minute and two in the second.
  const suffix = value - minute < MINUTE / 2 ? '.' : ':';
  return formatTime(minute, zone) + suffix;
}

export function calculateDay(day, location, selected, timeIds = []) {
  const sun = solarDay(day.iso, location);
  const variants = {};
  for (const id of timeIds) {
    const calculate = timeMap.get(id)?.calculate;
    if (calculate) variants[id] = calculate(sun);
  }
  return Object.fromEntries(selected.map(id => {
    const {
      candleLighting, afterDarkLighting, fast, longFast, fastStart, fastEvening, havdalah,
      chametzEat, chametzBurn, ...values
    } = profileTimes(methodMap.get(id).settings, sun, day, location);
    return [id, {
      ...values,
      candles: day.candles ? candleLighting : day.candlesAfterDark ? afterDarkLighting : null,
      havdalah: day.havdalah ? havdalah : null,
      havdalahRt: day.shabbat && day.havdalah ? values.rt : null,
      fastStart: day.kind === 'fast' ? fastStart : null,
      fastEvening: day.fastTomorrow || day.kippurTomorrow ? fastEvening : null,
      fastEnd: day.yomKippur ? havdalah : day.kind === 'longFast' ? longFast : day.kind === 'fast' ? fast : null,
      chametzEat: chametzEat ?? null, chametzBurn: chametzBurn ?? null,
      rtFixed: at(sun.set, 72 * MINUTE), rtSeasonal: at(sun.set, 1.2 * hour(sun.rise, sun.set)),
      rtDegrees: sun.pm(16.1), stars85: sun.pm(8.5), stars928: sun.pm(9.28), ...variants,
    }];
  }));
}
