import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarYear, dayNumber, fullMonthRange, isoDate, offsetDay, weekday, yearMonths } from '../src/calendar.mjs';
import { pdfDesigns, planPdfCalendar } from '../src/pdf-calendar.mjs';

test('Monthly PDF pages contain every day of one calendar month', t => {
  // The planner needs canvas text measurements but does not draw anything.
  const originalDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({ getContext: () => ({ measureText: text => ({ width: text.length * 6 }) }) }),
  };
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });

  const design = pdfDesigns.find(({ id }) => id === 'monthly-table');
  for (const [system, expected] of [
    ['gregorian', [['2026-09-01', '2026-09-30', 30]]],
    ['hebrew', [['2026-08-14', '2026-09-11', 29], ['2026-09-12', '2026-10-11', 30]]],
  ]) {
    const { start, end } = fullMonthRange(system, dayNumber('2026-09-10'), dayNumber('2026-09-13'));
    const days = [];
    for (let date = start; date <= end; date = offsetDay(date, 1)) {
      const year = calendarYear(date, system);
      const { label: month } = yearMonths(system, year).find(item => item.start <= date && date <= item.end);
      days.push({ iso: isoDate(date), month, year, weekStart: weekday(date) === 0,
        events: ['First note', 'Second note', 'Third note'], moonNotes: [], studies: [] });
    }
    const pages = planPdfCalendar({ days, times: [], studies: [], methods: [{ id: 'test' }] }, design);
    assert.deepEqual(pages.map(({ columns: [rows] }) =>
      [rows[0].day.iso, rows.at(-1).day.iso, rows.length]), expected, system);
  }
});
