import test from 'node:test';
import assert from 'node:assert/strict';
import { groupObservances, loadObservances } from '../src/observances.mjs';
import { loadPrintEditorial } from '../src/pdf-editorial.mjs';
import { localReadings } from '../src/local-calendar.mjs';

test('Calendar content keeps parasha, special Shabbatot, modern observances, and selected studies', () => {
  const date = '2026-04-25';
  const result = groupObservances([
    { date, category: 'parashat', hebrew: 'פרשת אחרי מות־קדשים' },
    { date, category: 'holiday', subcat: 'shabbat', hebrew: 'שבת הגדול' },
    { date, category: 'holiday', subcat: 'modern', title_orig: 'Yom Yerushalayim', hebrew: 'כותרת במקור' },
    { date, category: 'pirkeiAvotSummer', hebrew: 'פרקי אבות ג׳' },
    { date, category: 'dafyomi', hebrew: 'מנחות דף ק״ד' },
  ], ['parashat', 'specialShabbat', 'modern', 'pirkeiAvot']);
  assert.deepEqual(result.get(date).map(item => item.name),
    ['פרשת אחרי מות־קדשים', 'שבת הגדול', 'יום ירושלים', 'פרקי אבות ג׳']);
});

test('Modern observances include only the selected national days', () => {
  const date = '2026-05-01';
  const items = ["Yom HaAtzma'ut", 'Yom HaZikaron', 'Yom HaShoah', 'Yom Yerushalayim',
    'General Kaddish Day', 'Yom HaAliyah', 'Sigd']
    .map(title_orig => ({ date, category: 'holiday', subcat: 'modern', title_orig, hebrew: title_orig }));
  assert.deepEqual(groupObservances(items, ['modern']).get(date).map(item => item.name),
    ['יום העצמאות', 'יום הזיכרון', 'יום הזיכרון לשואה ולגבורה', 'יום ירושלים', 'יום הקדיש הכללי']);
  assert.equal(groupObservances(items, []).size, 0);
});

test('Printed observances use the same five modern days and respect the setting', async () => {
  const start = '2022-09-26';
  const end = '2023-09-15';
  const selected = await loadObservances({ start, end, israel: true, ids: ['modern'] });
  const printed = await loadPrintEditorial(start, end, true, true);
  const hidden = await loadPrintEditorial(start, end, true, true, false);
  const dates = [...selected].map(([date]) => date);
  assert.deepEqual(dates, ['2023-01-03', '2023-04-18', '2023-04-25', '2023-04-26', '2023-05-19']);
  for (const [date, [{ name }]] of selected) {
    assert.ok(printed.get(date).events.includes(name));
    assert.ok(!hidden.get(date)?.events.includes(name));
  }
  assert.ok(printed.get('2023-01-03').events.includes('צום עשרה בטבת'));
  assert.ok(![...printed.values()].flatMap(day => day.events).some(name => /סיגד|יום העלייה|בן־גוריון|רבין/.test(name)));
});

test('Printed holidays keep standard minor festivals and omit other Hebcal minor entries', async () => {
  for (const israel of [true, false]) {
    // The range covers Birkat Hachamah, Chag HaBanot, and the Elul marker.
    const print = await loadPrintEditorial('2008-09-01', '2010-01-01', israel);
    const events = [...print.values()].flatMap(({ events }) => events);
    assert.ok(!events.some(name => /חג הבנות|למעשר בהמה/.test(name)));
    assert.deepEqual([...print].filter(([, day]) => day.events.includes('ברכת החמה')).map(([date]) => date),
      ['2009-04-08']);
    for (const regular of ['זאת חנוכה', 'פורים', 'פסח שני', 'ל״ג בעומר', 'ט״ו בשבט', 'ט״ו באב']) {
      assert.ok(events.includes(regular), regular);
    }
    const notes = [...print.values()].flatMap(({ notes }) => notes);
    assert.ok(notes.some(name => name.includes('הדלקת נר א׳ של חנוכה')));
  }
});

test('Named readings distinguish nusach, time of service and walled cities', () => {
  const get = (date, walled = false) => localReadings(date, date, true, walled)[0]?.leyning ?? [];
  assert.match(get('2023-04-29').find(row => row.label === 'הפטרה לאשכנזים').text, /הלוא כבני כושיים/);
  assert.match(get('2023-04-29').find(row => row.label === 'הפטרה לספרדים').text, /הלדרוש אותי/);
  assert.match(get('2022-10-05').find(row => row.label === 'הפטרה במנחה').text, /מפטיר יונה/);
  assert.match(get('2022-10-16').find(row => row.label === 'קריאת התורה בליל שמחת תורה').text, /וזאת הברכה/);
  assert.ok(get('2025-03-15', true).some(row => row.label === 'מפטיר בפורים משולש'));
  assert.ok(!get('2025-03-15').some(row => row.label === 'מפטיר בפורים משולש'));
});

test('Calendar and learning are calculated locally, with Israel and diaspora readings', async () => {
  const request = { start: '2022-04-23', end: '2022-04-23', ids: ['parashat', 'dafyomi', 'amudYomi'] };
  const israel = await loadObservances({ ...request, israel: true });
  const diaspora = await loadObservances({ ...request, israel: false });
  assert.ok(israel.get(request.start).some(item => item.id === 'parashat'));
  assert.ok(!diaspora.get(request.start).some(item => item.id === 'parashat'));
  assert.ok(israel.get(request.start).some(item => item.id === 'dafyomi'));
  const recent = await loadObservances({ start: '2026-12-02', end: '2026-12-02', israel: true, ids: ['amudYomi'] });
  assert.ok(recent.get('2026-12-02').some(item => item.id === 'amudYomi'));
});
