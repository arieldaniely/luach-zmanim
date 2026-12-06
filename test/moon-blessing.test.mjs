import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDay, dayNumber, isoDate, offsetDay } from '../src/calendar.mjs';
import { isBlessingNight, moladTime, moonBlessingNotes } from '../src/moon-blessing.mjs';
import { scripture } from '../src/reading-names.mjs';

test('Molad calculation matches the samples in Cheshvan and Kislev 5783', () => {
  assert.equal(new Date(moladTime(5783, 1)).toISOString(), '2022-10-25T07:23:26.837Z');
  assert.equal(new Date(moladTime(5783, 2)).toISOString(), '2022-11-23T20:07:30.170Z');
});

test('Each rite starts and ends after its own halachic threshold', () => {
  const notes = moonBlessingNotes(dayNumber('2022-11-01'), dayNumber('2022-12-09'), isoDate, date => ({
    start: date + 18 * 3600000, end: offsetDay(date, 1) + 6 * 3600000,
  }), instant => new Date(instant).toISOString().slice(11, 16));
  // Cheshvan 5783: half-month ends at 01:45 (Ashkenaz), 15 full days ends after dawn (Sepharad, capped at 06:00).
  assert.match(notes.get('2022-11-08')[0], /לאשכנזים .* עד 01:45/);
  assert.match(notes.get('2022-11-08')[1], /לספרדים .* עד 06:00/);
  assert.match(notes.get('2022-11-26')[0], /לאשכנזים מ־20:07/);
  assert.match(notes.get('2022-11-30')[0], /לספרדים מ־20:07/);
  // Kislev 5783: half-month ends Dec 8 14:29 (night of Dec 7 until 06:00), 15 full days adds night of Dec 8 until 20:07.
  assert.match(notes.get('2022-12-07')[0], /לאשכנזים .* עד 06:00/);
  assert.match(notes.get('2022-12-08')[0], /לספרדים .* עד 20:07/);
});

test('Scripture references use Hebrew numerals for chapters and verses', () => {
  assert.equal(scripture('Zechariah 2:14-4:7'), 'זכריה ב׳:י״ד–ד׳:ז׳');
  assert.equal(scripture('II Samuel 15:16-18'), 'שמואל ב׳ ט״ו:ט״ז–י״ח');
});

test('Tishrei blessing opens before Yom Kippur and prints the custom separately', () => {
  const place = { israel: true };
  const notes = moonBlessingNotes(dayNumber('2022-09-26'), dayNumber('2022-10-12'), isoDate, date => {
    if (!isBlessingNight(calendarDay(date, place), calendarDay(offsetDay(date, 1), place))) return null;
    return { start: date + 16 * 3600000, end: offsetDay(date, 1) + 3 * 3600000 };
  }, instant => new Date(instant).toISOString().slice(11, 16));
  assert.match(notes.get('2022-09-28')[0], /תחילת.*לאשכנזים/);
  assert.match(notes.get('2022-10-02')[0], /תחילת.*לספרדים/);
  assert.deepEqual(notes.get('2022-10-05'), ['יש נוהגים לברך ברכת הלבנה במוצאי יום הכיפורים.']);
});
