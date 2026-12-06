// Positions and point sizes follow the measured 30 × 20 cm sample spread.
const unit = 25.4 * 4 / 72;
const rowTop = 55;
const rowHeight = 68;
const panelWidth = 380;
const body = 'Ofek David';
const display = 'Ofek Serif';
const headings = {
  dawn: ['עלות', 'השחר:'], tallit: ['טלית', 'ותפילין:'], rise: ['נץ', 'החמה:'],
  mgaShema: ['סזק״ש', 'מג״א:'], graShema: ['סזק״ש', 'גר״א:'],
  mgaTefila: ['סז״ת', 'מג״א:'], graTefila: ['סז״ת', 'גר״א:'],
  noon: ['חצות', 'היום:'], mincha: ['מנחה', 'גדולה:'], minchaSmall: ['מנחה', 'קטנה:'],
  plag: ['פלג', 'המנחה:'], set: ['שקיעת', 'החמה:'], night: ['צאת', 'הכוכבים:'],
};
const isolate = text => '\u2066' + text + '\u2069';
const unique = values => [...new Set(values.filter(Boolean))];
const clock = value => value.replace(/^(\d{1,2})(?=:)/, hour => {
  const n = Number(hour);
  return n >= 13 ? String(n - 12) : hour;
});

function eventTimes(day, page, calendar) {
  const values = day.times[page.method];
  const selected = new Set(page.alerts.map(time => time.id));
  const get = id => selected.has(id) && values[id] ? clock(values[id].value) : '';
  const label = (city, value) => (city ? city + ' ' : '') + isolate(value);
  const compare = (id, value) => {
    const other = day.compared?.[page.method]?.[id];
    return [label(calendar.placeShort, value), other && other !== '—' ? label(calendar.otherCity, clock(other)) : ''].filter(Boolean);
  };
  const lines = [];
  const candling = get('candles');
  const havdalah = get('havdalah');
  const rt = get('havdalahRt');
  if (candling) {
    lines.push('הדלקת הנרות: ' + compare('candles', candling).join('  ') +
      (values.candles.afterDark ? ' (אחרי החשכה)' : ''));
  }
  if (havdalah || rt) {
    const times = havdalah ? compare('havdalah', havdalah) : [];
    if (rt) times.push('רבנו תם ' + isolate(rt));
    lines.push((day.shabbat ? 'מוצאי שבת: ' : 'מוצאי החג: ') + times.join('  '));
  }
  const otherTimes = page.alerts.filter(({ id }) => !['candles', 'havdalah', 'havdalahRt'].includes(id))
    .flatMap(({ id, label: title }) => get(id) ? [title + ' ' + isolate(get(id))] : []);
  if (otherTimes.length) lines.push(otherTimes.join(' · '));
  return lines;
}

export function drawReferencePage(ctx, calendar, design, page, index, count, { font, write, writeClock, rect, rule, wrap }) {
  const text = (value, x, y, size, options = {}) => {
    if (!value) return;
    const { family = body, bold = false, color = design.ink, max, ...position } = options;
    font(ctx, size * unit, bold, family);
    ctx.fillStyle = color;
    write(ctx, value, x * unit, y * unit, { ...position, maxWidth: max && max * unit });
  };
  const box = (x, y, w, h, color, corners) => rect(ctx, x * unit, y * unit, w * unit, h * unit, color,
    corners.map(radius => radius * unit));
  const line = (left, right, y) => rule(ctx, left * unit, right * unit, y * unit, design.rule, 1.05 * unit);
  box(24, 24, 807, 525, '#26344155', [13]);
  box(22, 22, 807, 525, design.paper, [13]);

  const days = page.columns.flat().map(({ day }) => day);
  const months = unique(days.map(day => day.hebrewMonth)).join(' - ');
  const years = unique(days.map(day => 'ה' + day.hebrewYear)).join('–');
  const civilYears = unique(days.map(day => day.civilYear));
  const civil = civilYears.length === 1
    ? unique(days.map(day => day.civilMonth)).join('–') + ' ' + civilYears[0]
    : unique(days.map(day => day.civilMonth + ' ' + day.civilYear)).join('–');
  font(ctx, 19.2 * unit, true, display);
  const badge = Math.min(185, Math.max(86, ctx.measureText(months).width / unit + 20));
  box(816 - badge, 31, badge, 21, design.accent, [0, 11, 0, 11]);
  text(months, 809, 41, 19.2, { family: display, bold: true, color: '#ffffff', max: badge - 13 });
  text(years, 810 - badge, 42, 18, { family: display, bold: true, max: 132 });
  const yearWidth = Math.min(132, ctx.measureText(years).width / unit);
  text('(' + civil + ')', 802 - badge - yearWidth, 43, 11.5, { max: 125 });
  const study = days.map(day => day.printEditorial?.study || day.studies.find(item => item.id === 'dafyomi')?.name).filter(Boolean);
  const studyRange = study.length > 1 && study[0] !== study.at(-1) ? study[0] + ' – ' + study.at(-1) : study[0];
  text([studyRange && 'דף היומי: ' + studyRange, page.label + (page.part ? ' · חלק ' + isolate(page.part) : '')]
    .filter(Boolean).join('  ·  '), 36, 46, 9.6, { align: 'left', max: 365 });

  page.columns.forEach((week, column) => {
    const left = column === 0 ? 433 : 35;
    const right = left + panelWidth;
    line(left, right, rowTop);
    week.forEach(({ day, slots }, weekday) => {
      const top = rowTop + weekday * rowHeight;
      const dateX = right - 16;
      const meta = day.printEditorial;
      text(day.weekday, dateX, top + 6.7, 12, { family: display, bold: true, align: 'center', max: 40 });
      box(dateX - 19, top + 13, 38, 23.5, design.accent, [0, 11, 0, 11]);
      text(day.hebrewDate, dateX, top + 23, 25.2, { family: display, bold: true, color: '#ffffff', align: 'center', max: 35 });
      text(day.civilDay, dateX, top + 44, 12, { align: 'center', direction: 'ltr' });

      if (page.showEvents) {
        const parasha = meta?.parasha ?? day.events.find(event => event.startsWith('פרשת '));
        const extra = meta?.events ?? [];
        const events = unique([...extra, ...day.events.filter(event => event !== parasha)])
          .filter(event => !extra.some(label => label !== event && label.startsWith(event + ' ')));
        const special = events.join(' · ');
        const notes = [
          ...day.moonNotes, ...meta?.notes ?? [],
          meta?.noTachanun && !day.sacred ? 'אין אומרים תחנון' : '', day.omer && 'לעומר: ' + day.omer,
        ].filter(Boolean);
        const alarms = eventTimes(day, page, calendar);
        const twoSides = Boolean(parasha) || (alarms.length > 0 && notes.length > 0);
        const rightWidth = twoSides ? 145 : panelWidth - 45;
        text(special, right - 39, top + 7, 12, { bold: true, max: rightWidth });
        if (notes.length) {
          font(ctx, 9.6 * unit, false, body);
          const content = notes.join(' · ');
          const wrapped = wrap(ctx, content, rightWidth * unit);
          const rows = wrapped.length > 2 ? [wrapped[0], wrapped.slice(1).join(' ')] : wrapped;
          rows.forEach((note, row) => text(note, right - 39, top + (special ? 16 : 9) + row * 7,
            9.6, { max: rightWidth }));
        }
        text(parasha && 'שבת קודש ' + parasha, left + 2, top + 8, 16.8,
          { family: display, bold: true, align: 'left', max: 192 });
        if (alarms.length) text(alarms.join(' · '), left + 3, top + 18, 11,
          { bold: true, align: 'left', max: twoSides ? 193 : panelWidth - 42 });
        const readings = meta?.readings ?? [];
        if (readings.length) {
          const start = notes.length ? 29 : alarms.length ? 27 : 17;
          const spacing = Math.min(9, (44 - start) / Math.max(1, readings.length - 1));
          readings.forEach(({ label, text: reading }, index) => {
            text(label + ' · ' + reading, left + 3, top + start + spacing * index, Math.min(9, spacing + 1),
              { align: 'left', max: panelWidth - 44 });
          });
        }
      }

      const timeWidth = (panelWidth - 35) / Math.max(1, slots.length);
      slots.forEach(({ id, lines, value }, slot) => {
        const x = right - 35 - timeWidth * (slot + 0.5);
        const labels = headings[id] ?? (lines.length > 2 ? [lines[0], lines.slice(1).join(' ')] : lines);
        labels.forEach((label, i) => text(label, x, top + (labels.length === 1 ? 55 : 52 + i * 5.7), 6,
          { bold: true, align: 'center', max: timeWidth - 1.5 }));
        ctx.fillStyle = design.ink;
        writeClock(ctx, clock(value), x * unit, (top + 63) * unit, 7.2 * unit, (timeWidth - 1.5) * unit, body);
      });
      line(left, right, top + rowHeight);
    });
  });

  text([calendar.place, calendar.referenceCredit || calendar.referenceWarning, 'לשימוש מעשי יש לבדוק בלוח המקומי המוסמך.']
    .filter(Boolean).join(' · '), 814, 539, 6.6, { max: 710 });
  text((index + 1) + ' / ' + count, 36, 539, 6.6, { align: 'left', direction: 'ltr' });
}
