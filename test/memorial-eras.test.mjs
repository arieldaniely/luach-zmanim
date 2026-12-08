import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyContent } from '../src/daily-content.mjs';

const memorials = (month, date) => dailyContent({ iso: '2026-01-01', h: { month, day: date } }, true).memorials;

test('memorials include religious Zionist rabbis and sages of different eras', () => {
  for (const [month, date, name, category] of [
    ['Tevet', 2, 'חיים מאיר דרוקמן', 'הציונות הדתית'],
    ['Kislev', 19, 'משה צבי נריה', 'הציונות הדתית'],
    ['Kislev', 13, 'רבינא האחרון', 'אמוראים'],
    ['Iyar', 18, 'שמעון בר יוחאי', 'תנאים'],
    ['Iyar', 26, 'סעדיה גאון', 'גאונים'],
    ['Tamuz', 29, 'רש״י', 'ראשונים'],
    ['Tishri', 10, 'רבי עקיבא', 'תנאים'],
    ['Tishri', 11, 'מר בר רב אשי', 'אמוראים'],
    ['Tishri', 1, 'רב שרירא גאון', 'גאונים'],
    ['Nisan', 11, 'הרמב״ן', 'ראשונים'],
    ['Iyar', 18, 'הרמ״א', 'אחרונים'],
    ['Tishri', 19, 'הגר״א', 'אחרונים'],
  ]) {
    const matching = memorials(month, date).filter(entry => entry.title.includes(name));
    assert.equal(matching.length, 1, name);
    assert.ok(matching[0].category.includes(category), name);
    assert.match(matching[0].source, /^https:\/\//);
  }
  assert.match(memorials('Sivan', 26).find(entry => entry.title.includes('יונתן בן עוזיאל')).text, /אינו ידוע/);
});

test('a regular Adar memorial follows the last Adar in a leap year', () => {
  assert.ok(memorials('Adar', 14).some(entry => entry.title.includes('צבי יהודה')));
  assert.ok(memorials('Adar II', 14).some(entry => entry.title.includes('צבי יהודה')));
  assert.ok(!memorials('Adar I', 14).some(entry => entry.title.includes('צבי יהודה')));
});
