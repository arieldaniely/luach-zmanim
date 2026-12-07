import { historyForDay } from './history.mjs';
import { memorialEntries } from './memorials-data.mjs';
import { hebrewMonths, hebrewNumber } from './calendar.mjs';
const yeshiva = 'https://www.yeshiva.org.il/';
const chabad = 'https://www.chabad.org/';
const rainAbroad = chabad + 'library/article_cdo/aid/2060070/jewish/Why-Is-the-Prayer-for-Rain-Based-on-the-Civil-Calendar.htm';

// מגד ירחים, תרע״ד. אדר של שנה פשוטה משתמש במשפט של אדר ב׳.
const monthVerses = {
  Tishri: 'נשמת היחיד מטהרת במקור ישראל ונשמת האמה כלה במקוה ישראל ה׳ צור עולמים.',
  Heshvan: 'כשהנשמה מאירה – גם שמים עוטי ערפל מפיקים אור נעים.',
  Kislev: 'הברק האלהי שבנשמת החשמונאים נתפוצץ לניצוצות. כשיתקבצו לאבוקה אחת, ישוב להגלות.',
  Tevet: 'צללי החשך של העתקת התורה ליונית, יהפכו לאור, כשיגלה המקור העברי בטהרו.',
  Shevat: 'חשק נטיעת אילנות נובע מחפץ הטבת הדורות הבאים, המובלט בתקפו בעץ החרוב.',
  'Adar I': 'המזכירים כרכים המוקפים מימות יהושע בן־נון, לא יוכלו להשאר עבדי אחשורוש.',
  'Adar II': 'לא רק איש בכוסו יוכר, כי־אם הגוי כולו.',
  Adar: 'לא רק איש בכוסו יוכר, כי־אם הגוי כולו.',
  Nisan: 'יציאת ישראל ממצרים, תשאר לעד האביב של כל העולם כלו.',
  Iyar: 'הגבורה העלאה של תלמידי רבי עקיבא, והצפונה של קדושי הקהלות, מתחברות יחד באוצר הרזים של רשב״י.',
  Sivan: 'אור תורה מתוך ערפל, ומעם נפרד משיח ה׳.',
  Tamuz: 'מבין המצרים נגאל עם, על־ידי מורים חמושים בגבורה רוחנית, שאינם צריכים למקל חובלים.',
  Av: 'גילת עם בשביבי אור ישועה, תקומם אשר הרסה בכיה של חינם.',
  Elul: 'ההכנה לתשובה הכללית, היא קול השופר, המאסף לכל המחנות.',
};
export const monthVerse = month => monthVerses[month] || '';

// Hebrew calendar month names match Intl.DateTimeFormat('en-u-ca-hebrew').
const anniversaries = [
  ['Tishri', 15, 'הרב אברהם אלקנה כהנא שפירא', 'רבני הציונות הדתית', 'https://tashma.co.il/rabanan/658'],
  ['Heshvan', 24, 'הרב שלמה גורן', 'רבני הציונות הדתית', 'https://ph.yhb.org.il/06-11-15/'],
  ['Kislev', 7, 'הרב יעקב משה חרל״פ', 'רבני הציונות הדתית', 'https://gravez.me/deceased/B3897472-AF9B-41E9-926D-6D2A3EE1E8F9'],
  ['Kislev', 19, 'הרב משה צבי נריה', 'רבני הציונות הדתית', 'https://tashma.co.il/rabanan/2343'],
  ['Tevet', 2, 'הרב חיים מאיר דרוקמן', 'רבני הציונות הדתית', 'https://fs.knesset.gov.il/25/law/25_ls1_2965368.pdf'],
  ['Iyar', 1, 'הרב אהרן ליכטנשטיין', 'רבני הציונות הדתית', 'https://etzion.haretzion.org/about-us/rav-aharon-lichtenstein-ztl'],
  ['Iyar', 12, 'הרב נחום אליעזר רבינוביץ׳', 'רבני הציונות הדתית', 'https://www.hamichlol.org.il/נחום_אליעזר_רבינוביץ%27'],
  ['Sivan', 19, 'הרב שאול ישראלי', 'רבני הציונות הדתית', 'https://www.yeshiva.org.il/midrash/3588'],
  ['Tamuz', 19, 'הרב יצחק אייזיק הלוי הרצוג', 'רבני ארץ ישראל', 'https://thekotel.org/he/57957/2/'],
  ['Tamuz', 27, 'הרב יהודה עמיטל', 'רבני הציונות הדתית', 'https://etzion.haretzion.org/6-homepage/homepage/501-archives-yeshiva-pesach5777-5782'],
  ['Kislev', 13, 'רבינא האחרון', 'אמוראים', 'https://ateret-shlomo.org/archive_of_articles/73792/', 'לפי איגרת רב שרירא גאון; יש דעות נוספות בתיארוך.'],
  ['Kislev', 15, 'רבי יהודה הנשיא', 'תנאים · יום הילולה במסורת', 'https://he.wikisource.org/wiki/מחבר:רבי_יהודה_הנשיא', 'התאריך מובא בלוחות כיום זיכרונו.'],
  ['Iyar', 18, 'רבי שמעון בר יוחאי', 'תנאים · יום הילולה במסורת', 'https://www.nli.org.il/he/discover/music/jewish-music/piyut/yearly-cycle/lag-baomer', 'ל״ג בעומר נקשר במסורת ליום פטירתו ולהילולתו.'],
  ['Sivan', 26, 'רבי יונתן בן עוזיאל', 'תנאים · יום הילולה במסורת', 'https://karvenu.co.il/en/hillulot/rabbi-yonatan-ben-uziel/', 'יום ההילולה מקובל במסורת; יום הפטירה אינו ידוע בוודאות.'],
  ['Nisan', 20, 'רב האי גאון', 'גאונים', 'https://forum-otzar-hatorah.co.il/threads/כ-ניסן-יום-פטירת-רב-האי-גאון.3210/'],
  ['Iyar', 26, 'רב סעדיה גאון', 'גאונים', 'https://hameir-laarets.org.il/hilulots/רב-סעדיה-גאון/'],
  ['Sivan', 3, 'רבי עובדיה מברטנורא', 'ראשונים · יום הילולה במסורת', 'https://hevratpinto.org/parsha_hebrew/5782/1130_Bamidbar.pdf', 'התאריך מובא במסורת; קיימות דעות נוספות.'],
  ['Tamuz', 29, 'רבי שלמה יצחקי, רש״י', 'ראשונים', 'https://meyda.education.gov.il/files/Pop/0files/bible-Hamad/Elementary/vaikra-rashi-talmidim.pdf'],
  ['Shevat', 13, 'רבי ברוך סורוצקין', 'ראשי ישיבות', 'https://karvenu.co.il/hillulot/rav-baruch-sorotzkin/'],
  ['Sivan', 27, 'רבי שמעון אשריקי', 'רבני ירושלים', 'https://www.emess.co.il/wp-content/uploads/2026/06/מלוגמא-שלח.pdf'],
  ['Tamuz', 16, 'רבי אברהם יהושע השיל מקופיטשניץ', 'חסידות', 'https://karvenu.co.il/hillulot/rebbe-avraham-yehoshua-heschel-of-kopyczynitz/'],
  ['Tishri', 25, 'רבי משה סופר, החתם סופר', 'פוסקים', chabad + 'calendar/view/day_cdo/aid/749996/jewish/Passing-of-Chatam-Sofer.htm'],
  ['Tevet', 20, 'רבי משה בן מימון, הרמב״ם', 'ראשונים', chabad + 'calendar/view/day_cdo/aid/240823/jewish/Passing-of-Maimonides.htm'],
  ['Tevet', 20, 'רבי יעקב אבוחצירא', 'חכמי צפון אפריקה ומקובלים', chabad + 'kabbalah/magazine_cdo/aid/2432217/jewish/Vaera-5774.htm'],
  ['Tevet', 24, 'רבי שניאור זלמן מלאדי', 'חסידות', chabad + 'kabbalah/magazine_cdo/aid/7205319/jewish/Week-of-Vaeira-5786.htm'],
  ['Adar', 14, 'הרב צבי יהודה הכהן קוק', 'ראשי ישיבות ורבני ישראל', yeshiva + 'wiki/index.php/הרב_צבי_יהודה_הכהן_קוק'],
  ['Nisan', 13, 'רבי יוסף קארו', 'פוסקים', yeshiva + 'wiki/index.php/רבי_יוסף_קארו'],
  ['Sivan', 25, 'הרב מרדכי אליהו', 'ראשי ישיבות ורבני ישראל', yeshiva + 'midrash/pdf/pdf212/din-sivan.pdf'],
  ['Av', 5, 'רבי יצחק לוריא, האר״י', 'מקובלים', chabad + 'calendar/view/day.asp?hdate=5%2F5&mode=j'],
  ['Av', 5, 'הרב חיים עוזר גרודזינסקי', 'פוסקים', chabad + 'calendar/view/day.asp?hdate=5%2F5&mode=j'],
  ['Elul', 3, 'הרב אברהם יצחק הכהן קוק', 'ראשי ישיבות ורבני ישראל', yeshiva + 'wiki/index.php/הרב_אברהם_יצחק_הכהן_קוק'],
  ['Adar', 7, 'משה רבנו', 'מקרא · יום פטירה במסורת', chabad + 'theJewishWoman/article_cdo/aid/2410938/jewish/Miriam-the-Prophetess.htm', 'השנה לפי המניין המסורתי.'],
];

// Alternative names in the imported catalog for people listed above.
const memorialAliases = [
  ['Tishri', 15, /אברהם אלקנה כהנא שפירא/], ['Kislev', 7, /יעקב משה חרל/],
  ['Kislev', 19, /משה צבי נריה/], ['Tevet', 2, /חיים (?:מאיר )?דרוקמן/],
  ['Iyar', 1, /אהרן ליכטנשטיין/], ['Iyar', 12, /נחום אליעזר רבינוביץ/],
  ['Sivan', 19, /שאול ישראלי/], ['Tamuz', 19, /יצחק אייזיק הלוי הרצוג/],
  ['Tamuz', 27, /יהודה עמיטל/], ['Kislev', 13, /רבינא/], ['Kislev', 15, /יהודה הנשיא/],
  ['Iyar', 18, /שמעון בר יוחאי/], ['Sivan', 26, /יונתן בן עוזיאל/],
  ['Nisan', 20, /האי גאון/], ['Iyar', 26, /סעדיה גאון/],
  ['Sivan', 3, /עובדיה מברטנורא/], ['Tamuz', 29, /רש״י|שלמה יצחקי/],
  ['Heshvan', 24, /שלמה גורן/], ['Tishri', 25, /משה סופר.*חתם סופר/],
  ['Tevet', 20, /משה בן מימון|רמב״ם|יעקב אבוחצירא/], ['Tevet', 24, /שניאור זלמן מלאדי/],
  ['Adar', 14, /צבי יהודה.*קוק/], ['Nisan', 13, /יוסף קארו/], ['Sivan', 25, /מרדכי (?:צמח )?אליהו/],
  ['Av', 5, /יצחק לוריא|חיים עוזר/], ['Elul', 3, /אברהם יצחק הכהן קוק/],
  ['Adar', 7, /משה רבנו/],
];

// The source for Ravina gives a year in the Seleucid era. For traditional dates
// lacking a supported death year, leave the year empty.
const featuredYears = new Map([
  ['הרב אברהם אלקנה כהנא שפירא', 5768], ['הרב שלמה גורן', 5755], ['הרב יעקב משה חרל״פ', 5712],
  ['הרב משה צבי נריה', 5756], ['הרב חיים מאיר דרוקמן', 5783], ['הרב אהרן ליכטנשטיין', 5775],
  ['הרב נחום אליעזר רבינוביץ׳', 5780], ['הרב שאול ישראלי', 5755], ['הרב יצחק אייזיק הלוי הרצוג', 5719],
  ['הרב יהודה עמיטל', 5770], ['רבינא האחרון', 'תתי״א לשטרות'], ['רב האי גאון', 4798],
  ['רב סעדיה גאון', 4702], ['רבי שלמה יצחקי, רש״י', 4865], ['רבי ברוך סורוצקין', 5739],
  ['רבי אברהם יהושע השיל מקופיטשניץ', 5727], ['רבי משה סופר, החתם סופר', 5600],
  ['רבי משה בן מימון, הרמב״ם', 4965], ['רבי יעקב אבוחצירא', 5640], ['רבי שניאור זלמן מלאדי', 5573],
  ['הרב צבי יהודה הכהן קוק', 5742], ['רבי יוסף קארו', 5335], ['הרב מרדכי אליהו', 5770],
  ['רבי יצחק לוריא, האר״י', 5332], ['הרב חיים עוזר גרודזינסקי', 5700], ['הרב אברהם יצחק הכהן קוק', 5695],
  ['משה רבנו', 2488],
]);

function memorialDateLabel(month, day, year) {
  const date = hebrewNumber(day) + ' ' + hebrewMonths[month];
  if (!year) return date + ' · שנת פטירה לא צוינה';
  const yearLabel = typeof year === 'number'
    ? hebrewNumber(Math.floor(year / 1000)) + (year % 1000 ? hebrewNumber(year % 1000) : '')
    : year;
  return date + ' ' + yearLabel;
}

const memorialsByDate = new Map();
for (const [month, day, title, source, year] of memorialEntries) {
  const duplicate = memorialAliases.some(([aliasMonth, aliasDay, pattern]) =>
    aliasMonth === month && aliasDay === day && pattern.test(title));
  if (duplicate) continue;
  const key = `${month}:${day}`;
  if (!memorialsByDate.has(key)) memorialsByDate.set(key, []);
  const category = year && year < 4200 ? 'יום הילולה לפי המסורת'
    : month === 'Adar' ? 'יום הילולה · תאריך אדר כפי שמופיע במקור' : 'יום הילולה';
  memorialsByDate.get(key).push({ category, title, source, dateLabel: memorialDateLabel(month, day, year), year });
}

export function dailyContent(day, israel) {
  const { month, day: date } = day.h;
  const notes = [];
  const note = (category, title, text, source) => notes.push({ category, title, text, source });
  const year = Number(day.iso.slice(0, 4));
  const nextYear = year + 1;
  const leap = nextYear % 4 === 0 && (nextYear % 100 !== 0 || nextYear % 400 === 0);
  // Gregorian ranges of the UI are 1901–2099, with at most short export padding.
  if (!israel && year >= 1900 && year < 2100) {
    const target = leap ? '-12-05' : '-12-04';
    const nextDayTarget = leap ? '-12-06' : '-12-05';
    if (day.iso.endsWith(target)) {
      if (day.dow === 5) {
        note('תפילה', 'תחילת שאלת טל ומטר בחו״ל (נדחה למוצאי שבת)',
          'מכיוון שערב זה הוא ליל שבת, מתחילים להוסיף את הבקשה לגשם בברכת השנים רק במוצאי שבת בתפילת ערבית של חול.', rainAbroad);
      } else {
        note('תפילה', 'תחילת שאלת טל ומטר בחו״ל',
          'מכניסת הערב מתחילים להוסיף את הבקשה לגשם בברכת השנים בתפילת העמידה של חול.', rainAbroad);
      }
    } else if (day.iso.endsWith(nextDayTarget) && day.dow === 6) {
      note('תפילה', 'תחילת שאלת טל ומטר בחו״ל (מוצאי שבת)',
        'במוצאי שבת מתחילים להוסיף את הבקשה לגשם בברכת השנים בתפילת העמידה של חול.', rainAbroad);
    }
  }
  if (israel && month === 'Heshvan' && date === 6) {
    note('תפילה', 'תחילת שאלת טל ומטר בארץ ישראל',
      'מנהג ארץ ישראל להתחיל את הבקשה לגשם בערבית של ליל ז׳ בחשוון.', chabad + 'library/article_cdo/aid/487204/jewish/Mar-Cheshvan.htm');
  }
  if (month === 'Tishri' && date === 22) {
    note('תפילה', 'תחילת הזכרת משיב הרוח ומוריד הגשם',
      'מתפילת מוסף של שמיני עצרת מתחילים להזכיר ״משיב הרוח ומוריד הגשם״ בברכת גבורות.', chabad + 'library/article_cdo/aid/487204/jewish/Mar-Cheshvan.htm');
  }
  if (month === 'Nisan' && date === 15) {
    note('תפילה', 'מעבר להזכרת הטל והפסקת שאלת גשמים',
      'מתפילת מוסף של יום ראשון של פסח מפסיקים להזכיר גשם (ועוברים למוריד הטל למנהג הספרדים ונוסח ספרד) ומפסיקים לבקש גשם בברכת השנים.', rainAbroad);
  }
  const memorials = anniversaries.filter(([m, d]) => (m === month || (m === 'Adar' && month === 'Adar II')) && d === date)
    .map(([m, d, title, category, source, text]) => {
      const year = featuredYears.get(title);
      return { category, title, source, dateLabel: memorialDateLabel(m, d, year), year, ...(text ? { text } : {}) };
    });
  const otherAdar = { Adar: 'Adar II', 'Adar II': 'Adar' }[month];
  const listed = [...memorialsByDate.get(`${month}:${date}`) ?? [], ...memorialsByDate.get(`${otherAdar}:${date}`) ?? []];
  for (const entry of listed) {
    if (!memorials.some(person => person.title === entry.title)) memorials.push(entry);
  }
  const recorded = memorials.filter(({ year }) => typeof year !== 'number' || year <= (day.h.year ?? Infinity));
  return { notes, memorials: recorded, history: historyForDay(day) };
}
