"""Import publication dates, titles and links from the public Halacha Yomit index."""

import argparse
import datetime
import html
import json
import re
import time
from pathlib import Path
from urllib.request import Request, urlopen

ARCHIVE = "https://halachayomit.co.il/he/HalachaList.aspx"
OUTPUT = Path(__file__).resolve().parents[1] / "src" / "halachayomit-data.mjs"
MONTHS = "ינואר פברואר מרץ אפריל מאי יוני יולי אוגוסט ספטמבר אוקטובר נובמבר דצמבר".split()
ROW = re.compile(
    r'<a href="ReadHalacha\.aspx\?HalachaID=(\d+)"[^>]*>\s*<u>(.*?)</u>\s*</a>\s*</td>'
    r'\s*<td[^>]*>.*?</td>\s*<td[^>]*>\s*[^<]+<br\s*/?>\s*(\d{1,2}) ב?(\S+) (\d{4})',
    re.DOTALL,
)


def parse_index(page):
    articles = []
    for article_id, title, day, month, year in ROW.findall(page):
        date = datetime.date(int(year), MONTHS.index(month) + 1, int(day))
        title = " ".join(html.unescape(re.sub(r"<[^>]+>", "", title)).split())
        if not title:
            raise ValueError(f"Empty title for article {article_id}")
        articles.append([date.isoformat(), int(article_id), title])
    if not articles:
        raise ValueError("The archive page contained no article metadata")
    return articles


def write_index(pages):
    by_date = {}
    for page in sorted(pages, key=int):
        for date, article_id, title in pages[page]:
            by_date.setdefault(date, [date, article_id, title])
    lines = [json.dumps(by_date[date], ensure_ascii=False) for date in sorted(by_date)]
    pending = OUTPUT.with_suffix(".mjs.tmp")
    pending.write_text(
        "// Publication metadata from https://halachayomit.co.il/he/HalachaList.aspx\n"
        "export const halachaArchiveEntries = [\n  " + ",\n  ".join(lines) + ",\n];\n",
        encoding="utf-8",
        newline="\n",
    )
    pending.replace(OUTPUT)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pages", type=int, default=68)
    parser.add_argument("--resume", type=Path, help="Continue an interrupted import from this checkpoint")
    args = parser.parse_args()
    if args.pages < 1:
        parser.error("--pages must be at least 1")
    pages = json.loads(args.resume.read_text(encoding="utf-8")) if args.resume and args.resume.exists() else {}
    for page in range(1, args.pages + 1):
        if str(page) in pages:
            continue
        url = ARCHIVE if page == 1 else f"{ARCHIVE}?CategoryID=-1&Keyword=&PageIndex={page}"
        with urlopen(Request(url, headers={"User-Agent": "OfekCalendar/1.0"}), timeout=25) as response:
            rows = parse_index(response.read().decode("utf-8"))
        pages[str(page)] = rows
        if args.resume:
            checkpoint = args.resume.with_suffix(args.resume.suffix + ".tmp")
            checkpoint.write_text(json.dumps(pages, ensure_ascii=False), encoding="utf-8")
            checkpoint.replace(args.resume)
        print(f"Page {page}: {rows[-1][0]} through {rows[0][0]}", flush=True)
        if page < args.pages:
            time.sleep(10)
    write_index(pages)


if __name__ == "__main__":
    main()
