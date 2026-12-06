import { MINUTE, solarDay } from './solar.mjs';
import { eliyahuAshdodHorizon } from './eliyahu-ashdod.mjs';
import { eliyahuCityHorizon, eliyahuJerusalemCalibration, eliyahuJerusalemNightMinutes } from './eliyahu-jerusalem.mjs';
import { itimBetShemeshRise, jerusalemMoabExclusion } from './itim-horizons.mjs';
import { maximumExclusion } from './terrain-horizon.mjs';

const dayMilliseconds = 86_400_000;
export const at = (instant, delta) => Number.isFinite(instant) && Number.isFinite(delta) ? instant + delta : null;
export const hour = (start, end) => Number.isFinite(start) && Number.isFinite(end) && end > start
  ? (end - start) / 12 : NaN;
export const hours = (start, end, count) => at(start, hour(start, end) * count);
export const tanyaTrueHorizon = 'angle:1.583';
const fixed = (instant, minutes) => at(instant, minutes * MINUTE);

const labels = {
  'itim-dictionary-rise': 'נץ א׳ · מרחק ניכוי הרים לפי היישוב, נץ מישורי כשאין מיפוי',
  'itim-dictionary-set': 'שקיעה א׳ לפי קבוצת עתים לבינה והיישוב',
  'itim-dictionary-rt': 'רבנו תם לפי שקיעה א׳ וכללי היישוב במילון עתים לבינה',
  'itim-kisse-dawn': '16° כבלוח כסא רחמים בעתים לבינה, באמסטרדם 90 דקות קבועות',
  'itim-kisse-candles': '20 דקות לפני שקיעת העיר, 40 בירושלים ובאלון שבות',
  'maor-horizon': 'אופק בגובה עם כיול ללוח המאור בארבע ערי המדגם',
  'eliyahu-online-horizon': 'אופק להשוואה ללוח המקוון של מעשה ניסים',
  'skyview-set': 'שקיעה במישור, בתיקון גובה בערים המתועדות',
  'visible-or-flat': 'נץ נראה, עם נץ מישורי לחישוב כשחסרים נתוני שטח',
  'max-base-offset': 'מרחק לפי הארוך מבין דקות קבועות וזמניות מהאופק של בסיס השעות',
  'later-flat-offset': 'המאוחר מבין דקות קבועות לדקות זמניות אחרי שקיעה מישורית',
  'yeshiva-tallit': '45 דקות לפני הנץ הנראה בארץ כשזמין, וביתר המקרים 11.5°',
  'later-base-noon': 'המאוחר מבין דקות קבועות לדקות זמניות אחרי חצות',
  'maor-rounding': 'לוח המאור · עיגול לפי עמודה',
  flat: 'אופק מישורי (‎0.833°)', elevated: 'אופק עם תיקון גובה גאומטרי', apparent: 'אופק עם רדיוס שמש ושבירה משתנים',
  'elevated-at': 'גובה קבוע לחישוב גאומטרי', 'flat-offset': 'היסט בשניות מהאופק המישורי',
  angle: 'מעלות מתחת לאופק הגאומטרי', 'from-apparent': 'מעלות מתחת לאופק המחושב עם שבירה',
  'chabad-dawn': 'מעלות מתחת לאופק, ובאין חצייה חצות הלילה לפי חב״ד',
  terrain: 'אופק נראה לפי תוואי השטח', 'local-set': 'תיקון גובה, ובבני ברק אופק מישורי',
  'terrain-optical': 'אופק נראה עם שבירה לפי גובה קרן השמש',
  'eliyahu-horizon': 'אופק משוחזר לפי מעשה ניסים', 'eliyahu-dawn': '90 זמניות ותיקון כיול בירושלים',
  'itim-rbs-g': 'בבית שמש, נקודת ייחוס ברמה ג׳ בגובה 410 מטר ובניכוי 2 ק״מ',
  'itim-rbs-g-set': 'אופק מישורי · הגדרה שנשמרה מפרופילים ישנים',
  'itim-rise': 'נץ נראה · מרחק ניכוי הרים לפי היישוב (עתים לבינה)',
  'jerusalem-moab': 'נץ מעל הרי מואב · ירושלים (ניכוי הרים עד 25 ק״מ)',
  'itim-set': 'שקיעה מישורית בתל אביב, בגובה כברירת מחדל',
  'itim-rt-shabbat': '72 דקות משקיעה מישורית בתל אביב, בגובה כברירת מחדל',
  'eliyahu-source-horizon': 'אופק לפי גובה וכלל ג׳ של מעשה ניסים',
  'eliyahu-source-night': '25–28 דקות מהשקיעה בירושלים, 6.5° ביתר המקומות',
  'itim-rbs-candles': 'מנהג המקום, לפני שקיעה מגובה 250 מטר בבית שמש',
  'displayed-horizon': 'הנץ או השקיעה שמוצגים בפרופיל',
  'eliyahu-tallit': '60–75 דקות בירושלים, 66.6 זמניות ביתר המקומות',
  'eliyahu-night': '25–28 דקות מהשקיעה בירושלים, 6.4° ביתר המקומות',
  'eliyahu-havdalah': 'היסט עונתי מכויל בירושלים, 8.5° ביתר המקומות',
  'eliyahu-kippur': '40 דקות בירושלים, 35 בישראל, כמוצאי שבת בחו״ל',
  'local-tallit': '10.5° במודיעין עילית ובזכרון יעקב, 11.5° ביתר המקומות',
  'fixed-horizon': 'דקות קבועות מהנץ או השקיעה בפרופיל',
  'fixed-flat': 'דקות קבועות מהנץ או השקיעה במישור',
  'seasonal-horizon': 'דקות זמניות לפי הנץ והשקיעה בפרופיל',
  'seasonal-base': 'דקות זמניות לפי בסיס שעות הנץ–שקיעה',
  'seasonal-from-set': 'דקות זמניות אחרי השקיעה המוצגת לפי בסיס הנץ–שקיעה',
  'fixed-base': 'דקות קבועות מנץ או משקיעה של בסיס השעות',
  'seasonal-flat': 'דקות זמניות לפי נץ ושקיעה במישור',
  'after-dawn': 'דקות קבועות אחרי עלות השחר',
  'seasonal-after-dawn': 'דקות זמניות אחרי עלות השחר לפי בסיס הנץ–שקיעה',
  horizon: 'הנץ או השקיעה בפרופיל', dawn: 'עלות השחר בפרופיל', night: 'צאת חול בפרופיל',
  rt: 'רבנו תם בפרופיל', havdalah: 'צאת שבת בפרופיל', 'festival-end': 'צאת חג בפרופיל', fast: 'צאת צום קל בפרופיל',
  'sacred-end': 'צאת היום הנוכחי לפי סוג הקדושה',
  candles: 'זמן הדלקת נרות בפרופיל',
  'morning-range': 'לפי גבולות היום של שמע ותפילה', 'afternoon-range': 'לפי גבולות היום של מנחה',
  'daylight-range': 'לפי בסיס הנץ–שקיעה של השעות הזמניות', 'custom-range': 'לפי גבולות נפרדים לזמן זה',
  transit: 'מעבר השמש במרידיאן', 'daylight-mid': 'אמצע נץ–שקיעה בפרופיל',
  'flat-mid': 'אמצע בין הנץ לשקיעה המישוריים',
  'flat-mid-plus-12': 'אמצע נץ–שקיעה מישוריים בתוספת 12 שעות',
  'base-mid': 'אמצע בסיס שעות הנץ–שקיעה',
  'base-mid-plus-12': 'אמצע בסיס שעות הנץ–שקיעה בתוספת 12 שעות',
  'morning-mid': 'אמצע היום לפי גבולות שמע ותפילה',
  'transits-mid': 'אמצע בין שני מעברים עוקבים של השמש במרידיאן',
  'night-mid': 'אמצע בין השקיעה לנץ שלמחרת בפרופיל',
  'angle-night-mid': 'אמצע בין שקיעה לנץ שלמחרת לפי אותה זווית',
  'fixed-noon': 'דקות קבועות אחרי חצות',
  'later-daylight': 'המאוחר מבין ההיסט הקבוע וחצי שעה זמנית אחרי חצות',
  'later-flat': 'המאוחר מבין היסט קבוע אחרי חצות ו־6.5 שעות מתחילת היום המישורי',
  'later-base': 'המאוחר מבין היסט קבוע אחרי חצות ו־6.5 שעות מתחילת יום הבסיס',
  'plag-night': 'דקות זמניות לפי נץ–שקיעה לפני צאת חול',
  'plag-base-night': 'דקות זמניות לפי בסיס שעות הנץ–שקיעה לפני צאת חול',
  'plag-night-fixed': 'דקות קבועות לפני צאת חול',
  'afternoon-until-set': 'לפי גבולות המנחה, עד השקיעה',
  'ateret-end': '25 דקות אחרי שקיעה בארץ ישראל, 40 בחו״ל',
  'eliyahu-afternoon': 'לפי גבולות המנחה, עם תיקון כיול בירושלים',
  'before-set': 'דקות קבועות לפני שקיעת הפרופיל', 'before-flat': 'דקות קבועות לפני שקיעה מישורית',
  'local-candles': 'מנהג המקום, לפני שקיעת הפרופיל', 'local-candles-flat': 'מנהג המקום, לפני שקיעה מישורית',
  'local-candles-elevated': 'מנהג המקום, לפני שקיעה עם תיקון גובה',
  'default-candles': 'ברירת מחדל לפני שקיעת הפרופיל, לפי המנהג שנבחר',
  'eliyahu-candles': '40 בירושלים, 30 ביישובים האחרים, ומנהג המקום במיקום מותאם',
  'nearest-minute': 'לדקה הקרובה',
  'le-chumra': 'עיגול לחומרא · הקדמה לסופים ואיחור להתחלות',
  'half-minute-marks': 'דקה שלמה עם סימון חצי דקה',
  'itim-rounding': 'עתים לבינה · רבע דקה לאופק וסימון חצי דקה',
  'itim-le-chumra': 'עיגול לחומרא לפי עמודה',
};
const numeric = {
  angle: [0, 30, 16.1, 'מעלות'], 'from-apparent': [0, 30, 15.2193, 'מעלות'],
  'chabad-dawn': [0, 30, 16.9, 'מעלות'],
  'angle-night-mid': [0, 30, 1.583, 'מעלות'],
  terrain: [0, maximumExclusion, 0, 'ק״מ לניכוי'],
  'terrain-optical': [0, maximumExclusion, 0, 'ק״מ לניכוי'],
  'elevated-at': [0, 8000, 250, 'מטר מעל הים'], 'flat-offset': [-120, 120, 0, 'שניות'],
  'fixed-horizon': [0, 180, 72, 'דקות'], 'fixed-flat': [0, 180, 72, 'דקות'],
  'seasonal-horizon': [0, 180, 72, 'דקות'], 'seasonal-flat': [0, 180, 72, 'דקות'],
  'max-base-offset': [0, 180, 72, 'דקות'], 'later-flat-offset': [0, 180, 18, 'דקות'],
  'seasonal-base': [0, 180, 72, 'דקות'], 'fixed-base': [0, 180, 72, 'דקות'],
  'seasonal-from-set': [0, 180, 13.5, 'דקות'], 'default-candles': [0, 120, 20, 'דקות'],
  'after-dawn': [0, 180, 6, 'דקות'], 'seasonal-after-dawn': [0, 180, 6, 'דקות'], 'fixed-noon': [0, 120, 30, 'דקות'],
  'later-daylight': [0, 120, 30, 'דקות'], 'later-flat': [0, 120, 30, 'דקות'], 'later-base': [0, 120, 30, 'דקות'],
  'later-base-noon': [0, 120, 30, 'דקות'],
  'before-set': [0, 120, 18, 'דקות'], 'before-flat': [0, 120, 18, 'דקות'],
  'plag-night': [0, 180, 75, 'דקות'], 'plag-base-night': [0, 180, 75, 'דקות'], 'plag-night-fixed': [0, 180, 75, 'דקות'],
};
const horizons = ['flat', 'elevated', 'elevated-at', 'flat-offset', 'apparent', 'angle', 'terrain', 'terrain-optical', 'eliyahu-source-horizon', 'eliyahu-horizon', 'eliyahu-online-horizon', 'maor-horizon'];
const twilight = ['angle', 'from-apparent', 'fixed-horizon', 'fixed-flat', 'fixed-base', 'seasonal-horizon', 'seasonal-flat', 'seasonal-base', 'max-base-offset'];
const boundary = ['horizon', ...twilight];
const ranges = ['daylight-range', 'morning-range', 'afternoon-range', 'custom-range'];
const starts = [...boundary, 'dawn'];
const ends = [...boundary, 'night', 'rt', 'ateret-end'];
const group = {
  horizon: 'נץ, שקיעה וחצות', twilight: 'עלות השחר, משיכיר וצאת חול',
  hours: 'גבולות היום ושעות זמניות', evening: 'שבת, מועדים וצומות',
};

const baseFields = [
  [group.horizon, 'rise', 'נץ החמה', [...horizons, 'jerusalem-moab', 'itim-rise', 'itim-rbs-g', 'itim-dictionary-rise']],
  [group.horizon, 'set', 'שקיעה', [...horizons, 'local-set', 'itim-set', 'itim-rbs-g-set', 'skyview-set', 'itim-dictionary-set']],
  [group.horizon, 'daylightRise', 'נץ כבסיס לשעות הנץ–שקיעה', ['displayed-horizon', ...horizons, 'jerusalem-moab', 'itim-rbs-g', 'visible-or-flat']],
  [group.horizon, 'daylightSet', 'שקיעה כבסיס לשעות הנץ–שקיעה', ['displayed-horizon', ...horizons]],
  [group.horizon, 'noon', 'חצות היום', ['transit', 'daylight-mid', 'base-mid', 'morning-mid', 'flat-mid']],
  [group.horizon, 'midnight', 'חצות הלילה הבא', ['transits-mid', 'night-mid', 'angle-night-mid', 'flat-mid-plus-12', 'base-mid-plus-12']],
  [group.horizon, 'rounding', 'כלל עיגול התצוגה', ['half-minute-marks', 'le-chumra', 'nearest-minute', 'itim-rounding', 'itim-le-chumra', 'maor-rounding']],
  [group.twilight, 'dawn', 'עלות השחר', [...twilight, 'chabad-dawn', 'eliyahu-dawn', 'itim-kisse-dawn']],
  [group.twilight, 'dawn90', 'עלות נוספת להשוואה', twilight],
  [group.twilight, 'tallit', 'משיכיר · טלית ותפילין', [...twilight, 'after-dawn', 'seasonal-after-dawn', 'local-tallit', 'eliyahu-tallit', 'yeshiva-tallit']],
  [group.twilight, 'night', 'צאת הכוכבים בחול', [...twilight, 'seasonal-from-set', 'eliyahu-source-night', 'eliyahu-night', 'later-flat-offset']],
  [group.twilight, 'rt', 'רבנו תם', [...twilight, 'seasonal-from-set', 'night']],
  [group.hours, 'morningStart', 'תחילת היום לשמע ותפילה', starts],
  [group.hours, 'morningEnd', 'סוף היום לשמע ותפילה', ends],
  [group.hours, 'afternoonStart', 'תחילת היום למנחה', starts],
  [group.hours, 'afternoonEnd', 'סוף היום למנחה', ends],
  [group.hours, 'shema', 'בסיס לסוף זמן קריאת שמע', ranges],
  [group.hours, 'tefila', 'בסיס לסוף זמן תפילה', ranges],
  [group.hours, 'mincha', 'מנחה גדולה', ['afternoon-range', 'custom-range', 'fixed-noon', 'later-daylight', 'later-flat', 'later-base', 'later-base-noon']],
  [group.hours, 'musaf', 'סוף שבע שעות למוסף', ranges],
  [group.hours, 'minchaSmall', 'מנחה קטנה', [...ranges, 'afternoon-until-set', 'eliyahu-afternoon']],
  [group.hours, 'plag', 'פלג המנחה', [...ranges, 'afternoon-until-set', 'plag-night', 'plag-base-night', 'plag-night-fixed', 'eliyahu-afternoon']],
  [group.evening, 'candles', 'הדלקת נרות לפני שבת וחג', ['local-candles', 'local-candles-flat', 'local-candles-elevated', 'default-candles', 'before-set', 'before-flat', 'eliyahu-candles', 'itim-rbs-candles', 'itim-kisse-candles']],
  [group.evening, 'havdalah', 'צאת שבת', [...twilight, 'night', 'rt', 'eliyahu-havdalah']],
  [group.evening, 'havdalahRt', 'צאת שבת רבנו תם', ['rt', ...twilight, 'itim-rt-shabbat', 'itim-dictionary-rt']],
  [group.evening, 'festival-end', 'צאת חג', [...twilight, 'havdalah', 'night', 'rt']],
  [group.evening, 'festival-lighting', 'הדלקת נרות אחרי החשכה', [...twilight, 'sacred-end', 'havdalah', 'festival-end', 'night', 'rt']],
  [group.evening, 'fastStart', 'תחילת צום קל', [...twilight, 'dawn']],
  [group.evening, 'fastEvening', 'תחילת צום תשעה באב', ['horizon', 'before-set', 'before-flat']],
  [group.evening, 'fast', 'סיום צום קל', [...twilight, 'night', 'havdalah']],
  [group.evening, 'longFast', 'סיום תשעה באב', [...twilight, 'fast', 'night', 'havdalah']],
  [group.evening, 'kippurStart', 'זמן כניסת יום הכיפורים', ['candles', 'before-set', 'before-flat']],
  [group.evening, 'kippur', 'צאת יום הכיפורים', [...twilight, 'havdalah', 'eliyahu-kippur']],
  [group.evening, 'chametzEat', 'בסיס לסוף אכילת חמץ', ranges],
  [group.evening, 'chametzBurn', 'בסיס לסוף ביעור חמץ', ranges],
];

export const profileFields = baseFields.flatMap(field => {
  const [section, key, name, modes] = field;
  return modes.includes('custom-range') ? [
    field,
    [section, key + 'Start', 'תחילת היום לזמן זה', starts, key],
    [section, key + 'End', 'סוף היום לזמן זה', ends, key],
  ] : [field];
}).map(([section, key, name, modes, dependsOn]) => ({
  section, key, name, dependsOn,
  modes: modes.map(id => ({ id, label: labels[id], input: numeric[id] })),
}));
const fieldMap = new Map(profileFields.map(field => [field.key, field]));
const morningFields = new Set(['rise', 'dawn', 'dawn90', 'tallit', ...profileFields
  .filter(field => field.key.endsWith('Start') && field.key !== 'kippurStart').map(field => field.key)]);

export function validRule(key, rule) {
  if (typeof rule !== 'string') return false;
  const [mode, value, ...extra] = rule.split(':');
  const option = fieldMap.get(key)?.modes.find(item => item.id === mode);
  if (!option || extra.length) return false;
  if (!option.input) return value === undefined;
  const [min, max] = option.input;
  const amount = Number(value);
  return /^-?\d+(?:\.\d{1,6})?$/.test(value ?? '') && amount >= min && amount <= max;
}

export function describeRule(rule, key) {
  const [mode, amount] = rule.split(':');
  if (mode === 'later-daylight') {
    return 'המאוחר מבין ' + amount + ' דקות קבועות וחצי שעה זמנית לפי יום הנץ–שקיעה בפרופיל, אחרי חצות';
  }
  if (mode === 'later-flat' || mode === 'later-base') {
    const basis = mode === 'later-flat' ? 'היום המישורי' : 'יום הבסיס';
    return 'המאוחר מבין ' + amount + ' דקות קבועות אחרי חצות ו־6.5 שעות זמניות מתחילת ' + basis;
  }
  if (mode === 'angle-night-mid') return labels[mode] + ' (‎' + amount + '°)';
  if (mode === 'elevated-at') return amount + ' מטר מעל פני הים, תיקון גאומטרי';
  if (mode === 'flat-offset') return labels[mode] + ' (‎' + amount + ')';
  const morning = morningFields.has(key);
  const event = morning ? 'לפני הנץ' : 'אחרי השקיעה';
  const description = {
    'fixed-horizon': 'דקות קבועות ' + event + ' בפרופיל',
    'fixed-flat': 'דקות קבועות ' + event + ' במישור',
    'seasonal-horizon': 'דקות זמניות ' + event + ' בפרופיל',
    'seasonal-flat': 'דקות זמניות ' + event + ' במישור, לפי יום מישורי',
    'seasonal-base': 'דקות זמניות ' + event + ' לפי בסיס שעות הנץ–שקיעה',
    'fixed-base': 'דקות קבועות ' + event + ' של בסיס שעות הנץ–שקיעה',
    horizon: morning ? 'הנץ בפרופיל' : 'השקיעה בפרופיל',
  };
  return (amount === undefined ? '' : amount + (mode.startsWith('terrain') ? ' ק״מ ניכוי · ' : ' ')) +
    (description[mode] ?? labels[mode]);
}

export function usesTerrain(settings, place) {
  return (settings.tallit === 'yeshiva-tallit' && place?.israel) ||
    ['rise', 'set', 'daylightRise', 'daylightSet'].some(key =>
    settings[key].startsWith('terrain:') || settings[key].startsWith('terrain-optical:') ||
    settings[key] === 'itim-rise' ||
    (settings[key] === 'itim-dictionary-rise' && itimReferenceHorizonRule(place?.id, true).startsWith('terrain-optical:')) ||
    (settings[key] === 'itim-dictionary-set' && itimReferenceHorizonRule(place?.id, false).startsWith('terrain-optical:')) ||
    (settings[key] === 'eliyahu-online-horizon' && place?.israel && !eliyahuCalibratedCities.has(place.id)) ||
    settings[key] === 'visible-or-flat' ||
    (settings[key] === 'jerusalem-moab' && place?.id === 'jerusalem') ||
    (settings[key] === 'itim-rbs-g' && place?.id !== 'beit-shemesh'));
}

// Local choices from groups 99 (first sunrise) and 1 (first sunset) in the
// December 2026 Itim LaBina dictionary, matched to the same named locations.
const itimPrintedRise = new Map([
  ['jerusalem', jerusalemMoabExclusion], ['tel-aviv', 1], ['bnei-brak', 1], ['rehovot', 1], ['rishon', 1],
  ['haifa', 2], ['elad', 2], ['ofakim', 2], ['tiberias', 2], ['maale-adumim', 2], ['herzliya', 2], ['emanuel', 2],
  ['akko', 2], ['beer-sheva', 3], ['raanana', 6], ['safed', 10], ['holon', 10], ['nahariya', 10],
  ['netanya', 15], ['beitar', 20], ['afula', 20], ['dimona', 25], ['gush-etzion', 25],
  ['beit-shemesh', 40], ['modiin-illit', 40],
  ['il-709', 1], ['il-2550', 2], ['il-440', 2], ['lakewood', 2], ['uman', 2],
  ['petah-tikva', 3], ['il-99', 5], ['il-1061', 5], ['kiryat-gat', 5],
  ['il-2640', 6], ['il-2650', 6], ['il-2100', 12], ['il-3730', 20], ['il-1015', 25],
  ['il-831', 1], ['osm-n1569826025', 1], ['osm-n2266238822', 1], ['il-3653', 1], ['il-2034', 1], ['il-1137', 1],
  ['il-1366', 2], ['il-2530', 2], ['il-8500', 2], ['il-32', 2], ['il-2033', 2],
  ['osm-n1320755288', 2], ['osm-n6333262058', 2], ['il-3564', 2], ['il-1031', 2], ['il-3576', 2], ['il-3763', 2],
  ['il-3795', 3], ['il-766', 5], ['il-3762', 10], ['il-1064', 10], ['il-3749', 20],
  ['il-3815', 25], ['il-3767', 25], ['il-3611', 25], ['il-3574', 25], ['il-3709', 25],
  ['il-3569', 25], ['il-751', 35],
]);
const itimPrintedElevatedSet = new Set([
  'jerusalem', 'haifa', 'beer-sheva', 'beit-shemesh', 'beitar', 'ashdod', 'ashkelon', 'elad',
  'modiin-illit', 'zichron', 'safed', 'karmiel', 'ariel', 'emanuel', 'gush-etzion',
  'il-3730', 'il-1034', 'il-1247', 'il-440', 'il-1061', 'il-2560', 'il-1015', 'il-2100', 'il-2550',
  'il-1294', 'il-3815', 'il-1366', 'osm-n2266238822', 'il-3762', 'il-3767', 'il-166', 'il-3749',
  'il-4006', 'il-751', 'il-812', 'il-3709', 'il-2033', 'osm-n1320755288', 'osm-n6333262058',
  'il-3611', 'il-3564', 'il-3574', 'il-1064', 'il-607', 'il-3795', 'il-3569',
  'il-3763', 'il-1063', 'il-1137', 'il-609',
]);
const itimPrintedTerrainSet = new Map([
  ['ofakim', 4], ['netivot', 2], ['dimona', 55], ['il-709', 4], ['il-99', 35],
]);
const itimRiseExclusions = new Map([...itimPrintedRise, ['il-1098', 2]]);
const eliyahuCalibratedCities = new Set(['jerusalem', 'tel-aviv', 'haifa', 'tiberias', 'ashdod']);

export function itimReferenceHorizonRule(locationId, morning) {
  const distance = (morning ? itimPrintedRise : itimPrintedTerrainSet).get(locationId);
  if (distance !== undefined) return `terrain-optical:${distance}`;
  return !morning && itimPrintedElevatedSet.has(locationId) ? 'elevated' : 'flat';
}

// Approximate the effective horizons from the first 24 rows of the Maor audit.
// The first-light time taken from Bikkurei Yosef is independent of this calibration.
const maorOffsets = new Map([
  ['jerusalem', { rise: -50, set: -15 }],
  ['tel-aviv', { rise: -45, set: 20 }],
  ['haifa', { rise: -85, set: 90 }],
  ['beer-sheva', { rise: 0, set: -15 }],
]);
const skyviewElevatedSunset = new Set(['jerusalem', 'beit-shemesh', 'beitar', 'modiin-illit']);

function horizonRules(rule, sun, morning, location, localHorizon, day) {
  if (rule === 'itim-dictionary-rise' || rule === 'itim-dictionary-set') {
    rule = itimReferenceHorizonRule(location.id, rule === 'itim-dictionary-rise');
  }
  const [mode, value] = rule.split(':');
  const key = morning ? 'rise' : 'set';
  const degrees = Number(value);
  if (mode === 'elevated-at') return sun.atElevation(Number(value), morning);
  if (mode === 'flat-offset') return at(sun[key], Number(value) * 1000);
  if (mode === 'itim-rbs-g-set') return sun.set;
  if (mode === 'jerusalem-moab') return location.id === 'jerusalem' ? sun.visible(jerusalemMoabExclusion, true, true) : null;
  if (mode === 'itim-rise') return sun.visible(itimRiseExclusions.get(location.id) ?? 25, morning, true);
  if (mode === 'itim-set') return location.id === 'tel-aviv' ? sun.set : sun.setHigh;
  if (mode === 'skyview-set') return skyviewElevatedSunset.has(location.id) ? sun.setHigh : sun.set;
  if (mode === 'maor-horizon') return at(sun[key + 'High'], (maorOffsets.get(location.id)?.[key] ?? 0) * 1000);
  if (mode === 'eliyahu-online-horizon') return localHorizon('online')[key];
  if (mode === 'visible-or-flat') return sun.visible(0, morning, true) ?? sun[key];
  if (mode === 'angle') return morning ? sun.am(degrees) : sun.pm(degrees);
  if (mode === 'apparent') return morning ? sun.apparentAm(0) : sun.apparentPm(0);
  if (mode === 'terrain' || mode === 'terrain-optical') return sun.visible(degrees, morning, mode === 'terrain-optical');
  if (mode === 'itim-rbs-g') return location.id === 'beit-shemesh'
    ? itimBetShemeshRise(day, location.tz) : sun.visible(2, morning);
  if (mode === 'eliyahu-horizon' || mode === 'eliyahu-source-horizon') return localHorizon(mode === 'eliyahu-horizon')[key];
  return mode === 'elevated' || (mode === 'local-set' && location.id !== 'bnei-brak')
    ? sun[key + 'High'] : sun[key];
}

function eliyahuHorizon(sun, day, location, usePrintedEdition) {
  return (location.id === 'ashdod' ? eliyahuAshdodHorizon(day, location, usePrintedEdition)
    : eliyahuCityHorizon(day, location, usePrintedEdition)) ??
    { rise: sun.riseHigh, set: sun.setHigh };
}

function eliyahuOnlineHorizon(sun, location) {
  if (!location.israel) return { rise: sun.riseHigh, set: sun.setHigh };
  return {
    rise: sun.visible(3, true, true) ?? sun.riseHigh,
    set: sun.visible(3, false, true) ?? sun.setHigh,
  };
}

export function profileTimes(settings, sun, day, location) {
  let calibration;
  let horizon;
  let sourceHorizon;
  let onlineHorizon;
  const jerusalem = location.id === 'jerusalem';
  const calibrated = () => calibration ??= eliyahuJerusalemCalibration(sun, day);
  const localHorizon = usePrintedEdition => usePrintedEdition === 'online' && !eliyahuCalibratedCities.has(location.id)
    ? (onlineHorizon ??= eliyahuOnlineHorizon(sun, location))
    : usePrintedEdition
    ? (horizon ??= jerusalem ? calibrated() : eliyahuHorizon(sun, day, location, true))
    : (sourceHorizon ??= eliyahuHorizon(sun, day, location, false));
  const rise = horizonRules(settings.rise, sun, true, location, localHorizon, day);
  const set = horizonRules(settings.set, sun, false, location, localHorizon, day);
  const baseRise = settings.daylightRise === 'displayed-horizon' ? rise :
    horizonRules(settings.daylightRise, sun, true, location, localHorizon, day);
  const baseSet = settings.daylightSet === 'displayed-horizon' ? set :
    horizonRules(settings.daylightSet, sun, false, location, localHorizon, day);
  const daylight = hour(rise, set);
  const baseHour = hour(baseRise, baseSet);
  const flatHour = hour(sun.rise, sun.set);
  let midnight = Number.isFinite(sun.noon) && Number.isFinite(sun.nextNoon) ? (sun.noon + sun.nextNoon) / 2 : null;
  if (settings.midnight === 'flat-mid-plus-12') {
    midnight = at(hours(sun.rise, sun.set, 6), dayMilliseconds / 2);
  } else if (settings.midnight === 'base-mid-plus-12') {
    midnight = at(hours(baseRise, baseSet, 6), dayMilliseconds / 2);
  } else if (settings.midnight !== 'transits-mid') {
    const nextDate = day.date + dayMilliseconds;
    const nextDay = { date: nextDate, iso: new Date(nextDate).toISOString().slice(0, 10) };
    const nextSun = solarDay(nextDay.iso, location);
    const nextLocalHorizon = usePrintedEdition => usePrintedEdition === 'online' && !eliyahuCalibratedCities.has(location.id)
      ? eliyahuOnlineHorizon(nextSun, location)
      : usePrintedEdition && jerusalem
        ? eliyahuJerusalemCalibration(nextSun, nextDay) : eliyahuHorizon(nextSun, nextDay, location, usePrintedEdition);
    const [, angle] = settings.midnight.split(':');
    midnight = angle === undefined
      ? hours(set, horizonRules(settings.rise, nextSun, true, location, nextLocalHorizon, nextDay), 6)
      : hours(sun.pm(Number(angle)), nextSun.am(Number(angle)), 6);
  }
  const values = { rise, set, midnight };
  function boundaryTime(key, morning) {
    const [mode, value] = settings[key].split(':');
    const amount = Number(value);
    const sign = morning ? -1 : 1;
    const anchor = morning ? rise : set;
    const flat = morning ? sun.rise : sun.set;
    switch (mode) {
      case 'horizon': return anchor;
      case 'angle': return morning ? sun.am(amount) : sun.pm(amount);
      case 'chabad-dawn': {
        const dawn = sun.am(amount);
        const trueRise = sun.am(1.583);
        if (dawn !== null || trueRise === null) return dawn;
        const previousIso = new Date(day.date - dayMilliseconds).toISOString().slice(0, 10);
        return hours(solarDay(previousIso, location).pm(1.583), trueRise, 6);
      }
      case 'from-apparent': return morning ? sun.apparentAm(amount) : sun.apparentPm(amount);
      case 'fixed-horizon': return fixed(anchor, sign * amount);
      case 'fixed-flat': return fixed(flat, sign * amount);
      case 'itim-kisse-dawn': return location.id === 'amsterdam' ? fixed(sun.rise, -90) : sun.am(16);
      case 'fixed-base': return fixed(morning ? baseRise : baseSet, sign * amount);
      case 'itim-rt-shabbat': return fixed(location.id === 'tel-aviv' ? sun.set : sun.setHigh, 72);
      case 'itim-dictionary-rt': {
        if (location.id === 'london') return fixed(sun.set, 74);
        if (location.id !== 'manchester') return fixed(set, 72);
        const fixedRt = fixed(sun.set, 72);
        const angularRt = sun.pm(8);
        return angularRt === null || fixedRt === null ? null : Math.max(fixedRt, angularRt);
      }
      case 'seasonal-horizon': return at(anchor, sign * daylight * amount / 60);
      case 'seasonal-flat': return at(flat, sign * flatHour * amount / 60);
      case 'seasonal-base': return at(morning ? baseRise : baseSet, sign * baseHour * amount / 60);
      case 'max-base-offset': return at(morning ? baseRise : baseSet, sign * amount * Math.max(MINUTE, baseHour / 60));
      case 'later-flat-offset': return at(sun.set, amount * Math.max(MINUTE, flatHour / 60));
      case 'seasonal-from-set': return at(set, baseHour * amount / 60);
      case 'after-dawn': return fixed(values.dawn, amount);
      case 'seasonal-after-dawn': return at(values.dawn, baseHour * amount / 60);
      case 'ateret-end': return fixed(set, location.israel ? 25 : 40);
      case 'local-tallit': return sun.am(['modiin-illit', 'zichron'].includes(location.id) ? 10.5 : 11.5);
      case 'yeshiva-tallit': return (location.israel ? fixed(sun.visible(0, true, true), -45) : null) ?? sun.am(11.5);
      case 'eliyahu-dawn': return fixed(at(rise, -1.5 * daylight), jerusalem ? calibrated().dawnCorrection : 0);
      case 'eliyahu-tallit': return jerusalem ? fixed(rise, -calibrated().tallitMinutes) : at(rise, -1.11 * daylight);
      case 'eliyahu-night': return jerusalem ? fixed(set, calibrated().nightMinutes) : set === null ? null : sun.pm(6.4);
      case 'eliyahu-source-night': return jerusalem ? fixed(set, eliyahuJerusalemNightMinutes(day)) : sun.pm(6.5);
      case 'eliyahu-havdalah': return jerusalem ? fixed(set, calibrated().havdalahMinutes) : set === null ? null : sun.pm(8.5);
      case 'eliyahu-kippur': return jerusalem || location.israel ? fixed(set, jerusalem ? 40 : 35) : values.havdalah;
      default: return values[mode];
    }
  }
  for (const key of ['dawn', 'dawn90', 'tallit', 'night', 'rt', 'havdalah', 'havdalahRt', 'fast', 'longFast', 'fastStart']) {
    values[key] = boundaryTime(key, morningFields.has(key));
  }
  const festivalEnd = boundaryTime('festival-end', false);
  const regularEnd = day.shabbat || day.kind !== 'holy' ? values.havdalah : festivalEnd;
  const sacredEnd = day.yomKippur ? boundaryTime('kippur', false) : regularEnd;
  const lightingRule = settings['festival-lighting'];
  values.afterDarkLighting = lightingRule === 'sacred-end' ? sacredEnd :
    lightingRule === 'festival-end' ? festivalEnd : boundaryTime('festival-lighting', false);
  values.havdalah = sacredEnd;
  const beforeSunset = key => {
    const [mode, amount] = settings[key].split(':');
    if (mode === 'before-set' || mode === 'before-flat') {
      return fixed(mode === 'before-flat' ? sun.set : set, -Number(amount));
    }
    return boundaryTime(key, false);
  };
  const candle = candleRule(settings.candles, location);
  const candleSunset = candle.elevation !== undefined ? sun.atElevation(candle.elevation, false)
    : candle.anchor === 'flat' ? sun.set : candle.anchor === 'elevated' ? sun.setHigh : set;
  values.candleLighting = fixed(candleSunset, -candle.minutes);
  values.fastEvening = day.kippurTomorrow
    ? (settings.kippurStart === 'candles' ? values.candleLighting : beforeSunset('kippurStart'))
    : beforeSunset('fastEvening');
  const morning = [boundaryTime('morningStart', true), boundaryTime('morningEnd', false)];
  const afternoon = [boundaryTime('afternoonStart', true), boundaryTime('afternoonEnd', false)];
  const noon = {
    transit: sun.noon,
    'morning-mid': hours(...morning, 6),
    'daylight-mid': hours(rise, set, 6),
    'base-mid': hours(baseRise, baseSet, 6),
    'flat-mid': hours(sun.rise, sun.set, 6),
  }[settings.noon];
  values.noon = noon;
  const rangeTime = (key, count) => {
    const bounds = settings[key] === 'custom-range'
      ? [boundaryTime(key + 'Start', true), boundaryTime(key + 'End', false)]
      : { 'morning-range': morning, 'afternoon-range': afternoon, 'daylight-range': [baseRise, baseSet] }[settings[key]];
    return hours(...bounds, count);
  };
  const [minchaMode, minchaOffset] = settings.mincha.split(':');
  const fixedMincha = fixed(noon, Number(minchaOffset));
  values.mincha = minchaMode === 'custom-range' ? rangeTime('mincha', 6.5) : hours(...afternoon, 6.5);
  if (minchaMode === 'fixed-noon') values.mincha = fixedMincha;
  const seasonalMincha = {
    'later-daylight': () => at(noon, daylight / 2),
    'later-flat': () => hours(sun.rise, sun.set, 6.5),
    'later-base': () => hours(baseRise, baseSet, 6.5),
    'later-base-noon': () => at(noon, baseHour * Number(minchaOffset) / 60),
  }[minchaMode];
  if (seasonalMincha) {
    const seasonal = seasonalMincha();
    values.mincha = seasonal === null || fixedMincha === null ? null : Math.max(fixedMincha, seasonal);
  }
  const isCalibratedHorizon = mode => mode === 'eliyahu-horizon' || mode === 'eliyahu-online-horizon';
  const calibratedJerusalem = jerusalem && isCalibratedHorizon(settings.rise) && isCalibratedHorizon(settings.set);
  const calibratedMorning = calibratedJerusalem && settings.dawn === 'eliyahu-dawn' && settings.night === 'eliyahu-night' &&
    settings.morningStart === 'dawn' && settings.morningEnd === 'night';
  values.shema = rangeTime('shema', 3);
  values.tefila = fixed(rangeTime('tefila', 4), calibratedMorning && settings.tefila === 'morning-range' ? -1 / 3 : 0);
  const calibratedComparison = calibratedJerusalem && settings.daylightRise === 'displayed-horizon' &&
    settings.daylightSet === 'displayed-horizon';
  values.graShema = fixed(hours(baseRise, baseSet, 3), calibratedComparison ? -1 / 4 : 0);
  values.graTefila = fixed(hours(baseRise, baseSet, 4), calibratedComparison ? -1 / 3 : 0);
  const morningUsesHorizon = settings.morningStart === 'horizon' || settings.morningEnd === 'horizon' ||
    (settings.morningStart === tanyaTrueHorizon && settings.morningEnd === tanyaTrueHorizon);
  const mgaBounds = morningUsesHorizon ? [fixed(baseRise, -72), fixed(baseSet, 72)] : morning;
  values.mgaShema = hours(...mgaBounds, 3);
  values.mgaTefila = hours(...mgaBounds, 4);
  for (const [key, count] of [['musaf', 7], ['minchaSmall', 9.5], ['plag', 10.75]]) {
    const [mode, amount] = settings[key].split(':');
    if (mode === 'eliyahu-afternoon') {
      const correction = calibratedJerusalem && settings.dawn === 'eliyahu-dawn' && settings.night === 'eliyahu-night' &&
        settings.afternoonStart === 'dawn' && settings.afternoonEnd === 'night'
        ? (key === 'plag' ? .5 : calibrated().minchaCorrection) : 0;
      values[key] = fixed(hours(...afternoon, count), correction);
    } else if (mode === 'afternoon-until-set') {
      const time = hours(...afternoon, count);
      values[key] = Number.isFinite(set) && time !== null && time <= set ? time : null;
    } else if (mode === 'plag-night' || mode === 'plag-night-fixed' || mode === 'plag-base-night') {
      const basis = { 'plag-night': daylight / 60, 'plag-base-night': baseHour / 60, 'plag-night-fixed': MINUTE };
      values[key] = at(values.night, -Number(amount) * basis[mode]);
    } else {
      values[key] = rangeTime(key, count);
    }
  }
  if (day.chametz || day.chametzEat || day.chametzBurn) {
    values.chametzEat = day.chametzEat === false ? null : fixed(rangeTime('chametzEat', 4),
      calibratedMorning && settings.chametzEat === 'morning-range' ? -1 / 3 : 0);
    values.chametzBurn = day.chametzBurn === false ? null : rangeTime('chametzBurn', 5);
  }
  return values;
}

export function candleRule(rule, location) {
  const [mode, amount] = rule.split(':');
  const cityId = location.cityId ?? location.id;
  const siteMinutes = mode === 'itim-kisse-candles' ? (['jerusalem', 'gush-etzion'].includes(cityId) ? 40 : 20)
    : mode === 'eliyahu-candles' && cityId !== 'custom' ? (cityId === 'jerusalem' ? 40 : 30) : location.candles;
  const minutes = amount === undefined ? location.candleOverride ?? siteMinutes : Number(amount);
  return {
    anchor: mode.endsWith('-flat') ? 'flat' : mode.endsWith('-elevated') || mode === 'itim-rbs-candles' ? 'elevated' : 'profile',
    elevation: mode === 'itim-rbs-candles' && location.id === 'beit-shemesh' ? 250 : undefined,
    minutes: mode === 'default-candles' ? location.candleOverride ?? minutes : minutes,
  };
}
