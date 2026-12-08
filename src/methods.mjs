import { formatTime, formatter, localSecondOfMinute, solarDay, standardAirTemperature, MINUTE } from './solar.mjs';
import { communityObservationPlace, communitySolarDay, communityTwilight } from './community-solar.mjs';
import { normalAirTemperature } from './climate-temperature.mjs';
import { at, candleRule, hour, profileFields, profileTimes, tanyaTrueHorizon, validRule } from './profile-rules.mjs';
import { timeVariants } from './zmanim-variants.mjs';
import { isoDate, offsetDay } from './calendar.mjs';

const sources = {
  kosher: ['https://kosherjava.com/zmanim/docs/api/com/kosherjava/zmanim/ComprehensiveZmanimCalendar.html', 'נוסחאות KosherJava'],
  astronomy: ['https://gml.noaa.gov/grad/solcalc/calcdetails.html', 'NOAA · חישוב השמש והאופק'],
  gra: ['https://he.wikisource.org/wiki/שולחן_ערוך_אורח_חיים_רלג_א#ביאור_הגר"א', 'ביאור הגר״א, או״ח רל״ג'],
  mga: ['https://www.sefaria.org/Magen_Avraham.58.1', 'מגן אברהם, או״ח נ״ח ס״ק א׳'],
  mincha: ['https://www.sefaria.org/Mishnah_Berurah.233.14', 'משנה ברורה, או״ח רל״ג ס״ק י״ד'],
  pesachim: ['https://www.sefaria.org/Pesachim.94a', 'פסחים צ״ד ע״א · שיעורי מיל'],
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
};
export const methods = [];
function method(id, name, category, subtitle, detail, refs, { solarModel, ...settings } = {}) {
  methods.push({
    id, name, group: groups[category], subtitle, detail, refs, solarModel,
    settings: Object.freeze({ ...defaults, ...settings }),
  });
}

method('gra', 'הגר״א · יום מנץ לשקיעה', 'documented', 'יום מישורי ושעות זמניות',
  'המחלוקת על י״ב שעות היום עוסקת בגבולות היום. בפרופיל זה הן נמדדות מנץ לשקיעה. שימוש באופק מישורי, ערכי הדמדומים ומנהגי שבת וצום הם הגדרות לוח שניתן לשנות.', [sources.gra, sources.mincha]);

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

const planeHoursRules = {
  daylightRise: 'flat', daylightSet: 'flat',
  noon: 'flat-mid', midnight: 'flat-mid-plus-12', rounding: 'quarter-horizon',
  dawn: 'angle:19.75', dawn90: 'angle:16', tallit: 'angle:11.5', night: 'angle:6.45', rt: 'angle:16',
  morningStart: 'dawn', morningEnd: 'angle:19.75', mincha: 'later-flat:30', havdalahRt: 'fixed-horizon:72',
};
method('terrain-day', 'נץ נראה · שעות במישור', 'documented', 'חישוב מקומי לפי נקודת התצפית',
  'נץ נראה מחושב לפי קו הרקיע בנקודת התצפית. שקיעה מחושבת עם תיקון גובה. שעות גר״א מבוססות על נץ ושקיעה מישוריים, ושעות מג״א על יום סימטרי של 19.75°.',
  [sources.astronomy, sources.gra, sources.mga], { ...planeHoursRules, rise: 'visible-or-flat', set: 'elevated' });

method('ofek-local', 'אופק · זמני היישוב', 'documented', 'ניכוי הרים ושקיעה לפי היישוב, שעות גר״א במישור',
  'שעות גר״א במישור. זמני 72 ו־90 דקות במעלות מחושבים ביחס לנץ ולשקיעה המישוריים, עם תיקון שבירה לפי ממוצע הטמפרטורה החודשי וגובה התצפית. משיכיר וצאת חול מבוססים על זוויות קבועות. ביישובים שמופו, הנץ והשקיעה המוצגים מחושבים לפי בחירות היישוב. נרות ורבנו תם בדקות קבועות נשענים על השקיעה המוצגת. בחציית תוואי שטח נדרשים נתוני גובה.',
  [sources.astronomy, sources.gra, sources.mga], {
    ...planeHoursRules, rise: 'community-rise', set: 'community-set',
    dawn: 'from-apparent:' + communityTwilight.dawn90Minutes,
    dawn90: 'from-apparent:' + communityTwilight.dawn72Minutes,
    morningEnd: 'from-apparent:' + communityTwilight.dawn90Minutes,
    rt: 'from-apparent:' + communityTwilight.dawn72Minutes,
    tallit: 'angle:' + communityTwilight.tallit, night: 'angle:' + communityTwilight.night,
    noon: 'transit', minchaSmall: 'daylight-range', plag: 'daylight-range', solarModel: 'community',
  });

const angular = {
  dawn: 'angle:19.75', morningStart: 'dawn', morningEnd: 'angle:19.75', mincha: 'later-flat:30',
};
method('mga-angle-local', 'מג״א 19.75° · צאת חול 6.45°', 'local', 'נץ במישור ושקיעה עם חריג מקומי',
  'שילוב של אופק עם גבולות סימטריים לשמע ותפילה, צאת חול נפרד ושקיעה לפי גובה למעט בני ברק. גם כאשר צאת חול הוא 6.45°, סוף יום מג״א בפרופיל נשאר 19.75°.',
  [sources.astronomy], { ...angular, set: 'local-set', tallit: 'local-tallit', night: 'angle:6.45', rt: 'angle:16.1' });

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
  seasonalDetail, [sources.astronomy], { ...seasonal, mincha: 'later-daylight:30' });
method('seasonal-sepharad', '72 זמניות · מנחה ב־30 קבועות', 'local', 'פלג לפי צאת של 13.5 דקות זמניות',
  seasonalDetail, [sources.astronomy], { ...seasonal, mincha: 'fixed-noon:30' });
method('angular-ashkenaz', '19.75° · נץ ושקיעה במישור', 'local', 'גבולות סימטריים לשמע ותפילה',
  'שילוב של אופק. עלות וסוף היום לשמע ותפילה הם ב־19.75°, ושעות מנחה קטנה ופלג מבוססות על נץ–שקיעה.', [sources.mga], angular);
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
export const methodMap = new Map(builtins);
export const selectableMethods = () => methods;
const formerProfileIds = new Map([
  ['eliyahu', 'eliyahu-rules'], ['itim', 'ofek-local'], ['itim-jerusalem', 'ofek-local'],
]);
export const currentProfileId = id => formerProfileIds.get(id) ?? id;

export function saveCustomMethod(input) {
  if (!input || typeof input.id !== 'string' || !/^custom-[a-z0-9-]{1,60}$/.test(input.id)) return null;
  const baseId = currentProfileId(input.base);
  const base = builtins.get(baseId);
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 70) : '';
  if (!base || !name || !input.rules || typeof input.rules !== 'object' || Array.isArray(input.rules)) return null;
  const rules = Object.fromEntries(Object.entries(input.rules).filter(([key, rule]) =>
    validRule(key, rule) && base.settings[key] !== rule));
  const record = { id: input.id, base: base.id, name, rules };
  methodMap.set(record.id, {
    id: record.id, name: name + ' · מותאם', group: 'פרופילים שלי', subtitle: 'בסיס · ' + base.name,
    detail: 'שילוב אישי. מקור פרופיל הבסיס חל על ההגדרות שנלקחו ממנו.',
    refs: base.refs, solarModel: base.solarModel, settings: Object.freeze({ ...base.settings, ...rules }), custom: record,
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
  ['stars85', 'צאת · 8.5°', 'ערב'], ['stars928', 'צאת · 9.28°', 'ערב'],
  ['candles', 'הדלקת נרות', 'שבת וחג'], ['havdalah', 'צאת שבת וחג', 'שבת וחג'],
  ['havdalahRt', 'צאת שבת וחג · רבנו תם', 'שבת וחג'],
  ['fastStart', 'תחילת צום בבוקר', 'שבת וחג'], ['fastEvening', 'תחילת צום בערב', 'שבת וחג'],
  ['fastEnd', 'סיום צום', 'שבת וחג'], ['chametzEat', 'סוף אכילת חמץ', 'שבת וחג'],
  ['chametzBurn', 'סוף ביעור חמץ', 'שבת וחג'],
].map(([id, name, group]) => ({ id, name, group })).concat(timeVariants);
export const timeMap = new Map(times.map(item => [item.id, item]));
export const defaultTimes = ['dawn', 'tallit', 'rise', 'mgaShema', 'graShema', 'mgaTefila', 'graTefila',
  'noon', 'mincha', 'minchaSmall', 'plag', 'set', 'night', 'rt'];
export const communityCalendarTimes = [
  'dawn', 'dawn90', 'tallit', 'rise', 'rise-flat',
  'shema-strict-mga', 'mgaShema', 'shema-mga-72', 'graShema',
  'tefila-strict-mga', 'mgaTefila', 'tefila-mga-72', 'graTefila',
  'noon', 'mincha', 'musaf', 'minchaSmall', 'plag', 'plag-mga-strict', 'meal-before-maariv',
  'set', 'set-flat', 'night-gaonim', 'night', 'night-fixed-20', 'rt', 'midnight', 'gra-hour',
  'candles', 'havdalah', 'havdalahRt', 'fastStart', 'fastEvening', 'fastEnd', 'chametzEat', 'chametzBurn',
];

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
export const independenceNotice = 'אופק הוא לוח עצמאי. אין לאופק כל קשר או שיתוף פעולה עם לוחות המקור או עם עורכיהם. הזמנים המבוססים על לוחות אלה משוחזרים באופק לפי נתונים וכללי חישוב שפורסמו.';
export const disclaimer = independenceNotice + ' לשימוש מעשי יש לבדוק בלוח המקומי המוסמך.';
export const onlyEvent = new Set(['candles', 'havdalah', 'havdalahRt', 'fastStart', 'fastEvening', 'fastEnd', 'chametzEat', 'chametzBurn']);

const chumraEarly = new Set(['shema', 'mgaShema', 'graShema', 'tefila', 'mgaTefila', 'graTefila', 'musaf', 'chametzEat', 'chametzBurn',
  'set', 'fastStart', 'fastEvening', 'meal-before-maariv']);
const chumraMid = new Set(['noon', 'solar-noon', 'midnight', 'middle-watch']);
const maorEarly = new Set(['dawn', 'dawn90', 'tallit', 'candles', 'shema', 'mgaShema', 'graShema',
  'tefila', 'mgaTefila', 'graTefila', 'chametzEat', 'chametzBurn', 'fastStart']);
const maorLate = new Set(['night', 'havdalah', 'fastEnd']);
const isChumraEarly = (timeId, afterDark) =>
  (timeId === 'candles' && !afterDark) || chumraEarly.has(timeId) || /^(?:shema|tefila|set)-/.test(timeId);

const chumraLate = new Set(['dawn', 'dawn90', 'tallit', 'rise', 'mincha', 'minchaSmall', 'plag',
  'night', 'rt', 'rtFixed', 'rtSeasonal', 'rtDegrees', 'stars85', 'stars928', 'havdalah', 'havdalahRt', 'fastEnd']);
const communityStrictEarlier = new Set(['noon', 'midnight', 'night-fixed-20']);
const communityStrictLater = new Set(['candles', 'plag', 'plag-gra-flat', 'plag-mga-strict', 'meal-before-maariv']);

function chumraDirection(timeId, afterDark) {
  timeId = timeMap.get(timeId)?.root ?? timeId;
  if (isChumraEarly(timeId, afterDark)) return 'earlier';
  if (chumraLate.has(timeId) || /^(?:dawn|tallit|rise|night|rt|mincha)-/.test(timeId) ||
      (timeId === 'candles' && afterDark)) return 'later';
  return null;
}

export const defaultTimeRounding = 'default';
export const timeRoundingModes = new Set([
  defaultTimeRounding, 'seconds', 'minute-start-marks', 'sunset-offsets', 'sunset-offsets-marks',
  'minute-start', 'minute-end', 'nearest-minute', 'nearest-five-seconds', 'nearest-quarter-minute',
  'le-chumra', 'profile',
]);

const isHorizonTime = timeId => /^(?:rise|set)(?:-|$)/.test(timeId);

function isFixedSunsetOffset(timeId, settings, afterDark, location) {
  if (timeId === 'candles') {
    return !afterDark && location && Number.isInteger(candleRule(settings.candles, location).minutes);
  }
  if (timeId === 'rtFixed' || timeId === 'rt-elevated-72') return true;
  const rule = timeId === 'havdalahRt' && settings.havdalahRt === 'rt' ? settings.rt : settings[timeId];
  const [mode, minutes] = (rule ?? '').split(':');
  return ['rt', 'havdalahRt'].includes(timeId) && ['fixed-horizon', 'fixed-flat', 'fixed-base'].includes(mode) &&
    Number.isInteger(Number(minutes));
}

export function formatProfileTime(value, zone, seconds, timeId, methodId, afterDark = false, location, rounding = 'profile') {
  const method = methodMap.get(methodId);
  const settings = method?.settings;
  if (!Number.isFinite(value)) return formatTime(value, zone, seconds);
  if (seconds) return method?.solarModel === 'community'
    ? formatter(zone, 'seconds').format(Math.floor(value / 1000) * 1000)
    : formatTime(value, zone, true);
  if (rounding === 'seconds') return formatter(zone, 'seconds').format(Math.floor(value / 1000) * 1000);
  const localSec = localSecondOfMinute(value, zone);
  const minute = Math.round(value - localSec * 1000);
  const suffix = localSec < 30 ? '.' : ':';
  const clock = formatter(zone, 'time');
  switch (rounding) {
    case 'minute-start': return clock.format(minute);
    case 'minute-start-marks': return clock.format(minute) + suffix;
    case 'minute-end': return clock.format(localSec > 0 ? minute + MINUTE : minute);
    case 'nearest-minute': return clock.format(localSec >= 30 ? minute + MINUTE : minute);
    case 'nearest-five-seconds':
      return formatter(zone, 'seconds').format(minute + Math.round(localSec / 5) * 5000);
    case defaultTimeRounding:
    case 'sunset-offsets':
    case 'sunset-offsets-marks':
    case 'nearest-quarter-minute': {
      const quarter = Math.round(localSec / 15) * 15;
      if (rounding === 'nearest-quarter-minute' || isHorizonTime(timeId)) {
        return formatter(zone, 'seconds').format(minute + quarter * 1000);
      }
      if (rounding !== defaultTimeRounding && quarter === 60 &&
          isFixedSunsetOffset(timeId, settings ?? defaults, afterDark, location)) {
        return clock.format(minute + MINUTE);
      }
      return clock.format(minute) + (rounding === 'sunset-offsets' ? '' : suffix);
    }
  }
  const quarterHorizon = settings?.rounding === 'quarter-horizon';
  if (rounding === true || rounding === 'le-chumra') {
    let direction = chumraDirection(timeId, afterDark);
    if (method?.solarModel === 'community') {
      if (communityStrictEarlier.has(timeId)) direction = 'earlier';
      if (communityStrictLater.has(timeId)) direction = 'later';
    }
    if (direction || rounding === 'le-chumra') {
      return clock.format(direction === 'later' && localSec > 0 ? minute + MINUTE : minute);
    }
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
  if (quarterHorizon) {
    const printedRise = timeId === 'rise';
    const horizon = printedRise || timeId === 'rise-moab' || timeId === 'set' ||
      /^(?:rise|set)-(?:flat|elevated|visible-\d+(?:\.\d+)?)$/.test(timeId);
    const roundedQuarterSec = Math.round(localSec / 15) * 15;
    const roundedQuarter = minute + roundedQuarterSec * 1000;
    if (horizon) return formatter(zone, 'seconds').format(roundedQuarter);
    const ruleKey = timeId === 'fastEnd' ? 'fast'
      : timeId === 'havdalahRt' && settings.havdalahRt === 'rt' ? 'rt' : timeId;
    const [offsetMode, offsetMinutes] = (settings[ruleKey] ?? '').split(':');
    const fixedAfterSunset = ['night', 'rt', 'havdalahRt', 'havdalah', 'fastEnd'].includes(timeId) &&
      offsetMode.startsWith('fixed-') && Number.isInteger(Number(offsetMinutes));
    const fixedBeforeSunset = timeId === 'candles' && !afterDark && location &&
      Number.isInteger(candleRule(settings.candles, location).minutes);
    if (fixedBeforeSunset || ['rtFixed', 'rt-elevated-72', 'night-fixed-20'].includes(timeId) || fixedAfterSunset) {
      // Keep the displayed offset consistent when quarter-minute rounding crosses a minute.
      if (roundedQuarterSec >= 60) return formatter(zone, 'time').format(minute + MINUTE);
    }
  }
  // The calendar shows one mark in the first half of a minute and two in the second.
  return clock.format(minute) + suffix;
}

export function calculateDay(day, location, selected, timeIds = []) {
  const date = day.date ?? Date.parse(day.iso + 'T00:00:00Z');
  const calculations = new Map();
  const forModel = model => {
    if (!calculations.has(model)) {
      const thermal = model === 'community';
      const place = thermal ? communityObservationPlace(location) : location;
      const days = new Map();
      const solarForModel = shift => {
        if (!days.has(shift)) {
          const civilDate = offsetDay(date, shift);
          const dayIso = shift === 0 ? day.iso : isoDate(civilDate);
          const temperature = thermal ? normalAirTemperature(place, civilDate, true) ?? standardAirTemperature : standardAirTemperature;
          const sun = solarDay(dayIso, place, temperature);
          days.set(shift, thermal ? communitySolarDay(sun, place, temperature) : sun);
        }
        return days.get(shift);
      };
      const sun = solarForModel(0);
      const context = { date, location: place, solarAt: solarForModel };
      const variants = {};
      for (const id of timeIds) {
        const item = timeMap.get(id);
        if (!item?.calculate) continue;
        const applies = (!item.locationId || item.locationId === location.id) && (!item.applies || item.applies(day));
        const value = applies ? item.calculate(sun, context) : null;
        variants[id] = Number.isFinite(value) ? value : null;
      }
      calculations.set(model, { sun, variants, solarAt: solarForModel, place });
    }
    return calculations.get(model);
  };
  return Object.fromEntries(selected.map(id => {
    const method = methodMap.get(id);
    const { sun, variants, solarAt, place } = forModel(method.solarModel);
    const {
      candleLighting, afterDarkLighting, fast, longFast, fastStart, fastEvening, havdalah,
      chametzEat, chametzBurn, havdalahRt, ...values
    } = profileTimes(method.settings, sun, day, place, solarAt);
    return [id, {
      ...values,
      candles: day.candles ? candleLighting : day.candlesAfterDark ? afterDarkLighting : null,
      havdalah: day.havdalah ? havdalah : null,
      havdalahRt: day.havdalah ? havdalahRt : null,
      fastStart: day.kind === 'fast' ? fastStart : null,
      fastEvening: day.fastTomorrow || day.kippurTomorrow ? fastEvening : null,
      fastEnd: day.yomKippur ? havdalah : day.kind === 'longFast' ? longFast : day.kind === 'fast' ? fast : null,
      chametzEat: chametzEat ?? null, chametzBurn: chametzBurn ?? null,
      rtFixed: at(sun.set, 72 * MINUTE), rtSeasonal: at(sun.set, 1.2 * hour(sun.rise, sun.set)),
      rtDegrees: sun.pm(16.1), stars85: sun.pm(8.5), stars928: sun.pm(9.28), ...variants,
    }];
  }));
}
