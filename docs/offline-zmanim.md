# אופק · זמני היום אופליין

ספריית JavaScript וכלי שורת פקודה לחישוב זמני היום. פותחים את ה־ZIP ומריצים מהתיקייה שנפרסה, עם Node.js 20 ומעלה. כל נתוני החישוב כלולים. הגרסה של מסד אזורי הזמן שב־Node משמשת להצגת שעה מקומית.

## שימוש

```sh
node offline/cli.mjs locations "ירושלים"
node offline/cli.mjs methods
node offline/cli.mjs times
node offline/cli.mjs calculate --date 2026-12-11 --location jerusalem --method gra --method ofek-local --time rise --time set --time candles --time rise-visible-25 --rounding seconds
```

הפקודות מחזירות JSON. אפשר לחפש לפי שם בעברית, באנגלית או לפי כינוי שמופיע בקטלוג. הפקודה `locations` בלי מחרוזת חיפוש מחזירה את הקטלוג המלא. אפשר לציין `--method` ו־`--time` כמה פעמים. ברירת המחדל היא שיטת `gra` ועמודות הבסיס. `--candles` קובע מספר דקות לפני השקיעה במקום ברירת המחדל של השיטה והמיקום. `--rounding profile` מפעיל את כללי התצוגה של הפרופיל, ו־`--rounding default` משתמש בהגדרת התצוגה המובנית באתר.

```js
import { calculateZmanim, findLocations, listMethods, listTimes } from './offline/index.mjs';

const { matches } = findLocations('ירושלים');
const result = await calculateZmanim({
  date: '2026-12-11',
  locationId: matches[0].id,
  methodIds: ['gra', 'ofek-local'],
  timeIds: ['rise', 'set', 'candles'],
  rounding: 'seconds',
});
console.log(result.byMethod['ofek-local'].rise);
```

לכל זמן מוחזרים הערך המקורי של המנוע ב־`value`, היחידה ב־`unit` ותצוגת השעה המקומית ב־`local`. זמן מוחלט הוא באלפיות שנייה מאז תחילת 1970 ב־UTC. אורך שעה זמנית נמדד בדקות. זמני שבת, חג וצום מופיעים בתאריכים המתאימים לפי לוח ישראל או חו״ל. כאשר זמן אינו חל או אינו ניתן לחישוב, הערך הוא `null`. `listMethods()` מציג את כללי החישוב ומקורותיהם. דרך ה־API אפשר גם להגדיר פרופיל באמצעות `saveCustomMethod({ id, base, name, rules })`, כמו בשכבת החישוב של האתר.

## כיסוי ונתונים

- קטלוג היישובים האזורי המלא של האתר ומיקומי חו״ל מהמבחר המקורי. החישוב מבוסס על נקודות הייחוס המצורפות בקטלוג.
- גובה היישוב, קואורדינטות, אזור זמן ומנהג הדלקת נרות נלקחים ישירות מקטלוג האתר. נתוני OpenStreetMap זמינים תחת ODbL 1.0. [ייחוס OpenStreetMap](https://www.openstreetmap.org/copyright) · [רישיון ODbL](https://opendatacommons.org/licenses/odbl/1-0/)
- `terrain.bin` מכיל את ערכי Mapzen Terrarium במלוא הרזולוציה עבור גושי השטח שמנוע האופק עשוי לסרוק. קובץ זה כולל את נקודות התצפית הייעודיות לפרופיל ״אופק · זמני היישוב״ ומאפשר ניכוי הרים מותאם. אריחים זהים חולקים רשומה דחוסה, וקובץ התבליט נקרא לפי הצורך. [מקור נתוני הגובה](https://registry.opendata.aws/terrain-tiles/) · [ייחוס מקורות הגובה](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)
- קובץ הטמפרטורה כולל את תאי הרשת של ממוצעי הטמפרטורה החודשיים שבהם נעשה שימוש באינטרפולציה בנקודות התצפית. [NOAA PSL · ממוצעי 1991–2020](https://www.psl.noaa.gov/thredds/dodsC/Datasets/ncep.reanalysis/Monthlies/surface_gauss/air.2m.mon.ltm.1991-2020.nc.html)
- רישיונות Hebcal נמצאים ב־`assets`, ורישיון Astronomy Engine מופיע בראש המודול שלו. קוד אופק מופץ תחת AGPL-3.0-or-later. [קוד המקור של Hebcal](https://github.com/hebcal)

## גרסת 30MB

בישראל נכלל התבליט המלא לצורך חישוב האופק, עם ניכוי מרחק לבחירה עד 100 ק״מ. בחו״ל נשמרות תוצאות סריקת האופק לניכויי מרחק שנבחרו מראש. הערכים נשמרים בדיוק מספרי מלא ובמרווחי הכיוון המקוריים של המנוע. זמן המגע של השמש עם קו הרקיע מחושב בזמן הריצה לכל תאריך.

ניכוי 0 ק״מ בגובה עיניים 1.7 מטר כלול בכל מיקומי חו״ל. נוסף גם ניכוי 2 ק״מ בגובה 1.5 מטר בלייקווד ובאומן, לפי הגדרות הנץ של ״אופק · זמני היישוב״. כך כל כללי ברירת המחדל של השיטות המובנות מכוסים. השדה `terrain` בתוצאה והפונקציה `terrainCoverage(locationId)` מציגים את הניכויים הזמינים לכל גובה עיניים בכל מיקום. בבקשה שתלויה בניכוי שלא כלול בחבילה, התוצאה היא `null` לצד `unavailable: 'terrain-exclusion-not-packed'`.

## בנייה מחדש ממאגר המקור

לבנייה נדרשים Node.js 20 ומעלה ו־Python עם החבילות `Pillow`, `numpy` ו־`brotli`. שלב ההורדה משתמש באריחים שכבר נמצאים ב־`assets/terrain` ובמטמון הבנייה, ומשלים רק את החסר. אחרי השלמת המטמון אפשר ליצור את ה־ZIP גם בלי חיבור לרשת.

```sh
python tools/fetch-offline-terrain.py .local-build/offline-terrain
python tools/build-offline-zmanim.py
```

לגרסה המוגבלת ל־30,000,000 בייט, חלצו תחילה את `terrain.bin` מהחבילה המלאה. הפקודות הבאות משתמשות בקובץ הזה ומוסיפות ניכויי אופק לפי המקום והנפח הפנוי.

```sh
node tools/compile-offline-skylines.mjs terrain.bin .local-build/skylines
node tools/compact-offline-skylines.mjs .local-build/skylines .local-build/skylines-compact
python tools/build-offline-zmanim.py --terrain-pack terrain.bin --skylines .local-build/skylines-compact --output offline-zmanim-30mb.zip
```
