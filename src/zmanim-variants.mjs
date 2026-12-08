import { MINUTE } from './solar.mjs';
import { lunarHorizonContact } from './lunar-horizon.mjs';
import { horizonDistances } from './terrain-horizon.mjs';
import { jerusalemMoabExclusion } from './profile-rules.mjs';

const offset = (value, minutes) => Number.isFinite(value) && Number.isFinite(minutes) ? value + minutes * MINUTE : null;
const hour = (start, end) => Number.isFinite(start) && Number.isFinite(end) && end > start
  ? (end - start) / (12 * MINUTE) : NaN;
const atHour = (start, end, count) => offset(start, hour(start, end) * count);
const laterOf = (a, b) => Number.isFinite(a) && Number.isFinite(b) ? Math.max(a, b) : null;
const twilightAt = (sun, key, geometric, morning) => {
  const relative = sun.communityTwilight?.[key];
  if (relative !== undefined) return morning ? sun.apparentAm(relative) : sun.apparentPm(relative);
  return morning ? sun.am(geometric) : sun.pm(geometric);
};
const variants = [];
function variant(id, name, group, calculate, options = {}) {
  variants.push({ id, name, group, calculate, ...options });
}

const dawn = 'עלות השחר';
const tallit = 'טלית ותפילין';
const horizon = 'נץ ושקיעה';
const prayer = 'קריאת שמע ותפילה';
const afternoon = 'מנחה ופלג המנחה';
const night = 'צאת הכוכבים ולילה';

for (const [minutes, degrees] of [[72, 16], [90, 19.75], [120, 25.9]]) {
  variant('dawn-angle-' + minutes, 'עלות · ' + minutes + ' במעלות (' + degrees + '°)', dawn,
    sun => twilightAt(sun, 'dawn' + minutes + 'Minutes', degrees, true));
  variant('dawn-fixed-' + minutes, 'עלות · ' + minutes + ' דקות קבועות', dawn, sun => offset(sun.rise, -minutes));
  variant('dawn-seasonal-' + minutes, 'עלות · ' + minutes + ' דקות זמניות', dawn,
    sun => offset(sun.rise, -hour(sun.rise, sun.set) * minutes / 60));
}
variant('dawn-visible-72', 'עלות · 72 דקות לפני הנץ הנראה', dawn, sun => offset(sun.visible(0, true, true), -72),
  { terrain: true, terrainCutoffs: [0] });
for (const degrees of [18, 14, 12]) {
  variant('dawn-degrees-' + degrees, 'עלות · ' + degrees + '°', dawn, sun => sun.am(degrees));
}
variant('dawn-angle-16-02', 'עלות · 16.02°', dawn, sun => sun.am(16.02));
for (const degrees of [13.5, 11.5, 11, 10.5, 8.5]) {
  variant('tallit-angle-' + degrees, 'משיכיר · ' + degrees + '°', tallit,
    sun => sun.am(degrees === 11.5 ? sun.communityTwilight?.tallit ?? degrees : degrees));
}
for (const minutes of [60, 52, 48, 35]) {
  variant('tallit-fixed-' + minutes, 'משיכיר · ' + minutes + ' דקות לפני נץ מישורי', tallit, sun => offset(sun.rise, -minutes));
}
variant('tallit-manchester', 'משיכיר · מנצ׳סטר (12° ועוד 15 דקות)', tallit, sun => offset(sun.am(12), 15));
variant('tallit-dawn-72', 'משיכיר · 6 דקות אחרי עלות 72 זמניות', tallit,
  sun => offset(sun.rise, 6 - hour(sun.rise, sun.set) * 1.2));
variant('rise-flat', 'נץ מישורי', horizon, sun => sun.rise);
variant('rise-elevated', 'נץ · תיקון גובה גאומטרי', horizon, sun => sun.riseHigh);
variant('rise-moab', 'נץ מעל הרי מואב · ירושלים (ניכוי הרים עד 25 ק״מ)', horizon,
  sun => sun.visible(jerusalemMoabExclusion, true, true),
  { terrain: true, terrainCutoffs: [jerusalemMoabExclusion], locationId: 'jerusalem' });
variant('set-flat', 'שקיעה מישורית', horizon, sun => sun.set);
variant('set-elevated', 'שקיעה · תיקון גובה גאומטרי', horizon, sun => sun.setHigh);
for (const distance of [0.2, 0.5, ...horizonDistances]) {
  variant('rise-visible-' + distance, 'נץ נראה · ' + (distance ? 'ניכוי ' + distance + ' ק״מ' : 'ללא ניכוי'),
    horizon, sun => sun.visible(distance, true, true), { terrain: true, terrainCutoffs: [distance] });
}
for (const distance of [0.2, 0.5, ...horizonDistances]) {
  variant('set-visible-' + distance, 'שקיעה נראית · ' + (distance ? 'ניכוי ' + distance + ' ק״מ' : 'ללא ניכוי'),
    horizon, sun => sun.visible(distance, false, true), { terrain: true, terrainCutoffs: [distance] });
}

for (const [name, count] of [['shema', 3], ['tefila', 4]]) {
  const label = count === 3 ? 'סוף קריאת שמע' : 'סוף תפילה';
  variant(name + '-strict-mga', label + ' · מג״א (19.75°–6.45°)', prayer,
    sun => atHour(twilightAt(sun, 'dawn90Minutes', 19.75, true), sun.pm(sun.communityTwilight?.night ?? 6.45), count));
  for (const [minutes, degrees] of [[72, 16], [90, 19.75]]) {
    const key = 'dawn' + minutes + 'Minutes';
    variant(name + '-mga-' + minutes, label + ' · מג״א ' + minutes + ' במעלות', prayer,
      sun => atHour(twilightAt(sun, key, degrees, true), twilightAt(sun, key, degrees, false), count));
  }
  variant(name + '-gra-flat', label + ' · הגר״א במישור', prayer, sun => atHour(sun.rise, sun.set, count));
}
variant('solar-noon', 'חצות שמשי', afternoon, sun => sun.noon);
variant('mincha-later', 'מנחה גדולה · המאוחר מבין 30 דקות קבועות ו־6.5 שעות זמניות', afternoon, sun => {
  const seasonal = atHour(sun.rise, sun.set, 6.5);
  return laterOf(seasonal, offset(sun.noon, 30));
});
variant('mincha-gra-flat', 'מנחה קטנה · הגר״א במישור', afternoon, sun => atHour(sun.rise, sun.set, 9.5), { root: 'minchaSmall' });
variant('plag-gra-flat', 'פלג המנחה · הגר״א במישור', afternoon, sun => atHour(sun.rise, sun.set, 10.75));
variant('plag-ben-ish-hai', 'פלג המנחה · בן איש חי, מנץ מישורי עד 6.45°', afternoon,
  sun => atHour(sun.rise, sun.pm(sun.communityTwilight?.night ?? 6.45), 10.75));
variant('plag-mga-strict', 'פלג המנחה · מתחילת 19.75° עד צאת 6.45°', afternoon,
  sun => atHour(twilightAt(sun, 'dawn90Minutes', 19.75, true), sun.pm(sun.communityTwilight?.night ?? 6.45), 10.75));

variant('meal-before-maariv', 'סוף סעודה לפני ערבית · 30 דקות לפני צאת 13.5 במעלות', night,
  sun => offset(twilightAt(sun, 'night13AndHalfMinutes', 3.65, false), -30));
variant('night-gaonim', 'צאת הגאונים · 18 במעלות (4.61°)', night,
  sun => twilightAt(sun, 'gaonim18Minutes', 4.61, false));
variant('night-645', 'צאת · 6.45°', night, sun => sun.pm(sun.communityTwilight?.night ?? 6.45));
variant('night-angle-3-65', 'צאת · 3.65°', night, sun => sun.pm(3.65));
variant('night-fixed-20', 'צאת · 20 דקות מהשקיעה המישורית', night, sun => offset(sun.set, 20));
variant('rt-angle-16', 'רבנו תם · 16°', night, sun => sun.pm(16));
variant('rt-elevated-72', 'רבנו תם · 72 דקות משקיעה בתיקון גובה', night, sun => offset(sun.setHigh, 72));
variant('gra-hour', 'אורך שעה זמנית · הגר״א במישור', afternoon,
  sun => Number.isFinite(hour(sun.rise, sun.set)) ? hour(sun.rise, sun.set) : null, { duration: true });
variant('middle-watch', 'אמצע משמרת הלילה השנייה · חצות', night,
  sun => sun.noon === null || sun.nextNoon === null ? null : (sun.noon + sun.nextNoon) / 2);


const sabbath = 'שבת ומועדים';
const durations = 'אורך שעה זמנית';
const lunar = 'זריחת הירח ושקיעתו';
const candleDay = day => day.candles;
const sacredEnd = day => day.havdalah;
const fastEnd = day => day.kind === 'fast' || day.kind === 'longFast' || day.yomKippur;
const fastEve = day => day.fastTomorrow || day.kippurTomorrow;

const dayBoundaries = [
  ['flat', 'נץ ושקיעה במישור', sun => [sun.rise, sun.set]],
  ['elevated', 'נץ ושקיעה בתיקון גובה', sun => [sun.riseHigh, sun.setHigh]],
  ...[72, 90, 120].flatMap(minutes => [
    ['fixed-' + minutes, minutes + ' דקות קבועות משני הצדדים', sun => [offset(sun.rise, -minutes), offset(sun.set, minutes)]],
    ['seasonal-' + minutes, minutes + ' דקות זמניות משני הצדדים', sun => {
      const extension = hour(sun.rise, sun.set) * minutes / 60;
      return [offset(sun.rise, -extension), offset(sun.set, extension)];
    }],
  ]),
  ...[16, 16.1, 19.75, 25.9].map(angle =>
    ['angle-' + angle, angle + '° משני הצדדים', sun => [sun.am(angle), sun.pm(angle)]]),
  ...[12, 16, 19.75].flatMap(start => [3.65, 4.61, 6.45, 8.5].map(end =>
    ['asymmetric-' + start + '-' + end, 'עלות ' + start + '° עד צאת ' + end + '°',
      sun => [sun.am(start), sun.pm(end)]])),
  ...[72, 90].flatMap(minutes => [3.65, 4.61, 6.45].map(angle =>
    ['seasonal-dawn-' + minutes + '-angle-' + angle,
      'עלות ' + minutes + ' דקות זמניות עד צאת ' + angle + '°',
      sun => [offset(sun.rise, -hour(sun.rise, sun.set) * minutes / 60), sun.pm(angle)]])),
  ['seasonal-twilight', 'עלות 72 זמניות עד צאת 13.5 זמניות', sun => {
    const unit = hour(sun.rise, sun.set) / 60;
    return [offset(sun.rise, -72 * unit), offset(sun.set, 13.5 * unit)];
  }],
  ['sunrise-twilight', 'נץ מישורי עד צאת 13.5 זמניות', sun =>
    [sun.rise, offset(sun.set, hour(sun.rise, sun.set) * 13.5 / 60)]],
];

const dayTimes = [
  ['shema', 'סוף קריאת שמע', prayer, 3],
  ['tefila', 'סוף תפילת שחרית', prayer, 4],
  ['chametzEat', 'סוף אכילת חמץ', sabbath, 4, day => day.chametzEat],
  ['chametzBurn', 'סוף ביעור חמץ', sabbath, 5, day => day.chametzBurn],
  ['immersion', 'טבילה בערב שבת וחג', sabbath, 5, candleDay],
  ['noon', 'חצות היום', afternoon, 6],
  ['mincha', 'מנחה גדולה', afternoon, 6.5],
  ['musaf', 'סוף שבע שעות למוסף', afternoon, 7],
  ['meal', 'סוף סעודת ערב שבת וחג', sabbath, 9, candleDay],
  ['minchaSmall', 'מנחה קטנה', afternoon, 9.5],
  ['plag', 'פלג המנחה', afternoon, 10.75],
];
for (const [basis, description, bounds] of dayBoundaries) {
  for (const [root, title, group, count, applies] of dayTimes) {
    if (basis === 'flat' && ['shema', 'tefila', 'minchaSmall', 'plag'].includes(root)) continue;
    if (root === 'shema' || root === 'tefila') {
      if (['angle-16', 'angle-19.75', 'asymmetric-19.75-6.45'].includes(basis)) continue;
    }
    variant(root + '-day-' + basis, title + ' · ' + description, group,
      sun => atHour(...bounds(sun), count), { root, title, applies });
  }
  if (basis !== 'flat') {
    variant('hour-day-' + basis, 'אורך שעה זמנית · ' + description, durations,
      sun => hour(...bounds(sun)), { root: 'gra-hour', duration: true });
  }
}

const observers = [
  ['flat', 'משקיעה מישורית', sun => sun.set, false],
  ['elevated', 'משקיעה בתיקון גובה', sun => sun.setHigh, false],
  ['visible', 'משקיעה נראית', sun => sun.visible(0, false, true), true],
];
for (const distance of [0.2, 0.5, ...horizonDistances.filter(value => value > 0)]) {
  for (const [root, title, minutes, applies] of [
    ['candles', 'הדלקת נרות', -20, candleDay],
    ['havdalah', 'צאת שבת וחג', 30, sacredEnd],
    ['havdalahRt', 'צאת שבת וחג · רבנו תם', 72, sacredEnd],
    ['shofar', 'שופר במוצאי יום כיפור', 21, day => day.yomKippur],
  ]) {
    const interval = minutes < 0 ? Math.abs(minutes) + ' דקות לפני' : minutes + ' דקות אחרי';
    variant(root + '-terrain-' + distance, title + ' · ' + interval + ' שקיעה בניכוי ' + distance + ' ק״מ', sabbath,
      sun => offset(sun.visible(distance, false, true), minutes), { root, title, applies, terrain: true, terrainCutoffs: [distance] });
  }
}
for (const [basis, description, sunset, terrain] of observers) {
  for (const [root, title, amounts, applies] of [
    ['night', 'צאת הכוכבים', [13.5, 15, 16.875, 18, 21, 25, 30, 40], undefined],
    ['rt', 'רבנו תם', [72, 74, 76, 90, 120], undefined],
    ['candles', 'הדלקת נרות', [-15, -18, -20, -22, -23, -25, -30, -40], candleDay],
    ['havdalah', 'צאת שבת וחג', [30, 35, 40, 45, 50, 60], sacredEnd],
    ['havdalahRt', 'צאת שבת וחג · רבנו תם', [72, 74, 76, 90], sacredEnd],
    ['fastEvening', 'תחילת צום בערב', [0], fastEve],
    ['fastEnd', 'סיום צום', [18, 20, 25, 30], fastEnd],
    ['immersion', 'טבילה בערב שבת וחג', [-60], candleDay],
    ['close-shops', 'סגירת חנויות בערב שבת וחג', [-45, -60], candleDay],
    ['shofar', 'שופר במוצאי יום כיפור', [21, 30], day => day.yomKippur],
  ]) {
    for (const minutes of amounts) {
      if (basis === 'elevated' && root === 'rt' && minutes === 72) continue;
      const label = title + ' · ' + (minutes < 0 ? Math.abs(minutes) + ' דקות לפני ' + description.replace(/^מ/, '')
        : minutes === 0 ? description.replace(/^מ/, '') : minutes + ' דקות ' + description);
      variant(root + '-offset-' + basis + '-' + minutes, label, applies ? sabbath : night,
        sun => offset(sunset(sun), minutes), { root, title, applies, terrain, ...(terrain && { terrainCutoffs: [0] }) });
    }
  }
}
for (const angle of [3.65, 4.2, 4.37, 4.61, 5.28, 6.15, 6.45, 7.0833, 7.5, 8, 8.5, 9.28, 10.59]) {
  for (const [root, title, applies] of [
    ['night', 'צאת הכוכבים'], ['fastEnd', 'סיום צום', fastEnd],
    ['havdalah', 'צאת שבת וחג', sacredEnd],
  ]) {
    if (root === 'night' && [3.65, 4.61, 6.45, 8.5, 9.28].includes(angle)) continue;
    variant(root + '-degrees-' + angle, title + ' · ' + angle + '°', applies ? sabbath : night,
      sun => sun.pm(angle), { root, applies });
  }
}
for (const minutes of [13.5, 16.875, 18, 21, 30, 72, 90, 120]) {
  const root = minutes >= 72 ? 'rt' : 'night';
  variant(root + '-seasonal-' + minutes, (root === 'rt' ? 'רבנו תם' : 'צאת הכוכבים') + ' · ' +
    minutes + ' דקות זמניות מהשקיעה', night, sun => offset(sun.set, hour(sun.rise, sun.set) * minutes / 60), { root });
}
for (const angle of [16, 19.75, 25.9]) {
  variant('fastStart-degrees-' + angle, 'תחילת צום בבוקר · ' + angle + '°', sabbath,
    sun => sun.am(angle), { root: 'fastStart', applies: day => day.kind === 'fast' });
}
for (const angle of [6.45, 8.5, 9.28]) {
  variant('candles-after-dark-' + angle, 'הדלקת נרות אחרי החשכה · ' + angle + '°', sabbath,
    sun => sun.pm(angle), { root: 'candles', applies: day => day.candlesAfterDark });
}
for (const [count, label] of [[8, 'תחילת השעה התשיעית'], [9, 'סוף השעה התשיעית'], [10, 'סוף השעה העשירית']]) {
  variant('day-hour-' + count, label + ' · יום מישורי', afternoon,
    sun => atHour(sun.rise, sun.set, count), { root: 'day-hours', title: 'שעות היום' });
}
variant('set-previous-flat', 'השקיעה המישורית של אתמול', horizon, (sun, { solarAt }) => solarAt(-1).set, { root: 'set' });
variant('rise-next-flat', 'הנץ המישורי של מחר', horizon, (sun, { solarAt }) => solarAt(1).rise, { root: 'rise' });
variant('rise-later-terrain', 'נץ נראה · המאוחר בניכוי 2 או 5 ק״מ', horizon,
  sun => laterOf(sun.visible(2, true, true), sun.visible(5, true, true)),
  { root: 'rise', terrain: true, terrainCutoffs: [2, 5] });
variant('havdalahRt-later-flat', 'צאת שבת וחג · המאוחר מבין 72 דקות ו־8°', sabbath,
  sun => laterOf(offset(sun.set, 72), sun.pm(8)), { root: 'havdalahRt', applies: sacredEnd });
variant('midnight-solar', 'חצות הלילה · מעבר השמש התחתון', night,
  (sun, { solarAt }) => solarAt(1).solarMidnight, { root: 'midnight' });
variant('midnight-half-day', 'חצות הלילה · 12 שעות מחצות היום', night,
  sun => offset(sun.noon, 720), { root: 'midnight' });
for (const angle of [16, 19.75]) {
  variant('dawn-next-' + angle, 'עלות השחר של מחר · ' + angle + '°', dawn,
    (sun, { solarAt }) => solarAt(1).am(angle), { root: 'dawn' });
}
for (const [hours, label] of [[-2, 'שעתיים לפני חצות'], [2, 'שעתיים אחרי חצות'], [6, 'שש שעות אחרי חצות']]) {
  variant('night-watch-fixed-' + hours, label + ' · שעות קבועות', night,
    (sun, { solarAt }) => offset(solarAt(1).solarMidnight, hours * 60), { root: 'night-watch', title: 'משמרות הלילה' });
}
for (const minutes of [240, 360, 380, 480]) {
  variant('night-watch-offset-' + minutes, 'משמרות הלילה · ' + minutes + ' דקות מהשקיעה המישורית', night,
    sun => offset(sun.set, minutes), { root: 'night-watch', title: 'משמרות הלילה' });
}
for (const minutes of [13.5, 16.875, 18]) {
  variant('twilight-before-' + minutes, 'בין השמשות · ' + minutes + ' דקות לפני השקיעה', night,
    sun => offset(sun.set, -minutes), { root: 'twilight', title: 'בין השמשות' });
}
for (const [name, description, bounds] of [
  ['horizon', 'משקיעה עד נץ', (sun, next) => [sun.set, next.rise]],
  ...[3.65, 6.45, 16, 19.75].map(angle =>
    ['angle-' + angle, 'מצאת עד עלות ב־' + angle + '°', (sun, next) => [sun.pm(angle), next.am(angle)]]),
]) {
  for (const [root, title, count, applies] of [
    ['night-watch', 'סוף משמרת ראשונה', 4],
    ['midnight', 'חצות הלילה', 6],
    ['night-watch', 'סוף משמרת שנייה', 8],
    ['night-watch', 'סוף משמרת שלישית', 12],
    ['fourth-meal', 'סוף זמן סעודה רביעית', 4, day => day.shabbat && day.havdalah],
  ]) {
    variant(root + '-' + name + '-' + count, title + ' · ' + description, night,
      (sun, { solarAt }) => atHour(...bounds(sun, solarAt(1)), count),
      { root, title: root === 'night-watch' ? 'משמרות הלילה' : title, applies });
  }
  variant('night-hour-' + name, 'אורך שעה זמנית בלילה · ' + description, durations,
    (sun, { solarAt }) => hour(...bounds(sun, solarAt(1))), { duration: true, root: 'gra-hour' });
}

for (const [root, title, rising] of [['moonrise', 'זריחת הירח', true], ['moonset', 'שקיעת הירח', false]]) {
  for (const [horizonType, elevated] of [['flat', false], ['elevated', true]]) {
    for (const [dayType, hebrewDay] of [['civil', false], ['hebrew', true]]) {
      for (const [limb, illuminated] of [['full', false], ['lit', true]]) {
        const description = [elevated ? 'תיקון גובה' : 'אופק מישורי', hebrewDay ? 'משקיעה לשקיעה' : 'תאריך אזרחי',
          illuminated ? 'שפה מוארת' : 'מלוא הדסקה'].join(' · ');
        variant([root, horizonType, dayType, limb].join('-'), title + ' · ' + description, lunar,
          (sun, { date, location, solarAt }) => lunarHorizonContact(date, location, sun, hebrewDay ? solarAt(-1) : null,
            rising, elevated, hebrewDay, illuminated), { root, title });
      }
    }
  }
}
variant('moonrise-hoshana-rabbah', 'זריחת הירח בהושענא רבה · תיקון גובה', lunar,
  (sun, { date, location, solarAt }) => lunarHorizonContact(date, location, sun, solarAt(-1), true, true, true, false),
  { root: 'moonrise', title: 'זריחת הירח', applies: day => day.h?.month === 'Tishri' && day.h.day === 21 });

export const timeVariants = variants;
