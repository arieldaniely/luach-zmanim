import {
  Body, Equator, Horizon, Observer, Seasons, SearchRiseSet, SearchMoonPhase,
  SearchLocalSolarEclipse, NextLocalSolarEclipse, SearchLunarEclipse, NextLunarEclipse,
} from '../assets/astronomy-engine.mjs';
import { calendarDay, dayNumber, hebrewDate, hebrewMonths, isoDate, offsetDay } from './calendar.mjs';
import { calculateDay } from './methods.mjs';
import { moladTime, moonBlessingLimits } from './moon-blessing.mjs?v=2';
import { dateInZone, MINUTE, solarDay } from './solar.mjs';

const DAY = offsetDay(0, 1);
const HOUR = 60 * MINUTE;
const PART = HOUR / 1080;
const observerFor = place => new Observer(place.lat, place.lon, place.elevation);
const civilDay = (instant, place) => dayNumber(dateInZone(instant, place.tz));

export function localHebrewDay(instant, place) {
  const day = civilDay(instant, place);
  const sunset = solarDay(isoDate(day), place).set;
  return sunset !== null && instant >= sunset ? offsetDay(day, 1) : day;
}

const seasonNames = ['תקופת תשרי', 'תקופת טבת', 'תקופת ניסן', 'תקופת תמוז'];
const seasonFields = ['sep_equinox', 'dec_solstice', 'mar_equinox', 'jun_solstice'];
const traditionalYears = [
  { label: 'שמואל', cycle: 365.25 * DAY, lead: 7 * DAY + 9 * HOUR + 642 * PART },
  { label: 'רב אדא', cycle: 365 * DAY + 5 * HOUR + (997 + 48 / 76) * PART, lead: 9 * HOUR + 642 * PART },
];

export function calculatedSeasons(year, start, end, place) {
  // Nisan of year 1 follows six mean lunations after Molad Tohu.
  const firstNisan = moladTime(1, 6);
  const byName = seasonNames.map(title => [title, []]);
  const add = (index, method, instant) => {
    const date = localHebrewDay(instant, place);
    if (date < start || date > end) return;
    byName[index][1].push({ method, instant, date, month: hebrewMonths[hebrewDate(date).month] });
  };
  for (const { label, cycle, lead } of traditionalYears) {
    for (const nisanYear of [year - 1, year, year + 1]) {
      const nisan = firstNisan - lead + (nisanYear - 1) * cycle;
      seasonNames.forEach((_, index) => add(index, label, nisan + (index - 2) * cycle / 4));
    }
  }
  const firstCivilYear = new Date(start).getUTCFullYear();
  const lastCivilYear = new Date(end).getUTCFullYear();
  for (let civil = firstCivilYear; civil <= lastCivilYear; civil++) {
    const seasons = Seasons(civil);
    seasonFields.forEach((field, index) => add(index, 'אסטרונומית', +seasons[field].date));
  }
  return byName.filter(([, rows]) => rows.length);
}

function horizontal(body, instant, observer) {
  const at = new Date(instant);
  const { ra, dec } = Equator(body, at, observer, true, true);
  return Horizon(at, observer, ra, dec, 'normal');
}

// Split an interval at upper-limb rise/set crossings. This also handles circumpolar nights.
function visibleIntervals(body, start, end, observer) {
  if (start >= end) return [];
  const limitDays = (end - start) / DAY;
  const rise = SearchRiseSet(body, observer, +1, new Date(start), limitDays);
  const set = SearchRiseSet(body, observer, -1, new Date(start), limitDays);
  const rises = rise ? +rise.date : Infinity;
  const sets = set ? +set.date : Infinity;
  if (sets < rises) return [[start, sets], ...(rises < end ? [[rises, end]] : [])].filter(([a, b]) => b > a);
  if (rises < end) return [[rises, Math.min(sets, end)]];
  return horizontal(body, (start + end) / 2, observer).altitude >= 0 ? [[start, end]] : [];
}

const solarKinds = { partial: 'חלקי', annular: 'טבעתי', total: 'מלא' };
const lunarKinds = { penumbral: 'בחצי הצל', partial: 'חלקי', total: 'מלא' };

export function calculatedEclipses(year, start, end, place) {
  const observer = observerFor(place);
  const events = [];
  const searchStart = new Date(offsetDay(start, -2));
  const searchEnd = offsetDay(end, 3);
  function add(type, kind, obscuration, phases, body) {
    const peak = phases.find(phase => phase.label === 'שיא הליקוי');
    const date = localHebrewDay(peak.instant, place);
    if (hebrewDate(date).year !== year) return;
    const visible = visibleIntervals(body, phases[0].instant, phases.at(-1).instant, observer);
    if (!visible.length) return;
    events.push({
      type, kind, obscuration, date, peak: peak.instant, visible,
      month: hebrewMonths[hebrewDate(date).month],
      phases: phases.map(({ label, instant }) => {
        const { altitude, azimuth } = horizontal(body, instant, observer);
        return { label, instant, altitude, azimuth, visible: visible.some(([a, b]) => instant >= a && instant <= b) };
      }),
    });
  }

  for (let event = SearchLocalSolarEclipse(searchStart, observer); +event.peak.time.date < searchEnd;
    event = NextLocalSolarEclipse(event.peak.time, observer)) {
    const phases = [
      ['תחילת הליקוי', event.partial_begin], ['תחילת השלב המרכזי', event.total_begin],
      ['שיא הליקוי', event.peak], ['סוף השלב המרכזי', event.total_end], ['סוף הליקוי', event.partial_end],
    ].filter(([, phase]) => phase).map(([label, phase]) => ({ label, instant: +phase.time.date }));
    add('solar', solarKinds[event.kind], event.obscuration, phases, Body.Sun);
  }

  for (let event = SearchLunarEclipse(searchStart); +event.peak.date < searchEnd; event = NextLunarEclipse(event.peak)) {
    const peak = +event.peak.date;
    const phases = [{ label: 'שיא הליקוי', instant: peak }];
    for (const [duration, label] of [[event.sd_penum, 'הליקוי בחצי הצל'], [event.sd_partial, 'הליקוי החלקי'], [event.sd_total, 'הליקוי המלא']]) {
      if (duration) phases.push({ label: 'תחילת ' + label, instant: peak - duration * MINUTE },
        { label: 'סוף ' + label, instant: peak + duration * MINUTE });
    }
    phases.sort((a, b) => a.instant - b.instant);
    add('lunar', lunarKinds[event.kind], event.obscuration, phases, Body.Moon);
  }
  return events.sort((a, b) => a.peak - b.peak);
}

export function astronomicalMolad(year, monthIndex) {
  const estimate = moladTime(year, monthIndex);
  return SearchMoonPhase(0, new Date(offsetDay(estimate, -3)), 6)?.date.getTime() ?? null;
}

export function calculatedBlessing(year, monthIndex, place, method) {
  const limits = moonBlessingLimits(year, monthIndex);
  const first = offsetDay(civilDay(limits[0].start, place), -1);
  const last = civilDay(limits[1].end, place);
  const observer = observerFor(place);
  const nights = [];
  for (let date = first; date <= last; date = offsetDay(date, 1)) {
    const current = calendarDay(date, place);
    const tomorrow = calendarDay(offsetDay(date, 1), place);
    if (tomorrow.sacred || (current.h.month === 'Tishri' && current.h.day < 10) ||
        (current.h.month === 'Av' && current.h.day < 10 && current.kind !== 'longFast')) continue;
    const [evening, morning] = [current, tomorrow].map(day => calculateDay(day, place, [method])[method]);
    const dusk = evening.night ?? solarDay(current.iso, place).pm(8.5) ?? evening.set;
    const dawn = morning.dawn ?? solarDay(tomorrow.iso, place).am(16.1) ?? morning.rise;
    if (!Number.isFinite(dusk) || !Number.isFinite(dawn)) continue;
    const start = Math.max(dusk, evening.havdalah ?? dusk, evening.fastEnd ?? dusk);
    for (const [a, b] of visibleIntervals(Body.Moon, start, dawn, observer)) nights.push({ date, start: a, end: b });
  }
  return limits.map(limit => {
    const windows = nights.filter(night => night.end > limit.start && night.start < limit.end)
      .map(night => ({ date: night.date, start: Math.max(night.start, limit.start), end: Math.min(night.end, limit.end) }));
    return { ...limit, windows };
  });
}
