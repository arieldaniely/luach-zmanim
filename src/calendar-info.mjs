import { dayNumber, hebrewDate, hebrewMonths, hebrewNumber, offsetDay, weekday, weekdays, yearMonths } from './calendar.mjs';
import { astronomicalMolad, calculatedBlessing, calculatedEclipses, calculatedSeasons } from './calendar-info-events.mjs?v=3';
import { tishreiBlessingCustom } from './moon-blessing.mjs';
import { referenceYear, referenceYearDetails } from './calendar-info-data.mjs';
import { methodMap } from './methods.mjs';
import { moladTime } from './moon-blessing.mjs?v=2';
import { dateInZone, formatTime } from './solar.mjs';

const dayCount = (start, end) => (end - start) / offsetDay(0, 1) + 1;
const dayLetter = dow => 'אבגדהוז'[dow];
const dayName = dow => dow === 6 ? 'שבת' : 'יום ' + weekdays[dow];
const plainDate = date => {
  const { day, month } = hebrewDate(date);
  return hebrewNumber(day) + ' ב' + hebrewMonths[month];
};
const datedDay = date => dayName(weekday(date)) + ', ' + plainDate(date);
const yearLabel = year => hebrewNumber(Math.floor(year / 1000)) + ' ' + hebrewNumber(year);

export function hebrewYearInfo(year) {
  const months = yearMonths('hebrew', year);
  const start = months[0].start, end = months.at(-1).end;
  const firstShabbat = offsetDay(start, 6 - weekday(start));
  const passover = offsetDay(months.find(month => month.label === 'ניסן').start, 14);
  const cheshvanFull = dayCount(months[1].start, months[1].end) === 30;
  const kislevFull = dayCount(months[2].start, months[2].end) === 30;
  const middle = cheshvanFull ? 'ש' : kislevFull ? 'כ' : 'ח';
  return {
    months, start, end, leap: months.length === 13, days: dayCount(start, end),
    shabbatot: Math.floor((dayCount(firstShabbat, end) - 1) / 7) + 1,
    sign: dayLetter(weekday(start)) + middle + dayLetter(weekday(passover)),
    firstDay: dayName(weekday(start)), passoverDay: dayName(weekday(passover)),
    cheshvanFull, kislevFull,
  };
}

// Molad tohu: Monday, 5 hours and 204 parts after the start of the traditional day at 18:00.
// Each mean lunation is 29 days, 12 hours and 793 parts; one hour has 1080 parts.
export function traditionalMolad(year, monthIndex) {
  const elapsedMonths = Math.floor((235 * year - 234) / 19) + monthIndex;
  const weekParts = (31_524 + elapsedMonths * 765_433) % 181_440;
  return {
    day: Math.floor(weekParts / 25_920),
    hour: Math.floor(weekParts % 25_920 / 1_080),
    parts: weekParts % 1_080,
  };
}

export function monthInfo(year, monthIndex) {
  const months = yearMonths('hebrew', year);
  const month = months[monthIndex];
  const prior = offsetDay(month.start, -1);
  const roshChodesh = monthIndex && hebrewDate(prior).day === 30 ? [prior, month.start] : [month.start];
  const before = offsetDay(roshChodesh[0], -1);
  const shabbat = offsetDay(before, -((weekday(before) + 1) % 7));
  return { month, roshChodesh, shabbat: monthIndex ? shabbat : null, molad: traditionalMolad(year, monthIndex) };
}

const bdi = value => '<bdi>' + value + '</bdi>';
const list = (rows, className = '') => '<dl class="info-values ' + className + '">' +
  rows.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>';
const card = (title, content, className = '') =>
  '<article class="info-card ' + className + '"><h3>' + title + '</h3>' + content + '</article>';
const note = text => '<p class="info-note">' + text + '</p>';
const group = (title, cards, className = '') => '<section class="info-group ' + className +
  '"><h2>' + title + '</h2><div class="info-grid">' + cards + '</div></section>';
const empty = text => '<p class="info-empty">' + text + '</p>';
const seasonNote = 'שיטות שמואל ורב אדא מחושבות לפי מניין הלוח המסורתי וזמן ירושלים הממוצע. כל השעות מוצגות בשעון העיר שנבחרה. <a href="https://www.sefaria.org/Mishneh_Torah,_Sanctification_of_the_New_Month.9">רמב״ם, הלכות קידוש החודש, פרקים ט׳–י׳</a>.';
const solarSafety = '<p class="info-warning"><strong>צפייה בטוחה:</strong> אין להביט בשמש ישירות בלי משקפי ליקוי תקניים (ISO 12312‑2). משקפי שמש רגילים אינם מגינים. <a href="https://science.nasa.gov/eclipses/safety/">הנחיות נאס״א לצפייה בטוחה</a>.</p>';

function renderSeasons(entries, localTime) {
  if (!entries.length) return group('זמני התקופות', empty('אין תקופה החלה בחודש זה לפי השיטות המוצגות.'));
  return group('זמני התקופות', entries.map(([title, rows]) => card(title, list(rows.map(({ method, date, instant }) => [
    method === 'אסטרונומית' ? 'תקופה אסטרונומית' : 'שיטת ' + method, plainDate(date) + ' · ' + localTime(instant),
  ])))).join(''), 'info-seasons') + note(seasonNote);
}

function renderEclipses(events, localTime) {
  if (!events.length) return group('ליקויי חמה ולבנה', empty('אין ליקוי הנראה מהעיר שנבחרה בתקופה זו.'));
  const percent = amount => (amount * 100).toFixed(1) + '%';
  return group('ליקויי חמה ולבנה', events.map(event => {
    const solar = event.type === 'solar';
    const body = solar ? 'השמש' : 'הירח';
    return card('ליקוי ' + (solar ? 'חמה ' : 'לבנה ') + event.kind,
      '<p class="info-date">' + plainDate(event.date) + ' · ' + localTime(event.peak) + '</p>' +
      list(event.phases.map(phase => [phase.label,
        localTime(phase.instant) + ' · גובה ' + body + ' ' + bdi(phase.altitude.toFixed(1) + '°') +
        ' · אזימוט ' + bdi(Math.round(phase.azimuth) + '°') + (phase.visible ? '' : ' · מתחת לאופק')]), 'info-phases') +
      list([[solar ? 'שטח השמש המכוסה בשיא' : 'שטח הירח בצל המלא בשיא', bdi(percent(event.obscuration))],
        ['חלון צפייה מעל האופק', event.visible.map(([start, end]) => localTime(start) + ' עד ' + localTime(end)).join(' · ')]], 'info-figures') +
      (solar ? solarSafety : ''), solar ? 'info-solar' : 'info-lunar');
  }).join(''), 'info-eclipses') + note('הראות מחושבת ביחס לאופק אסטרונומי. מקור החישוב: <a href="https://github.com/cosinekitty/astronomy">Astronomy Engine</a>.');
}

function renderYear(year, model, localTime) {
  const gregorianYear = date => new Date(date).getUTCFullYear();
  const monthsDescription = (name, full) => name + ' ' + (full ? 'מלא' : 'חסר');
  const [rh, kind, passover] = model.sign;
  return '<section class="info-overview"><h2 class="info-year-title">' + yearLabel(year) + ' <small>' +
    bdi(gregorianYear(model.start) + '–' + gregorianYear(model.end)) + ' למניינם</small></h2>' +
    '<div class="info-grid">' + card('סימן השנה', '<p class="info-year-sign">' + model.sign + '</p>' + list([
      [rh + ' — ראש השנה', model.firstDay],
      [kind + ' — ' + ({ ש: 'שלמה', כ: 'כסדרה', ח: 'חסרה' })[kind],
        monthsDescription('חשוון', model.cheshvanFull) + ' · ' + monthsDescription('כסלו', model.kislevFull)],
      [passover + ' — א׳ של פסח', model.passoverDay],
    ]), 'info-sign-card') + card('מבנה השנה', list([
      ['סוג השנה', model.leap ? 'שנה מעוברת' : 'שנה פשוטה'],
      ['שנים לבריאת העולם', year],
    ]) + list([['ימי השנה', model.days], ['שבתות השנה', model.shabbatot]], 'info-metrics')) +
    (year === referenceYear ? card('מחזורים ומניינים', list(referenceYearDetails)) : '') + '</div></section>' +
    renderSeasons(model.seasons, localTime) + renderEclipses(model.eclipses, localTime);
}

function renderBlessing(entries, localTime, tishrei) {
  const labels = ['ג׳ ימים מהמולד עד חצי חודש', 'ז׳ ימים מהמולד עד ט״ו ימים'];
  return group('ברכת הלבנה', entries.map(({ start, end, windows }, index) => {
    const interval = slot => localTime(slot.start, 'up') + ' עד ' + localTime(slot.end, 'down');
    const rows = [['גבולות לפי חשבון המולד', interval({ start, end })]];
    if (windows.length) {
      rows.push(['חלון ראשון מעל האופק', interval(windows[0])]);
      if (windows.length > 1) rows.push(['חלון אחרון מעל האופק', interval(windows.at(-1))]);
    } else {
      rows.push(['חלונות לילה', 'אין חלון מחושב שבו הירח מעל האופק.']);
    }
    return card(labels[index], list(rows) + (windows.length > 2
      ? '<details class="info-nights"><summary>כל חלונות הלילה</summary>' +
        list(windows.map(slot => [datedDay(offsetDay(slot.date, 1)), interval(slot)])) + '</details>' : ''));
  }).join(''), 'info-blessing') + note('החלונות מחושבים בין צאת הכוכבים לעלות השחר, כשהירח מעל האופק. תחילת החלון מעוגלת כלפי מעלה וסופו כלפי מטה.') +
    (tishrei ? note(tishreiBlessingCustom) : '');
}

function renderMonth(year, index, topic, model, localTime, getBlessing) {
  const { month, roshChodesh, shabbat, molad } = monthInfo(year, index);
  const relevant = name => topic === 'all' || topic === name;
  let content = '';
  if (relevant('molad')) {
    const calculated = dayName(molad.day) + ' לפי מניין היום המסורתי · ' + molad.hour + ' שעות מתחילת היום (' + bdi('18:00') + ') ו־' + molad.parts + ' חלקים';
    content += group('שבת מברכין והמולד', card(month.label, list([
      ['שבת מברכין', shabbat === null ? 'אין מברכים את חודש תשרי בשבת שלפניו.' : datedDay(shabbat)],
      [index ? 'ראש חודש' : 'ראש השנה', roshChodesh.map(datedDay).join(' · ')],
      ['המולד המסורתי', calculated],
      ['המולד המסורתי בשעון מקומי', localTime(moladTime(year, index))],
      ['המולד האסטרונומי', localTime(astronomicalMolad(year, index))],
    ], 'info-molad-values')), 'info-molad');
  }
  if (relevant('moon')) content += renderBlessing(getBlessing(year, index), localTime, index === 0);
  if (relevant('season')) {
    const seasons = model.seasons.map(([title, rows]) => [title, rows.filter(row => row.month === month.label)]);
    content += renderSeasons(seasons.filter(([, rows]) => rows.length), localTime);
  }
  if (relevant('eclipse')) content += renderEclipses(model.eclipses.filter(event => event.month === month.label), localTime);
  return content;
}

export function setupCalendarInfo(root, { date, minYear, maxYear, place, method, seconds }) {
  const get = id => root.querySelector('#info-' + id);
  const yearSelect = get('year'), monthSelect = get('month'), topic = get('topic');
  const nav = { yearly: get('yearly'), monthly: get('monthly') };
  const panels = { yearly: get('year-panel'), monthly: get('month-panel') };
  const initial = hebrewDate(date);
  get('place').textContent = place.name + ' · ' + methodMap.get(method).name;
  for (let year = minYear; year <= maxYear; year++) {
    yearSelect.add(new Option(yearLabel(year) + ' · ' + year, year));
  }
  yearSelect.value = Math.max(minYear, Math.min(maxYear, initial.year));
  function populateMonths(preferred) {
    const months = yearMonths('hebrew', Number(yearSelect.value));
    monthSelect.replaceChildren(...months.map(({ label }, index) => new Option(label, index)));
    monthSelect.selectedIndex = Math.max(0, months.findIndex(({ label }) => label === preferred));
  }
  populateMonths(hebrewMonths[initial.month]);

  const precision = seconds ? 1000 : 60000;
  const civilDate = new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC' });
  const localTime = (instant, rounding) => {
    if (!Number.isFinite(instant)) return 'אין שעה מחושבת';
    const round = rounding === 'up' ? Math.ceil : rounding === 'down' ? Math.floor : Math.round;
    const value = round(instant / precision) * precision;
    const localDate = dayNumber(dateInZone(value, place.tz));
    return '<time datetime="' + new Date(instant).toISOString() + '">' +
      bdi(civilDate.format(localDate)) + ' · ' + bdi(formatTime(value, place.tz, seconds)) + '</time>';
  };
  let model;
  const getBlessing = (year, index) => {
    if (!model.blessings.has(index)) {
      const entries = calculatedBlessing(year, index, place, method);
      model.blessings.set(index, entries.map(entry => ({
        ...entry, windows: entry.windows.filter(({ start, end }) => Math.ceil(start / precision) <= Math.floor(end / precision)),
      })));
    }
    return model.blessings.get(index);
  };
  let view = 'yearly';
  function render() {
    const year = Number(yearSelect.value);
    get('filters').hidden = view !== 'monthly';
    for (const mode of Object.keys(nav)) {
      const active = mode === view;
      nav[mode].setAttribute('aria-pressed', String(active));
      panels[mode].hidden = !active;
    }
    if (model?.year !== year) {
      const summary = hebrewYearInfo(year);
      model = {
        ...summary, year,
        seasons: calculatedSeasons(year, summary.start, summary.end, place),
        eclipses: calculatedEclipses(year, summary.start, summary.end, place),
        blessings: new Map(),
      };
    }
    panels[view].innerHTML = view === 'yearly' ? renderYear(year, model, localTime)
      : renderMonth(year, Number(monthSelect.value), topic.value, model, localTime, getBlessing);
  }
  for (const mode of Object.keys(nav)) nav[mode].addEventListener('click', () => { view = mode; render(); });
  yearSelect.addEventListener('change', () => {
    populateMonths(monthSelect.selectedOptions[0]?.text);
    render();
  });
  monthSelect.addEventListener('change', render);
  topic.addEventListener('change', render);
  render();
}
