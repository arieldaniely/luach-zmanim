import { formatTime, formatter, localSecondOfMinute, solarDay, MINUTE } from './solar.mjs';
import { at, candleRule, hour, profileFields, profileTimes, tanyaTrueHorizon, validRule } from './profile-rules.mjs';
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
  itimTelAviv: ['https://itimlabina.co.il/calendar/weekly?city=תל-אביב', 'עתים לבינה · לוח תל אביב'],
  itimBetShemesh: ['https://itimlabina.co.il/pdfs/זמן%20ציצית%20בבית%20שמש.pdf#page=3', 'עתים לבינה · הסבר הלוח לבית שמש, תשפ״ה'],
  itimRounding: ['https://itimlabina.co.il/articles/אפשרויות_העיגול_באתר', 'עתים לבינה · כללי העיגול'],
  tanya: ['https://www.chabad.org/library/article_cdo/aid/3209349/jewish/About-Our-Zmanim-Calculations.htm', 'חב״ד · הגדרות זמני היום'],
  tanyaCode: ['https://kosherjava.com/tag/baal-hatanya/', 'KosherJava · נוסחאות ופירושים בחב״ד'],
  tuk: ['https://www.nli.org.il/he/books/NNL_ALEPH990011987790205171/NLI', 'הגרי״מ טוקצ׳ינסקי · בין השמשות'],
  skyview: ['https://skyview2020.co.il/פירוט-שיטות-זמנים/', 'חזון שמים · פירוט שיטות הזמנים'],
  skyviewDefault: ['https://skyview2020.co.il/זמני-היום-בהלכה/', 'חזון שמים · שיטת ברירת המחדל'],
  twoNetRules: ['https://calendar.2net.co.il/About.aspx', '2net · הגדרות הזמנים בחזון שמים'],
  karvenu: ['https://karvenu.co.il/zmanim/jerusalem/', 'קרבנו לעבודתך · לוח ירושלים וכללי החישוב'],
};
const defaults = {
  rise: 'flat', set: 'flat', noon: 'transit', midnight: 'transits-mid',
  daylightRise: 'displayed-horizon', daylightSet: 'displayed-horizon', rounding: 'half-minute-marks',
  dawn: 'angle:16.1', dawn90: 'angle:19.75', tallit: 'angle:11.5', night: 'angle:8.5', rt: 'fixed-horizon:72',
  morningStart: 'horizon', morningEnd: 'horizon', afternoonStart: 'horizon', afternoonEnd: 'horizon',
  shema: 'morning-range', tefila: 'morning-range', mincha: 'afternoon-range', musaf: 'daylight-range',
  minchaSmall: 'afternoon-range', plag: 'afternoon-range',
  candles: 'local-candles', havdalah: 'angle:8.5', havdalahRt: 'rt', 'festival-end': 'havdalah', 'festival-lighting': 'sacred-end',
  fastStart: 'dawn', fastEvening: 'horizon', fast: 'angle:6.45', longFast: 'fast', kippurStart: 'candles', kippur: 'havdalah',
  chametzEat: 'morning-range', chametzBurn: 'morning-range',
  ...Object.fromEntries(profileFields.filter(field => field.dependsOn).map(field => [field.key, 'horizon'])),
};
const groups = {
  documented: 'בסיסי חישוב מתועדים',
  mga: 'חלופות מגן אברהם',
  local: 'שילובים מקומיים ומודלים אסטרונומיים',
  itimViews: 'גרסאות עתים לבינה שנבחרו בעבר',
};
export const methods = [];
const referenceMethods = [];
function method(id, name, category, subtitle, detail, refs, settings = {}) {
  const catalog = category === 'reference' || category === 'itimViews' ? referenceMethods : methods;
  catalog.push({ id, name, group: groups[category], subtitle, detail, refs, settings: Object.freeze({ ...defaults, ...settings }) });
}

method('gra', 'הגר״א · יום מנץ לשקיעה', 'documented', 'יום מישורי ושעות זמניות',
  'המחלוקת על י״ב שעות היום עוסקת בגבולות היום. בפרופיל זה הן נמדדות מנץ לשקיעה. שימוש באופק מישורי, ערכי הדמדומים ומנהגי שבת וצום הם הגדרות לוח שניתן לשנות.', [sources.gra, sources.mincha, sources.itim]);

method('tanya', 'בעל התניא · לפי לוח חב״ד', 'documented', 'הנץ והשקיעה האמיתיים כבסיס לשעות הזמניות',
  'הנץ והשקיעה המוצגים הם במישור, כפי שמפרסם חב״ד. השעות הזמניות וחצות מחושבים לפי נץ ושקיעה אמיתיים ב־1.583°. עלות 16.9°, ובאין חצייה משתמשים בחצות הלילה כשאפשר לחשב אותו. משיכיר 10.2°, צאת חול וסיום צומות 6°, וצאת שבת, חג ויום כיפור 8.5°. רבנו תם ועלות נוספת הם זמני השוואה של אופק.',
  [sources.tanya, sources.tanyaCode], {
    dawn: 'chabad-dawn:16.9', tallit: 'angle:10.2', night: 'angle:6', fast: 'night',
    morningStart: tanyaTrueHorizon, morningEnd: tanyaTrueHorizon,
    afternoonStart: tanyaTrueHorizon, afternoonEnd: tanyaTrueHorizon, musaf: 'morning-range',
    noon: 'morning-mid', midnight: 'angle-night-mid:1.583', candles: 'local-candles-flat',
  });

method('ateret', 'עטרת תורה · 25 בארץ / 40 בחו״ל', 'documented', 'יום מורחב שאינו סימטרי',
  'לפי התיעוד של חכם יוסף הררי־רפול, היום לצורך שמע, תפילה ומנחה מתחיל 72 דקות זמניות לפני הנץ ומסתיים 25 דקות קבועות אחרי השקיעה בארץ ישראל ו־40 בחו״ל. קצה היום משמש בסיס לחישוב. צאת חול ושבת, חצות, משיכיר, מוסף, צומות, נרות ורבנו תם הם הגדרות משלימות של אופק.',
  [sources.kosher], {
    dawn: 'seasonal-horizon:72', morningStart: 'dawn', morningEnd: 'ateret-end',
    afternoonStart: 'dawn', afternoonEnd: 'ateret-end', minchaSmall: 'afternoon-until-set', plag: 'afternoon-until-set',
  });

const orHachaimRules = {
  rise: 'elevated', set: 'elevated', noon: 'base-mid', midnight: 'base-mid-plus-12',
  dawn: 'seasonal-base:72', tallit: 'seasonal-after-dawn:6', night: 'seasonal-from-set:13.5', rt: 'seasonal-from-set:72',
  morningStart: 'dawn', morningEnd: 'rt', tefila: 'daylight-range',
  mincha: 'later-base:30', minchaSmall: 'daylight-range', plag: 'plag-base-night:75',
  candles: 'default-candles:20', fast: 'fixed-base:20', havdalah: 'fixed-horizon:30',
};
method('or-hachaim', 'לוח אור החיים · לוח המאור', 'documented', '72 זמניות וכיול אופק בארבע ערים',
  'עלות ורבנו תם מרחיבים את יום הנץ–שקיעה ב־72 דקות זמניות לכל צד. בסיס השעות מחושב לפי הגובה וכויל מול לוח המאור בירושלים, בתל אביב, בחיפה ובבאר שבע. הנץ הנראה מחושב לפי תוואי השטח מנקודת התצפית שנבחרה. הנץ העירוני בלוח המאור נשען על נתוני ביכורי יוסף.',
  [
    ['https://maor.orhachaim.org/', 'לוח המאור של ישיבת אור החיים'],
    ['https://royzmanim.com/assets/images/sources/intro2.png', 'הקדמת לוח המאור · השקיעה וחישוב צאת החול'],
    ['https://royzmanim.com/assets/images/sources/intro3.png', 'הקדמת לוח המאור · נרות, צאת שבת ורבנו תם'],
    ['https://www.toraland.org.il/media/535289/שיטות-אשכנזי-ספרדי.pdf', 'מכון התורה והארץ · מפרט חישוב הלוח הספרדי'],
    ['https://www.chaitables.com/webpub/byintro.htm', 'ביכורי יוסף · הגדרת הנץ הנראה'],
  ], {
    ...orHachaimRules, rounding: 'maor-rounding', rise: 'terrain-optical:0', set: 'maor-horizon',
    daylightRise: 'maor-horizon', daylightSet: 'maor-horizon',
  });

method('or-hachaim-karvenu', 'אור החיים · קרבנו לעבודתך', 'documented', 'נץ ושקיעה מחושבים לפי גובה העיר',
  'הגר״א לפי נץ–שקיעה בגובה, ומג״א לפי 72 דקות זמניות בשני קצות היום. צאת חול 13.5 זמניות וצאת שבת 30 דקות אחרי השקיעה. להדלקת נרות בירושלים, ברירת המחדל היא 40 דקות לפי מנהג העיר.',
  [sources.karvenu], {
    ...orHachaimRules, rounding: 'nearest-minute', candles: 'local-candles',
  });

method('eliyahu-rules', 'הרב מרדכי אליהו · כללי מעשה ניסים', 'documented', 'נוסחאות המקור ואופק מקומי',
  'היום לשמע, תפילה ומנחה נמדד משמינית יום לפני הנץ ועד צאת שלושה כוכבים בינוניים. בירושלים משמש לוח העונות המפורש לצאת חול. האופק מבוסס על גובה, על הפרשי הערים שבכלל ג׳ ובאשדוד על תוואי השטח במזרח.',
  [
    ['https://zman.info/mekorot.php', 'כללי מעשה ניסים · הרב ניסים כצ׳ורי'],
    ['https://zman.info/about.php', 'מעשה ניסים · שיטת החישוב המקוונת'],
  ], {
    rise: 'eliyahu-source-horizon', set: 'eliyahu-source-horizon', noon: 'daylight-mid', midnight: 'base-mid-plus-12',
    dawn: 'seasonal-horizon:90', tallit: 'seasonal-horizon:66.6', night: 'eliyahu-source-night',
    morningStart: 'dawn', morningEnd: 'night', afternoonStart: 'dawn', afternoonEnd: 'night',
    mincha: 'fixed-noon:30', candles: 'eliyahu-candles', fast: 'night', kippur: 'fixed-horizon:35',
  });

const eliyahuCalibratedRules = {
  rise: 'eliyahu-horizon', set: 'eliyahu-horizon', noon: 'daylight-mid', midnight: 'base-mid-plus-12',
  dawn: 'eliyahu-dawn', tallit: 'eliyahu-tallit', night: 'eliyahu-night',
  morningStart: 'dawn', morningEnd: 'night', afternoonStart: 'dawn', afternoonEnd: 'night',
  mincha: 'fixed-noon:30', minchaSmall: 'eliyahu-afternoon', plag: 'eliyahu-afternoon',
  candles: 'eliyahu-candles', havdalah: 'eliyahu-havdalah', fast: 'night', kippur: 'eliyahu-kippur',
};
method('eliyahu-online', 'הרב מרדכי אליהו · zman.info', 'documented', 'אופק מכויל וכללי מעשה ניסים',
  'בירושלים, בתל אביב, בחיפה, באשדוד ובטבריה נעשה שימוש בכיול שנבדק מול הלוח המקוון. ביתר יישובי הארץ משתמשים בקו הרקיע בניכוי 3 ק״מ כשיש נתוני שטח, או באופק גובה. צאת חול בירושלים לפי כלל ח׳, ובשאר המקומות בקירוב 6.4° בעיגול לדקה.',
  [['https://zman.info/about.php', 'zman.info · שיטת החישוב'], ['https://zman.info/mekorot.php', 'כללי מעשה ניסים']], {
    ...eliyahuCalibratedRules, rise: 'eliyahu-online-horizon', set: 'eliyahu-online-horizon',
    rounding: 'nearest-minute', kippur: 'fixed-horizon:35',
  });

method('eliyahu', 'הרב מרדכי אליהו · דגם השוואת הדפוס', 'reference', 'דגם הייחוס של בדיקות תשפ״ג',
  'יום שמע, תפילה ומנחה נמדד מעלות השחר עד צאת שלושה כוכבים בינוניים. חצות הוא אמצע נץ–שקיעה ומנחה גדולה 30 דקות אחריו. בירושלים האופק וערכים עונתיים כוילו ללוח תשפ״ג וכוללים תיקוני עיגול. בכמה ערים נוספו תיקוני אופק מקומיים. מחוץ לירושלים, 6.4° לצאת חול ו־8.5° לצאת שבת הם קירובים של אופק. רבנו תם ב־72 דקות קבועות משחזר את תצוגת הלוח שנבדק.',
  [
    ['https://harav.org/luach/', 'לוח הרב אליהו תשפ״ג'],
    ['https://zman.info/mekorot.php', 'כללי מעשה ניסים · הרב ניסים כצ׳ורי'],
    ['https://harav.org/books/yemot_hachol_25/', 'מאמר מרדכי לימות החול · תפילת מנחה'],
    ['https://harav.org/books/mahamar_mordechay_shabat_41/', 'מאמר מרדכי · צאת השבת'],
  ], { ...eliyahuCalibratedRules, midnight: defaults.midnight });

const itimBasis = {
  daylightRise: 'flat', daylightSet: 'flat', noon: 'flat-mid', midnight: 'flat-mid-plus-12',
  rounding: 'itim-rounding', dawn: 'angle:19.75', tallit: 'angle:11.5', night: 'angle:6.45', rt: 'angle:16',
  morningStart: 'dawn', morningEnd: 'angle:19.75', mincha: 'later-flat:30',
  minchaSmall: 'daylight-range', plag: 'daylight-range',
};
method('itim', 'עתים לבינה', 'documented', 'שעות במישור וחלופות לפי הזווית והאופק',
  'עתים לבינה מפרסם כמה חלופות לכל זמן. הנץ הנראה מחושב עם תיקון שבירה לפי גובה קו הרכס. הניכוי תואם לבחירת היישוב במילון במיקומים שמופו, ובהם 1 ק״מ בתל אביב, 2 ק״מ בחיפה, 25 ק״מ בירושלים ו־40 ק״מ בבית שמש. במרכז שפירא הוא 2 ק״מ. שעות הגר״א מבוססות על האופק המישורי, ויום מג״א על 19.75° משני צדדיו.',
  [sources.itimJerusalem, sources.itimTelAviv, sources.itim, sources.itimRounding, sources.itimBetShemesh],
  { ...itimBasis, rise: 'itim-rise', set: 'itim-set', dawn90: 'angle:16', havdalahRt: 'itim-rt-shabbat' });

const itimViewHorizon = {
  rise: 'itim-dictionary-rise', set: 'itim-dictionary-set', daylightRise: 'flat', daylightSet: 'flat',
  noon: 'flat-mid', midnight: 'flat-mid-plus-12', rounding: 'itim-rounding',
  mincha: 'later-flat:30', minchaSmall: 'daylight-range', plag: 'daylight-range',
};
method('itim-or-hachaim', 'אור החיים · לפי עתים לבינה', 'itimViews', 'לוח 383 · נץ ושקיעה מישוריים לשעות',
  'עלות 72 דקות זמניות מהנץ המישורי, משיכיר שש דקות קבועות אחריה ושמע מג״א ביום המורחב משני צידיו. צאת חול הוא 18 דקות זמניות מהמישור. פלג מחושב מעלות עד צאת 13.5 דקות זמניות מהמישור. זמני הדלקה וצאת שבת נשענים על השקיעה שנבחרה ליישוב.',
  [sources.itim], {
    ...itimViewHorizon, dawn: 'seasonal-flat:72', tallit: 'after-dawn:6',
    morningStart: 'dawn', morningEnd: 'rt', tefila: 'daylight-range', rt: 'seasonal-flat:72',
    night: 'seasonal-flat:18', fast: 'night',
    plag: 'custom-range', plagStart: 'dawn', plagEnd: 'seasonal-flat:13.5',
    candles: 'default-candles:20', havdalah: 'fixed-horizon:30',
  });
method('itim-kisse-rahamim', 'כסא רחמים · לפי עתים לבינה', 'itimViews', 'לוח 388 · יום גר״א במישור',
  'בגרסה זו עלות השחר ב־16°, ובאמסטרדם 90 דקות קבועות לפני הנץ. משיכיר 52 דקות קבועות לפני הנץ המישורי, מג״א בין חציות 16°, פלג לפני שקיעה מישורית, וצאת שבת ב־8.5°.',
  [sources.itim], {
    ...itimViewHorizon, dawn: 'itim-kisse-dawn', tallit: 'fixed-flat:52',
    morningStart: 'angle:16', morningEnd: 'angle:16', tefila: 'daylight-range',
    mincha: 'fixed-noon:30', night: 'angle:4.61', candles: 'itim-kisse-candles', havdalahRt: 'itim-dictionary-rt',
  });
method('itim-tukoczinsky', 'טוקצ׳ינסקי · לפי עתים לבינה', 'itimViews', 'לוח 387 · עלות ב־19.75°',
  'לוח ההשוואה כולל נץ ושקיעה מקומיים, שמע מג״א ב־19.75° בשני קצות היום, מנחה גדולה לפי המאוחר, הדלקת נרות 40 דקות לפני השקיעה וצאת שבת ב־8.5°. העמודות הנוספות באופק משתמשות בבסיס המישורי.',
  [sources.itim], {
    ...itimBasis, ...itimViewHorizon, candles: 'default-candles:40',
  });
method('itim-eliyahu', 'מעשה ניסים · לפי עתים לבינה', 'itimViews', 'לוח 1197 · עלות 90 זמניות במישור',
  'לשמע ולמנחה היום מחושב מעלות 90 זמניות לפני הנץ המישורי עד צאת ב־6.45°. למשיכיר המילון מציג 13.5° בכותרת. מנחה גדולה מוצגת חצי שעה קבועה אחרי חצות המישורי, נרות 30 דקות לפני שקיעת העיר, וצאת שבת ב־8.5°.',
  [['https://itimlabina.co.il/schedules/extra/1197', 'עתים לבינה · לוח מעשה ניסים'], sources.itim], {
    ...itimViewHorizon, dawn: 'seasonal-flat:90', tallit: 'angle:13.5',
    morningStart: 'dawn', morningEnd: 'night', afternoonStart: 'dawn', afternoonEnd: 'night',
    mincha: 'fixed-noon:30', minchaSmall: 'afternoon-range', plag: 'afternoon-range',
    night: 'angle:6.45', fast: 'night', candles: 'default-candles:30', havdalahRt: 'itim-dictionary-rt',
  });

method('itim-bet-shemesh-5785', 'עתים לבינה · מדגם בית שמש תשפ״ה', 'reference', 'בחירת העמודות ששימשה לבדיקת הדפוס',
  'מבוסס על דוגמת בית שמש תשפ״ה. עלות א׳ 19.75°, עלות ב׳ ורבנו תם 16.02°, משיכיר 11.5°, וצאת חול 3.65°. שמע לחומרא מחושב מעלות א׳ עד צאת 6.45°, ותפילה לפי גבולות 19.75°. בבית שמש לנץ משמש אומדן מנקודה בחזון עובדיה ברמה ג׳ בגובה 410 מטר, ובמקומות אחרים נקודת המיקום המקומית. השקיעה המוצגת ובסיס הגר״א מישוריים. בבית שמש, הדלקת נרות מעוגנת בשקיעה מגובה 250 מטר.',
  [sources.itimBetShemesh, sources.itimRounding, ['https://www.openstreetmap.org/node/10908652555', 'נקודת הייחוס הנבחרת בחזון עובדיה']], {
    ...itimBasis, rise: 'itim-rbs-g', set: 'flat',
    dawn90: 'angle:16.02', night: 'angle:3.65', rt: 'angle:16.02', candles: 'itim-rbs-candles',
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

const skyviewRules = {
  ...angular, dawn90: 'angle:16.013', daylightRise: 'flat', daylightSet: 'flat',
  set: 'skyview-set', rounding: 'nearest-minute', night: 'angle:4.9', fast: 'angle:6.45',
  mincha: 'later-base-noon:30', minchaSmall: 'daylight-range', plag: 'daylight-range',
};
method('skyview', 'חזון שמים · אשכנזי', 'documented', 'מג״א ב־19.75° ושעות גר״א במישור',
  'עלות נוספת ב־16.013°, משיכיר ב־11.5°, וגר״א לפי נץ ושקיעה מישוריים. השקיעה המוצגת בגובה בירושלים, בית שמש, ביתר עילית ומודיעין עילית. צאת חול ב־4.9° לפי לוח 2net, צאת צום ב־6.45°, צאת שבת ב־8.5° ורבנו תם 72 דקות מהשקיעה.',
  [sources.skyviewDefault, sources.skyview, sources.twoNetRules], skyviewRules);

method('skyview-sepharad', 'חזון שמים · ספרדי', 'documented', '72 דקות זמניות לפי הגר״ע יוסף',
  'הנץ המוצג מחושב לפי קו הרקיע המקומי. שעות הלוח, עלות, משיכיר, צאת חול ורבנו תם מבוססים על נץ ושקיעה בגובה. מנחה גדולה 30 דקות קבועות אחרי חצות שמשי ופלג שעה ורבע זמניות לפני צאת חול.',
  [sources.skyview], {
    ...orHachaimRules, rise: 'terrain-optical:0', daylightRise: 'elevated', daylightSet: 'elevated',
    noon: 'transit', tefila: 'morning-range', mincha: 'fixed-noon:30', candles: 'local-candles', rounding: 'nearest-minute',
  });

method('tukoczinsky', 'הגרי״מ טוקצ׳ינסקי · לוח ארץ ישראל', 'documented', 'חישוב לפי הכללים המתועדים לאופק ירושלים',
  'עלות 19.75°, נץ נראה לפי נקודת התצפית, ושקיעה בגובה. שעות גר״א מחושבות מנץ נראה לשקיעה, ומג״א בין חציות 19.75°. מנחה גדולה לפי המאוחר. צאת חול מוצג 35 דקות אחרי השקיעה על פי ההמלצה בבין השמשות, וצאת שבת ב־8.5°. הזמנים מחושבים לכל מיקום. ייחוס הלוח ההיסטורי הוא לירושלים.',
  [sources.tuk, sources.skyview], {
    ...skyviewRules, rise: 'terrain-optical:0', set: 'elevated',
    daylightRise: 'visible-or-flat', daylightSet: 'displayed-horizon',
    mincha: 'later-base:30', night: 'fixed-horizon:35', fast: 'angle:6.45',
  });

method('kisse-rahamim', 'כסא רחמים · כללי הלוח', 'documented', 'עלות לפי המוקדם ופלג לפני השקיעה',
  'לעלות נבחר המוקדם מבין 72 דקות קבועות ל־72 זמניות מנץ הבסיס בגובה. משיכיר שעה לפני הנץ, פלג שעה ורבע זמניות לפני השקיעה ורבנו תם 72 דקות קבועות. צאת חול וצום קל ב־18 דקות זמניות, וסיום תשעה באב ב־36 דקות. לשבת נבחרו 36 דקות כאפשרות המוקדמת בטווח המתועד. אופק הגובה ויום מג״א הסימטרי משמשים בסיס מחושב להשוואה.',
  [
    ['https://ykr.org.il/question/7812/', 'כסא רחמים · חישוב עלות השחר'],
    ['https://ykr.org.il/question/10718/', 'כסא רחמים · פלג המנחה בלוח הישיבה'],
    ['https://ykr.org.il/question/6621/', 'כסא רחמים · רבנו תם'],
    ['https://www.ykr.org.il/wp-content/uploads/2022/07/תורת-חיים.pdf#page=34', 'תורת חיים · סיום הצומות'],
    ['https://ykr.org.il/video/מתי-יוצאת-השבת-מה-הברכה-האמיתית-מה/', 'כסא רחמים · זמן צאת השבת'],
  ], {
    rise: 'elevated', set: 'elevated', noon: 'base-mid', midnight: 'base-mid-plus-12',
    dawn: 'max-base-offset:72', tallit: 'fixed-base:60', night: 'seasonal-base:18', rt: 'fixed-horizon:72',
    morningStart: 'dawn', morningEnd: 'max-base-offset:72', mincha: 'afternoon-range',
    havdalah: 'fixed-horizon:36', fast: 'night', longFast: 'fixed-horizon:36', rounding: 'nearest-minute',
  });

method('yeshiva', 'אתר ישיבה · הרב שריה דבליצקי והרב זלמן מלמד', 'documented', '72 דקות שעון ומינימום 18 דקות לצאת חול בארץ',
  'יום מג״א מורחב ב־72 דקות קבועות סביב הנץ והשקיעה המישוריים. צאת חול לפי המאוחר מבין 18 דקות קבועות לזמניות אחרי השקיעה המישורית, סיום תשעה באב 6.45° וצאת שבת 8.5°. הנץ המוצג מישורי. משיכיר 45 דקות לפני הנץ הנראה כשנתוני השטח זמינים בארץ, וביתר המיקומים 11.5°. בפרופיל זה כלל העלות המישורי חל גם בחו״ל.',
  [['https://www.yeshiva.org.il/calendar/timeprinciples', 'אתר ישיבה · עקרונות זמני היום']], {
    ...skyviewRules, set: 'elevated', dawn: 'fixed-flat:72', morningEnd: 'fixed-flat:72',
    tallit: 'yeshiva-tallit', night: 'later-flat-offset:18', longFast: 'angle:6.45',
    rt: 'fixed-flat:72', rounding: 'le-chumra',
    chametzEat: 'custom-range', chametzEatStart: 'angle:19.75', chametzEatEnd: 'angle:19.75',
    chametzBurn: 'custom-range', chametzBurnStart: 'angle:19.75', chametzBurnEnd: 'angle:19.75',
  });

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
export const methodMap = new Map([...builtins, ...referenceMethods.map(item => [item.id, item])]);
methodMap.set('itim-jerusalem', builtins.get('itim'));

const savedItimViews = new Map(referenceMethods.filter(item => item.group === groups.itimViews)
  .map(item => [item.id, item]));
export function selectableMethods(selected) {
  const selectedIds = new Set(selected);
  return [...methods, ...[...savedItimViews.values()].filter(item => selectedIds.has(item.id))];
}

const oldProfileIds = new Map([
  ['eliyahu', 'eliyahu-rules'],
  ['itim-jerusalem', 'itim'],
  ['itim-bet-shemesh-5785', 'itim'],
]);
export const currentProfileId = id => oldProfileIds.get(id) ?? id;

export function saveCustomMethod(input) {
  if (!input || typeof input.id !== 'string' || !/^custom-[a-z0-9-]{1,60}$/.test(input.id)) return null;
  const baseId = currentProfileId(input.base);
  const base = builtins.get(baseId) ?? savedItimViews.get(baseId);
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
  ['tallit', 'טלית ותפילין', 'בוקר'], ['rise', 'נץ', 'בוקר'],
  ['mgaShema', 'סזק״ש מג״א', 'בוקר'], ['graShema', 'סזק״ש גר״א', 'בוקר'],
  ['mgaTefila', 'סז״ת מג״א', 'בוקר'], ['graTefila', 'סז״ת גר״א', 'בוקר'],
  ['noon', 'חצות', 'צהריים'], ['mincha', 'מנחה גדולה', 'צהריים'],
  ['musaf', 'סוף שבע שעות · מוסף', 'צהריים'], ['minchaSmall', 'מנחה קטנה', 'צהריים'],
  ['plag', 'פלג', 'צהריים'], ['set', 'שקיעה', 'ערב'], ['night', 'צה״כ', 'ערב'],
  ['rt', 'צה״כ ר״ת', 'ערב'], ['midnight', 'חצות הלילה הבא', 'ערב'], ['rtFixed', 'ר״ת · 72 קבועות במישור', 'ערב'],
  ['rtSeasonal', 'ר״ת · 72 זמניות במישור', 'ערב'], ['rtDegrees', 'ר״ת · 16.1°', 'ערב'],
  ['stars85', 'צאת · 8.5°', 'ערב'], ['stars928', 'צאת · 9.28° (קירוב בלוח עתים לבינה)', 'ערב'],
  ['candles', 'הדלקת נרות', 'שבת וחג'], ['havdalah', 'צאת שבת וחג', 'שבת וחג'],
  ['havdalahRt', 'מוצאי שבת רבנו תם', 'שבת וחג'],
  ['fastStart', 'תחילת צום בבוקר', 'שבת וחג'], ['fastEvening', 'תחילת צום בערב', 'שבת וחג'],
  ['fastEnd', 'סיום צום', 'שבת וחג'], ['chametzEat', 'סוף אכילת חמץ', 'שבת וחג'],
  ['chametzBurn', 'סוף ביעור חמץ', 'שבת וחג'],
].map(([id, name, group]) => ({ id, name, group })).concat(timeVariants);
export const timeMap = new Map(times.map(item => [item.id, item]));
export const defaultTimes = ['dawn', 'tallit', 'rise', 'mgaShema', 'graShema', 'mgaTefila', 'graTefila',
  'noon', 'mincha', 'minchaSmall', 'plag', 'set', 'night', 'rt'];

const formerDefaultTimes = ['tallit', 'rise', 'shema', 'set', 'night', 'candles', 'havdalah', 'havdalahRt'];
export function calendarTimeSelection(saved) {
  if (!Array.isArray(saved) ||
      (saved.length === formerDefaultTimes.length && saved.every((id, index) => id === formerDefaultTimes[index]))) {
    return [...defaultTimes];
  }
  const ids = [...new Set(saved.flatMap(id => id === 'shema' ? ['mgaShema', 'graShema']
    : id === 'tefila' ? ['mgaTefila', 'graTefila'] : [id]))].filter(id => timeMap.has(id));
  return ids.length ? ids : [...defaultTimes];
}
export const disclaimer = 'לוח עצמאי להשוואת זמני היום. פרופילים כוללים כללים מתועדים, קירובים ושילובים אישיים. לשימוש מעשי יש לבדוק בלוח המקומי המוסמך.';
export const onlyEvent = new Set(['candles', 'havdalah', 'havdalahRt', 'fastStart', 'fastEvening', 'fastEnd', 'chametzEat', 'chametzBurn']);

const chumraEarly = new Set(['shema', 'mgaShema', 'graShema', 'tefila', 'mgaTefila', 'graTefila', 'musaf', 'chametzEat', 'chametzBurn',
  'set', 'fastStart', 'fastEvening', 'meal-before-maariv']);
const chumraMid = new Set(['noon', 'solar-noon', 'midnight', 'middle-watch']);
const maorEarly = new Set(['dawn', 'dawn90', 'tallit', 'candles', 'shema', 'mgaShema', 'graShema',
  'tefila', 'mgaTefila', 'graTefila', 'chametzEat', 'chametzBurn', 'fastStart']);
const maorLate = new Set(['night', 'havdalah', 'fastEnd']);
const isChumraEarly = (timeId, afterDark) =>
  (timeId === 'candles' && !afterDark) || chumraEarly.has(timeId) || /^(?:shema|tefila|set)-/.test(timeId);

// Individual dictionary values can differ from the article's general description.
// Examples: dawn 35 and misheyakir 71 use celi; Gra plag 64 uses celi, strict plag 512 and 624 use noseconds.
const chumraLate = new Set(['dawn', 'dawn90', 'tallit', 'rise', 'mincha', 'minchaSmall',
  'night', 'rt', 'rtFixed', 'rtSeasonal', 'rtDegrees', 'stars85', 'stars928', 'havdalah', 'havdalahRt', 'fastEnd']);
const itimStrictPlagViews = new Set(['itim-or-hachaim', 'itim-eliyahu']);
const itimMarkedSunriseViews = new Set(['itim-kisse-rahamim', 'itim-tukoczinsky']);

function chumraDirection(timeId, afterDark, sourceProfile, itimRounding) {
  if (itimRounding) {
    if (timeId === 'plag') return itimStrictPlagViews.has(sourceProfile) ? 'earlier' : 'later';
    if (timeId === 'minchaSmall' && sourceProfile === 'itim-eliyahu') return 'earlier';
  }
  if (isChumraEarly(timeId, afterDark)) return 'earlier';
  if (chumraLate.has(timeId) || /^(?:dawn|tallit|rise|night|rt|mincha)-/.test(timeId) ||
      (timeId === 'candles' && afterDark)) return 'later';
  return null;
}

export function formatProfileTime(value, zone, seconds, timeId, methodId, afterDark = false, location, roundLeChumra = false) {
  const method = methodMap.get(methodId);
  const settings = method?.settings;
  if (!Number.isFinite(value) || seconds) {
    return formatTime(value, zone, seconds);
  }
  const localSec = localSecondOfMinute(value, zone);
  const minute = Math.round(value - localSec * 1000);
  const sourceProfile = method?.custom?.base ?? methodId;
  const itimRounding = settings?.rounding === 'itim-rounding' || settings?.rounding === 'itim-le-chumra';
  if (roundLeChumra || settings?.rounding === 'itim-le-chumra') {
    const itimColumns = itimRounding || methodMap.get(sourceProfile)?.settings.rounding === 'itim-rounding';
    const direction = chumraDirection(timeId, afterDark, sourceProfile, itimColumns);
    if (direction) return formatter(zone, 'time').format(direction === 'later' && localSec > 0 ? minute + MINUTE : minute);
  }
  if (settings?.rounding === 'maor-rounding') {
    if (timeId === 'set' && location?.id === 'jerusalem') {
      return formatter(zone, 'seconds').format(minute + Math.floor(localSec / 15) * 15_000);
    }
    if (maorEarly.has(timeId) && !(timeId === 'candles' && afterDark)) return formatter(zone, 'time').format(minute);
    const roundUp = maorLate.has(timeId) || (timeId === 'candles' && afterDark) ? localSec > 0 : localSec >= 30;
    return formatter(zone, 'time').format(roundUp ? minute + MINUTE : minute);
  }
  if (settings?.rounding === 'nearest-minute') {
    return formatter(zone, 'time').format(localSec >= 30 ? minute + MINUTE : minute);
  }
  if (settings?.rounding === 'le-chumra') {
    if (chumraMid.has(timeId)) return formatter(zone, 'time').format(localSec >= 30 ? minute + MINUTE : minute);
    if (isChumraEarly(timeId, afterDark)) return formatter(zone, 'time').format(minute);
    return formatter(zone, 'time').format(localSec > 0 ? minute + MINUTE : minute);
  }
  if (itimRounding) {
    const printedRise = timeId === 'rise' && !itimMarkedSunriseViews.has(sourceProfile);
    const horizon = printedRise || timeId === 'rise-moab' || timeId === 'set' ||
      /^(?:rise|set)-(?:flat|elevated|visible-\d+)$/.test(timeId);
    const roundedQuarterSec = Math.round(localSec / 15) * 15;
    const roundedQuarter = minute + roundedQuarterSec * 1000;
    if (horizon) return formatter(zone, 'seconds').format(roundedQuarter);
    const ruleKey = timeId === 'fastEnd' ? 'fast'
      : timeId === 'havdalahRt' && settings.havdalahRt === 'rt' ? 'rt' : timeId;
    const [offsetMode, offsetMinutes] = (settings[ruleKey] ?? '').split(':');
    const fixedAfterSunset = ['night', 'rt', 'havdalahRt', 'havdalah', 'fastEnd'].includes(timeId) &&
      (offsetMode === 'itim-rt-shabbat' || (offsetMode === 'itim-dictionary-rt' && location?.id !== 'manchester') ||
        (offsetMode.startsWith('fixed-') && Number.isInteger(Number(offsetMinutes))));
    const fixedBeforeSunset = timeId === 'candles' && !afterDark && location &&
      Number.isInteger(candleRule(settings.candles, location).minutes);
    const dictionaryFixedOffset = (timeId === 'tallit' && sourceProfile === 'itim-kisse-rahamim' && settings.tallit === 'fixed-flat:52') ||
      (timeId === 'mincha' && ['itim-kisse-rahamim', 'itim-eliyahu'].includes(sourceProfile) && settings.mincha === 'fixed-noon:30');
    if (fixedBeforeSunset || ['rtFixed', 'rt-elevated-72', 'night-fixed-20'].includes(timeId) || fixedAfterSunset || dictionaryFixedOffset) {
      // Whole-minute offsets share the seconds of their sunset anchor. Itim
      // suppresses the marks only when rounding that anchor crosses a minute.
      if (roundedQuarterSec >= 60) return formatter(zone, 'time').format(minute + MINUTE);
    }
  }
  // The calendar shows one mark in the first half of a minute and two in the second.
  const suffix = localSec < 30 ? '.' : ':';
  return formatter(zone, 'time').format(minute) + suffix;
}

export function calculateDay(day, location, selected, timeIds = []) {
  const sun = solarDay(day.iso, location);
  const variants = {};
  for (const id of timeIds) {
    const item = timeMap.get(id);
    if (item?.calculate) {
      variants[id] = item.locationId && item.locationId !== location.id ? null : item.calculate(sun);
    }
  }
  return Object.fromEntries(selected.map(id => {
    const method = methodMap.get(id);
    const {
      candleLighting, afterDarkLighting, fast, longFast, fastStart, fastEvening, havdalah,
      chametzEat, chametzBurn, havdalahRt, ...values
    } = profileTimes(method.settings, sun, day, location);
    return [id, {
      ...values,
      candles: day.candles ? candleLighting : day.candlesAfterDark ? afterDarkLighting : null,
      havdalah: day.havdalah ? havdalah : null,
      havdalahRt: day.shabbat && day.havdalah ? havdalahRt : null,
      fastStart: day.kind === 'fast' ? fastStart : null,
      fastEvening: day.fastTomorrow || day.kippurTomorrow ? fastEvening : null,
      fastEnd: day.yomKippur ? havdalah : day.kind === 'longFast' ? longFast : day.kind === 'fast' ? fast : null,
      chametzEat: chametzEat ?? null, chametzBurn: chametzBurn ?? null,
      rtFixed: at(sun.set, 72 * MINUTE), rtSeasonal: at(sun.set, 1.2 * hour(sun.rise, sun.set)),
      rtDegrees: sun.pm(16.1), stars85: sun.pm(8.5), stars928: sun.pm(9.28), ...variants,
    }];
  }));
}
