"""Daily GreatLink bid prices from Great Eastern's official historical feed (gHistorical), archived in feeds/state
and pushed to G.T.R. so client ILP values can move day by day.
Great Eastern blocks Cloudflare's servers, so this runs on GitHub's. One request returns every fund for one month.
  python feeds/history.py            # fill gaps since 2021-01, refresh the last 2 months, push
  python feeds/history.py --dry-run  # same, without pushing
"""
import datetime as dt, json, sys, time, urllib.request
from common import push, UA, DATA, STATE

ARCHIVE = STATE / 'greatlink-history.json'
CATALOGUE = DATA / 'greatlink' / 'catalogue.json'
URL = 'https://www.greateasternlife.com/bin/corp-site/fund-prices.json?name=gHistorical&mode=historical&fundcode={codes}&funddate={mm}/{yyyy}&datepattern=mm/yyyy&pageno=0&pagesize=3000'
START = (2021, 1)


def months(start, end):
    y, m = start
    while (y, m) <= end:
        yield y, m
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)


def fetch_month(codes, y, m, opener=urllib.request.urlopen, chunk=10):
    """All funds for one month, asked for 10 funds at a time: asking for all 40 at once now times out on GE's side
    (29 Oct 2026: empty 200 after 60 s, while one fund answers in about 2 s)."""
    rows = []
    for k in range(0, len(codes), chunk):
        part = codes[k:k + chunk]
        req = urllib.request.Request(URL.format(codes=','.join(part), mm=f'{m:02d}', yyyy=y), headers={'Accept': 'application/json', **UA})
        for attempt in range(3):
            try:
                with opener(req, timeout=120) as r:
                    body = json.loads(r.read() or b'null')
                if not isinstance(body, dict):
                    raise ValueError('empty answer')
                break
            except (TimeoutError, OSError, ValueError):
                if attempt == 2:
                    raise
                time.sleep(10)
        if body.get('statusCode') != '0':
            raise ValueError(f'GE history {y}-{m:02d}: status {body.get("statusCode")}')
        rows += [(str(int(f['fundCode'])).zfill(2), f['fundValueDate'], float(f['fundBidPrice'])) for f in body.get('funds', []) if f.get('fundBidPrice') and f.get('fundValueDate')]
    return rows

def update(today=None, opener=urllib.request.urlopen):
    today = today or dt.date.today()
    archive = json.loads(ARCHIVE.read_text()) if ARCHIVE.exists() else {'funds': {}, 'months': []}
    codes = [f['code'] for f in json.loads(CATALOGUE.read_text())['funds']]
    done = set(archive['months'])
    recent = {(today.year, today.month), ((today.year - 1, 12) if today.month == 1 else (today.year, today.month - 1))}
    fetched = 0
    for y, m in months(START, (today.year, today.month)):
        key = f'{y}-{m:02d}'
        if key in done and (y, m) not in recent:
            continue
        for code, date, bid in fetch_month(codes, y, m, opener):
            archive['funds'].setdefault(code, {})[date] = bid
        if (y, m) not in recent:
            archive['months'].append(key)
        fetched += 1
        ARCHIVE.parent.mkdir(exist_ok=True)
        ARCHIVE.write_text(json.dumps(archive, separators=(',', ':')))  # keep progress if a later month fails
        print(f'{key} ok', file=sys.stderr, flush=True)
        time.sleep(0.5)
    ARCHIVE.parent.mkdir(exist_ok=True)
    ARCHIVE.write_text(json.dumps(archive, separators=(',', ':')))
    return archive, fetched


def payloads(archive, limit=400_000):
    batch, size = {}, 0
    for code, prices in sorted(archive['funds'].items()):
        dates = sorted(prices)
        item = {'dates': dates, 'bid': [prices[d] for d in dates]}
        n = len(json.dumps(item))
        if batch and size + n > limit:
            yield batch
            batch, size = {}, 0
        batch[code] = item
        size += n
    if batch:
        yield batch


def main(argv):
    archive, fetched = update()
    funds = archive['funds']
    summary = {'months_fetched': fetched, 'funds': len(funds), 'latest': max((max(p) for p in funds.values() if p), default=None)}
    if '--dry-run' not in argv:
        now = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
        # one KV write per numbered chunk (Cloudflare free tier: 1,000 writes a day, 31 Oct 2026)
        summary['pushed'] = [push('greatlink-history', {'generated_at': now, 'chunk': n, 'funds': b}).get('funds') for n, b in enumerate(payloads(archive))]
    print(json.dumps(summary))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
