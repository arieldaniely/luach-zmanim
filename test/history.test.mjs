import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDay, dayNumber, offsetDay } from '../src/calendar.mjs';
import { historyForDay } from '../src/history.mjs';
import { loadPrintEditorial } from '../src/pdf-editorial.mjs';

const day = iso => calendarDay(dayNumber(iso), { israel: true });
test('Biblical and historical dates retain their original calendar', () => {
  assert.ok(historyForDay(day('2026-11-29')).some(event => event.title.includes('החלוקה')));
  assert.ok(historyForDay(day('2026-03-28')).some(event => event.title.includes('הירדן')));
  for (let n = dayNumber('1967-06-05'); n <= dayNumber('1967-06-10'); n = offsetDay(n, 1)) {
    assert.ok(historyForDay(calendarDay(n, { israel: true })).some(event => event.title.includes('ששת הימים')));
  }
  assert.ok(!historyForDay(day('1940-11-29')).some(event => event.title.includes('החלוקה')));
});
test('print readings are calculated without a network request', async () => {
  const result = await loadPrintEditorial('2026-04-04', '2026-04-04', true);
  assert.match(result.get('2026-04-04').haftarah, /יחזקאל/);
  assert.match(result.get('2026-04-04').torah, /שמות/);
});
