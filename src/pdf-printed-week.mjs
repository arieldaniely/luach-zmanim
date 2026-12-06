const lineHeight = 15;
const columns = [76, 86, 244, 356, 244, 86];
const colorColumns = [58, 84, 214, 455, 216, 65];
const gridDash = [3, 2];
const parashaBlue = '#296b93';
const noteStyles = {
  event: { bold: true, size: 13 },
  detail: { bold: false, size: 12 },
};
const colorNoteStyles = {
  parasha: { bold: true, size: 13, color: '#ffffff' },
  event: { bold: false, size: 12, color: '#236385' },
  reading: { bold: false, size: 11.5, color: '#8d3040' },
  detail: { bold: false, size: 11, color: '#40383a' },
};

function dayNotes(day, page, colored) {
  const notes = [];
  const add = (values, kind) => {
    for (const text of new Set(values.filter(Boolean))) notes.push({ text, kind });
  };
  if (page.showEvents) {
    const editorial = day.printEditorial;
    const events = editorial?.events ?? [];
    if (colored) add([editorial?.parasha], 'parasha');
    add([
      !colored && editorial?.parasha, ...events,
      ...day.events.filter(event => (!colored || event !== editorial?.parasha) && !events.some(title =>
        title.startsWith(event + ' ') || title.startsWith(event + ':'))),
    ], 'event');
    const readings = (editorial?.readings ?? []).map(({ label, text }) => label + ' · ' + text);
    if (colored) add(readings, 'reading');
    add([
      ...(colored ? [] : readings),
      editorial?.noTachanun && !day.sacred && 'אין אומרים תחנון',
      ...editorial?.notes ?? [], ...day.moonNotes,
    ], 'detail');
  }
  const studies = day.studies.filter(study => page.studies.includes(study.id)).map(({ id, label, name }) =>
    label + ' · ' + (id === 'dafyomi' ? name.replace(/^דף יומי: /, '') : name));
  add(studies, 'detail');
  return notes;
}

function dayAlerts(day, page) {
  return page.alerts.flatMap(({ id, label, subtitle }) => {
    const clock = day.times[page.method][id];
    if (!clock) return [];
    const description = clock.afterDark ? 'אחרי החשכה' : subtitle;
    return [{ id, label: [clock.label ?? label, description].filter(Boolean).join(' '), value: clock.value }];
  });
}

export function drawPrintedWeek(ctx, calendar, design, box, page, { font, write, writeClock, rect, rule, strokeLine, wrap }) {
  const colored = design.colorMode === 'color';
  const styles = colored ? colorNoteStyles : noteStyles;
  let edge = box.width - box.margin;
  const cells = (colored ? colorColumns : columns).map(width => {
    const right = edge;
    edge -= width;
    return { left: edge, right, width, center: right - width / 2 };
  });
  const [hebrew, weekday, morning, notes, afternoon, civil] = cells;
  const split = Math.ceil(page.times.length / 2);
  const timeGroups = page.times[0]?.side
    ? ['morning', 'afternoon'].map(side => page.times.filter(time => time.side === side))
    : [page.times.slice(0, split), page.times.slice(split)];
  const rows = page.columns[0].map(({ day }) => {
    const alerts = dayAlerts(day, page);
    const noteWidth = notes.width - (!colored && alerts.length ? 125 : 24);
    const lines = dayNotes(day, page, colored).flatMap(({ text, kind }) => {
      const { bold, size } = styles[kind];
      font(ctx, size, bold);
      return wrap(ctx, text, noteWidth).map(text => ({ text, kind }));
    });
    const groups = timeGroups.map(group => group.filter(({ id }) => day.times[page.method][id]));
    const noteHeight = lines.length * lineHeight + (colored ? 25 * alerts.length : 0);
    const clockHeight = lineHeight * Math.max(...groups.map(group => group.length));
    const height = Math.max(55, 12 + (colored ? 0 : 38 * alerts.length), 12 + Math.max(noteHeight, clockHeight));
    return { day, lines, groups, alerts, height, noteWidth };
  });

  const writeTimeGroup = (group, cell, day, y) => {
    const labelX = cell.right - 10;
    const clockX = cell.left + (colored ? 27 : 31);
    const lineStart = cell.left + (colored ? 55 : 61);
    const labelWidth = cell.width - (colored ? 68 : 74);
    group.forEach(({ id, label, subtitle }, index) => {
      const lineY = y + (index - (group.length - 1) / 2) * lineHeight;
      const clock = day.times[page.method][id];
      font(ctx, 12, id === 'rise');
      ctx.fillStyle = design.ink;
      const titleWidth = Math.min(ctx.measureText(label).width, labelWidth);
      write(ctx, label, labelX, lineY, { maxWidth: titleWidth });
      let labelEnd = labelX - titleWidth;
      if (subtitle) {
        font(ctx, 10);
        const subtitleWidth = Math.min(ctx.measureText(subtitle).width, labelWidth - titleWidth - 4);
        write(ctx, subtitle, labelEnd - 4, lineY, { maxWidth: subtitleWidth });
        labelEnd -= subtitleWidth + 4;
      }
      if (labelEnd - 5 > lineStart) {
        rule(ctx, lineStart, labelEnd - 5, lineY + 2.5, colored ? design.gold : '#aaaaaa', 1, gridDash);
      }
      if (colored) {
        font(ctx, 12, id === 'rise');
        write(ctx, clock?.value ?? '—', clockX, lineY, { align: 'center', direction: 'ltr', maxWidth: 48 });
      } else {
        writeClock(ctx, clock?.value ?? '—', clockX, lineY, 14, 50);
      }
    });
  };

  const width = hebrew.right - civil.left;
  const tableTop = 105;
  if (colored) {
    rect(ctx, 0, 0, box.width, box.height, '#ffffff');
    ctx.fillStyle = design.accent;
    font(ctx, 25, true);
    write(ctx, 'הלוח המודפס של השבוע', hebrew.right, 58);
    font(ctx, 12);
    write(ctx, rows[0].day.fullDate + ' – ' + rows.at(-1).day.fullDate, hebrew.right, 84, { direction: 'ltr' });
    font(ctx, 16, true);
    write(ctx, 'אופק · ' + calendar.place, civil.left, 57, { align: 'left', maxWidth: width / 2 });
    font(ctx, 11);
    write(ctx, page.label + (page.part ? ' · חלק \u2066' + page.part + '\u2069' : ''),
      civil.left, 84, { align: 'left', maxWidth: width / 2 });
  } else {
    rect(ctx, 0, 0, box.width, box.height, '#ffffff');
    rect(ctx, 23, 20, box.width - 46, box.height - 40, '#5b5b5b', 20);
    rect(ctx, 31, 29, box.width - 62, box.height - 58, '#f3f3f3', 16);
    const period = (month, year) => {
      const months = [...new Set(rows.map(({ day }) => day[month]))].join(' – ');
      const years = [...new Set(rows.map(({ day }) => day[year]))].join(' – ');
      return months + ' ' + years;
    };
    ctx.fillStyle = design.ink;
    font(ctx, 14, true);
    write(ctx, 'הלוח לאופק ' + calendar.place + ' בלבד', box.width / 2, 43,
      { align: 'center', maxWidth: width - 28 });
    font(ctx, 26, true, 'Ofek Serif');
    write(ctx, period('hebrewMonth', 'hebrewYear'), hebrew.right - 12, 73, { maxWidth: width / 3 });
    write(ctx, period('civilMonth', 'civilYear'), civil.left + 12, 73, { align: 'left', maxWidth: width / 3 });
    font(ctx, 11);
    const first = rows[0].day;
    const last = rows.at(-1).day;
    write(ctx, first.fullDate + ' – ' + last.fullDate, hebrew.right - 12, 93, { direction: 'ltr' });
    write(ctx, page.label + (page.part ? ' · חלק \u2066' + page.part + '\u2069' : ''),
      civil.left + 12, 93, { align: 'left', maxWidth: width / 2 });
    rule(ctx, civil.left, hebrew.right, tableTop, design.accent, 1.5);
  }

  const available = box.dayBottom - tableTop;
  const total = rows.reduce((sum, row) => sum + row.height, 0);
  const scale = Math.min(1, available / total);
  const extra = Math.max(0, (available - total) / rows.length);
  let y = 0;
  ctx.save();
  ctx.translate(0, tableTop);
  ctx.scale(1, scale);
  rows.forEach(({ day, lines, groups, alerts, height, noteWidth }, index) => {
    const rowHeight = height + extra;
    const center = y + rowHeight / 2;
    if (colored) {
      rect(ctx, civil.left, y, width, rowHeight, index % 2 ? '#faf9f3' : '#ffffff');
    } else {
      const band = day.sacred ? '#dedede' : index % 2 ? '#eeeeee' : '#f7f7f7';
      rect(ctx, civil.left, y, width, rowHeight, band);
      rect(ctx, weekday.left, y, weekday.width, rowHeight, day.sacred ? '#bdbdbd' : '#d6d6d6');
      rect(ctx, civil.left, y, civil.width, rowHeight, day.sacred ? '#c6c6c6' : '#e1e1e1');
    }
    ctx.fillStyle = design.accent;
    const dateY = colored ? center : center - 10;
    font(ctx, colored ? 20 : 25, true, colored ? 'Ofek Sans' : 'Ofek Serif');
    write(ctx, day.hebrewLabel.split(' ')[0], hebrew.center, dateY, { align: 'center' });
    write(ctx, day.civilDay, civil.center, dateY, { align: 'center', direction: 'ltr' });
    if (!colored) {
      font(ctx, 11);
      write(ctx, day.hebrewMonth, hebrew.center, center + 10, { align: 'center', maxWidth: hebrew.width - 8 });
      write(ctx, day.civilMonth, civil.center, center + 10, { align: 'center' });
    }
    font(ctx, colored ? 18 : 15, day.sacred);
    write(ctx, day.weekday, weekday.center, center, { align: 'center' });

    writeTimeGroup(groups[0], morning, day, center);
    writeTimeGroup(groups[1], afternoon, day, center);
    alerts.forEach(({ id, label, value }, index) => {
      if (colored) {
        const top = y + rowHeight - 25 * (alerts.length - index) + 1;
        const caption = label + ' \u2066' + value + '\u2069';
        font(ctx, 12, true);
        const badgeWidth = Math.min(ctx.measureText(caption).width + 20, notes.width - 12);
        rect(ctx, notes.left + 2, top, badgeWidth, 21, id === 'candles' ? '#54592e' : '#205673', 3);
        ctx.fillStyle = '#ffffff';
        write(ctx, caption, notes.left + badgeWidth - 8, top + 10.5, { maxWidth: badgeWidth - 20 });
        return;
      }
      const alertX = notes.left + 55;
      const alertY = center + (index - (alerts.length - 1) / 2) * 38;
      ctx.fillStyle = design.ink;
      font(ctx, 11, true);
      write(ctx, label, alertX, alertY - 8, { align: 'center', maxWidth: 100 });
      writeClock(ctx, value, alertX, alertY + 8, 21, 85, 'Ofek Serif');
    });
    lines.forEach(({ text, kind }, index) => {
      const { bold, size, color } = styles[kind];
      font(ctx, size, bold);
      ctx.fillStyle = color ?? (bold ? design.accent : design.ink);
      const lineY = colored ? y + 11 + index * lineHeight : center + (index - (lines.length - 1) / 2) * lineHeight;
      if (kind === 'parasha') {
        const badgeWidth = Math.min(noteWidth, ctx.measureText(text).width + 20);
        rect(ctx, notes.center - badgeWidth / 2, lineY - 8, badgeWidth, 16, parashaBlue, 4);
        ctx.fillStyle = color;
        write(ctx, text, notes.center, lineY, { align: 'center', maxWidth: badgeWidth - 16 });
      } else {
        write(ctx, text, notes.right - (colored ? 10 : 12), lineY, { maxWidth: noteWidth });
      }
    });
    y += rowHeight;
    rule(ctx, civil.left, hebrew.right, y, design.rule, day.sacred ? 1.5 : 1, colored ? gridDash : []);
  });
  if (colored) {
    rule(ctx, civil.left, hebrew.right, 0, design.rule, 1, gridDash);
    for (const cell of cells) strokeLine(ctx, cell.left, 0, cell.left, y, design.rule, 1, gridDash);
    strokeLine(ctx, hebrew.right, 0, hebrew.right, y, design.rule, 1, gridDash);
  } else {
    for (const cell of cells) rect(ctx, cell.left, 0, 1, y, design.rule);
    rect(ctx, hebrew.right - 1, 0, 1, y, design.rule);
  }
  ctx.restore();
}
