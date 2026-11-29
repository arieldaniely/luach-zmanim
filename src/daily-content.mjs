const sefaria = 'https://www.sefaria.org/';
const yeshiva = 'https://www.yeshiva.org.il/';
const chabad = 'https://www.chabad.org/';
const benIshHai = 'https://he.wikisource.org/wiki/בן_איש_חי_שנה_ראשונה_וישב';
const rainAbroad = chabad + 'library/article_cdo/aid/2060070/jewish/Why-Is-the-Prayer-for-Rain-Based-on-the-Civil-Calendar.htm';

// Hebrew calendar month names match Intl.DateTimeFormat('en-u-ca-hebrew').
const anniversaries = [
  ['Heshvan', 7, 'רבי משה סופר, החתם סופר', 'פוסקים', chabad + 'calendar/view/day_cdo/aid/749996/jewish/Passing-of-Chatam-Sofer.htm'],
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

const dailyNotes = [
  ['Kislev', 19, 'מוסר ותפילה', 'שמחה בעבודת ה׳', 'ספר חסידים מתאר שמחה שמתעוררת בשעת התפילה כפתח לאהבת ה׳ ולדבקות בו.', sefaria + 'Sefer_Chasidim.773'],
  ['Kislev', 24, 'לימוד בזמנו', 'נבואת חגי על בניין הבית', 'בחגי ב׳ מסופר על נבואה שנאמרה בכ״ד בכסלו. בן איש חי מציע לקרוא ביום זה מהפסוק המתאר את התאריך ועד סוף הספר.', benIshHai + '#כג'],
];

export function dailyContent(day, israel) {
  const { month, day: date } = day.h;
  const notes = dailyNotes.filter(([m, d]) => m === month && d === date)
    .map(([, , category, title, text, source]) => ({ category, title, text, source }));
  const note = (category, title, text, source) => notes.push({ category, title, text, source });
  if (day.event.includes('חנוכה') || (month === 'Kislev' && date === 24)) {
    note('הלכה ומנהג', 'חנוכה, הספד ותענית',
      'שולחן ערוך קובע שבימי חנוכה נמנעים מהספד ומתענית. לעניין עלייה לבית העלמין קיימים מנהגים שונים.', sefaria + 'Shulchan_Arukh,_Orach_Chayim.670.1');
  }
  if (month === 'Kislev' && date === 25) {
    note('דברי ימי ישראל', 'חנוכת המקדש ונס פך השמן',
      'מסכת שבת קושרת את שמונת ימי חנוכה לטיהור המקדש ולפך שמן שהספיק לשמונה ימים.', sefaria + 'Shabbat.21b');
  }
  if (day.shabbat && day.event.includes('חנוכה')) {
    note('הלכה ומנהג', 'סעודת שבת חנוכה',
      'בן איש חי מציע להוסיף לכבוד סעודת שבת חנוכה משום פרסום הנס.', benIshHai + '#כח');
    note('מאה ברכות', 'השלמת מאה ברכות בשבת חנוכה',
      'גם בשבת חנוכה, שבה מתווספות ברכות ההלל, כדאי לשים לב למניין הברכות. בגמרא מובא שרב חייא בריה דרב אויא השלים ממניין ברכותיו בשבת וביום טוב באמצעות ברכות על מאכלים ובשמים.', sefaria + 'Menachot.43b');
  }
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
  return { notes, memorials };
}
