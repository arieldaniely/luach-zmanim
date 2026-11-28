import { calendarPdf } from './pdf-document.mjs';

export const pdfDesigns = [
  {
    id: 'illustrated', name: 'מהדורה מאוירת', detail: 'שבועיים בעמוד, במסגרת צבעונית',
    format: '\u206630 × 20\u2069 ס״מ לרוחב', width: 300, height: 200, columns: 2,
    paper: '#fffdf8', ink: '#18323e', accent: '#345ca1', secondary: '#825719', gold: '#b2864a',
    light: '#edf1f7', rule: '#ced7df', background: '#34515b',
  },
  {
    id: 'classic', name: 'מהדורת דפוס', detail: 'שבועיים בעמוד, בגוני נייר וזהב',
    format: 'A4 לרוחב', width: 297, height: 210, columns: 2,
    paper: '#fffcf5', ink: '#382a22', accent: '#794035', secondary: '#794035', gold: '#b89258',
    light: '#f4ecde', rule: '#ddceba', background: '#f5eddf',
  },
  {
    id: 'monochrome', name: 'מהדורה בשחור לבן', detail: 'שבוע בעמוד, עם תאריכים מוגדלים',
    format: 'A4 לאורך', width: 210, height: 297, columns: 1,
    paper: '#ffffff', ink: '#1c1c1c', accent: '#323232', secondary: '#303030', gold: '#555555',
    light: '#f4f4f4', rule: '#d0d0d0', background: '#ffffff',
  },
];

const unitsPerMm = 4;
const serif = '"Times New Roman", "Noto Serif Hebrew", Georgia, serif';
const sans = 'Arial, "Noto Sans Hebrew", sans-serif';
const range = (first, last) => first === last ? first : first + ' – ' + last;
const timeLineHeight = 10;
const minWeekScale = 0.85;

function chunks(items, count) {
  return Array.from({ length: Math.ceil(items.length / count) }, (_, index) => items.slice(index * count, (index + 1) * count));
}

function font(ctx, size, bold = false, family = sans) {
  ctx.font = (bold ? '700 ' : '400 ') + size + 'px ' + family;
}

function write(ctx, value, x, y, { align = 'right', direction = 'rtl', maxWidth } = {}) {
  ctx.textAlign = align;
  ctx.direction = direction;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y, maxWidth);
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

function rect(ctx, x, y, width, height, color, radius = 0) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

function rule(ctx, x1, x2, y, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function geometry(design) {
  const width = design.width * unitsPerMm;
  const height = design.height * unitsPerMm;
  const margin = design.columns === 2 ? 45 : 48;
  const gutter = 26;
  return {
    width, height, margin, gutter, weekTop: design.columns === 2 ? 102 : 120,
    dayBottom: height - 61, weekHeader: 24,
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

  const slots = timeSlots.map(({ id, ...heading }) => ({ ...heading, value: day.times[panel.method][id].value }));
  const timeHeight = slots.length ? 15 + Math.max(...slots.map(slot => slot.lines.length)) * timeLineHeight : 0;
  const noteHeight = notes.reduce((sum, note) => sum + noteStyles[note.kind].line, 0);
  const dateHeight = box.dateWidth > 75 ? 58 : 47;
  return { day, notes, slots, timeHeight, height: Math.max(dateHeight, noteHeight + 8) + timeHeight + 4 };
}

function weekPanels(ctx, week, series, box) {
  const maxHeight = (box.dayBottom - box.weekTop - box.weekHeader) / minWeekScale;
  const slotWidth = box.panelWidth / Math.max(1, series.times.length);
  const timeSlots = series.times.map(({ id, label }) => ({ id, ...timeHeading(ctx, label, slotWidth - 7) }));
  const panels = [];
  let rows = [];
  let height = 0;
  for (const day of week) {
    const row = measureDay(ctx, day, series, box, timeSlots);
    if (rows.length && height + row.height > maxHeight) {
      panels.push(rows);
      rows = [];
      height = 0;
    }
    rows.push(row);
    height += row.height;
  }
  panels.push(rows);
  return panels;
}

export function planPdfCalendar(calendar, design) {
  const box = geometry(design);
  const ctx = document.createElement('canvas').getContext('2d');
  const weeks = [];
  for (const day of calendar.days) {
    if (!weeks.length || day.weekStart) weeks.push([]);
    weeks.at(-1).push(day);
  }
  const scheduled = calendar.times.filter(time => !time.event);
  const alerts = calendar.times.filter(time => time.event);
  const timeGroups = chunks(scheduled, design.columns === 2 ? 10 : 12);
  if (!timeGroups.length) timeGroups.push([]);
  const series = calendar.methods.flatMap(method => timeGroups.map((times, index) => ({
    method: method.id, label: method.label, times, alerts: index === 0 ? alerts : [],
    studies: index === 0 ? calendar.studies.slice(0, 1) : [], showEvents: true,
    part: timeGroups.length > 1 ? (index + 1) + '/' + timeGroups.length : '',
  })));
  const studyGroups = chunks(calendar.studies.slice(1), 4);
  studyGroups.forEach((studies, index) => {
    series.push({
      label: 'לימוד יומי', times: [], alerts: [], studies, showEvents: false,
      part: studyGroups.length > 1 ? (index + 1) + '/' + studyGroups.length : '',
    });
  });
  return chunks(weeks, design.columns).flatMap(period => series.flatMap(item => {
    const panels = period.flatMap(week => weekPanels(ctx, week, item, box));
    return chunks(panels, design.columns).map(columns => ({ columns, ...item }));
  }));
}

function paintBackdrop(ctx, design, { width, height }) {
  ctx.fillStyle = design.background;
  ctx.fillRect(0, 0, width, height);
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
  const inset = design.id === 'monochrome' ? 24 : 23;
  const radius = design.id === 'illustrated' ? 15 : 1;
  rect(ctx, inset, inset, width - inset * 2, height - inset * 2, design.paper, radius);
  ctx.beginPath();
  ctx.roundRect(inset + 5, inset + 5, width - (inset + 5) * 2, height - (inset + 5) * 2, radius - Math.min(radius, 3));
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
  const badgeWidth = Math.min(ctx.measureText(title).width + 33, box.panelWidth * 0.76);
  const radius = design.id === 'illustrated' ? [11, 1, 11, 1] : 1;
  rect(ctx, right - badgeWidth, titleY - 20, badgeWidth, 40, design.accent, radius);
  ctx.fillStyle = '#ffffff';
  write(ctx, title, right - 16, titleY, { maxWidth: badgeWidth - 31 });
  ctx.fillStyle = design.ink;
  font(ctx, design.columns === 2 ? 23 : 26, true, serif);
  write(ctx, calendar.year, right - badgeWidth - 11, titleY);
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
      font(ctx, 14, true);
      write(ctx, value, slotX, bottom - 9, { align: 'center', direction: 'ltr', maxWidth: slotWidth - 7 });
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
  ctx.fillStyle = design.ink;
  font(ctx, 10);
  const notes = wrap(ctx, calendar.disclaimer, width - margin * 2 - 75);
  if (calendar.credit) notes.push(calendar.credit);
  if (calendar.warning) notes.push(calendar.warning);
  notes.forEach((line, i) => write(ctx, line, right, height - 51 + i * 11));
  font(ctx, 11, true);
  write(ctx, (index + 1) + ' / ' + count, margin, height - 48, { align: 'left', direction: 'ltr' });
}

export function drawPdfPage(canvas, calendar, design, pages, index, density = 1) {
  const page = pages[index];
  const box = geometry(design);
  canvas.width = Math.round(box.width * density);
  canvas.height = Math.round(box.height * density);
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.setTransform(density, 0, 0, density, 0, 0);
  paintBackdrop(ctx, design, box);
  drawHeader(ctx, design, box, calendar, page);
  page.columns.forEach((rows, column) => drawWeek(ctx, design, box, rows, column));
  drawFooter(ctx, design, box, calendar, index, pages.length);
}

export async function exportPdfCalendar(calendar, design, pages, progress, signal) {
  const canvas = document.createElement('canvas');
  const images = [];
  try {
    for (let index = 0; index < pages.length; index += 1) {
      signal.throwIfAborted();
      drawPdfPage(canvas, calendar, design, pages, index, 2.5);
      const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.94));
      if (!jpeg || jpeg.type !== 'image/jpeg') throw new Error('Could not encode calendar page');
      images.push({ jpeg, pixelWidth: canvas.width, pixelHeight: canvas.height });
      progress(index + 1);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    signal.throwIfAborted();
    return calendarPdf(images, design.width, design.height);
  } finally {
    canvas.width = canvas.height = 1;
  }
}
