import { calendarDay, dayNumber, isoDate, offsetDay } from './calendar.mjs';
import { formatProfileTime, methodMap, timeMap } from './methods.mjs';
import { candleRule, itimReferenceHorizonRule, profileTimes } from './profile-rules.mjs';
import { solarDay } from './solar.mjs';

const method = 'itim';
const settings = { ...methodMap.get(method).settings, rise: 'itim-dictionary-rise' };
const riseDistance = place => itimReferenceHorizonRule(place.id, true).split(':')[1];
export const printedWeekNeedsTerrain = place => riseDistance(place) !== undefined;

function seasonalTime(start, end, hours) {
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? start + (end - start) * hours / 12 : null;
}

export function printedWeekPreset(calendar, place, seconds, roundLeChumra) {
  const distance = riseDistance(place);
  const candleBasis = place.id === 'tel-aviv' ? 'מהמישור' : 'מהגובה';
  const candleSubtitle = candleRule(settings.candles, place).minutes + ' ' + candleBasis;
  // Titles and order follow the supplied Jerusalem week and the Itim LaBina dictionary.
  const times = [
    { id: 'rise', label: 'הנץ', subtitle: distance === undefined ? 'במישור' : 'הנראה בניכוי ' + distance + ' ק"מ', side: 'morning' },
    { id: 'mgaShema', label: 'סוזק"ש מג"א', subtitle: "90 במע'", side: 'morning' },
    { id: 'graShema', label: 'סוזק"ש גר"א', side: 'morning' },
    { id: 'graTefila', label: 'סוזת"פ גר"א', side: 'morning' },
    { id: 'friday-meal', label: 'סו"ז סעודה', subtitle: 'גר"א', side: 'morning' },
    { id: 'shema-mga-72', label: 'סוזק"ש מג"א', subtitle: "72 במע'", side: 'morning' },
    { id: 'musaf', label: 'סו"ז מוסף לכתח\'', subtitle: 'גר"א', side: 'morning' },
    { id: 'noon', label: 'חצות היום', subtitle: 'האמיתי', side: 'afternoon', clockId: 'solar-noon' },
    { id: 'mincha-later', label: 'מנחה גדולה', subtitle: 'המאוחר', side: 'afternoon' },
    { id: 'set-flat', label: 'שקיעה', subtitle: 'במישור', side: 'afternoon' },
    { id: 'set-elevated', label: 'שקיעה', subtitle: 'מהגובה (זהירות מלהקל)', side: 'afternoon' },
    { id: 'rt-elevated-72', label: 'צאת ר"ת', subtitle: '72 שוות מהגובה', side: 'afternoon' },
    { id: 'rt-angle-16', label: 'צאת ר"ת', subtitle: "72 במע'", side: 'afternoon' },
    { id: 'fourth-meal', label: 'סו"ז סעודה ד\' לכתח\'', subtitle: 'גר"א', side: 'afternoon' },
    { id: 'candles', label: 'הדלקת נרות', subtitle: candleSubtitle, event: true },
    { id: 'havdalah', label: 'צאת השבת', event: true },
  ];
  const days = calendar.days.map(day => {
    const date = calendarDay(dayNumber(day.iso), place);
    const sun = solarDay(day.iso, place);
    const values = profileTimes(settings, sun, date, place);
    const endsShabbat = date.shabbat && date.havdalah;
    const entries = times.map(({ id, clockId }) => {
      const variant = timeMap.get(id)?.calculate;
      let instant;
      switch (id) {
        case 'noon': instant = sun.noon; break;
        case 'friday-meal': instant = date.dow === 5 ? seasonalTime(sun.rise, sun.set, 9) : null; break;
        case 'fourth-meal':
          instant = endsShabbat ? seasonalTime(sun.set, solarDay(isoDate(offsetDay(date.date, 1)), place).rise, 4) : null;
          break;
        case 'musaf': instant = date.sacred ? seasonalTime(sun.rise, sun.set, 7) : null; break;
        case 'shema-mga-72': instant = date.shabbat ? variant(sun) : null; break;
        case 'rt-elevated-72':
        case 'rt-angle-16': instant = endsShabbat ? variant(sun) : null; break;
        case 'candles': instant = date.candles ? values.candleLighting : date.candlesAfterDark ? values.afterDarkLighting : null; break;
        case 'havdalah': instant = date.havdalah ? values.havdalah : null; break;
        default: instant = variant ? variant(sun) : values[id];
      }
      const clock = Number.isFinite(instant) ? {
        value: formatProfileTime(instant, place.tz, seconds, clockId ?? id, method, date.candlesAfterDark, place, roundLeChumra)
          .replace(/^\d{2}(?=:)/, hour => String(Number(hour) % 12 || 12)),
        ...(id === 'candles' && date.candlesAfterDark ? { afterDark: true } : {}),
        ...(id === 'havdalah' && !date.shabbat ? { label: 'צאת החג' } : {}),
      } : id === 'rise' ? { value: '—' } : null;
      return [id, clock];
    });
    return { ...day, times: { [method]: Object.fromEntries(entries) } };
  });
  return {
    ...calendar, days, times, methods: [{ id: method, label: 'לפי זמני עתים לבינה' }],
    warning: [calendar.warning, distance !== undefined && !place.horizon
      ? 'נתוני תוואי השטח לא זמינים לחישוב הנץ הנראה.' : ''].filter(Boolean).join(' '),
    candleLabel: candleSubtitle,
  };
}
