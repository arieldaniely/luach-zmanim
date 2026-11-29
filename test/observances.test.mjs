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

test('The feed request uses dates and regional calendar without sharing city details', async () => {
  const request = { start: '2026-04-01', end: '2026-05-31', israel: false, ids: ['parashat', 'modern', 'dafyomi'] };
  const feed = await loadObservances(request, async url => {
    assert.equal(url.searchParams.get('i'), 'off');
    assert.equal(url.searchParams.get('s'), 'on');
    assert.equal(url.searchParams.get('mod'), 'on');
    assert.equal(url.searchParams.get('F'), 'on');
    assert.equal(url.searchParams.get('start'), request.start);
    assert.equal(url.searchParams.has('geo'), false);
    return { ok: true, json: async () => ({ items: [] }) };
  });
  assert.equal(feed.size, 0);
});
