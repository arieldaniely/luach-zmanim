import { historyForDay } from './history.mjs';
import { memorialEntries } from './memorials-data.mjs';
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
];

export function dailyContent(day, israel) {
  const { month, day: date } = day.h;
  const notes = [];
  const note = (category, title, text, source) => notes.push({ category, title, text, source });
  const year = Number(day.iso.slice(0, 4));
  const nextYear = year + 1;
  const leap = nextYear % 4 === 0 && (nextYear % 100 !== 0 || nextYear % 400 === 0);
  // Gregorian ranges of the UI are 1901–2099, with at most short export padding.
  if (!israel && year >= 1900 && year < 2100 && day.iso.endsWith(leap ? '-12-05' : '-12-04')) {
    note('תפילה', 'תחילת שאלת טל ומטר בחו״ל',
      'מכניסת הערב מתחילים להוסיף את הבקשה לגשם בברכת השנים בתפילת העמידה של חול.', rainAbroad);
  }
  if (israel && month === 'Heshvan' && date === 6) {
    note('תפילה', 'תחילת שאלת טל ומטר בארץ ישראל',
      'מנהג ארץ ישראל להתחיל את הבקשה לגשם בערבית של ליל ז׳ בחשוון.', chabad + 'library/article_cdo/aid/487204/jewish/Mar-Cheshvan.htm');
  }
  const memorials = anniversaries.filter(([m, d]) => (m === month || (m === 'Adar' && month === 'Adar II')) && d === date)
    .map(([, , title, category, source]) => ({ category, title, source }));
  for (const [m, d, title, source] of memorialEntries) {
    const sameMonth = m === month || (month === 'Adar II' && m === 'Adar') || (month === 'Adar' && m === 'Adar II');
    if (sameMonth && d === date && !memorials.some(entry => entry.title === title)) {
      memorials.push({ category: m === 'Adar' ? 'יום הילולה · תאריך אדר כפי שמופיע במקור' : 'יום הילולה', title, source });
    }
  }
  return { notes, memorials, history: historyForDay(day) };
}
