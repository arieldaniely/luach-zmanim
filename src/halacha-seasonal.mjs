import { dayNumber, hebrewDate, hebrewMonths, hebrewNumber, offsetDay } from './calendar.mjs';
import { kitzurChapters } from './halacha-kitzur-data.mjs';
import { rambamBlessings } from './halacha-rambam-data.mjs';
import { rambamSeasonalChapters } from './halacha-rambam-seasonal-data.mjs';

const books = {
  blessings: ['Blessings', 'ברכות', rambamBlessings],
  prayer: ['Prayer_and_the_Priestly_Blessing', 'תפילה וברכת כהנים'],
  shabbat: ['Sabbath', 'שבת'],
  festival: ['Rest_on_a_Holiday', 'שביתת יום טוב'],
  repentance: ['Repentance', 'תשובה'],
  tishri: ['Shofar%2C_Sukkah_and_Lulav', 'שופר, סוכה ולולב'],
  kippur: ['Rest_on_the_Tenth_of_Tishrei', 'שביתת עשור'],
  megillah: ['Scroll_of_Esther_and_Hanukkah', 'מגילה וחנוכה'],
  pesach: ['Leavened_and_Unleavened_Bread', 'חמץ ומצה'],
  fasts: ['Fasts', 'תעניות'],
  offerings: ['Daily_Offerings_and_Additional_Offerings', 'תמידין ומוספין'],
};

// Each item contains a topic, references in Kitzur, and references in a single Rambam book.
const topics = {
  prayer: ['הלכות תפילה', [[12, 1], [18, 1], [18, 4], [12, 2], [18, 9]], 'prayer', [[4, 1], [5, 2], [5, 3], [5, 4]]],
  reading: ['קריאת התורה', [[23, 1], [23, 2], [23, 3], [23, 4], [23, 5]], 'prayer', [[12, 1], [12, 3], [12, 4], [12, 5], [12, 6]]],
  blessings: ['ברכות הנהנין', [[50, 1], [52, 1], [51, 1], [55, 1], [48, 1], [58, 1]], 'blessings', [[1, 2], [8, 1], [8, 4], [8, 13], [3, 1], [9, 1]]],
  friday: ['הכנות לשבת', [[72, 4], [75, 1], [75, 2], [75, 6]], 'shabbat', [[30, 2], [5, 1], [5, 3], [30, 5]]],
  shabbat: ['הלכות שבת', [[77, 1], [77, 2], [77, 14], [79, 1], [72, 1]], 'shabbat', [[29, 1], [29, 5], [30, 9], [30, 7], [30, 1]]],
  roshChodesh: ['ראש חודש', [[97, 2], [97, 4], [19, 10], [97, 5]], 'prayer', [[2, 10], [10, 10], [10, 11], [12, 2]]],
  roshChodeshShabbat: ['שבת ראש חודש', [[97, 2]], 'prayer', [[2, 11]]],
  elul: ['אלול ותשובה', [[128, 1], [128, 2], [128, 3]], 'repentance', [[2, 1], [2, 2], [2, 4]]],
  roshHashanahEve: ['ערב ראש השנה', [[128, 16]], 'repentance', [[3, 4]]],
  roshHashanah: ['ראש השנה', [[129, 14], [129, 23]], 'tishri', [[1, 1], [3, 1]]],
  roshHashanahShabbat: ['ראש השנה שחל בשבת', [[129, 7]], 'tishri', [[2, 6]]],
  tenDays: ['עשרת ימי תשובה', [[130, 1], [129, 3], [130, 2]], 'repentance', [[2, 6], [2, 2], [2, 4]]],
  gedaliah: ['צום גדליה', [[121, 2]], 'fasts', [[5, 2]]],
  kippurEve: ['ערב יום הכיפורים', [[131, 4]], 'repentance', [[2, 9]]],
  kippur: ['יום הכיפורים', [[133, 1]], 'kippur', [[1, 4]]],
  sukkahSetup: ['הכנות לסוכות', [[134, 1], [134, 2], [134, 3], [136, 1]], 'tishri', [[4, 1], [4, 2], [5, 1], [7, 5]]],
  sukkotFirst: ['ישיבה בסוכה בליל החג', [[135, 3]], 'tishri', [[6, 7]]],
  sukkotSecond: ['יום טוב שני של סוכות', [[135, 4]], 'tishri', [[6, 5]]],
  sukkah: ['ישיבה בסוכה', [[135, 1], [135, 7], [135, 8], [135, 12]], 'tishri', [[6, 5], [6, 6], [6, 8], [6, 12]]],
  lulav: ['ארבעת המינים', [[137, 1], [137, 2], [137, 3]], 'tishri', [[7, 6], [7, 9], [7, 10]]],
  hoshana: ['הושענא רבה', [[138, 2]], 'tishri', [[7, 20]]],
  sheminiAtzeret: ['שמיני עצרת', [[138, 4]], 'prayer', [[2, 15]]],
  sheminiDiaspora: ['שמיני עצרת בחו״ל', [[138, 5]], 'tishri', [[6, 13]]],
  simchatTorah: ['שמחת תורה', [[138, 7]], 'festival', [[1, 1]]],
  rain: ['שאלת גשמים', [[19, 6]], 'prayer', [[2, 16]]],
  chanukahPrep: ['הכנות לחנוכה', [[139, 4], [139, 7], [139, 9], [139, 12]], 'megillah', [[4, 6], [4, 7], [4, 1], [3, 4]]],
  chanukah: ['חנוכה', [[139, 12], [139, 22], [139, 7], [139, 14], [139, 16], [139, 21], [139, 15], [139, 23]], 'megillah', [[3, 4], [3, 5], [4, 7], [4, 5], [4, 9], [4, 11], [4, 12], [3, 3]]],
  chanukahFriday: ['ערב שבת חנוכה', [[139, 17]], 'megillah', [[4, 14]]],
  chanukahShabbat: ['שבת חנוכה', [[139, 24]], 'prayer', [[2, 13]]],
  chanukahShabbatRoshChodesh: ['שבת חנוכה וראש חודש', [[139, 25]], 'prayer', [[2, 13]]],
  tevetFast: ['עשרה בטבת', [[121, 3]], 'fasts', [[5, 2]]],
  tuBishvat: ['ט״ו בשבט וברכות הפירות', [[139, 26]], 'blessings', [[8, 1]]],
  purimPrep: ['הכנות לפורים', [[141, 5], [141, 7], [141, 9]], 'megillah', [[1, 1], [1, 2], [1, 3]]],
  estherFast: ['תענית אסתר', [[141, 2]], 'fasts', [[5, 5]]],
  purim: ['מצוות פורים', [[141, 7], [142, 1], [142, 3]], 'megillah', [[1, 3], [2, 15], [2, 16]]],
  purimMegillah: ['קריאת המגילה בפורים משולש', [[141, 17]], 'megillah', [[1, 3]]],
  purimShabbat: ['פורים משולש בשבת', [[141, 6]], 'prayer', [[2, 13]]],
  purimMeal: ['סעודת פורים משולש', [[142, 5]], 'megillah', [[2, 15]]],
  pesachPrep: ['הכנות לפסח', [[107, 1], [116, 1], [111, 1], [118, 1]], 'pesach', [[5, 1], [2, 1], [2, 3], [7, 7]]],
  shabbatHagadol: ['שבת הגדול', [[107, 3]], 'pesach', [[7, 1]]],
  pesachEve: ['ערב פסח', [[113, 6]], 'pesach', [[3, 2]]],
  pesachEveFriday: ['בדיקת חמץ כשערב פסח חל בשבת', [[115, 1]], 'pesach', [[3, 3]]],
  pesachEveShabbat: ['ערב פסח שחל בשבת', [[115, 2]], 'pesach', [[3, 3]]],
  seder: ['ליל הסדר', [[119, 1], [118, 1]], 'pesach', [[7, 1], [8, 1]]],
  cholHamoed: ['חול המועד', [[104, 1], [104, 2], [104, 3]], 'festival', [[7, 1], [7, 2]]],
  pesachLast: ['ימי יום טוב של פסח', [[103, 1]], 'festival', [[6, 16]]],
  omer: ['ספירת העומר', [[120, 1], [120, 2], [120, 3], [120, 4]], 'offerings', [[7, 22], [7, 23], [7, 24], [7, 25]]],
  lagBaomer: ['ל״ג בעומר וספירת העומר', [[120, 6]], 'offerings', [[7, 22]]],
  shavuotPrep: ['לקראת שבועות', [[120, 11]], 'offerings', [[8, 1]]],
  shavuot: ['חג השבועות', [[120, 11]], 'offerings', [[8, 1]]],
  tamuzFast: ['צום י״ז בתמוז', [[121, 4]], 'fasts', [[5, 2]]],
  threeWeeks: ['בין המצרים', [[122, 1], [122, 2], [122, 3]], 'fasts', [[5, 1], [5, 2], [5, 4]]],
  nineDays: ['תשעת הימים', [[122, 7], [122, 8], [122, 9]], 'fasts', [[5, 6]]],
  avFastEve: ['ערב תשעה באב', [[123, 2]], 'fasts', [[5, 8]]],
  avFast: ['תשעה באב', [[124, 5]], 'fasts', [[5, 7]]],
  delayedAvFast: ['תשעה באב נדחה', [[125, 6]], 'fasts', [[5, 7]]],
  tuBav: ['ט״ו באב ודיני תחנון', [[22, 8]], 'prayer', [[5, 15]]],
};

function dateTopic(day, israel) {
  const { month, day: d } = day.h;
  if (month === 'Elul') return d === 29 ? 'roshHashanahEve' : 'elul';
  if (month === 'Tishri') {
    if (d <= 2) return day.shabbat ? 'roshHashanahShabbat' : 'roshHashanah';
    if (day.kind === 'fast') return 'gedaliah';
    if (d <= 8) return 'tenDays';
    if (d === 9) return 'kippurEve';
    if (d === 10) return 'kippur';
    if (d <= 14) return 'sukkahSetup';
    if (d === 15) return 'sukkotFirst';
    if (d === 16 && !israel) return 'sukkotSecond';
    if (d <= 20) return day.shabbat || d % 2 === 0 ? 'sukkah' : 'lulav';
    if (d === 21) return 'hoshana';
    if (d === 22) return israel ? 'sheminiAtzeret' : 'sheminiDiaspora';
    if (d === 23 && !israel) return 'simchatTorah';
  }
  if (month === 'Heshvan' && (d === 6 || d === 7) && israel) return 'rain';
  if (day.event.includes('חנוכה')) {
    if (day.dow === 5 && !day.event.includes('זאת חנוכה')) return 'chanukahFriday';
    if (day.shabbat) return day.event.includes('ראש חודש') ? 'chanukahShabbatRoshChodesh' : 'chanukahShabbat';
    return 'chanukah';
  }
  if (month === 'Kislev' && d >= 21 && d <= 24) return d === 24 && day.dow === 5 ? 'chanukahFriday' : 'chanukahPrep';
  if (month === 'Tevet' && day.kind === 'fast') return 'tevetFast';
  if (month === 'Shevat' && d === 15) return 'tuBishvat';
  if (month === 'Adar' || month === 'Adar II') {
    if (day.kind === 'fast') return 'estherFast';
    if (day.event === 'פורים משולש') {
      if (day.shabbat) return 'purimShabbat';
      return d === 16 ? 'purimMeal' : 'purimMegillah';
    }
    if (d >= 14 && d <= 15 && day.event.includes('פורים')) return 'purim';
    if (d >= 8 && d <= 13) return 'purimPrep';
  }
  if (month === 'Nisan') {
    if (d === 14) return day.shabbat ? 'pesachEveShabbat' : 'pesachEve';
    if (d === 13 && day.dow === 5) return 'pesachEveFriday';
    if (d < 14) return day.shabbat && d >= 8 ? 'shabbatHagadol' : 'pesachPrep';
    if (d === 15 || (d === 16 && !israel)) return 'seder';
    if (d === 16) return 'omer';
    if (d <= 20) return 'cholHamoed';
    if (d === 21 || (d === 22 && !israel)) return 'pesachLast';
  }
  if (month === 'Iyar' && d === 18) return 'lagBaomer';
  if (month === 'Sivan' && d >= 3 && d <= 5) return 'shavuotPrep';
  if (month === 'Sivan' && (d === 6 || (d === 7 && !israel))) return 'shavuot';
  if (month === 'Tamuz' && day.kind === 'fast') return 'tamuzFast';
  if (month === 'Tamuz' && d >= 17 && !day.shabbat) return 'threeWeeks';
  if (month === 'Av') {
    if (day.kind === 'longFast') return d === 10 ? 'delayedAvFast' : 'avFast';
    if (d === 8 && !day.shabbat && !day.candles) return 'avFastEve';
    if (d <= 8 && !day.shabbat) return 'nineDays';
    if (d === 15) return 'tuBav';
  }
  if ((d === 1 && month !== 'Tishri') || d === 30) return day.shabbat ? 'roshChodeshShabbat' : 'roshChodesh';
  if (day.omer && (day.omer <= 3 || day.omer % 7 === 0)) return 'omer';
  return ['prayer', 'reading', 'blessings', 'prayer', 'reading', 'friday', 'shabbat'][day.dow];
}

const months = Object.keys(hebrewMonths);
const weeklyTopics = new Set(['prayer', 'reading', 'blessings', 'friday', 'shabbat', 'roshChodesh']);

function sectionIndex(day, topic) {
  const { month, day: date } = day.h;
  // The last days of Hanukkah fall on different dates when Kislev is short.
  if (topic === 'chanukah') {
    return month === 'Kislev' ? date - 25 : hebrewDate(offsetDay(dayNumber(day.iso), -7)).day - 18;
  }
  if (topic === 'omer') return day.omer - 1;
  if (weeklyTopics.has(topic)) return Math.floor((date - 1) / 7) + months.indexOf(month) + day.dow;
  return date - 1;
}

export function dateMatchedHalachot(day, israel) {
  const topic = dateTopic(day, israel);
  const [label, kitzurRefs, book, rambamRefs] = topics[topic];
  const index = sectionIndex(day, topic);
  const [kChapter, kVerse] = kitzurRefs[index % kitzurRefs.length];
  const [rChapter, rVerse] = rambamRefs[index % rambamRefs.length];
  const [bookId, bookName, chapters] = books[book];
  const rambamText = chapters ? chapters[rChapter - 1][rVerse - 1] : rambamSeasonalChapters[bookId][rChapter][rVerse];
  const numbered = (level, chapter, section, verse) => `${level} ${hebrewNumber(chapter)}, ${section} ${hebrewNumber(verse)}`;
  return {
    kitzur: {
      category: 'קיצור שולחן ערוך',
      title: `${label} · ${numbered('סימן', kChapter, 'סעיף', kVerse)}`,
      source: `https://www.sefaria.org/Kitzur_Shulchan_Arukh.${kChapter}.${kVerse}?lang=he&vhe=hebrew%7COn_Your_Way`,
      text: kitzurChapters[kChapter - 1][kVerse - 1],
    },
    rambam: {
      category: 'משנה תורה לרמב״ם',
      title: `${label} · הלכות ${bookName}, ${numbered('פרק', rChapter, 'הלכה', rVerse)}`,
      source: `https://www.sefaria.org/Mishneh_Torah%2C_${bookId}.${rChapter}.${rVerse}?lang=he&vhe=hebrew%7CWikisource_Mishneh_Torah`,
      text: rambamText,
      credit: 'נוסח ויקיטקסט דרך ספריא · הותאם ברווחים לתצוגה',
      license: 'https://creativecommons.org/licenses/by-sa/4.0/',
    },
  };
}
