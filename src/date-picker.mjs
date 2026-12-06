import { calendarDay, gregorianMonths, hebrewDate, hebrewMonths, hebrewNumber, offsetDay, weekday,
  weekdays, yearMonths } from './calendar.mjs';

const $ = id => document.getElementById(id);
const civilDate = new Intl.DateTimeFormat('he-IL-u-ca-gregory', {
  timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric',
});
const hebrewLabel = date => {
  const { day, month, year } = hebrewDate(date);
  return hebrewNumber(day) + ' ' + hebrewMonths[month] + ' ' + hebrewNumber(year);
};
const yearOf = (date, system) => system === 'hebrew' ? hebrewDate(date).year : new Date(date).getUTCFullYear();
const yearLabel = (year, system) => system === 'hebrew' ? hebrewNumber(year) : String(year);
const normalizeHebrew = value => value.replace(/[׳״'"\u05B0-\u05C7"]/g, '');
const hebrewLetters = 'אבגדהוזחטיכלמנסעפצקרשת';
const hebrewValues = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400];

function number(token) {
  if (/^\d+$/.test(token)) return Number(token);
  const letters = [...normalizeHebrew(token)];
  if (!letters.length || letters.some(letter => !hebrewLetters.includes(letter))) return NaN;
  return letters.reduce((value, letter) => value + hebrewValues[hebrewLetters.indexOf(letter)], 0);
}

function findDate(query, shown, getMonths) {
  const text = query.trim();
  const parts = text.match(/^(\d{1,4})[.\/\s-](\d{1,2})(?:[.\/\s-](\d{1,4}))?$/);
  if (parts) {
    const [, first, middle, last] = parts;
    const day = Number(first.length === 4 ? last : first);
    const month = Number(middle);
    const year = Number(first.length === 4 ? first : last ?? yearOf(shown, 'gregorian'));
    if (year < 1900 || year > 2100) return NaN;
    const date = Date.UTC(year, month - 1, day);
    return new Date(date).getUTCMonth() === month - 1 && new Date(date).getUTCDate() === day ? date : NaN;
  }
  const words = text.split(/\s+/);
  const day = number(words.shift() ?? '');
  const monthWord = normalizeHebrew(words.shift() ?? '').replace(/^ב(?=[א-ת])/, '');
  if (!monthWord) return NaN;
  const potentialSuffix = normalizeHebrew(words[0] ?? '');
  const adarSuffix = monthWord === 'אדר' && ['א', 'ב'].includes(potentialSuffix) ? ' ' + normalizeHebrew(words.shift()) : '';
  const name = (monthWord + adarSuffix).replace(/^חשון$/, 'חשוון').replace(/^סיון$/, 'סיוון')
    .replace(/^מרחשוון$/, 'חשוון');
  if (words.length > 1) return NaN;
  const thousands = words[0]?.match(/^([א-ט])[׳'](.+)$/);
  const rawYear = thousands ? number(thousands[1]) * 1000 + number(thousands[2])
    : words.length ? number(words[0]) : yearOf(shown, 'hebrew');
  const year = rawYear < 1000 ? rawYear + 5000 : rawYear;
  if (!Number.isInteger(year) || year < 5659 || year > 5862 || !Number.isInteger(day) || day < 1) return NaN;
  const months = getMonths('hebrew', year);
  const month = months.find(entry => normalizeHebrew(entry.label) === name) ??
    (name === 'אדר' ? months.find(entry => entry.label === 'אדר ב׳') : undefined);
  if (!month) return NaN;
  const date = offsetDay(month.start, day - 1);
  return date <= month.end ? date : NaN;
}

export function installDatePicker({ min: dailyMin, max: dailyMax, selected, today, place, select, periods }) {
  const popup = $('date-picker');
  const dailyTrigger = $('daily-date');
  const choices = $('date-choices');
  const previous = $('date-previous');
  const next = $('date-next');
  const period = $('date-period');
  const query = $('date-query');
  const error = $('date-error');
  const cache = new Map();
  let dailySystem = 'hebrew';
  let system;
  let view = 'days';
  let shown;
  let yearStart;
  let trigger;
  let mode;
  let min;
  let max;

  function getMonths(calendar, year) {
    const key = calendar + '/' + year;
    if (!cache.has(key)) cache.set(key, yearMonths(calendar, year));
    return cache.get(key);
  }

  const supportsPopover = typeof popup.showPopover === 'function';
  if (!supportsPopover) popup.hidden = true;

  function close() {
    if (supportsPopover) popup.hidePopover();
    else popup.hidden = true;
  }

  const triggers = [dailyTrigger, ...['year', 'start-month', 'end-month'].map($)];
  for (const button of triggers) {
    button.addEventListener('click', event => {
      const wasOpen = isOpen();
      if (wasOpen && trigger === button) {
        if (!supportsPopover) close();
        return;
      }
      trigger = button;
      mode = button === dailyTrigger ? null : button.id;
      const selection = mode ? periods.current(mode) : { system: dailySystem, date: selected(), min: dailyMin, max: dailyMax };
      ({ system, date: shown, min, max } = selection);
      view = mode === 'year' ? 'years' : mode ? 'months' : 'days';
      setYearStart();
      popup.setAttribute('aria-label', mode === 'year' ? 'בחירת שנה' : mode ? 'בחירת חודש' : 'בחירת תאריך');
      $('date-search').hidden = $('date-now').hidden = $('date-swap').hidden = Boolean(mode);
      query.value = '';
      query.removeAttribute('aria-invalid');
      error.hidden = true;
      render();
      if (wasOpen || !supportsPopover) {
        event.preventDefault();
        if (!supportsPopover) popup.hidden = false;
        position();
        focusChoice();
      }
    });
  }

  if (supportsPopover) {
    popup.addEventListener('toggle', event => {
      if (event.newState === 'open') {
        position();
        focusChoice();
      }
    });
  } else {
    document.addEventListener('click', event => {
      if (isOpen() && !popup.contains(event.target) && !triggers.some(button => button.contains(event.target))) {
        close();
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && isOpen()) {
        close();
        trigger.focus();
      }
    });
  }

  function isOpen() {
    return supportsPopover ? popup.matches(':popover-open') : !popup.hidden;
  }

  function setYearStart() {
    const firstYear = yearOf(min, system);
    yearStart = firstYear + Math.floor((yearOf(shown, system) - firstYear) / 12) * 12;
  }

  function focusChoice() {
    (choices.querySelector('[aria-pressed="true"]:enabled') ?? choices.querySelector('button:enabled'))
      ?.focus({ preventScroll: true });
  }

  function position() {
    if (!isOpen()) return;
    const anchor = trigger.getBoundingClientRect();
    const right = Math.max(8, Math.min(window.innerWidth - popup.offsetWidth - 8, anchor.right - popup.offsetWidth));
    const below = anchor.bottom + 8;
    const above = anchor.top - popup.offsetHeight - 8;
    popup.style.left = right + 'px';
    popup.style.top = Math.max(8, below + popup.offsetHeight <= window.innerHeight - 8
      ? below : above >= 8 ? above : (window.innerHeight - popup.offsetHeight) / 2) + 'px';
  }

  function dayCell(date) {
    const day = calendarDay(date, place());
    const button = document.createElement('button');
    const civilDay = new Date(date).getUTCDate();
    const hebrewDay = hebrewNumber(day.h.day);
    button.type = 'button';
    button.className = 'date-day';
    button.dataset.date = date;
    button.disabled = date < min || date > max;
    if (day.sacred) button.classList.add('date-sacred');
    if (date === today()) button.setAttribute('aria-current', 'date');
    button.setAttribute('aria-pressed', String(date === selected()));
    const label = hebrewLabel(date) + ' · ' + civilDate.format(date) + (day.event ? ' · ' + day.event : '');
    button.title = label;
    button.setAttribute('aria-label', label);
    const primary = document.createElement('strong');
    const alternate = document.createElement('small');
    primary.textContent = system === 'hebrew' ? hebrewDay : civilDay;
    alternate.textContent = system === 'hebrew' ? civilDay : hebrewDay;
    button.append(primary, alternate);
    if (day.event) {
      const holiday = document.createElement('span');
      holiday.textContent = day.event;
      holiday.className = 'date-holiday';
      button.append(holiday);
    }
    return button;
  }

  function render(focusDate) {
    const year = yearOf(shown, system);
    const minimumYear = yearOf(min, system);
    const maximumYear = yearOf(max, system);
    const months = getMonths(system, year);
    const month = months.find(item => item.start <= shown && item.end >= shown);
    const unit = { days: 'חודש', months: 'שנה', years: 'טווח השנים' }[view];
    const otherLabel = system === 'hebrew'
      ? date => gregorianMonths[new Date(date).getUTCMonth()] + ' ' + yearOf(date, 'gregorian')
      : date => hebrewMonths[hebrewDate(date).month] + ' ' + yearLabel(yearOf(date, 'hebrew'), 'hebrew');
    const firstLabel = otherLabel(month.start);
    const lastLabel = otherLabel(month.end);
    $('date-month').textContent = view === 'days' ? month.label + ' ' + yearLabel(year, system)
      : view === 'months' ? yearLabel(year, system)
        : yearLabel(yearStart, system) + ' – ' + yearLabel(Math.min(maximumYear, yearStart + 11), system);
    $('date-other-month').textContent = view === 'days'
      ? firstLabel + (firstLabel === lastLabel ? '' : ' – ' + lastLabel)
      : view === 'months' ? 'בחירת חודש' : 'בחירת שנה';
    period.disabled = view === 'years' || (mode === 'end-month' && minimumYear === maximumYear);
    const stepUp = view === 'days' ? 'בחירת חודש' : view === 'months' ? 'בחירת שנה' : 'בחירת שנה מהטווח';
    period.title = stepUp;
    period.setAttribute('aria-label', $('date-month').textContent + ' · ' + stepUp);
    previous.disabled = view === 'days' ? month.start <= min : (view === 'months' ? year : yearStart) <= minimumYear;
    next.disabled = view === 'days' ? month.end >= max : (view === 'months' ? year : yearStart + 11) >= maximumYear;
    previous.setAttribute('aria-label', unit + ' קודם');
    next.setAttribute('aria-label', unit + ' הבא');
    query.placeholder = system === 'hebrew' ? 'למשל י״ד ניסן תשפ״ז' : 'למשל 21/04/2027';
    if (view === 'days') {
      choices.className = 'date-grid';
      choices.replaceChildren(...weekdays.map((label, index) => {
        const heading = document.createElement('span');
        heading.className = 'date-weekday';
        heading.textContent = hebrewNumber(index + 1);
        heading.title = label;
        return heading;
      }));
      for (let i = 0; i < weekday(month.start); i += 1) choices.append(document.createElement('span'));
      for (let date = month.start; date <= month.end; date = offsetDay(date, 1)) choices.append(dayCell(date));
      const focusable = choices.querySelector('[data-date="' + focusDate + '"]:enabled') ??
        choices.querySelector('[aria-pressed="true"]:enabled') ?? choices.querySelector('button:enabled');
      for (const button of choices.querySelectorAll('button')) button.tabIndex = button === focusable ? 0 : -1;
      if (focusDate !== undefined) focusable?.focus();
    } else {
      choices.className = 'date-period-grid';
      const entries = view === 'months' ? months.filter(item => item.end >= min && item.start <= max)
        .map(item => ({ label: item.label, date: item.start }))
        : Array.from({ length: Math.min(12, maximumYear - yearStart + 1) }, (_, index) => ({
          label: yearLabel(yearStart + index, system), year: yearStart + index,
        }));
      const selectedEntry = mode ? periods.current(mode).date : selected();
      choices.replaceChildren(...entries.map(entry => {
        const button = document.createElement('button');
        button.className = 'button';
        button.type = 'button';
        button.textContent = entry.label;
        const date = Math.max(min, entry.date ?? getMonths(system, entry.year)[0].start);
        button.setAttribute('aria-pressed', String(entry.year !== undefined
          ? entry.year === yearOf(selectedEntry, system)
          : months.some(item => item.start === entry.date && item.start <= selectedEntry && selectedEntry <= item.end)));
        button.addEventListener('click', () => {
          if ((mode === 'year' && view === 'years') || (mode && view === 'months')) {
            pick(date);
            return;
          }
          shown = date;
          view = view === 'months' ? 'days' : 'months';
          render();
          focusChoice();
        });
        return button;
      }));
    }
    position();
  }

  function pick(date) {
    if (!(date >= min && date <= max)) return;
    close();
    if (mode) periods.select(mode, date);
    else select(date);
    trigger.focus();
  }

  function step(direction) {
    const year = yearOf(shown, system);
    const month = getMonths(system, year).find(item => item.start <= shown && item.end >= shown);
    if (view === 'days') shown = direction < 0 ? offsetDay(month.start, -1) : offsetDay(month.end, 1);
    if (view === 'months') shown = Math.max(min, getMonths(system, year + direction)[0].start);
    if (view === 'years') yearStart += direction * 12;
    render();
  }

  window.addEventListener('resize', position);
  window.addEventListener('scroll', position, { passive: true });
  previous.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  period.addEventListener('click', () => {
    view = view === 'days' ? 'months' : 'years';
    setYearStart();
    render();
    if (period.disabled) choices.querySelector('button')?.focus();
  });
  $('date-now').addEventListener('click', () => pick(today()));
  $('date-swap').addEventListener('click', () => {
    dailySystem = system = system === 'hebrew' ? 'gregorian' : 'hebrew';
    view = 'days';
    render();
  });
  choices.addEventListener('click', event => {
    const button = event.target.closest('[data-date]');
    if (button) pick(Number(button.dataset.date));
  });
  choices.addEventListener('keydown', event => {
    const button = event.target.closest('[data-date]');
    const offsets = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: -7, ArrowDown: 7 };
    if (!button || !Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    const date = offsetDay(Number(button.dataset.date), offsets[event.key]);
    if (date < min || date > max) return;
    shown = date;
    render(date);
  });
  query.addEventListener('input', () => {
    query.removeAttribute('aria-invalid');
    error.hidden = true;
  });
  $('date-search').addEventListener('submit', event => {
    event.preventDefault();
    const date = findDate(query.value, shown, getMonths);
    if (date >= min && date <= max) {
      pick(date);
      return;
    }
    query.setAttribute('aria-invalid', 'true');
    error.textContent = 'יש להזין תאריך תקין בין 1900 ל־2100.';
    error.hidden = false;
    position();
  });
}
