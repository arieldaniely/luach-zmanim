import { dayNumber, hebrewDate } from './calendar.mjs';
import { halachaArchiveEntries } from './halachayomit-data.mjs';
import { haravEntries } from './halacha-harav-data.mjs';
import { dateMatchedHalachot } from './halacha-seasonal.mjs';

const articleUrl = 'https://halachayomit.co.il/he/ReadHalacha.aspx?HalachaID=';
const monthLengths = {
  Tishri: 30, Heshvan: 30, Kislev: 30, Tevet: 29, Shevat: 30, 'Adar I': 30, Adar: 29,
  Nisan: 30, Iyar: 29, Sivan: 30, Tamuz: 29, Av: 30, Elul: 29,
};
const monthStarts = new Map();
let cycleLength = 0;
for (const [month, length] of Object.entries(monthLengths)) {
  monthStarts.set(month, cycleLength);
  cycleLength += length;
}

const recurringMonth = month => month === 'Adar II' ? 'Adar' : month;
const articles = halachaArchiveEntries.map(([date, id, title]) => ({
  date, title, source: articleUrl + id,
}));
const byDate = new Map(articles.map(article => [article.date, article]));
const byHebrewDay = new Map();
for (const article of articles) {
  // Year-specific announcements still appear on their publication dates.
  if (/תש[א-ת]{0,3}["״׳'][א-ת](?![א-ת])/u.test(article.title)) continue;
  const { month, day } = hebrewDate(dayNumber(article.date));
  byHebrewDay.set(monthStarts.get(recurringMonth(month)) + day - 1, article);
}

function archivePick(month, day) {
  const index = monthStarts.get(month) + day - 1;
  if (byHebrewDay.has(index)) return byHebrewDay.get(index);

  // When the archive has no entry for this day of Adar I, use a general
  // study from Shevat instead of moving the pre-Purim readings a month early.
  const target = month === 'Adar I' ? monthStarts.get('Shevat') + day - 1 : index;
  for (let distance = 0; distance < cycleLength / 2; distance++) {
    const earlier = (target - distance + cycleLength) % cycleLength;
    const later = (target + distance) % cycleLength;
    const match = byHebrewDay.get(earlier) ?? byHebrewDay.get(later);
    if (match) return match;
  }
}

export function halachaYomit(day) {
  return byDate.get(day.iso) ?? archivePick(recurringMonth(day.h.month), day.h.day);
}

const haravYear = 5787;
const haravArchive = new Map(haravEntries.map(([month, day, title, source]) => [`${month}:${day}`, { title, source }]));

export function additionalDailyHalachot(day, israel = true) {
  const { month, day: date, year } = day.h;
  const entry = haravArchive.get(`${month}:${date}`);
  return {
    harav: entry && {
      category: 'תנא דבי אליהו' + (year === haravYear ? '' : ' · ארכיון תשפ״ז'),
      ...entry,
    },
    ...dateMatchedHalachot(day, israel),
  };
}
