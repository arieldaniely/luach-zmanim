import { flightDefaults } from './flight-zmanim.mjs';

const elAl = ['https://kosherjava.com/zmanim-project/flight/', 'KosherJava · השאלות והתשובות של אל על'];
const starK = ['https://www.star-k.org/articles/kashrus-kurrents/5144/time-related-halachos/', 'הרב דוד הבר · הלכות טיסה, הערה 8'];
const itim = ['https://itimlabina.co.il/en/flight', 'מקור לזווית עלות השחר · עתים לבינה'];
const kosher = ['https://kosherjava.com/zmanim/docs/api/com/kosherjava/zmanim/ComprehensiveZmanimCalendar.html', 'נוסחאות מג״א ב־KosherJava'];
const localMga = (key, name, bounds, source = kosher) => ({
  label: name,
  description: bounds + ' השיטה קובעת את עלות השחר ואת סוף זמני שמע ותפילה של מג״א בנקודה שמתחת למטוס. בטבלה מוצגים גם זמני גר״א.',
  relativeTimes: 'local',
  localMga: key,
  source,
  settings: {},
});

export const flightProfiles = {
  ofek: {
    label: 'זמני יסוד · אופק פני הים',
    description: 'לפי הכללים המפורסמים לשימוש באל על: נץ ושקיעה במישור, עלות ב־16.1° וב־72 דקות, משיכיר ב־11.5°, וצאת ב־8.5° וב־72 דקות. השיטה של 72 דקות רגישה במיוחד לטיסות בקווי רוחב גבוהים.',
    source: elAl,
    settings: { dawn: 'flight', night: 'flight' },
    events: ['dawn', 'tallit', 'rise', 'set', 'night'],
  },
  terrain: {
    label: 'נץ ושקיעה · הקרקע שמתחת למטוס',
    description: 'הרב דוד הבר מביא פוסקים שקובעים את הזמן לפי הקרקע או פני המים מתחת למטוס. התחזית משתמשת בגובה הקרקע ממודל תבליט ובהנחת אופק פתוח. קו הרקיע המקומי עשוי לשנות את זמן הראייה.',
    source: starK,
    settings: { altitude: 'terrain' },
    events: ['rise', 'set'],
  },
  'visible-rise': {
    label: 'נץ נראה · מגובה המטוס',
    description: 'בתיעוד לטיסה מובאת דעה המתחשבת בזריחה הנראית לנוסע לצורך ותיקין. מוצגות תחזיות נץ מגובה המטוס ומפני הים להשוואה. השבירה בגובה הטיסה עשויה לשנות את זמן הראייה.',
    source: elAl,
    settings: { altitude: 'both' },
    events: ['rise'],
  },
  'itim-16': {
    label: 'גר״א · עלות השחר ב־16°',
    description: 'כל זמני הטיסה לפי המודל המקומי של אופק, עם עלות השחר ב־16° לפי הבחירה המוצגת בעתים לבינה.',
    source: itim,
    relativeTimes: 'local',
    settings: { dawn: '16' },
  },
  'itim-1975': {
    label: 'גר״א · עלות השחר ב־19.75°',
    description: 'כל זמני הטיסה לפי המודל המקומי של אופק, עם עלות השחר ב־19.75° לפי הבחירה המוצגת בעתים לבינה.',
    source: itim,
    relativeTimes: 'local',
    settings: { dawn: '19.75' },
  },
  model: {
    label: 'גר״א · שעות זמניות לפי המיקום בטיסה',
    description: 'בכל נקודה לאורך המסלול, שעות גר״א נקבעות לפי הנץ והשקיעה בגובה פני הים באותה נקודה. עלות השחר 16.1°, משיכיר 11.5°, צאת 8.5°, ומנחה גדולה ב־6.5 שעות זמניות.',
    source: starK,
    relativeTimes: 'local',
    settings: {},
  },
  'mga-16.1': localMga('16.1', 'מג״א · 16.1°', 'יום מג״א נמדד בין חציות 16.1° בבוקר ובערב.'),
  'mga-19.75': localMga('19.75', 'מג״א · 19.75°', 'יום מג״א נמדד בין חציות 19.75° בבוקר ובערב.',
    [itim[0], 'בורר עלות השחר ומג״א של עתים לבינה']),
  'mga-fixed72': localMga('fixed72', 'מג״א · 72 דקות קבועות', 'יום מג״א מתחיל 72 דקות לפני הנץ ומסתיים 72 דקות אחרי השקיעה.'),
  'mga-seasonal72': localMga('seasonal72', 'מג״א · 72 דקות זמניות', 'יום מג״א מתארך בעשירית מאורך היום בכל צד של הנץ והשקיעה.'),
  'mga-seasonal90': localMga('seasonal90', 'מג״א · 90 דקות זמניות', 'יום מג״א מתארך בשמינית מאורך היום בכל צד של הנץ והשקיעה.'),
  'mga-ateret40': localMga('ateret', 'עטרת תורה · 40 דקות', 'יום מג״א מתחיל 72 דקות זמניות לפני הנץ ומסתיים 40 דקות קבועות אחרי השקיעה.'),
  'rabbeinu-tam': {
    label: 'גר״א · צאת רבנו תם ב־72 דקות',
    description: 'שעות גר״א לפי המיקום שמתחת למטוס. צאת רבנו תם מוצג 72 דקות אחרי השקיעה לאורך הטיסה, כאפשרות ההשוואה המתועדת באל על.',
    relativeTimes: 'local',
    source: elAl,
    settings: { night: 'fixed72' },
  },
  compare: {
    label: 'השוואה חישובית',
    description: 'בחירת נוסחאות והשוואת אופקים. הזמנים היחסיים מחושבים מחציות השמש לאורך המסלול לפי מודל אופק. זו תחזית לפי ההגדרות שנבחרו.',
    settings: { altitude: 'all', dawn: 'all', mga: 'all', tallit: 'all', night: 'all', mincha: 'all', plag: 'both' },
  },
  custom: {
    label: 'התאמה אישית',
    description: 'בחירת אופק ונוסחאות לחישוב. הזמנים היחסיים מחושבים מחציות השמש לאורך המסלול לפי מודל אופק.',
  },
};

export function flightProfileOptions(profile) {
  return { ...flightDefaults, groundMorning: true, ...profile.settings,
    relativeTimes: profile.relativeTimes, localMga: profile.localMga, events: profile.events };
}
