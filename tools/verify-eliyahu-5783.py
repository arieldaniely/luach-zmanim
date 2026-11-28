"""Compare the original 64-page Jerusalem 5783 PDF with the current calculator."""

import argparse
import datetime as dt
import json
import pathlib
import re
import subprocess

import fitz


DAILY_FIELDS = (
    'dawn', 'tallit', 'rise', 'shema', 'graShema', 'tefila', 'graTefila',
    'noon', 'mincha', 'minchaSmall', 'plag', 'set', 'night',
)
CLOCK = r'\d{1,2}:\d{2}'
TABLE_LINE = re.compile('(?:' + CLOCK + r'\s+){12}' + CLOCK)


def clock_minutes(clock, period):
    hour, minute = map(int, clock.split(':'))
    if period == 'evening' or (period == 'afternoon' and hour < 6):
        hour = hour % 12 + 12
    if not (0 <= hour < 24 and 0 <= minute < 60):
        raise ValueError(f'Invalid clock: {clock}')
    return hour * 60 + minute


def printed_events(text):
    event = {}
    for line in text:
        times = re.findall(CLOCK, line)
        if 'ם-' in line:
            if len(times) == 2 and 'הדלקת' in line:
                event['candles'] = clock_minutes(times[1], 'evening')
            if len(times) == 3 and re.search(r'ר["״]ת', line):
                event['havdalah'] = clock_minutes(times[2], 'evening')
                event['rt'] = clock_minutes(times[0], 'evening')
        if len(times) == 1 and 'סיום הצום' in line:
            event['fastEnd'] = clock_minutes(times[0], 'evening')
        if len(times) == 1 and ('תחילת הצום' in line or 'כניסת הצום' in line):
            event['fastEvening'] = clock_minutes(times[0], 'evening')
    return event


def extract(pdf):
    start = dt.date(2022, 9, 18)
    first = dt.date(2022, 9, 26)
    last = dt.date(2023, 9, 15)
    if len(pdf) != 64 or 'אופק ירושלים בלבד' not in pdf[1].get_text():
        raise ValueError('Use the 64-page Jerusalem 5783 edition')
    for page_index in range(8, 61, 2):
        lines = []
        for block in pdf[page_index].get_text('rawdict')['blocks']:
            for line in block.get('lines', []):
                chars = [char for span in line['spans'] for char in span['chars']]
                line_text = ''.join(char['c'] for char in chars).strip()
                lines.append((line['bbox'], line_text, chars))
        tables = [line for line in lines if TABLE_LINE.fullmatch(line[1])]
        tables.sort(key=lambda row: (-int(row[0][0] > 300), row[0][1]))
        if len(tables) != 14:
            raise ValueError(f'Expected 14 rows on PDF page {page_index + 1}')
        for index, (box, line, _) in enumerate(tables):
            date = start + dt.timedelta(days=(page_index - 8) // 2 * 14 + index)
            markers = [label for (x0, y0, *_), label, _ in lines
                       if 5 < x0 - box[2] < 50 and abs(y0 - box[1] + 14) < 8]
            if str(date.day) not in markers:
                raise ValueError(f'Unable to verify day marker on page {page_index + 1} for {date}')
            if not first <= date <= last:
                continue
            left_week = index >= 7
            annotations = [''.join(char['c'] for char in chars if (char['bbox'][0] < 423) == left_week)
                           for (_, y0, *_), _, chars in lines if box[1] - 59 < y0 < box[1] - 8]
            values = {key: clock_minutes(clock, 'evening' if i >= 9 else
                                         'afternoon' if i >= 7 else 'morning')
                      for i, (key, clock) in enumerate(zip(DAILY_FIELDS, reversed(line.split())))}
            values.update(printed_events(annotations))
            if date == dt.date(2023, 4, 5):
                # The Sephardi deadlines are printed on separate lines in the Erev Pesach note.
                values.update(chametzEat=9 * 60 + 39, chametzBurn=10 * 60 + 52)
            yield dict(iso=date.isoformat(), page=page_index + 1, values=values)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pdf', type=pathlib.Path)
    args = parser.parse_args()
    compare = pathlib.Path(__file__).with_name('verify-eliyahu-5783.mjs')
    with fitz.open(args.pdf) as pdf:
        rows = list(extract(pdf))
    if len(rows) != 355:
        raise ValueError('Expected all 355 days of 5783')
    return subprocess.run(['node', str(compare)], input=json.dumps(rows).encode('utf-8'), check=False).returncode


if __name__ == '__main__':
    raise SystemExit(main())
