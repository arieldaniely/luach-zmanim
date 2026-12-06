import { hebrewNumber } from './calendar.mjs';

const books = {
  Genesis: 'בראשית', Exodus: 'שמות', Leviticus: 'ויקרא', Numbers: 'במדבר', Deuteronomy: 'דברים',
  Joshua: 'יהושע', Judges: 'שופטים', 'I Samuel': 'שמואל א׳', 'II Samuel': 'שמואל ב׳',
  'I Kings': 'מלכים א׳', 'II Kings': 'מלכים ב׳', Isaiah: 'ישעיהו', Jeremiah: 'ירמיהו', Ezekiel: 'יחזקאל',
  Hosea: 'הושע', Joel: 'יואל', Amos: 'עמוס', Obadiah: 'עובדיה', Jonah: 'יונה', Micah: 'מיכה',
  Habakkuk: 'חבקוק', Zechariah: 'זכריה', Malachi: 'מלאכי',
  'Song of Songs': 'שיר השירים', Ruth: 'רות', Lamentations: 'איכה', Ecclesiastes: 'קהלת', Esther: 'אסתר',
};
const englishBook = new RegExp('\\b(' + Object.keys(books).join('|') + ') (?=\\d)', 'g');
export const scripture = value => value.split(' | ').join(' + ').replace(englishBook, (_, book) => books[book] + ' ')
  .replace(/\d+/g, digits => hebrewNumber(Number(digits))).replace(/-/g, '–');

const readingTitles = {
  Exodus: { '32:11': 'ויחל משה', '33:12': 'ראה אתה אומר אלי' },
  Leviticus: { '16:1': 'עבודת יום הכיפורים', '18:1': 'פרשת העריות' },
  Numbers: { '28:1': 'קרבנות ראש חודש', '28:9': 'קרבנות שבת וראש חודש' },
  Deuteronomy: { '25:17': 'פרשת זכור', '33:1': 'וזאת הברכה' },
  Ezekiel: { '20:1': 'הלדרוש אותי', '20:2': 'הלדרוש אותי', '37:1': 'חזון העצמות היבשות' },
  Amos: { '9:7': 'הלוא כבני כושיים' },
  Jonah: { '1:1': 'מפטיר יונה' },
};

const megillot = {
  'Song of Songs': 'שיר השירים', Ruth: 'מגילת רות', Lamentations: 'מגילת איכה',
  Ecclesiastes: 'מגילת קהלת', Esther: 'מגילת אסתר',
};
const fasts = new Set(["Asara B'Tevet", 'Tzom Gedaliah', 'Tzom Tammuz', "Ta'anit Esther"]);
const passage = (k, b, e) => ({ k, b, e });
const pesukim = ({ k, b, e }) => scripture(k + ' ' + b + (e && e !== b ? '-' + e : ''));
const samePassages = (a, b) => a.map(pesukim).join() === b.map(pesukim).join();
const partsOf = value => [value].flat().filter(part => part?.k);

export function describeReading(reading, hdate, walled, plain) {
  const { name, type, fullkriyah, weekday, summaryParts } = reading;
  const result = [];
  const add = (label, text, reference) => result.push({ label, text, ...(reference && { reference }) });
  const addReading = (label, parts, { fallback, separator = ' + ', suffix = '' } = {}) =>
    add(label, parts.map(part => readingTitles[part.k]?.[part.b] ?? fallback ?? books[part.k] ?? part.k)
      .join(separator) + suffix, parts.map(pesukim).join(separator));
  const mincha = name.en.endsWith(' (Mincha)');
  const festival = name.en.replace(/ \((?:Mincha|on Shabbat|observed)\)$/, '');
  const purim = festival === 'Purim' || festival === 'Shushan Purim';
  if (festival === 'Shushan Purim' && !walled) return result;
  const fast = fasts.has(festival);
  const tishaBav = festival === "Tish'a B'Av";
  const kippur = festival === 'Yom Kippur';
  const service = mincha ? ' במנחה' : kippur || tishaBav ? ' בשחרית' : '';
  const parasha = 'פרשת ' + plain(name.he);
  const portions = summaryParts ?? [];
  const torah = portions.filter(part => !megillot[part.k]);
  const aliyot = fullkriyah ?? weekday;
  if (torah.length && type === 'holiday' && !(fast && mincha)) {
    const label = fast ? 'קריאת התורה בשחרית ובמנחה' : festival === 'Erev Simchat Torah'
      ? 'קריאת התורה בליל שמחת תורה' : 'קריאת התורה' + service;
    addReading(label, torah, { fallback: plain(name.he), separator: ' · ',
      suffix: purim && walled && festival === 'Purim' ? ' · לפרזים' : '' });
  } else if (aliyot && (type === 'shabbat' || type === 'weekday')) {
    const first = aliyot[1];
    const last = aliyot[type === 'weekday' ? 3 : 7];
    const main = torah[0] ?? (first && last && passage(first.k, first.b, last.e));
    if (main) add('קריאת התורה', parasha, pesukim(main));
    const extra = [aliyot[7], aliyot.M].filter(part => part?.reason);
    if (extra.length) addReading(extra.length > 1 ? 'קריאות נוספות' : 'מפטיר', extra, { separator: ' · ' });
  }

  let ashkenaz = partsOf(reading.haft);
  let sepharad = partsOf(reading.seph);
  let chabad = partsOf(reading.chabad);
  const reason = reading.reason?.haftara ?? '';
  if (reason.startsWith('Shabbat Shuva') && ashkenaz.length) {
    const shuva = ashkenaz[0];
    const micah = passage('Micah', '7:18', '7:20');
    const joel = passage('Joel', '2:15', '2:27');
    ashkenaz = [shuva, joel];
    sepharad = [shuva, micah];
    add('מנהגים נוספים בשבת שובה', 'יש באשכנז שמוסיפים גם את ״מי אל כמוך״. יש שמוסיפים מיכה בווילך ויואל בהאזינו.');
  }
  if (walled && type === 'shabbat' && hdate.getDate() === 15 && hdate.getDay() === 6 &&
      hdate.getMonth() === (hdate.isLeapYear() ? 13 : 12)) {
    addReading('מפטיר בפורים משולש', [passage('Exodus', '17:8', '17:16')], { fallback: 'ויבא עמלק' });
    ashkenaz = [passage('I Samuel', '15:1', '15:34')];
    sepharad = [passage('I Samuel', '15:2', '15:34')];
    chabad = [];
  }
  if (ashkenaz.length) {
    const label = 'הפטרה' + service;
    const differs = sepharad.length && !samePassages(ashkenaz, sepharad);
    const rite = differs || (mincha && (fast || tishaBav)) ? ' לאשכנזים' : '';
    addReading(label + rite, ashkenaz);
    if (differs) addReading(label + ' לספרדים', sepharad);
    if (chabad.length && !samePassages(ashkenaz, chabad)) {
      addReading(label + ' לחב״ד', chabad);
    }
  }
  if (reading.parsha?.[0] === 'Shemot' && !reason) {
    addReading('הפטרה לתימנים ולבבלים', [passage('Ezekiel', '16:1')]);
  }
  if (reading.parsha?.[0] === 'Bo' && !reason) {
    addReading('הפטרה לתימנים ולבבלים', [passage('Isaiah', '18:7')]);
  }
  if (reason.includes('Rosh Chodesh') && !ashkenaz.some(part => part.k === 'Isaiah' && part.b === '66:1')) {
    add('מנהג ספרדים בראש חודש', 'מוסיפים פסוק ראשון ואחרון מ״השמים כסאי״.', 'ישעיהו ס״ו:א׳, כ״ד');
  }
  if (mincha && tishaBav) {
    addReading('הפטרה במנחה לספרדים ולתימנים', [
      passage('Hosea', '14:2', '14:10'), passage('Micah', '7:18', '7:20'),
    ]);
  } else if (mincha && fast) {
    add('מנהג ספרדים במנחה', 'יש קהילות שמפטירות ״דרשו ה׳ בהימצאו״ ויש קהילות שאין מפטירות.');
  }
  for (const part of portions.filter(part => megillot[part.k])) {
    const custom = ['Ruth', 'Song of Songs', 'Ecclesiastes'].includes(part.k) ? ' (מנהג אשכנז)' : '';
    const location = purim && walled && festival === 'Purim' ? ' · לפרזים' : '';
    addReading('קריאת מגילה' + custom, [part], { fallback: megillot[part.k], suffix: location });
  }
  if (walled && festival === 'Purim' && hdate.getDay() === 5) {
    add('פורים משולש במוקפים', 'קוראים מגילת אסתר ביום שישי.');
  }
  return result;
}
