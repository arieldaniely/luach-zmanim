import assert from 'node:assert/strict';
import test from 'node:test';
import { hebrewYearInfo, monthInfo } from '../src/calendar-info.mjs';
import { calculatedBlessing, calculatedEclipses, calculatedSeasons } from '../src/calendar-info-events.mjs';
import { hebrewDate, isoDate, offsetDay, weekday } from '../src/calendar.mjs';
import { locations } from '../src/locations.mjs';

test('5787 year summary matches the supplied details', () => {
  const { days, shabbatot, sign, leap, firstDay, passoverDay, cheshvanFull, kislevFull } = hebrewYearInfo(5787);
  assert.deepEqual({ days, shabbatot, sign, leap, firstDay, passoverDay, cheshvanFull, kislevFull }, {
    days: 385, shabbatot: 55, sign: 'זשה', leap: true, firstDay: 'שבת', passoverDay: 'יום חמישי',
    cheshvanFull: true, kislevFull: true,
  });
});

test('Shabbat totals include either endpoint when it falls on Shabbat', () => {
  for (let year = 5780; year <= 5800; year++) {
    const { start, end, shabbatot } = hebrewYearInfo(year);
    let count = 0;
    for (let date = start; date <= end; date = offsetDay(date, 1)) if (weekday(date) === 6) count++;
    assert.equal(shabbatot, count, String(year));
  }
});

test('Kislev has two days of Rosh Chodesh, its preceding Shabbat and the announced molad', () => {
  const { roshChodesh, shabbat, molad } = monthInfo(5787, 2);
  assert.deepEqual(roshChodesh.map(isoDate), ['2026-11-10', '2026-11-11']);
  assert.deepEqual(hebrewDate(shabbat), { day: 27, month: 'Heshvan', year: 5787 });
  assert.deepEqual(molad, { day: 2, hour: 4, parts: 489 });
  assert.equal(monthInfo(5787, 0).shabbat, null);
  assert.equal(monthInfo(5787, 4).roshChodesh.length, 1);
});

const jerusalem = locations.find(place => place.id === 'jerusalem');
const newYork = locations.find(place => place.id === 'nyc');

test('eclipse contacts and visibility are calculated for the site and year', () => {
  const { start, end } = hebrewYearInfo(5787);
  const events = calculatedEclipses(5787, start, end, jerusalem);
  const lunar = events.find(event => event.type === 'lunar');
  // NASA GSFC, 2027 Feb 20, greatest eclipse at 23:12:50.5 UT.
  assert.ok(Math.abs(lunar.peak - Date.parse('2027-02-20T23:12:50.500Z')) < 30_000);
  assert.equal(lunar.month, 'אדר א׳');
  const solar = events.find(event => event.type === 'solar');
  assert.equal(isoDate(solar.peak), '2027-08-02');
  assert.ok(solar.obscuration > 0.79 && solar.obscuration < 0.83);
  assert.ok(calculatedEclipses(5787, start, end, newYork).every(event => isoDate(event.peak) !== '2027-08-02'));
  const next = hebrewYearInfo(5788);
  assert.ok(calculatedEclipses(5788, next.start, next.end, jerusalem).some(event => isoDate(event.peak) === '2028-01-12'));
});

test('spring tekufot use the actual Hebrew month of each method', () => {
  const { start, end } = hebrewYearInfo(5787);
  const [, spring] = calculatedSeasons(5787, start, end, jerusalem).find(([title]) => title === 'תקופת ניסן');
  assert.deepEqual(spring.map(({ method, month }) => [method, month]), [
    ['שמואל', 'ניסן'], ['רב אדא', 'אדר ב׳'], ['אסטרונומית', 'אדר ב׳'],
  ]);
  assert.equal(isoDate(spring[0].instant), '2027-04-08');
  assert.equal(isoDate(spring[2].instant), '2027-03-20');
});

test('moon blessing uses shared molad limits and city-specific visible nights', () => {
  const israel = calculatedBlessing(5788, 2, jerusalem, 'gra');
  const diaspora = calculatedBlessing(5788, 2, newYork, 'gra');
  for (const [index, result] of israel.entries()) {
    assert.equal(result.start, diaspora[index].start);
    assert.equal(result.end, diaspora[index].end);
    assert.ok(result.windows.length > 0);
    assert.ok(result.windows.every(({ start, end }) => start >= result.start && end <= result.end && start < end));
    assert.notEqual(result.windows[0].start, diaspora[index].windows[0].start);
  }
});
