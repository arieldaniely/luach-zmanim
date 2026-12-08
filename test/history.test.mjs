import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDay, dayNumber, offsetDay } from '../src/calendar.mjs';
import { historyForDay } from '../src/history.mjs';
import { localReadings } from '../src/local-calendar.mjs';
import { loadPrintEditorial } from '../src/pdf-editorial.mjs';

const day = iso => calendarDay(dayNumber(iso), { israel: true });
test('Biblical and historical dates retain their original calendar', () => {
  assert.ok(historyForDay(day('2026-11-29')).some(event => event.title.includes('החלוקה')));
  assert.ok(historyForDay(day('2026-03-28')).some(event => event.title.includes('הירדן')));
  for (let n = dayNumber('1967-06-05'); n <= dayNumber('1967-06-10'); n = offsetDay(n, 1)) {
    assert.ok(historyForDay(calendarDay(n, { israel: true })).some(event => event.title.includes('ששת הימים')));
  }
  assert.ok(!historyForDay(day('1940-11-29')).some(event => event.title.includes('החלוקה')));
  // Megillat Taanit & Jewish history additions
  assert.ok(historyForDay({ iso: '2026-08-21', h: { month: 'Elul', day: 7 } }).some(e => e.title.includes('מגילת תענית')));
  assert.ok(historyForDay({ iso: '2026-12-08', h: { month: 'Kislev', day: 28 } }).some(e => e.title.includes('טוריינוס')) === false);
  assert.ok(historyForDay({ iso: '2026-03-01', h: { month: 'Adar', day: 12 } }).some(e => e.title.includes('טוריינוס')));
  assert.ok(historyForDay(day('2026-06-17')).some(e => e.title.includes('שריפת התלמוד')));
  assert.ok(!historyForDay(day('1200-06-17')).some(e => e.title.includes('שריפת התלמוד')));
});
test('print readings are calculated without a network request', async () => {
  const result = await loadPrintEditorial('2026-04-04', '2026-04-04', true);
  const { readings } = result.get('2026-04-04');
  assert.deepEqual(readings.find(entry => entry.label === 'הפטרה'), { label: 'הפטרה', text: 'חזון העצמות היבשות' });
  assert.match(readings.find(entry => entry.label === 'קריאת התורה').text, /^ראה אתה אומר אלי/);
  assert.ok(readings.every(entry => !('reference' in entry) && !entry.text.includes(':')));
  const [local] = localReadings('2026-04-04', '2026-04-04', true);
  assert.equal(local.leyning.find(entry => entry.label === 'הפטרה').reference, 'יחזקאל ל״ז:א׳–ל״ז:י״ד');
  assert.match(local.leyning.find(entry => entry.label === 'קריאת התורה').reference, /^שמות ל״ג:י״ב/);
});
