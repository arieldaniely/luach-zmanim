import test from 'node:test';
import assert from 'node:assert/strict';
import { dayNumber, isoDate, offsetDay } from '../src/calendar.mjs';
import { moladTime, moonBlessingNotes } from '../src/moon-blessing.mjs';
import { summarizePrintEditorial } from '../src/pdf-editorial.mjs';

test('Molad calculation matches the samples in Cheshvan and Kislev 5783', () => {
  assert.equal(new Date(moladTime(5783, 1)).toISOString(), '2022-10-25T07:23:26.837Z');
  assert.equal(new Date(moladTime(5783, 2)).toISOString(), '2022-11-23T20:07:30.170Z');
});

test('Each rite starts after its own threshold and the shared cutoff stays in its night', () => {
  const notes = moonBlessingNotes(dayNumber('2022-11-01'), dayNumber('2022-12-09'), isoDate, date => ({
    start: date + 18 * 3600000, end: offsetDay(date, 1) + 6 * 3600000,
  }), instant => new Date(instant).toISOString().slice(11, 16));
  assert.match(notes.get('2022-11-08')[0], /לשני המנהגים עד 01:45/);
  assert.match(notes.get('2022-11-26')[0], /לאשכנזים מ־20:07/);
  assert.match(notes.get('2022-11-30')[0], /לספרדים מ־20:07/);
  assert.match(notes.get('2022-12-07')[0], /לשני המנהגים עד 06:00/);
});

test('Scripture references use Hebrew numerals for chapters and verses', () => {
  const day = summarizePrintEditorial([{
    date: '2026-12-05', category: 'parashat', hebrew: 'פרשת וישב',
    leyning: { haftarah: 'Zechariah 2:14-4:7', haftarah_sephardic: 'II Samuel 15:16-18' },
  }]).get('2026-12-05');
  assert.equal(day.haftarah, 'זכריה ב׳:י״ד–ד׳:ז׳');
  assert.equal(day.haftarahSephardic, 'שמואל ב׳ ט״ו:ט״ז–י״ח');
});
