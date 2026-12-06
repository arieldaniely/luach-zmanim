import { createPdf, writePdfShape, writePdfText } from './pdf-document.mjs';
import { drawReferencePage } from './pdf-reference-layout.mjs';
import { drawPrintedWeek } from './pdf-printed-week.mjs';
import { printedWeekNeedsTerrain, printedWeekPreset } from './pdf-printed-week-times.mjs';
export { loadPdfFonts as loadPdfResources } from './pdf-document.mjs';

const shabbatTimes = ['candles', 'havdalah', 'havdalahRt'];
const prayerTimes = ['mgaShema', 'graShema', 'mgaTefila', 'graTefila'];
const basic = ['dawn', 'tallit', 'rise', ...prayerTimes, 'noon', 'set', 'night', ...shabbatTimes];
const expanded = ['dawn', 'tallit', 'rise', ...prayerTimes, 'noon', 'mincha', 'plag', 'set', 'night', ...shabbatTimes];
const referenceTimes = ['dawn', 'tallit', 'rise', ...prayerTimes,
  'noon', 'mincha', 'minchaSmall', 'plag', 'set', 'night', ...shabbatTimes];
const referenceEvents = ['fastStart', 'fastEvening', 'fastEnd', 'chametzEat', 'chametzBurn'];
const plain = { paper: '#ffffff', ink: '#20262a', accent: '#283945', secondary: '#283945',
  gold: '#a4adb3', light: '#edf1f3', rule: '#d0d7dc', background: '#ffffff', columns: 1 };

export const pdfTimeLabels = {
  dawn90: 'עלות נוספת', musaf: 'סוף זמן מוסף',
  rtFixed: 'רבנו תם · 72 דק׳', rtSeasonal: 'רבנו תם · 72 דק׳ זמניות',
  rtDegrees: 'רבנו תם · 16.1°', stars85: 'צאת הכוכבים · 8.5°', stars928: 'צאת הכוכבים · 9.28°',
  fastStart: 'תחילת הצום', fastEvening: 'תחילת הצום בערב', fastEnd: 'סיום הצום',
};

export const pdfDesigns = [
  {
    id: 'illustrated', name: 'מהדורה מאוירת', detail: 'שבועיים בעמוד, במסגרת צבעונית',
    format: '\u206630 × 20\u2069 ס״מ לרוחב', width: 300, height: 200, columns: 2,
    times: [...referenceTimes, ...referenceEvents], paper: '#ffffff', ink: '#151515', accent: '#5973b8', secondary: '#151515', gold: '#797979',
    light: '#ffffff', rule: '#777777', background: '#56636c',
  },
  {
    id: 'classic', name: 'מהדורת דפוס', detail: 'שבועיים בעמוד, בגוני נייר וזהב',
    format: 'A4 לרוחב', width: 297, height: 210, columns: 2,
    times: referenceTimes, paper: '#fffcf5', ink: '#382a22', accent: '#794035', secondary: '#794035', gold: '#b89258',
    light: '#f4ecde', rule: '#ddceba', background: '#f5eddf',
  },
  {
    id: 'monochrome', name: 'מהדורה בשחור לבן', detail: 'שבוע בעמוד, עם תאריכים מוגדלים',
    format: 'A4 לאורך', width: 210, height: 297, columns: 1,
    times: basic, paper: '#ffffff', ink: '#1c1c1c', accent: '#323232', secondary: '#303030', gold: '#555555',
    light: '#f4f4f4', rule: '#d0d0d0', background: '#ffffff',
  },
  { ...plain, id: 'monthly-table', name: 'טבלה חודשית', detail: 'תאריכים וזמנים בטבלה להדפסה',
    table: 'month', times: basic, format: 'A4 לאורך', width: 210, height: 297 },
  { ...plain, id: 'weekly-table', name: 'טבלה שבועית', detail: 'שבוע אחד בטבלה מרווחת',
    table: 'week', times: expanded, format: 'A4 לרוחב', width: 297, height: 210 },
  { ...plain, id: 'printed-week', name: 'לוח שבועי מודפס', detail: 'שבוע בעמוד, עם זמנים משני צדי הערות היום',
    times: [], preparePreset: printedWeekPreset, presetNeedsTerrain: printedWeekNeedsTerrain,
    format: 'A4 לרוחב', width: 297, height: 210, ink: '#262626', accent: '#343434',
    rule: '#949494',
    colorPalette: { ink: '#302b2d', accent: '#542834', gold: '#b5b88d', rule: '#969b6f' },
  },
];

const unitsPerMm = 4;
const serif = 'Ofek Serif';
const sans = 'Ofek Sans';
const textLayers = new WeakMap();
const range = (first, last) => first === last ? first : first + ' – ' + last;
const timeLineHeight = 10;

function chunks(items, count) {
  return Array.from({ length: Math.ceil(items.length / count) }, (_, index) => items.slice(index * count, (index + 1) * count));
}

function font(ctx, size, bold = false, family = sans) {
  ctx.font = (bold ? '700 ' : '400 ') + size + 'px "' + family + '"';
  const layer = textLayers.get(ctx);
  if (layer) layer.font = { size, bold, font: family };
}

function write(ctx, value, x, y, { align = 'right', direction = 'rtl', maxWidth } = {}) {
  ctx.textAlign = align;
  ctx.direction = direction;
  ctx.textBaseline = 'alphabetic';
  const metrics = ctx.measureText(value);
  const baseline = y + (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
  const layer = textLayers.get(ctx);
  if (layer) {
    const transform = ctx.getTransform();
    layer.texts.push({
      ...layer.font, value, x: x * transform.a + transform.e, y: baseline * transform.d + transform.f,
      width: Math.min(metrics.width, maxWidth ?? Infinity), scaleY: transform.d,
      align, direction, color: ctx.fillStyle,
    });
  } else {
    ctx.fillText(value, x, baseline, maxWidth);
  }
}

function writeClock(ctx, value, x, y, size, maxWidth, family = sans) {
  const clock = /^(\d{1,2}:\d{2})(:\d{2})$/.exec(value);
  font(ctx, size, true, family);
  if (!clock) {
    write(ctx, value, x, y, { align: 'center', direction: 'ltr', maxWidth });
    return;
  }
  const direction = { align: 'left', direction: 'ltr' };
  const main = ctx.measureText(clock[1]);
  font(ctx, size * .68, true, family);
  const seconds = ctx.measureText(clock[2]);
  const total = main.width + seconds.width;
  const scale = Math.min(1, maxWidth / total);
  const left = x - total * scale / 2;
  const baselineOffset = metrics => (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
  font(ctx, size, true, family);
  write(ctx, clock[1], left, y, { ...direction, maxWidth: main.width * scale });
  font(ctx, size * .68, true, family);
  write(ctx, clock[2], left + main.width * scale, y + baselineOffset(main) - baselineOffset(seconds),
    { ...direction, maxWidth: seconds.width * scale });
}

function wrap(ctx, value, width) {
  const lines = [];
  let line = '';
  for (const word of value.split(/\s+/).filter(Boolean)) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function timeHeading(ctx, label, width) {
  font(ctx, 11);
  const lines = wrap(ctx, label, width);
  if (lines.length <= 2) return { lines, size: 11 };

  const words = label.split(' ');
  let best;
  for (let index = 1; index < words.length; index += 1) {
    const pair = [words.slice(0, index).join(' '), words.slice(index).join(' ')];
    const longest = Math.max(...pair.map(line => ctx.measureText(line).width));
    if (!best || longest < best.longest) best = { pair, longest };
  }
  const size = 11 * width / best.longest;
  return size >= 8.5 ? { lines: best.pair, size } : { lines, size: 11 };
}

function traceRoundedRect(ctx, x, y, width, height, radius = 0) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, radius);
  } else {
    ctx.rect(x, y, width, height);
  }
}

function rect(ctx, x, y, width, height, color, radius = 0) {
  const layer = textLayers.get(ctx);
  if (layer?.shapes) {
    const t = ctx.getTransform();
    layer.shapes.push({
      type: 'rect',
      x: (x * t.a + t.e) / 2, y: (y * t.d + t.f) / 2,
      width: (width * t.a) / 2, height: (height * t.d) / 2,
      color, radius: Array.isArray(radius) ? radius.map(r => r * Math.min(t.a, t.d) / 2) : radius * Math.min(t.a, t.d) / 2,
    });
    return;
  }
  ctx.beginPath();
  traceRoundedRect(ctx, x, y, width, height, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

function rule(ctx, x1, x2, y, color, width = 1, dash = []) {
  strokeLine(ctx, x1, y, x2, y, color, width, dash);
}

function strokeLine(ctx, x1, y1, x2, y2, color, width, dash) {
  const layer = textLayers.get(ctx);
  if (layer?.shapes) {
    const t = ctx.getTransform();
    layer.shapes.push({
      type: 'line',
      x1: (x1 * t.a + t.e) / 2, y1: (y1 * t.d + t.f) / 2,
      x2: (x2 * t.a + t.e) / 2, y2: (y2 * t.d + t.f) / 2,
      color, lineWidth: width * Math.min(t.a, t.d) / 2,
      dash: dash.map(length => length * (x1 === x2 ? t.d : t.a) / 2),
    });
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

function geometry(design) {
  const width = design.width * unitsPerMm;
  const height = design.height * unitsPerMm;
  const margin = design.columns === 2 ? 45 : 48;
  const gutter = 26;
  return {
    width, height, margin, gutter, weekTop: design.columns === 2 ? 102 : 120,
    dayBottom: height - (design.id === 'printed-week' ? 68 : 61), weekHeader: 24,
    panelWidth: (width - margin * 2 - gutter * (design.columns - 1)) / design.columns,
    dateWidth: design.columns === 2 ? 75 : 100,
  };
}

const noteStyles = {
  event: { size: 14, bold: true, line: 16 },
  sacred: { size: 18, bold: true, line: 20, family: serif },
  study: { size: 11.5, line: 13 },
  alert: { size: 13, bold: true, line: 15 },
};

function measureDay(ctx, day, panel, box, timeSlots) {
  const notes = [];
  const noteWidth = box.panelWidth - box.dateWidth - 17;
  const add = (value, kind) => {
    const style = noteStyles[kind];
    font(ctx, style.size, style.bold, style.family);
    notes.push(...wrap(ctx, value, noteWidth).map(line => ({ line, kind })));
  };
  if (panel.showEvents) {
    for (const label of day.events) add(label, day.sacred ? 'sacred' : 'event');
    for (const label of day.moonNotes) add(label, 'study');
    for (const { label, text } of day.printEditorial?.readings ?? []) add(label + ' · ' + text, 'study');
    const alerts = panel.alerts.flatMap(column => {
      const time = day.times[panel.method][column.id];
      if (!time) return [];
      return [column.label + ' ' + '\u2066' + time.value + '\u2069' + (time.afterDark ? ' (אחרי החשכה)' : '')];
    });
    if (alerts.length) add(alerts.join('  ·  '), 'alert');
  }
  for (const study of day.studies) {
    if (panel.studies.includes(study.id)) add(study.label + ' · ' + study.name, 'study');
  }

  const slots = timeSlots.map(({ id, ...heading }) => ({ id, ...heading, value: day.times[panel.method][id].value }));
  const timeHeight = slots.length ? 15 + Math.max(...slots.map(slot => slot.lines.length)) * timeLineHeight : 0;
  const noteHeight = notes.reduce((sum, note) => sum + noteStyles[note.kind].line, 0);
  const dateHeight = box.dateWidth > 75 ? 58 : 47;
  return { day, notes, slots, timeHeight, height: Math.max(dateHeight, noteHeight + 8) + timeHeight + 4 };
}

function measureWeek(ctx, week, series, box) {
  const slotWidth = box.panelWidth / Math.max(1, series.times.length);
  const timeSlots = series.times.map(({ id, label }) => ({ id, ...timeHeading(ctx, label, slotWidth - 7) }));
  return week.map(day => measureDay(ctx, day, series, box, timeSlots));
}

export function planPdfCalendar(calendar, design) {
  const box = geometry(design);
  const ctx = document.createElement('canvas').getContext('2d');
  const weeks = [];
  for (const day of calendar.days) {
    if (!weeks.length || day.weekStart) weeks.push([]);
    weeks.at(-1).push(day);
  }
  const scheduled = calendar.times.filter(time => design.table || !time.event);
  const alerts = design.table ? [] : calendar.times.filter(time => time.event);
  const limit = design.preparePreset && calendar.usingPreset ? Math.max(1, scheduled.length) :
    design.table === 'month' || design.id === 'printed-week' ? 10 :
    design.table === 'week' || (calendar.usingPreset && design.columns === 2) ? 13 : 9;
  const groupCount = Math.max(1, Math.ceil(scheduled.length / limit));
  const timeGroups = scheduled.length ? chunks(scheduled, Math.ceil(scheduled.length / groupCount)) : [[]];
  const mainStudies = design.id === 'illustrated' ? [] : calendar.studies.slice(0, 1);
  const series = calendar.methods.flatMap(method => timeGroups.map((times, index) => ({
    method: method.id, label: method.label, times, alerts: index === 0 ? alerts : [],
    studies: index === 0 ? mainStudies : [], showEvents: index === 0,
    part: timeGroups.length > 1 ? (index + 1) + '/' + timeGroups.length : '',
  })));
  const remainingStudies = design.id === 'illustrated' ? calendar.studies.filter(id => id !== 'dafyomi') : calendar.studies.slice(1);
  const studyGroups = chunks(remainingStudies, 4);
  studyGroups.forEach((studies, index) => {
    series.push({
      label: 'לימוד יומי', times: [], alerts: [], studies, showEvents: false,
      part: studyGroups.length > 1 ? (index + 1) + '/' + studyGroups.length : '',
    });
  });
  if (design.table) return planTables(ctx, weeks, series, design, box, calendar);
  if (design.id === 'printed-week') return weeks.flatMap(week => series.map(item => ({
    ...item, columns: [week.map(day => ({ day }))],
  })));
  return chunks(weeks, design.columns).flatMap(period => series.map(item => ({
    ...item, columns: period.map(week => measureWeek(ctx, week, item, box)),
  })));
}

function paintBackdrop(ctx, design, { width, height }, reference = false) {
  const layer = textLayers.get(ctx);
  if (layer?.shapes) {
    rect(ctx, 0, 0, width, height, design.background);
  } else {
    ctx.fillStyle = design.background;
    ctx.fillRect(0, 0, width, height);
  }
  if (design.id === 'illustrated') {
    const colors = [
      [0.12, 0.12, 0.35, '#d99672'], [0.52, 0.02, 0.26, '#c8b18b'], [0.89, 0.06, 0.40, '#7393bd'],
      [0.98, 0.54, 0.28, '#3d7e8c'], [0.88, 0.95, 0.37, '#5a426f'], [0.44, 0.97, 0.31, '#c4926e'],
      [0.03, 0.80, 0.34, '#b8b98a'],
    ];
    for (const [x, y, radius, color] of colors) {
      const wash = ctx.createRadialGradient(x * width, y * height, 0, x * width, y * height, width * radius);
      wash.addColorStop(0, color);
      wash.addColorStop(1, color + '00');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, width, height);
    }
    // Seeded pigment marks keep the preview and every exported page consistent.
    let seed = 661;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let index = 0; index < 1800; index += 1) {
      const x = random() * width;
      const y = random() * height;
      if (x > 45 && x < width - 45 && y > 45 && y < height - 45) continue;
      ctx.beginPath();
      ctx.ellipse(x, y, 2 + random() * 32, 1 + random() * 4, random() * Math.PI, 0, Math.PI * 2);
      ctx.fillStyle = random() > 0.45 ? '#ffedcc18' : '#101e4014';
      ctx.fill();
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ffecbe80';
    for (let index = 0; index < 6; index += 1) {
      ctx.beginPath();
      ctx.ellipse(width * 0.5, height * 0.49, width * (0.44 + index * 0.008), height * 0.49,
        (index - 2) * 0.035, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (reference) return;
  const inset = design.id === 'monochrome' ? 24 : 23;
  const radius = design.id === 'illustrated' ? 15 : 1;
  rect(ctx, inset, inset, width - inset * 2, height - inset * 2, design.paper, radius);
  const strokeRadius = radius - Math.min(radius, 3);
  if (layer?.shapes) {
    const t = ctx.getTransform();
    layer.shapes.push({
      type: 'strokeRect',
      x: ((inset + 5) * t.a + t.e) / 2, y: ((inset + 5) * t.d + t.f) / 2,
      width: ((width - (inset + 5) * 2) * t.a) / 2, height: ((height - (inset + 5) * 2) * t.d) / 2,
      color: design.gold, radius: strokeRadius * Math.min(t.a, t.d) / 2, lineWidth: Math.min(t.a, t.d) / 2,
    });
    return;
  }
  ctx.beginPath();
  traceRoundedRect(ctx, inset + 5, inset + 5, width - (inset + 5) * 2, height - (inset + 5) * 2, strokeRadius);
  ctx.lineWidth = 1;
  ctx.strokeStyle = design.gold;
  ctx.stroke();
}

function drawHeader(ctx, design, box, calendar, page) {
  const { width, margin, weekTop } = box;
  const first = page.columns[0][0].day;
  const last = page.columns.at(-1).at(-1).day;
  const title = [...new Set(page.columns.flatMap(rows => rows.map(({ day }) => day.month)))].join(' – ');
  const right = width - margin;
  const titleY = design.columns === 2 ? 55 : 59;
  const size = design.columns === 2 ? 31 : 37;
  font(ctx, size, true, serif);
  const badgeWidth = Math.min(ctx.measureText(title).width + 33, width * 0.34);
  const radius = design.id === 'illustrated' ? [11, 1, 11, 1] : 1;
  rect(ctx, right - badgeWidth, titleY - 20, badgeWidth, 40, design.accent, radius);
  ctx.fillStyle = '#ffffff';
  write(ctx, title, right - 16, titleY, { maxWidth: badgeWidth - 31 });
  ctx.fillStyle = design.ink;
  font(ctx, design.columns === 2 ? 23 : 26, true, serif);
  const yearX = right - badgeWidth - 11;
  write(ctx, range(first.year, last.year), yearX, titleY, { maxWidth: Math.min(110, yearX - width / 2) });
  font(ctx, 12);
  write(ctx, range(first.fullDate, last.fullDate), right, titleY + 31, { direction: 'ltr' });

  font(ctx, 17, true, serif);
  write(ctx, 'אופק  ·  ' + calendar.place, margin, titleY - 5, { align: 'left', maxWidth: width / 2 - margin });
  font(ctx, 11);
  write(ctx, page.label + (page.part ? '  ·  חלק ' + '\u2066' + page.part + '\u2069' : ''),
    margin, titleY + 13, { align: 'left', maxWidth: width / 2 - margin });
  if (page.showEvents) write(ctx, 'נרות · ' + calendar.candleLabel, margin, titleY + 30, { align: 'left' });
  rule(ctx, margin, right, weekTop - 5, design.gold);
}

function drawDay(ctx, design, box, row, x, top, height) {
  const { panelWidth, dateWidth } = box;
  const right = x + panelWidth;
  const bottom = top + height;
  const dateSize = design.columns === 2 ? 29 : 37;
  const badgeHeight = design.columns === 2 ? 24 : 30;
  const badgeWidth = design.columns === 2 ? 49 : 62;
  const dateX = right - badgeWidth / 2 - 5;
  if (row.day.sacred) rect(ctx, x, top, panelWidth, height, design.light);

  ctx.fillStyle = design.ink;
  font(ctx, 11, true);
  write(ctx, row.day.weekday, dateX, top + 8, { align: 'center' });
  rect(ctx, dateX - badgeWidth / 2, top + 15, badgeWidth, badgeHeight,
    row.day.sacred ? design.secondary : design.accent, design.id === 'illustrated' ? [8, 1, 8, 1] : 1);
  ctx.fillStyle = '#ffffff';
  font(ctx, dateSize, true, serif);
  write(ctx, row.day.hebrewDate, dateX, top + 15 + badgeHeight / 2, { align: 'center' });
  ctx.fillStyle = design.ink;
  font(ctx, 10, true);
  write(ctx, row.day.shortDate, dateX, top + 22 + badgeHeight, { align: 'center', direction: 'ltr' });

  const noteRight = right - dateWidth - 8;
  let noteY = top + 7;
  for (const { line, kind } of row.notes) {
    const style = noteStyles[kind];
    font(ctx, style.size, style.bold, style.family);
    ctx.fillStyle = kind === 'alert' || kind === 'sacred' ? design.secondary : design.ink;
    write(ctx, line, noteRight, noteY + style.line / 2, { maxWidth: panelWidth - dateWidth - 17 });
    noteY += style.line;
  }

  if (row.slots.length) {
    const slotWidth = panelWidth / row.slots.length;
    const timeTop = bottom - row.timeHeight;
    row.slots.forEach(({ lines, size, value }, index) => {
      const slotX = right - slotWidth * (index + 0.5);
      ctx.fillStyle = design.ink;
      font(ctx, size);
      lines.forEach((line, lineIndex) => write(ctx, line, slotX, timeTop + 3 + lineIndex * timeLineHeight,
        { align: 'center', maxWidth: slotWidth - 7 }));
      writeClock(ctx, value, slotX, bottom - 9, 14, slotWidth - 7);
    });
  }
  rule(ctx, x, right, bottom, design.rule);
}

function drawWeek(ctx, design, box, rows, index) {
  const { width, dayBottom, weekTop, weekHeader, margin, panelWidth, gutter } = box;
  const right = width - margin - index * (panelWidth + gutter);
  const x = right - panelWidth;
  rect(ctx, x, weekTop, panelWidth, weekHeader, design.light);
  font(ctx, 11, true);
  ctx.fillStyle = design.ink;
  const start = rows[0].day;
  const end = rows.at(-1).day;
  write(ctx, range(start.hebrewLabel, end.hebrewLabel), right - 7, weekTop + weekHeader / 2);
  write(ctx, range(start.shortDate, end.shortDate), x + 7, weekTop + weekHeader / 2,
    { align: 'left', direction: 'ltr' });
  const room = dayBottom - weekTop - weekHeader;
  const slot = room / 7;
  if (rows.length === 7 && rows.every(row => row.height <= slot)) {
    rows.forEach((row, day) => drawDay(ctx, design, box, row, x, weekTop + weekHeader + slot * day, slot));
    return;
  }
  const total = rows.reduce((sum, row) => sum + row.height, 0);
  const extra = Math.min(Math.max(0, (room - total) / rows.length), room / 7 * 0.35);
  ctx.save();
  ctx.translate(0, weekTop + weekHeader);
  ctx.scale(1, Math.min(1, room / total));
  let top = 0;
  for (const row of rows) {
    const height = row.height + extra;
    drawDay(ctx, design, box, row, x, top, height);
    top += height;
  }
  ctx.restore();
}

function drawFooter(ctx, design, { width, height, margin }, calendar, index, count) {
  const right = width - margin;
  const baseline = height - (design.id === 'printed-week' ? 60 : 51);
  ctx.fillStyle = design.ink;
  font(ctx, 10);
  const notes = wrap(ctx, calendar.disclaimer, width - margin * 2 - 75);
  if (calendar.credit) notes.push(calendar.credit);
  if (calendar.warning) notes.push(calendar.warning);
  notes.forEach((line, i) => write(ctx, line, right, baseline + i * 11));
  font(ctx, 11, true);
  write(ctx, (index + 1) + ' / ' + count, margin, baseline + 3, { align: 'left', direction: 'ltr' });
}

const tableHeaderHeight = 46;
const tableDateWidth = 79;
const tableNoteWidth = 148;
const tableNoteLine = 12;

function planTables(ctx, weeks, series, design, box, calendar) {
  const room = box.dayBottom - box.weekTop - tableHeaderHeight;
  const periods = [];
  for (const week of weeks) {
    const middle = week[Math.min(3, week.length - 1)];
    const key = design.table === 'week' ? middle.fullDate : middle.iso < calendar.start.iso ? calendar.start.month :
      middle.iso > calendar.end.iso ? calendar.end.month : middle.month;
    if (periods.at(-1)?.key !== key) periods.push({ key, weeks: [] });
    periods.at(-1).weeks.push(week);
  }
  return periods.flatMap(period => series.flatMap(item => {
    const pages = [];
    let rows = [];
    let height = 0;
    font(ctx, 11);
    for (const week of period.weeks) {
      const measured = week.map(day => {
        const notes = item.showEvents ? [...day.events, ...day.moonNotes] : [];
        if (item.showEvents) notes.push(...(day.printEditorial?.readings ?? []).map(({ label, text }) => label + ' · ' + text));
        notes.push(...day.studies.filter(study => item.studies.includes(study.id))
          .map(study => study.label + ' · ' + study.name));
        const lines = notes.flatMap(note => wrap(ctx, note, tableNoteWidth - 10));
        const clocks = item.times.map(({ id }) => day.times[item.method][id]);
        const minimum = design.table === 'month' ? 21 : 27;
        return { day, lines, clocks, height: Math.max(minimum, clocks.some(clock => clock?.afterDark) ? 33 : 0,
          6 + lines.length * tableNoteLine) };
      });
      const blockHeight = measured.reduce((sum, row) => sum + row.height, 0);
      if (rows.length && height + blockHeight > room) {
        pages.push({ ...item, columns: [rows] });
        rows = [];
        height = 0;
      }
      rows.push(...measured);
      height += blockHeight;
    }
    if (rows.length) pages.push({ ...item, columns: [rows] });
    return pages;
  }));
}

function drawTable(ctx, design, box, page) {
  const rows = page.columns[0];
  const right = box.width - box.margin;
  const timesRight = right - tableDateWidth - tableNoteWidth;
  const cell = (timesRight - box.margin) / Math.max(1, page.times.length);
  const left = page.times.length ? box.margin : timesRight;
  let top = box.weekTop;
  rect(ctx, left, top, right - left, tableHeaderHeight, design.light);
  font(ctx, 12, true);
  ctx.fillStyle = design.ink;
  write(ctx, 'תאריך', right - 9, top + tableHeaderHeight / 2);
  write(ctx, page.showEvents ? 'מועדים ולימוד' : 'הערות ולימוד', right - tableDateWidth - 6, top + tableHeaderHeight / 2);
  page.times.forEach(({ label }, index) => {
    const x = timesRight - cell * (index + 0.5);
    const heading = timeHeading(ctx, label, cell - 8);
    font(ctx, heading.size, true);
    heading.lines.forEach((line, lineIndex) => write(ctx, line, x,
      top + tableHeaderHeight / 2 + (lineIndex - (heading.lines.length - 1) / 2) * 10,
      { align: 'center', maxWidth: cell - 8 }));
  });
  top += tableHeaderHeight;
  const available = box.dayBottom - top;
  const total = rows.reduce((sum, row) => sum + row.height, 0);
  const extra = design.table === 'week' ? Math.max(0, Math.min(35, (available - total) / rows.length)) : 0;
  ctx.save();
  ctx.translate(0, top);
  ctx.scale(1, Math.min(1, available / total));
  top = 0;
  rows.forEach(({ day, lines, clocks, height }) => {
    const rowHeight = height + extra;
    const center = top + rowHeight / 2;
    if (day.sacred) rect(ctx, left, top, right - left, rowHeight, design.light);
    ctx.fillStyle = design.ink;
    font(ctx, 10.5, true);
    write(ctx, day.hebrewLabel, right - 9, center - 5, { maxWidth: tableDateWidth - 12 });
    font(ctx, 9.5);
    write(ctx, day.weekday + ' · \u2066' + day.shortDate + '\u2069', right - 9, center + 5, { maxWidth: tableDateWidth - 12 });
    font(ctx, 11);
    lines.forEach((line, index) => write(ctx, line, right - tableDateWidth - 6,
      center + (index - (lines.length - 1) / 2) * tableNoteLine, { maxWidth: tableNoteWidth - 10 }));
    clocks.forEach((clock, index) => {
      const x = timesRight - cell * (index + 0.5);
      writeClock(ctx, clock?.value ?? '—', x, center - (clock?.afterDark ? 6 : 0), design.table === 'week' ? 18 : 13, cell - 8);
      if (clock?.afterDark) {
        font(ctx, 9);
        write(ctx, 'אחרי החשכה', x, center + 9, { align: 'center', maxWidth: cell - 8 });
      }
    });
    top += rowHeight;
    rule(ctx, left, right, top, design.rule, day.sacred ? 1.5 : 0.8);
  });
  ctx.restore();
}

export function drawPdfPage(canvas, calendar, design, pages, index, density = 1) {
  const page = pages[index];
  const box = geometry(design);
  canvas.width = Math.round(box.width * density);
  canvas.height = Math.round(box.height * density);
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.setTransform(density, 0, 0, density, 0, 0);
  renderPage(ctx, calendar, design, box, page, index, pages.length);
}

function renderPage(ctx, calendar, design, box, page, index, total) {
  if (design.id === 'illustrated' && page.method) {
    paintBackdrop(ctx, design, box, true);
    drawReferencePage(ctx, calendar, design, page, index, total, { font, write, writeClock, rect, rule, wrap });
    return;
  }
  if (design.id === 'printed-week') {
    drawPrintedWeek(ctx, calendar, design, box, page, { font, write, writeClock, rect, rule, strokeLine, wrap });
    drawFooter(ctx, design, box, calendar, index, total);
    return;
  }
  paintBackdrop(ctx, design, box);
  drawHeader(ctx, design, box, calendar, page);
  if (design.table) drawTable(ctx, design, box, page);
  else page.columns.forEach((rows, column) => drawWeek(ctx, design, box, rows, column));
  drawFooter(ctx, design, box, calendar, index, total);
}

export async function exportPdfCalendar(calendar, design, pages, progress, signal) {
  const pdf = await createPdf(design);
  const vectorOnly = design.id !== 'illustrated';
  const canvas = document.createElement('canvas');
  const box = geometry(design);
  canvas.width = vectorOnly ? 1 : box.width * 2;
  canvas.height = vectorOnly ? 1 : box.height * 2;
  const ctx = canvas.getContext('2d', { alpha: false });
  const layer = { texts: [], shapes: vectorOnly ? [] : null };
  textLayers.set(ctx, layer);
  try {
    for (let index = 0; index < pages.length; index += 1) {
      signal.throwIfAborted();
      layer.texts.length = 0;
      if (layer.shapes) layer.shapes.length = 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.save();
      ctx.scale(2, 2);
      renderPage(ctx, calendar, design, box, pages[index], index, pages.length);
      ctx.restore();
      if (index) pdf.addPage();
      if (vectorOnly) {
        for (const shape of layer.shapes) writePdfShape(pdf, shape);
      } else {
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.89), 'JPEG', 0, 0, design.width, design.height);
      }
      for (const text of layer.texts) writePdfText(pdf, { ...text, x: text.x / 2, y: text.y / 2, scaleY: text.scaleY / 2 });
      progress(index + 1);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    signal.throwIfAborted();
    return pdf.output('blob');
  } finally {
    textLayers.delete(ctx);
    canvas.width = canvas.height = 1;
  }
}
