import { calendarDay, dayNumber, isoDate, offsetDay } from './calendar.mjs';
import { formatProfileTime, methodMap, timeMap } from './methods.mjs';
import { candleRule, profileTimes } from './profile-rules.mjs';
import { solarDay } from './solar.mjs';

const method = 'terrain-day';
const settings = methodMap.get(method).settings;
export const printedWeekNeedsTerrain = () => true;

function seasonalTime(start, end, hours) {
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? start + (end - start) * hours / 12 : null;
}

export function printedWeekPreset(calendar, place, seconds, roundLeChumra) {
  const candleBasis = 'מהגובה';
  const candleSubtitle = candleRule(settings.candles, place).minutes + ' ' + candleBasis;
  const times = [
    { id: 'rise', label: 'נץ החמה', subtitle: place.horizon ? 'לפי תוואי השטח' : 'במישור', side: 'morning' },
    { id: 'graShema', label: 'סוף שמע', subtitle: 'יום נץ–שקיעה', side: 'morning' },
    { id: 'mgaShema', label: 'סוף שמע', subtitle: 'יום של 19.75°', side: 'morning' },
    { id: 'shema-mga-72', label: 'סוף שמע בשבת', subtitle: 'יום של 16°', side: 'morning' },
    { id: 'graTefila', label: 'סוף תפילת שחרית', subtitle: 'יום נץ–שקיעה', side: 'morning' },
    { id: 'noon', label: 'חצות שמשי', side: 'morning', clockId: 'solar-noon' },
    { id: 'musaf', label: 'מוסף', subtitle: 'סוף שבע שעות זמניות', side: 'morning' },
    { id: 'mincha-later', label: 'מנחה גדולה', subtitle: 'המאוחר מבין שתי השיטות', side: 'afternoon' },
    { id: 'friday-meal', label: 'סעודת יום שישי', subtitle: 'סוף תשע שעות זמניות', side: 'afternoon' },
    { id: 'set-flat', label: 'שקיעה', subtitle: 'במישור', side: 'afternoon' },
    { id: 'set-elevated', label: 'שקיעה', subtitle: 'בתיקון גובה', side: 'afternoon' },
    { id: 'rt-elevated-72', label: 'רבנו תם', subtitle: '72 דקות קבועות', side: 'afternoon' },
    { id: 'rt-angle-16', label: 'רבנו תם', subtitle: '16° מתחת לאופק', side: 'afternoon' },
    { id: 'fourth-meal', label: 'סוף סעודה רביעית', subtitle: 'ארבע שעות זמניות בלילה', side: 'afternoon' },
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
    ...calendar, days, times, methods: [{ id: method, label: 'חישוב אופק' }],
    warning: [calendar.warning, !place.horizon
      ? 'נתוני תוואי השטח לא זמינים לחישוב הנץ הנראה.' : ''].filter(Boolean).join(' '),
    candleLabel: candleSubtitle,
  };
}
