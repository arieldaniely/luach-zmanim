const lineHeight = 15;
const columns = [76, 86, 244, 356, 244, 86];
const noteStyles = {
  event: { bold: true, size: 13 },
  detail: { bold: false, size: 12 },
};

function dayNotes(day, page) {
  const notes = [];
  const add = (values, kind) => {
    for (const text of new Set(values.filter(Boolean))) notes.push({ text, kind });
  };
  if (page.showEvents) {
    const editorial = day.printEditorial;
    const events = editorial?.events ?? [];
    add([
      editorial?.parasha, ...events,
      ...day.events.filter(event => !events.some(title =>
        title.startsWith(event + ' ') || title.startsWith(event + ':'))),
    ], 'event');
    add([
      editorial?.torah && 'קריאת התורה · ' + editorial.torah,
      editorial?.haftarah && 'הפטרה · ' + editorial.haftarah,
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
    return [{ label: [clock.label ?? label, description].filter(Boolean).join(' '), value: clock.value }];
  });
}

export function drawPrintedWeek(ctx, calendar, design, box, page, { font, write, writeClock, rect, rule, wrap }) {
  let edge = box.width - box.margin;
  const cells = columns.map(width => {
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
    const noteWidth = notes.width - (alerts.length ? 125 : 24);
    const lines = dayNotes(day, page).flatMap(({ text, kind }) => {
      const { bold, size } = noteStyles[kind];
      font(ctx, size, bold);
      return wrap(ctx, text, noteWidth).map(text => ({ text, kind }));
    });
    const groups = timeGroups.map(group => group.filter(({ id }) => day.times[page.method][id]));
    const height = Math.max(55, 12 + 38 * alerts.length,
      12 + lineHeight * Math.max(lines.length, ...groups.map(group => group.length)));
    return { day, lines, groups, alerts, height, noteWidth };
  });

  const writeTimeGroup = (group, cell, day, y) => {
    const labelX = cell.right - 10;
    const clockX = cell.left + 31;
    const labelWidth = cell.width - 74;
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
      if (labelEnd - 5 > cell.left + 61) {
        rule(ctx, cell.left + 61, labelEnd - 5, lineY + 2.5, '#aaaaaa', 1, [3, 2]);
      }
      writeClock(ctx, clock?.value ?? '—', clockX, lineY, 14, 50);
    });
  };

  const width = hebrew.right - civil.left;
  const tableTop = 105;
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
    const band = day.sacred ? '#dedede' : index % 2 ? '#eeeeee' : '#f7f7f7';
    rect(ctx, civil.left, y, width, rowHeight, band);
    rect(ctx, weekday.left, y, weekday.width, rowHeight, day.sacred ? '#bdbdbd' : '#d6d6d6');
    rect(ctx, civil.left, y, civil.width, rowHeight, day.sacred ? '#c6c6c6' : '#e1e1e1');
    ctx.fillStyle = design.accent;
    font(ctx, 25, true, 'Ofek Serif');
    write(ctx, day.hebrewLabel.split(' ')[0], hebrew.center, center - 10, { align: 'center' });
    write(ctx, day.civilDay, civil.center, center - 10, { align: 'center', direction: 'ltr' });
    font(ctx, 11);
    write(ctx, day.hebrewMonth, hebrew.center, center + 10, { align: 'center', maxWidth: hebrew.width - 8 });
    write(ctx, day.civilMonth, civil.center, center + 10, { align: 'center' });
    font(ctx, 15, day.sacred);
    write(ctx, day.weekday, weekday.center, center, { align: 'center' });

    writeTimeGroup(groups[0], morning, day, center);
    writeTimeGroup(groups[1], afternoon, day, center);
    alerts.forEach(({ label, value }, index) => {
      const alertX = notes.left + 55;
      const alertY = center + (index - (alerts.length - 1) / 2) * 38;
      ctx.fillStyle = design.ink;
      font(ctx, 11, true);
      write(ctx, label, alertX, alertY - 8, { align: 'center', maxWidth: 100 });
      writeClock(ctx, value, alertX, alertY + 8, 21, 85, 'Ofek Serif');
    });
    lines.forEach(({ text, kind }, index) => {
      const { bold, size } = noteStyles[kind];
      font(ctx, size, bold);
      ctx.fillStyle = bold ? design.accent : design.ink;
      write(ctx, text, notes.right - 12, center + (index - (lines.length - 1) / 2) * lineHeight,
        { maxWidth: noteWidth });
    });
    y += rowHeight;
    rule(ctx, civil.left, hebrew.right, y, design.rule, day.sacred ? 1.5 : 1);
  });
  for (const cell of cells) rect(ctx, cell.left, 0, 1, y, design.rule);
  rect(ctx, hebrew.right - 1, 0, 1, y, design.rule);
  ctx.restore();
}
