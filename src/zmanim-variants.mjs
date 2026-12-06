import { MINUTE } from './solar.mjs';
import { horizonDistances } from './terrain-horizon.mjs';
import { jerusalemMoabExclusion } from './itim-horizons.mjs';

const offset = (value, minutes) => Number.isFinite(value) && Number.isFinite(minutes) ? value + minutes * MINUTE : null;
const hour = (start, end) => Number.isFinite(start) && Number.isFinite(end) && end > start
  ? (end - start) / (12 * MINUTE) : NaN;
const atHour = (start, end, count) => offset(start, hour(start, end) * count);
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
  variant('dawn-angle-' + minutes, 'עלות · ' + minutes + ' במעלות (' + degrees + '°)', dawn, sun => sun.am(degrees));
  variant('dawn-fixed-' + minutes, 'עלות · ' + minutes + ' דקות קבועות', dawn, sun => offset(sun.rise, -minutes));
  variant('dawn-seasonal-' + minutes, 'עלות · ' + minutes + ' דקות זמניות', dawn,
    sun => offset(sun.rise, -hour(sun.rise, sun.set) * minutes / 60));
}
variant('dawn-visible-72', 'עלות · 72 דקות לפני הנץ הנראה', dawn, sun => offset(sun.visible(0, true, true), -72), { terrain: true });
for (const degrees of [18, 14, 12]) {
  variant('dawn-degrees-' + degrees, 'עלות · ' + degrees + '°', dawn, sun => sun.am(degrees));
}
variant('dawn-itim-1602', 'עלות · עתים לבינה 16.02°', dawn, sun => sun.am(16.02));
for (const degrees of [13.5, 11.5, 11, 10.5, 8.5]) {
  variant('tallit-angle-' + degrees, 'משיכיר · ' + degrees + '°', tallit, sun => sun.am(degrees));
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
  sun => sun.visible(jerusalemMoabExclusion, true, true), { terrain: true, locationId: 'jerusalem' });
variant('set-flat', 'שקיעה מישורית', horizon, sun => sun.set);
variant('set-elevated', 'שקיעה · תיקון גובה גאומטרי', horizon, sun => sun.setHigh);
for (const distance of horizonDistances) {
  variant('rise-visible-' + distance, 'נץ נראה · ' + (distance ? 'ניכוי ' + distance + ' ק״מ' : 'ללא ניכוי'),
    horizon, sun => sun.visible(distance, true, true), { terrain: true });
}
variant('set-visible-2', 'שקיעה נראית · ניכוי 2 ק״מ', horizon, sun => sun.visible(2, false), { terrain: true });

for (const [name, count] of [['shema', 3], ['tefila', 4]]) {
  const label = count === 3 ? 'סוף קריאת שמע' : 'סוף תפילה';
  variant(name + '-strict-mga', label + ' · מג״א (19.75°–6.45°)', prayer,
    sun => atHour(sun.am(19.75), sun.pm(6.45), count));
  for (const [minutes, degrees] of [[72, 16], [90, 19.75]]) {
    variant(name + '-mga-' + minutes, label + ' · מג״א ' + minutes + ' במעלות', prayer,
      sun => atHour(sun.am(degrees), sun.pm(degrees), count));
  }
  variant(name + '-gra-flat', label + ' · הגר״א במישור', prayer, sun => atHour(sun.rise, sun.set, count));
}
variant('solar-noon', 'חצות שמשי', afternoon, sun => sun.noon);
variant('mincha-later', 'מנחה גדולה · המאוחר מבין 30 דקות קבועות ו־6.5 שעות זמניות', afternoon, sun => {
  const seasonal = atHour(sun.rise, sun.set, 6.5);
  const fixedNoon = offset(sun.noon, 30);
  return seasonal === null || fixedNoon === null ? null : Math.max(fixedNoon, seasonal);
});
variant('mincha-gra-flat', 'מנחה קטנה · הגר״א במישור', afternoon, sun => atHour(sun.rise, sun.set, 9.5));
variant('plag-gra-flat', 'פלג המנחה · הגר״א במישור', afternoon, sun => atHour(sun.rise, sun.set, 10.75));
variant('plag-ben-ish-hai', 'פלג המנחה · בן איש חי, מנץ מישורי עד 6.45°', afternoon,
  sun => atHour(sun.rise, sun.pm(6.45), 10.75));
variant('plag-mga-strict', 'פלג המנחה · מתחילת 19.75° עד צאת 6.45°', afternoon,
  sun => atHour(sun.am(19.75), sun.pm(6.45), 10.75));

// These are the depression angles of the published Itim LaBina columns.
variant('meal-before-maariv', 'סוף סעודה לפני ערבית · 30 דקות לפני צאת 13.5 במעלות', night,
  sun => offset(sun.pm(3.65), -30));
variant('night-gaonim', 'צאת הגאונים · 18 במעלות (4.61°)', night, sun => sun.pm(4.61));
variant('night-645', 'צאת · 6.45°', night, sun => sun.pm(6.45));
variant('night-itim-365', 'צאת · עתים לבינה 3.65°', night, sun => sun.pm(3.65));
variant('night-fixed-20', 'צאת · 20 דקות מהשקיעה המישורית', night, sun => offset(sun.set, 20));
variant('rt-angle-16', 'רבנו תם · 16°', night, sun => sun.pm(16));
variant('rt-elevated-72', 'רבנו תם · 72 דקות משקיעה בתיקון גובה', night, sun => offset(sun.setHigh, 72));
variant('gra-hour', 'אורך שעה זמנית · הגר״א במישור', afternoon,
  sun => Number.isFinite(hour(sun.rise, sun.set)) ? hour(sun.rise, sun.set) : null, { duration: true });
variant('middle-watch', 'אמצע משמרת הלילה השנייה · חצות', night,
  sun => sun.noon === null || sun.nextNoon === null ? null : (sun.noon + sun.nextNoon) / 2);

export const timeVariants = variants;
