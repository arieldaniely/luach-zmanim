import { MINUTE } from './solar.mjs';

const DAY = 24 * 60 * MINUTE;

function seasonalMinutes(angle, [mean, ...coefficients]) {
  return coefficients.reduce((value, coefficient, index) => {
    const term = (Math.floor(index / 2) + 1) * angle;
    return value + coefficient * (index % 2 === 0 ? Math.cos(term) : Math.sin(term));
  }, mean);
}

// These low-order seasonal curves approximate the printed Jerusalem horizon.
// The coefficients were fitted on two out of three dates in the 5783 edition.
const sunriseOffset = [-3.694, .24, .469, -.459, -.066];
const sunsetOffset = [2.75, .595, -.948, .239, .192];
const havdalahOffset = [36.381, -2.202, .396, 1.536, -.38, -.381, .373];

function nightfallMinutes(month, day) {
  if (month === 5) return day <= 15 ? 26 : 27;
  if (month === 6) return 28;
  if (month === 7) return day <= 15 ? 28 : 27;
  if (month === 8 && day <= 15) return 26;
  return 25;
}

export function eliyahuJerusalem(sun, day) {
  const date = new Date(day.date);
  const year = date.getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1);
  const angle = 2 * Math.PI * (day.date - yearStart) / (Date.UTC(year + 1, 0, 1) - yearStart);
  const rise = sun.rise + MINUTE * seasonalMinutes(angle, sunriseOffset);
  const set = sun.set + MINUTE * seasonalMinutes(angle, sunsetOffset);
  const noon = (rise + set) / 2;
  const daylight = (set - rise) / 12;
  const dawn = rise - 1.5 * daylight + MINUTE * seasonalMinutes(angle, [.196, -.294, .268]);
  const springDays = (day.date - Date.UTC(year, 1, 15)) / DAY;
  const autumnDays = (day.date - Date.UTC(year, 7, 15)) / DAY;
  const tallitMinutes = Math.min(75, Math.max(60, 60 + springDays / 5), Math.max(60, 75 - autumnDays / 5));
  const night = set + MINUTE * nightfallMinutes(date.getUTCMonth() + 1, date.getUTCDate());
  const seasonalHour = (night - dawn) / 12;
  const havdalah = set + MINUTE * (day.yomKippur ? 40 : seasonalMinutes(angle, havdalahOffset));
  return {
    rise, set, noon, dawn, tallit: rise - MINUTE * tallitMinutes,
    night, fast: night, havdalah, rt: set + 72 * MINUTE, candleMinutes: 40,
    morningStart: dawn, morningEnd: night,
    tefila: dawn + 4 * seasonalHour - MINUTE / 3,
    graShema: rise + 3 * daylight - MINUTE / 4,
    graTefila: rise + 4 * daylight - MINUTE / 3,
    mincha: noon + 30 * MINUTE,
    minchaSmall: night - 2.5 * seasonalHour + MINUTE * seasonalMinutes(angle, [.305, .251, .047, -.492, .11]),
    plag: night - 1.25 * seasonalHour + .5 * MINUTE,
  };
}
