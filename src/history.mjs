import { calendarDateLabel, dayNumber, hebrewDate } from './calendar.mjs';
import { earlyHistory, laterHistory } from './history-data.mjs';

// אירועים מקראיים שהתאריך מפורש במקרא; התיארוך משקף את המסופר במקור.
const biblical = [
  ['Nisan', 1, 'הוקם המשכן', 'ביום הראשון לחודש הראשון בשנה השנייה ליציאת מצרים הוקם המשכן.', 'Exodus.40.17'],
  ['Nisan', 10, 'ישראל עולים מן הירדן', 'העם עלה מן הירדן וחנה בגלגל, ממזרח ליריחו.', 'Joshua.4.19'],
  ['Nisan', 14, 'פסח בגלגל', 'בני ישראל חגגו את הפסח בערבות יריחו.', 'Joshua.5.10'],
  ['Nisan', 15, 'היציאה מרעמסס', 'בני ישראל יצאו מרעמסס ממחרת הפסח.', 'Numbers.33.3'],
  ['Iyar', 1, 'מפקד בני ישראל במדבר סיני', 'הציווי למנות את העדה ניתן באחד לחודש השני בשנה השנייה לצאתם ממצרים.', 'Numbers.1.1'],
  ['Iyar', 15, 'ההגעה למדבר סין', 'עדת בני ישראל הגיעה למדבר סין בחודש השני לצאתה ממצרים.', 'Exodus.16.1'],
  ['Iyar', 20, 'המסע ממדבר סיני', 'הענן נעלה מעל המשכן ובני ישראל החלו במסעיהם ממדבר סיני.', 'Numbers.10.11'],
  ['Sivan', 1, 'ההגעה למדבר סיני', 'בחודש השלישי לצאת בני ישראל ממצרים באו מדבר סיני; היום הראשון לפי מסורת חז״ל.', 'Exodus.19.1'],
  ['Av', 1, 'פטירת אהרן הכהן', 'אהרן עלה אל הר ההר ונפטר באחד לחודש החמישי בשנה הארבעים לצאת ישראל ממצרים.', 'Numbers.33.38'],
  ['Elul', 25, 'השלמת חומת ירושלים בימי נחמיה', 'החומה הושלמה בכ״ה באלול לאחר חמישים ושניים ימי עבודה.', 'Nehemiah.6.15'],
  ['Tevet', 10, 'תחילת המצור על ירושלים', 'מלך בבל וצבאו צרו על ירושלים בעשרה לחודש העשירי.', 'II_Kings.25.1'],
  ['Shevat', 1, 'משה פותח בדברי התורה בעבר הירדן', 'באחד לחודש האחד עשר בשנה הארבעים דיבר משה אל בני ישראל.', 'Deuteronomy.1.3'],
];

const idf = 'https://m.www.idf.il/אתרי-יחידות/מלחמת-ששת-הימים/יומן-מלחמה/';
const modern = [
  ['1947-11-29', 'החלטת החלוקה באו״ם', 'עצרת האו״ם קיבלה את החלטה 181 על חלוקת ארץ ישראל לשתי מדינות.', 'https://m.knesset.gov.il/about/occasion/pages/nov29.aspx', 'gregorian'],
  ['1948-05-14', 'הכרזת מדינת ישראל', 'מועצת העם הכריזה בתל אביב על הקמת מדינת ישראל וחתמה על מגילת העצמאות.', 'https://main.knesset.gov.il/About/Lexicon/pages/independence.aspx'],
  ['1967-06-05', 'ששת הימים · היום הראשון', 'חיל האוויר פתח במבצע מוקד; הלחימה התרחבה לחזיתות מצרים וירדן.', idf],
  ['1967-06-06', 'ששת הימים · היום השני', 'צה״ל לחם בחזיתות סיני וירושלים; בקרב גבעת התחמושת נפרצה הדרך לצפון ירושלים.', idf],
  ['1967-06-07', 'ששת הימים · היום השלישי', 'כוחות צה״ל נכנסו לעיר העתיקה בירושלים והגיעו לכותל המערבי.', idf],
  ['1967-06-08', 'ששת הימים · היום הרביעי', 'הכוחות המשיכו להתקדם בסיני לעבר תעלת סואץ.', idf],
  ['1967-06-09', 'ששת הימים · היום החמישי', 'צה״ל פתח בהתקפה על המערך הסורי ברמת הגולן.', idf],
  ['1967-06-10', 'ששת הימים · היום השישי', 'הושלמה ההשתלטות על רמת הגולן ונכנסה לתוקף הפסקת אש בחזית הסורית.', idf],
  ['1973-10-06', 'פרוץ מלחמת יום הכיפורים', 'מצרים וסוריה פתחו במתקפה מתואמת על ישראל ביום הכיפורים.', 'https://www.idf.il/אתרי-יחידות/מלחמת-יום-הכיפורים/'],
  ['2023-10-07', 'מתקפת שבעה באוקטובר', 'חמאס וארגוני טרור נוספים תקפו את יישובי הדרום ואת כוחות הביטחון; אזרחים וחיילים נרצחו ונחטפו.', 'https://www.gov.il/he/pages/october-7'],
  ['2025-06-13', 'תחילת מבצע עם כלביא', 'ישראל פתחה במבצע נגד איראן; במהלך המלחמה שוגרו טילים וכטב״מים לעבר ישראל.', 'https://library.mevaker.gov.il/sites/DigitalLibrary/Pages/Reports/9133-1.aspx'],
  ['2025-06-24', 'הפסקת האש במבצע עם כלביא', 'לאחר שנים עשר ימי לחימה נכנסה לתוקף הפסקת אש בין ישראל לאיראן.', 'https://library.mevaker.gov.il/sites/DigitalLibrary/Pages/Reports/9133-1.aspx'],
  ['2026-02-28', 'תחילת מבצע שאגת הארי', 'ישראל וארצות הברית פתחו במבצע נגד איראן; איראן השיבה בירי לעבר ישראל.', 'https://www.gov.il/BlobFolder/reports/sedergov030926/he/Gov_Docs_2034030926.pdf'],
  ...laterHistory,
].sort(([first], [second]) => first.localeCompare(second))
  .map(([iso, title, text, source, calendar]) => ({
    iso, title, text, source, calendar, h: hebrewDate(dayNumber(iso)),
    dateLabel: calendarDateLabel(dayNumber(iso), calendar ?? 'hebrew'),
  }));

export function historyForDay(day) {
  const { month, day: date } = day.h;
  const notes = biblical.filter(([m, d]) => m === month && d === date)
    .map(([, , title, text, ref]) => ({ category: 'במקרא ובמסורת', title, text, source: 'https://www.sefaria.org/' + ref }));
  for (const [eventMonth, eventDay, title, text, source] of earlyHistory) {
    if (eventDay === date && (eventMonth === month || (eventMonth === 'Adar' && month === 'Adar II'))) {
      notes.push({ category: 'במקרא, במסורת ובתולדות ישראל', title, text, source });
    }
  }
  for (const event of modern) {
    const same = event.calendar === 'gregorian' ? day.iso.slice(5) === event.iso.slice(5)
      : event.h.day === date && (event.h.month === month || (event.h.month === 'Adar' && month === 'Adar II'));
    if (day.iso >= event.iso && same) {
      const { title, text, source, dateLabel } = event;
      notes.push({ category: 'היום בהיסטוריה', title, text, source, dateLabel });
    }
  }
  return notes;
}
