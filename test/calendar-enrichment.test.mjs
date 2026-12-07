import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDay, dayNumber, offsetDay } from '../src/calendar.mjs';
import { dailyContent } from '../src/daily-content.mjs';
import { additionalDailyHalachot } from '../src/halachayomit.mjs';
import { historyForDay } from '../src/history.mjs';
import { memorialEntries } from '../src/memorials-data.mjs';

const day = iso => calendarDay(dayNumber(iso), { israel: true });

test('the expanded memorial catalog displays the source year rather than the anniversary year', () => {
  assert.ok(memorialEntries.filter(([, , , , year]) => Number.isInteger(year)).length > 2100);
  const { memorials } = dailyContent(day('2026-12-06'), true);
  const raavad = memorials.find(entry => entry.title.includes('הראב״ד'));
  assert.equal(raavad.year, 4959);
  assert.match(raavad.dateLabel, /כ״ו כסלו ד׳תתקנ״ט/);
  const rambam = dailyContent(day('2026-12-30'), true).memorials.filter(entry => entry.title.includes('הרמב״ם'));
  assert.equal(rambam.length, 1);
  assert.equal(rambam[0].year, 4965);
});

test('ancient and military milestones recur on their documented calendars', () => {
  assert.ok(historyForDay(day('2026-12-05')).some(event => event.title.includes('חנוכת המזבח')));
  assert.ok(historyForDay(day('2027-07-18')).some(event => event.dateLabel === '18 יולי 1290'));
  const sinai = historyForDay(day('1956-10-29')).find(event => event.title === 'פתיחת מלחמת סיני');
  assert.match(sinai.dateLabel, /תשי״ז/);
  assert.ok(!historyForDay(day('1940-10-29')).some(event => event.title === sinai.title));
});

test('all 86 dated Tana Debei Eliyahu articles resolve to their source during the original cycle', () => {
  const start = dayNumber('2026-09-12');
  for (let index = 0; index < 86; index++) {
    const date = calendarDay(offsetDay(start, index), { israel: true });
    const { harav } = additionalDailyHalachot(date);
    assert.equal(harav.category, 'תנא דבי אליהו');
    assert.match(harav.source, /^https:\/\/harav\.org\/halacha-yomit\/.+\/$/);
  }
  assert.match(additionalDailyHalachot(day('2026-12-06')).harav.title, /בחנוכה/);
  assert.equal(additionalDailyHalachot(day('2026-12-07')).harav, undefined);
  assert.match(additionalDailyHalachot(day('2025-09-23')).harav.category, /ארכיון תשפ״ז/);
});

test('both full texts follow the festival, its preparation or the weekday', () => {
  const readings = (iso, kitzurSection, rambamSection, topic) => {
    const { kitzur, rambam } = additionalDailyHalachot(day(iso));
    assert.ok(kitzur.source.includes(kitzurSection));
    assert.ok(rambam.source.includes(rambamSection));
    for (const text of [kitzur, rambam]) {
      assert.ok(text.title.startsWith(topic));
      assert.ok(text.text.length > 50);
    }
    assert.match(rambam.license, /creativecommons\.org\/licenses\/by-sa/);
  };
  readings('2026-09-12', '.129.7?', 'Lulav.2.6?', 'ראש השנה שחל בשבת');
  readings('2026-12-06', '.139.22?', 'Hanukkah.3.5?', 'חנוכה');
  readings('2026-12-11', '.139.17?', 'Hanukkah.4.14?', 'ערב שבת חנוכה');
  readings('2027-04-22', '.119.1?', 'Bread.7.1?', 'ליל הסדר');
  readings('2027-04-23', '.120.1?', 'Offerings.7.22?', 'ספירת העומר');
  assert.match(additionalDailyHalachot(day('2027-08-27')).kitzur.title, /^הכנות לשבת/);
});

test('seasonal lessons respect postponed fasts, Adar II and local festival observance', () => {
  const topic = (iso, place = { israel: true }) => {
    const date = calendarDay(dayNumber(iso), place);
    return additionalDailyHalachot(date, place.israel).kitzur.title.split(' · ')[0];
  };
  assert.equal(topic('2022-08-06'), 'הלכות שבת');
  assert.equal(topic('2022-08-07'), 'תשעה באב נדחה');
  assert.doesNotMatch(topic('2027-02-21'), /מצוות פורים|הכנות לפורים/); // 14 Adar I
  assert.equal(topic('2027-03-23'), 'מצוות פורים');
  assert.equal(topic('2025-03-14', { israel: true, walled: true }), 'קריאת המגילה בפורים משולש');
  assert.equal(topic('2025-03-15', { israel: true, walled: true }), 'פורים משולש בשבת');
  assert.equal(topic('2025-03-16', { israel: true, walled: true }), 'סעודת פורים משולש');
  assert.equal(topic('2027-04-23', { israel: false }), 'ליל הסדר');
});

test('both date-matched source references contain text throughout a Hebrew leap year', () => {
  for (const place of [{ israel: true, walled: true }, { israel: false }]) {
    for (let date = dayNumber('2026-09-12'); date < dayNumber('2027-10-02'); date = offsetDay(date, 1)) {
      const { kitzur, rambam } = additionalDailyHalachot(calendarDay(date, place), place.israel);
      assert.ok(kitzur.text?.trim());
      assert.ok(rambam.text?.trim());
    }
  }
});
