import { HDate } from './hebcal-local.mjs';

const DAY = 86_400_000;
// Rata Die (fixed day) of 1970-01-01 in Dershowitz & Reingold / Hebcal.
const UNIX_EPOCH_RD = 719163;
const canonicalMonth = {
  Tishrei: 'Tishri', Cheshvan: 'Heshvan', Kislev: 'Kislev', Tevet: 'Tevet',
  "Sh'vat": 'Shevat', 'Adar I': 'Adar I', 'Adar II': 'Adar II', Adar: 'Adar',
  Nisan: 'Nisan', Iyyar: 'Iyar', Sivan: 'Sivan', Tamuz: 'Tamuz', Av: 'Av', Elul: 'Elul',
};
export const gregorianMonths = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
export const hebrewMonths = {
  Tishri: 'תשרי', Heshvan: 'חשוון', Kislev: 'כסלו', Tevet: 'טבת', Shevat: 'שבט',
  'Adar I': 'אדר א׳', 'Adar II': 'אדר ב׳', Adar: 'אדר', Nisan: 'ניסן', Iyar: 'אייר',
  Sivan: 'סיוון', Tamuz: 'תמוז', Av: 'אב', Elul: 'אלול',
};
export const weekdays = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
export const dayNumber = iso => Date.parse(iso + 'T00:00:00Z');
export const isoDate = date => new Date(date).toISOString().slice(0, 10);
export function parseCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return NaN;
  const date = dayNumber(value);
  return Number.isFinite(date) && isoDate(date) === value ? date : NaN;
}
export const offsetDay = (date, amount) => date + amount * DAY;
export const weekday = date => new Date(date).getUTCDay();

export function completePdfRange(start, end, weeksPerPage) {
  const firstSunday = offsetDay(start, -weekday(start));
  const daysPerPage = weeksPerPage * 7;
  const dayCount = (end - firstSunday) / DAY + 1;
  return { start: firstSunday, end: offsetDay(firstSunday, Math.ceil(dayCount / daysPerPage) * daysPerPage - 1) };
}

export function hebrewDate(date) {
  const hd = new HDate(Math.floor(date / DAY) + UNIX_EPOCH_RD);
  return { day: hd.getDate(), month: canonicalMonth[hd.getMonthName()], year: hd.getFullYear() };
}

export function hebrewNumber(n) {
  if (n >= 1000) return hebrewNumber(n % 1000);
  let result = '';
  for (const [value, letter] of [[400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק'], [90, 'צ'], [80, 'פ'], [70, 'ע'], [60, 'ס'], [50, 'נ'], [40, 'מ'], [30, 'ל'], [20, 'כ'], [19, 'יט'], [18, 'יח'], [17, 'יז'], [16, 'טז'], [15, 'טו'], [10, 'י'], [9, 'ט'], [8, 'ח'], [7, 'ז'], [6, 'ו'], [5, 'ה'], [4, 'ד'], [3, 'ג'], [2, 'ב'], [1, 'א']]) {
    while (n >= value) {
      result += letter;
      n -= value;
    }
  }
  return result.length > 1 ? result.slice(0, -1) + '״' + result.at(-1) : result + '׳';
}

export function yearMonths(system, year) {
  if (system === 'gregorian') {
    return gregorianMonths.map((label, index) => ({
      label, start: Date.UTC(year, index, 1), end: Date.UTC(year, index + 1, 1) - DAY,
    }));
  }
  const order = [7, 8, 9, 10, 11, 12, ...(HDate.isLeapYear(year) ? [13] : []), 1, 2, 3, 4, 5, 6];
  return order.map(monthNum => {
    const first = new HDate(1, monthNum, year);
    const start = (first.abs() - UNIX_EPOCH_RD) * DAY;
    const end = start + (first.daysInMonth() - 1) * DAY;
    return { label: hebrewMonths[canonicalMonth[first.getMonthName()]], start, end };
  });
}

export const calendarYear = (date, system) => system === 'hebrew' ? hebrewDate(date).year : new Date(date).getUTCFullYear();

export function calendarDateLabel(date, system) {
  if (system === 'hebrew') {
    const { day, month, year } = hebrewDate(date);
    return hebrewNumber(day) + ' ' + hebrewMonths[month] + ' ' + hebrewNumber(year);
  }
  const civil = new Date(date);
  return civil.getUTCDate() + ' ' + gregorianMonths[civil.getUTCMonth()] + ' ' + civil.getUTCFullYear();
}

export function monthPages(system, start, end) {
  const pages = [];
  const lastYear = calendarYear(end, system);
  for (let year = calendarYear(start, system); year <= lastYear; year++) {
    const label = system === 'hebrew' ? hebrewNumber(year) : year;
    for (const month of yearMonths(system, year)) {
      if (month.end < start || month.start > end) continue;
      pages.push({ start: Math.max(start, month.start), end: Math.min(end, month.end), label: month.label + ' ' + label });
    }
  }
  return pages;
}

export function fullMonthRange(system, start, end) {
  const firstYear = calendarYear(start, system);
  const lastYear = calendarYear(end, system);
  const months = [];
  for (let year = firstYear; year <= lastYear; year += 1) months.push(...yearMonths(system, year));
  return {
    start: months.find(month => month.start <= start && month.end >= start).start,
    end: months.find(month => month.start <= end && month.end >= end).end,
  };
}

function observance(h, dow, israel, walled) {
  const { day: d, month: m } = h;
  if (m === 'Tishri') {
    if (d <= 2) return [hebrewNumber(d) + ' של ראש השנה', 'holy'];
    if ((d === 3 && dow !== 6) || (d === 4 && dow === 0)) return ['צום גדליה' + (d === 4 ? ' (נדחה)' : ''), 'fast'];
    if (d === 9) return ['ערב יום הכיפורים'];
    if (d === 10) return ['יום הכיפורים', 'holy'];
    if (d === 14) return ['ערב סוכות'];
    if (d === 15) return ['חג הסוכות', 'holy'];
    if (!israel && d === 16) return ['יום טוב שני של סוכות', 'holy'];
    if (d === 21) return ['הושענא רבה'];
    if (d === 22) return [israel ? 'שמיני עצרת ושמחת תורה' : 'שמיני עצרת', 'holy'];
    if (!israel && d === 23) return ['שמחת תורה', 'holy'];
    if (d >= 16 && d < 21) return [dow === 6 ? 'שבת חול המועד סוכות' : hebrewNumber(d - (israel ? 15 : 16)) + ' של חול המועד סוכות'];
  }
  if (m === 'Tevet' && d === 10) return ['צום עשרה בטבת', 'fast'];
  if (m === 'Shevat' && d === 15) return ['ט״ו בשבט'];
  if (m === 'Adar' || m === 'Adar II') {
    if ((d === 13 && dow !== 6) || (d === 11 && dow === 4)) return ['תענית אסתר', 'fast'];
    if (walled && ((d === 14 && dow === 5) || (d === 15 && dow === 6) || (d === 16 && dow === 0))) {
      return ['פורים משולש'];
    }
    if (d === (walled ? 15 : 14)) return [walled ? 'שושן פורים' : 'פורים'];
  }
  if (m === 'Adar I' && d === 14) return ['פורים קטן'];
  if (m === 'Nisan') {
    if (d === 14) return ['ערב פסח'];
    if (d === 15) return ['חג הפסח', 'holy'];
    if (!israel && d === 16) return ['יום טוב שני של פסח', 'holy'];
    if (d === 21) return ['שביעי של פסח', 'holy'];
    if (!israel && d === 22) return ['אחרון של פסח', 'holy'];
    if (d >= 16 && d < 21) return [dow === 6 ? 'שבת חול המועד פסח' : hebrewNumber(d - (israel ? 15 : 16)) + ' של חול המועד פסח'];
  }
  if (m === 'Iyar' && d === 14) return ['פסח שני'];
  if (m === 'Iyar' && d === 18) return ['ל״ג בעומר'];
  if (m === 'Sivan' && d === 6) return ['חג השבועות', 'holy'];
  if (m === 'Sivan' && !israel && d === 7) return ['יום טוב שני של שבועות', 'holy'];
  if (m === 'Tamuz' && ((d === 17 && dow !== 6) || (d === 18 && dow === 0))) return ['צום י״ז בתמוז' + (d === 18 ? ' (נדחה)' : ''), 'fast'];
  if (m === 'Av') {
    if ((d === 9 && dow !== 6) || (d === 10 && dow === 0)) return ['תשעה באב' + (d === 10 ? ' (נדחה)' : ''), 'longFast'];
    if (d === 15) return ['ט״ו באב'];
  }
  if (m === 'Elul' && d === 29) return ['ערב ראש השנה'];
  return [];
}

export function calendarDay(date, location) {
  const h = hebrewDate(date);
  const dow = weekday(date);
  const tomorrow = offsetDay(date, 1);
  const [holiday, kind] = observance(h, dow, location.israel, location.walled);
  const tomorrowKind = observance(hebrewDate(tomorrow), weekday(tomorrow), location.israel, location.walled)[1];
  const sacred = dow === 6 || kind === 'holy';
  const upcomingSacred = dow === 5 || tomorrowKind === 'holy';
  const festivalToShabbat = kind === 'holy' && dow === 5;
  let event = holiday ?? '';
  if (h.month === 'Kislev' && h.day >= 25) event = hebrewNumber(h.day - 24) + ' של חנוכה';
  if (h.month === 'Tevet' && h.day <= 3) {
    const prior = hebrewDate(offsetDay(date, -7));
    if (prior.month === 'Kislev' && prior.day <= 25) {
      event = prior.day === 25 ? 'זאת חנוכה' : hebrewNumber(prior.day - 17) + ' של חנוכה';
    }
  }
  const roshChodesh = (h.day === 1 && h.month !== 'Tishri') || h.day === 30;
  if (roshChodesh) {
    const month = h.day === 30 ? hebrewDate(tomorrow).month : h.month;
    event = [event, 'ראש חודש ' + hebrewMonths[month]].filter(Boolean).join(' · ');
  }
  const omer = h.month === 'Nisan' && h.day >= 16 ? h.day - 15
    : h.month === 'Iyar' ? h.day + 15
    : h.month === 'Sivan' && h.day <= 5 ? h.day + 44 : null;
  return {
    date, iso: isoDate(date), dow, shabbat: dow === 6, sacred, event, kind, h, omer,
    hebrewLabel: hebrewNumber(h.day) + ' ' + hebrewMonths[h.month],
    candles: upcomingSacred && (!sacred || festivalToShabbat),
    candlesAfterDark: upcomingSacred && sacred && !festivalToShabbat,
    havdalah: sacred && !upcomingSacred,
    chametz: h.month === 'Nisan' && h.day === 14,
    chametzEat: h.month === 'Nisan' && h.day === 14,
    chametzBurn: h.month === 'Nisan' && ((h.day === 14 && dow !== 6) || (h.day === 13 && dow === 5)),
    yomKippur: h.month === 'Tishri' && h.day === 10,
    fastTomorrow: tomorrowKind === 'longFast',
    kippurTomorrow: tomorrowKind === 'holy' && h.month === 'Tishri' && h.day === 9,
  };
}
