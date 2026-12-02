import test from 'node:test';
import assert from 'node:assert/strict';
import { groupObservances, loadObservances } from '../src/observances.mjs';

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
  const items = ["Yom HaAtzma'ut", 'Yom HaZikaron', 'Yom HaShoah', 'Yom Yerushalayim', 'Yom HaAliyah', 'Sigd']
    .map(title_orig => ({ date, category: 'holiday', subcat: 'modern', title_orig, hebrew: title_orig }));
  assert.deepEqual(groupObservances(items, ['modern']).get(date).map(item => item.name),
    ['יום העצמאות', 'יום הזיכרון', 'יום השואה', 'יום ירושלים']);
  assert.equal(groupObservances(items, []).size, 0);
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
