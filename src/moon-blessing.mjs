import { dayNumber, hebrewDate, isoDate, offsetDay, yearMonths } from './calendar.mjs';

const day = offsetDay(0, 1);
const month = 29.5 * day + 793 * 3600000 / 1080;
const monthsBeforeTishrei = year => Math.floor((235 * year - 234) / 19);
// Molad Cheshvan 5783, converted from Jerusalem mean time to UTC by Hebcal.
const cheshvan5783 = Date.UTC(2022, 9, 25, 7, 23, 26, 837);

export function moladTime(year, monthIndex) {
  const months = monthsBeforeTishrei(year) - monthsBeforeTishrei(5783) + monthIndex - 1;
  return cheshvan5783 + months * month;
}

export function moonBlessingLimits(year, monthIndex) {
  const molad = moladTime(year, monthIndex);
  return [
    { start: molad + 3 * day, end: molad + month / 2 },
    { start: molad + 7 * day, end: molad + 15 * day },
  ];
}

export function moonBlessingNotes(start, end, zoneDate, nightOf, format) {
  const firstYear = hebrewDate(offsetDay(start, -24)).year;
  const lastYear = hebrewDate(end).year;
  const notes = new Map();
  const add = (date, text) => {
    if (date < start || date > end) return;
    const key = isoDate(date);
    if (!notes.has(key)) notes.set(key, []);
    notes.get(key).push(text);
  };

  for (let year = firstYear; year <= lastYear; year += 1) {
    yearMonths('hebrew', year).forEach((_, index) => {
      const [{ start: ashkenaz, end: cutoffAshkenaz }, { start: sepharad, end: cutoffSepharad }] =
        moonBlessingLimits(year, index);
      const first = offsetDay(dayNumber(zoneDate(ashkenaz)), -1);
      const last = dayNumber(zoneDate(cutoffSepharad));
      if (last < start || first > end) return;
      const nights = [];
      for (let date = first; date <= last; date = offsetDay(date, 1)) {
        const night = nightOf(date);
        if (night && night.start < cutoffSepharad && night.end > ashkenaz && night.end > night.start) nights.push({ date, ...night });
      }
      for (const [earliest, rite] of [[ashkenaz, 'לאשכנזים'], [sepharad, 'לספרדים']]) {
        const firstNight = nights.find(night => night.end > earliest);
        if (firstNight) add(firstNight.date, 'הלילה תחילת ברכת הלבנה ' + rite + ' מ־' + format(Math.max(earliest, firstNight.start), 'start'));
      }
      const ashkenazEnd = nights.findLast(night => night.start < cutoffAshkenaz);
      const sepharadEnd = nights.findLast(night => night.start < cutoffSepharad);
      const ashkenazLimit = ashkenazEnd ? Math.min(cutoffAshkenaz, ashkenazEnd.end) : null;
      const sepharadLimit = sepharadEnd ? Math.min(cutoffSepharad, sepharadEnd.end) : null;
      if (ashkenazEnd && sepharadEnd && ashkenazEnd.date === sepharadEnd.date &&
          format(ashkenazLimit, 'end') === format(sepharadLimit, 'end')) {
        add(ashkenazEnd.date, 'הלילה סוף זמן ברכת הלבנה לשני המנהגים עד ' + format(ashkenazLimit, 'end'));
      } else {
        if (ashkenazEnd) add(ashkenazEnd.date, 'הלילה סוף זמן ברכת הלבנה לאשכנזים (חצי חודש) עד ' + format(ashkenazLimit, 'end'));
        if (sepharadEnd) add(sepharadEnd.date, 'הלילה סוף זמן ברכת הלבנה לספרדים (ט״ו ימים שלמים) עד ' + format(sepharadLimit, 'end'));
      }
    });
  }
  return notes;
}
