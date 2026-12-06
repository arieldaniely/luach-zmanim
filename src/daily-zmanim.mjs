import { timeMap, times } from './methods.mjs';

// The daily views use the existing calculations. These labels and explanations
// describe the terms readers see in the interface.
const definitions = {
  dawn: ['עלות השחר', 'dawn', 'תחילת אור הבוקר לפני הזריחה. יש שיטות המודדות את עומק השמש מתחת לאופק, ויש המקדימות את הנץ במספר דקות קבוע או עונתי.'],
  tallit: ['טלית ותפילין', 'tallit', '״משיכיר״ הוא שלב של אור בוקר שבו אפשר להבחין בפרטים. לוחות מתרגמים את השלב הזה לזווית שמש או להפרש זמן מנקודת ייחוס.'],
  rise: ['נץ החמה', 'rise', 'תחילת הופעת השמש באופק. נץ מישורי משתמש באופק פתוח. תיקון גובה ותוואי שטח יכולים לשנות את השעה המוצגת.'],
  shema: ['סוף זמן קריאת שמע', 'book', 'סוף שלוש שעות זמניות מתחילת היום לפי השיטה. בשיטת הגר״א מדידת היום היא מהנץ עד השקיעה. בחישובי מג״א נכללים גם חלקים מהדמדומים.'],
  tefila: ['סוף זמן תפילת שחרית', 'clock', 'סוף ארבע שעות זמניות מתחילת היום. אורך השעה תלוי בנקודות ההתחלה והסיום שבחרה שיטת החישוב.'],
  noon: ['חצות היום', 'sun', 'נקודת האמצע של היום לפי הפרופיל. אפשר לחשב אותה לפי מעבר השמש בשיא גובהה היומי או לפי אמצע טווח הזמנים שנקבע לשיטה.'],
  mincha: ['מנחה גדולה', 'sun', 'המועד המוקדם של זמן מנחה. הלוחות מחשבים אותו בדרך כלל בתוספת חצי שעה זמנית, חצי שעה קבועה או המאוחרת מביניהן.'],
  musaf: ['סוף שבע שעות למוסף', 'clock', 'הסימון מציין את סיום השעה הזמנית השביעית במסגרת היום שבה משתמש הפרופיל לחישוב זה.'],
  minchaSmall: ['מנחה קטנה', 'sun', 'מועד מאוחר יותר לתפילת מנחה, המחושב בדרך כלל לאחר תשע שעות זמניות וחצי מתחילת הטווח של השיטה.'],
  plag: ['פלג המנחה', 'sun', 'נקודת זמן לקראת סוף היום, בדרך כלל שעה ורבע זמנית לפני סיום טווח המדידה. בחירת נקודת הסיום משפיעה על התוצאה.'],
  set: ['שקיעה', 'set', 'ירידת השמש אל מתחת לאופק. באותו מקום אפשר לקבל זמנים שונים לאופק מישורי, לאופק עם תיקון גובה ולאופק המקומי שמסתירים הרים.'],
  night: ['צאת הכוכבים', 'stars', 'נקודת ייחוס לתחילת הלילה ההלכתי. החישובים משתמשים בזווית השמש לאחר השקיעה או בהפרש זמן ממנה, בהתאם לשיטה ולשימוש.'],
  rt: ['צאת הכוכבים · רבנו תם', 'stars', 'חישובים לשיטת רבנו תם משתמשים בין השאר בדקות קבועות, בדקות זמניות או בזווית שמש. בחירת ההגדרה משנה את השעה.'],
  midnight: ['חצות הלילה הבא', 'moon', 'אמצע הלילה שלאחר היום המוצג לפי שיטת החישוב. הסימון ‎+1 לצד שעה מציין שהשעה חלה בתאריך הלועזי הבא.'],
  candles: ['הדלקת נרות', 'candles', 'בערב שבת או חג השעה נקבעת לפי מנהג המקום ביחס לשקיעה. במעבר מיום קדוש לחג עשויה להופיע הדלקה לאחר החשכה.'],
  havdalah: ['צאת שבת וחג', 'stars', 'זמן צאת היום הקדוש לפי כלל הפרופיל. כשחג צמוד לשבת או לחג נוסף, הלוח מתחשב ברצף הימים.'],
  havdalahRt: ['מוצאי שבת · רבנו תם', 'stars', 'זמן מוצאי שבת לפי הגדרת רבנו תם בפרופיל שנבחר. הגדרה זו עשויה להיות שונה מהזמן היומי של רבנו תם באותו פרופיל.'],
  fastStart: ['תחילת צום בבוקר', 'fast', 'מועד תחילת צום יום בבוקר לפי הגדרת עלות השחר של הפרופיל.'],
  fastEvening: ['תחילת צום בערב', 'fast', 'מועד תחילת צום שמתחיל בערב. השעה תלויה בסוג הצום ובכלל שנבחר בפרופיל.'],
  fastEnd: ['סיום הצום', 'fast', 'זמן סיום הצום לפי סוגו. הפרופיל עשוי להגדיר כללים שונים לצום יום, לתשעה באב וליום הכיפורים.'],
  chametzEat: ['סוף זמן אכילת חמץ', 'clock', 'השעה האחרונה לאכילת חמץ בערב פסח לפי מניין שעות היום של הפרופיל.'],
  chametzBurn: ['סוף זמן ביעור חמץ', 'clock', 'המועד להשלמת ביעור החמץ לפי הפרופיל וסדר ערב פסח. הלוח מתחשב גם כשערב פסח חל בשבת.'],
  'meal-before-maariv': ['סוף סעודה לפני ערבית', 'moon', 'זמן השוואה המחושב חצי שעה לפני נקודת צאת הכוכבים שמצוינת בשם החלופה.'],
  'gra-hour': ['אורך שעה זמנית', 'clock', 'משך הזמן בין הנץ לשקיעה המישוריים, מחולק לשנים־עשר חלקים שווים. הערך מוצג כמשך, בדקות.'],
};

const aliases = {
  dawn90: ['dawn', 'עלות נוספת לפי הפרופיל'],
  mgaShema: ['shema', 'מג״א'], graShema: ['shema', 'גר״א'],
  mgaTefila: ['tefila', 'מג״א'], graTefila: ['tefila', 'גר״א'],
  rtFixed: ['rt', '72 דקות קבועות במישור'], rtSeasonal: ['rt', '72 דקות זמניות במישור'],
  rtDegrees: ['rt', '16.1°'], stars85: ['night', '8.5°'], stars928: ['night', '9.28°'],
  'solar-noon': ['noon', 'חצות שמשי'], 'middle-watch': ['midnight', 'אמצע משמרת הלילה השנייה'],
};

export const dailyCardRows = [
  [['dawn'], ['tallit'], ['rise'], ['shema', 'mgaShema', 'graShema'], ['tefila', 'mgaTefila', 'graTefila'], ['noon', 'noon', 'midnight']],
  [['mincha', 'mincha', 'minchaSmall', 'plag'], ['set'], ['night', 'night', 'rt']],
];

export const primaryTimes = { shema: ['mgaShema', 'graShema'], tefila: ['mgaTefila', 'graTefila'] };
export const featuredEvents = ['candles', 'havdalah', 'fastStart', 'fastEvening', 'fastEnd', 'chametzEat', 'chametzBurn'];
export const dailyTimeRows = [
  'dawn', 'tallit', 'rise', 'shema', 'tefila', 'noon', 'mincha', 'musaf', 'minchaSmall', 'plag',
  'meal-before-maariv', 'set', 'night', 'rt', 'midnight', ...featuredEvents, 'havdalahRt', 'gra-hour',
];

export function horizonWindow(now, { rise, set }, previousSet, nextRise) {
  let start = rise;
  let end = set;
  let phase = 'day';
  if (Number.isFinite(rise) && now < rise) {
    [start, end] = [previousSet, rise];
    phase = 'night';
  } else if (Number.isFinite(set) && now >= set) {
    [start, end] = [set, nextRise];
    phase = 'night';
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || now < start || now >= end) return null;
  return { phase, end, progress: (now - start) / (end - start) };
}

function rootFor(id) {
  return timeMap.get(id)?.root ?? aliases[id]?.[0] ?? (definitions[id] ? id : id.split('-')[0]);
}

export function zmanPresentation(id) {
  const root = rootFor(id);
  const item = timeMap.get(id);
  const [title, icon, description] = definitions[root] ?? [item?.title ?? id, 'clock', ''];
  return { title, icon, description, label: aliases[id]?.[1] ?? timeMap.get(id)?.name ?? title };
}

export function zmanAlternatives(root, predicate) {
  const category = rootFor(root);
  return times.filter(item => item.id !== root && rootFor(item.id) === category && predicate(item));
}
