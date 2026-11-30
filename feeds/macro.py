"""Economic calendar, past market reactions and news-theme sensitivities for G.T.R.'s Funds tab.

- Upcoming events: ForexFactory's public weekly calendar (this week + next), high and medium impact.
  Every run also archives the events, so reactions to CPI, jobs reports etc. build up from now on.
- Past Fed rate decisions: the Federal Reserve's own FOMC calendar (2021 onwards).
- Reactions: how major markets moved on the day and over the following 5 trading days after each event type.
- Sensitivities: which GreatLink funds and stocks move with each news theme's market proxy (oil, gold, rates...),
  from the correlation of weekly returns over the last 3 years.
Runs inside feeds/markets.py push. Usage on its own: python feeds/macro.py dry
"""
import datetime as dt, json, math, re, sys, urllib.request, warnings
from common import DATA, STATE, UA

warnings.filterwarnings('ignore')
ARCHIVE = STATE / 'calendar-archive.json'
FF = ('https://nfs.faireconomy.media/ff_calendar_thisweek.json', 'https://nfs.faireconomy.media/ff_calendar_nextweek.json')
FOMC_URL = 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'
COUNTRIES = {'USD': 'US', 'CNY': 'China', 'EUR': 'Euro area', 'JPY': 'Japan', 'GBP': 'UK', 'AUD': 'Australia', 'CAD': 'Canada', 'CHF': 'Switzerland', 'NZD': 'New Zealand', 'SGD': 'Singapore'}
# Event families whose past reactions we track (title patterns, US only unless noted).
FAMILIES = {
    'fomc': ('US Fed rate decision', re.compile(r'Federal Funds Rate|FOMC Statement', re.I)),
    'us_cpi': ('US CPI (inflation)', re.compile(r'^(Core )?CPI m/m', re.I)),
    'us_jobs': ('US jobs report (non-farm payrolls)', re.compile(r'Non-Farm Employment Change', re.I)),
    'us_gdp': ('US GDP', re.compile(r'Advance GDP q/q|^GDP q/q', re.I)),
    'us_retail': ('US retail sales', re.compile(r'^Retail Sales m/m', re.I)),
}
REACTION_ASSETS = [('^GSPC', 'S&P 500'), ('^NDX', 'Nasdaq 100'), ('^STI', 'Straits Times'), ('^HSI', 'Hang Seng'), ('GC=F', 'Gold'), ('CL=F', 'Oil (WTI)'), ('^TNX', 'US 10-year yield'), ('SGD=X', 'USD/SGD')]
THEME_PROXIES = {
    'oil and energy': ('CL=F', 'Oil (WTI)'), 'gold': ('GC=F', 'Gold'), 'US stocks': ('^GSPC', 'S&P 500'), 'technology': ('^NDX', 'Nasdaq 100'),
    'China and Hong Kong': ('^HSI', 'Hang Seng'), 'Singapore stocks': ('^STI', 'Straits Times'), 'Japan': ('^N225', 'Nikkei 225'),
    'India': ('^BSESN', 'India Sensex'), 'Europe': ('^STOXX50E', 'Euro Stoxx 50'), 'bonds and interest rates': ('^TNX', 'US 10-year yield'),
    'currencies': ('SGD=X', 'USD/SGD'), 'emerging markets': ('EEM', 'Emerging markets'), 'healthcare': ('XLV', 'US healthcare'),
    'property': ('VNQ', 'US REITs'), 'Southeast Asia': ('^STI', 'Straits Times'),
}


def get(url, opener=urllib.request.urlopen):
    with opener(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.read()


def calendar(opener=urllib.request.urlopen):
    events = []
    for url in FF:
        try:
            rows = json.loads(get(url, opener))
        except Exception:
            continue
        for row in rows:
            if row.get('impact') not in ('High', 'Medium') or row.get('country') not in COUNTRIES:
                continue
            when = dt.datetime.fromisoformat(row['date'])
            events.append({'title': row['title'], 'country': COUNTRIES[row['country']], 'currency': row['country'], 'impact': row['impact'],
                           'at': when.astimezone(dt.timezone.utc).isoformat(timespec='minutes'), 'forecast': row.get('forecast') or '', 'previous': row.get('previous') or '',
                           'family': next((k for k, (_, rx) in FAMILIES.items() if row['country'] == 'USD' and rx.search(row['title'])), None)})
    return sorted(events, key=lambda e: e['at'])


def archive(events, path=ARCHIVE):
    old = json.loads(path.read_text()) if path.exists() else []
    seen = {(e['title'], e['currency'], e['at']) for e in old}
    merged = old + [e for e in events if (e['title'], e['currency'], e['at']) not in seen]
    path.write_text(json.dumps(sorted(merged, key=lambda e: e['at']), indent=0))
    return merged


MONTHS = {m: i for i, m in enumerate(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], 1)}


def fomc_dates(html):
    """Decision day (the last day) of each scheduled FOMC meeting; notation votes and unscheduled calls skipped."""
    out = []
    blocks = re.split(r'<h4><a id="\d+">(\d{4}) FOMC Meetings</a></h4>', html)
    for year, body in zip(blocks[1::2], blocks[2::2]):
        for month, days in re.findall(r'fomc-meeting__month[^>]*><strong>([^<]+)</strong>.*?fomc-meeting__date[^>]*>([^<]+)<', body, re.S):
            m = re.match(r'^(\d+)-(\d+)\*?$', days.strip())
            if not m:
                continue
            last_month = month.split('/')[-1]
            name = next((k for k in MONTHS if k.startswith(last_month[:3])), None)
            if name:
                out.append(dt.date(int(year), MONTHS[name], int(m.group(2))).isoformat())
    return sorted(set(out))


def reactions(event_dates, series, today):
    """Average move on the event day (close vs previous close) and over the next 5 trading days."""
    dates = series['t']
    closes = series['c']
    day, five = [], []
    for d in event_dates:
        if d > today:
            continue
        i = next((k for k, t in enumerate(dates) if t >= d), None)
        if i is None or i == 0 or not closes[i - 1] or closes[i] is None:
            continue
        day.append(closes[i] / closes[i - 1] - 1)
        if i + 5 < len(closes) and closes[i + 5] is not None:
            five.append(closes[i + 5] / closes[i - 1] - 1)
    if not day:
        return None
    avg = lambda xs: sum(xs) / len(xs) if xs else None
    return {'n': len(day), 'avg_day': avg(day), 'avg_abs_day': avg([abs(x) for x in day]), 'up_day': sum(x > 0 for x in day) / len(day),
            'avg_5d': avg(five), 'up_5d': sum(x > 0 for x in five) / len(five) if five else None, 'last': day[-1]}


def weekly_returns(dates, values):
    """{week-start: return} from irregular dated prices, using the last price in each week."""
    last = {}
    for d, v in zip(dates, values):
        if v:
            t = dt.date.fromisoformat(d)
            last[(t - dt.timedelta(days=t.weekday())).isoformat()] = v
    keys = sorted(last)
    return {k: last[k] / last[p] - 1 for p, k in zip(keys, keys[1:]) if (dt.date.fromisoformat(k) - dt.date.fromisoformat(p)).days <= 8}


def corr(a, b):
    common = sorted(set(a) & set(b))
    if len(common) < 40:
        return None, None, len(common)
    x = [a[k] for k in common]
    y = [b[k] for k in common]
    mx, my = sum(x) / len(x), sum(y) / len(y)
    sxy = sum((i - mx) * (j - my) for i, j in zip(x, y))
    sxx = sum((i - mx) ** 2 for i in x)
    syy = sum((j - my) ** 2 for j in y)
    if not sxx or not syy:
        return None, None, len(common)
    return sxy / math.sqrt(sxx * syy), sxy / sxx, len(common)


def greatlink_weekly(since):
    out = {}
    cat = json.loads((DATA / 'greatlink' / 'catalogue.json').read_text())
    for f in cat['funds']:
        if not f.get('history_file'):
            continue
        s = json.loads((DATA / f['history_file']).read_text())['series']
        pairs = [(d, v) for d, v in zip(s['dates'], s['nav']) if d >= since]
        if len(pairs) > 60:
            out[f['name']] = {'code': f['code'], 'returns': weekly_returns([d for d, _ in pairs], [v for _, v in pairs])}
    return out


def sensitivities(prices, today):
    """prices: {symbol: {'t': [...], 'c': [...]}} daily. For each theme, the funds and stocks that move most with its proxy."""
    since = (dt.date.fromisoformat(today) - dt.timedelta(days=3 * 365)).isoformat()
    funds = greatlink_weekly(since)
    stocks = {s: weekly_returns([d for d in p['t'] if d >= since], [c for d, c in zip(p['t'], p['c']) if d >= since]) for s, p in prices.items()}
    out = {}
    for theme, (proxy, label) in THEME_PROXIES.items():
        if proxy not in stocks:
            continue
        base = stocks[proxy]
        links = []
        for name, f in funds.items():
            r, beta, n = corr(base, f['returns'])
            if r is not None:
                links.append({'kind': 'fund', 'name': name, 'code': f['code'], 'corr': round(r, 2), 'beta': round(beta, 3), 'weeks': n})
        for sym, rets in stocks.items():
            if sym == proxy:
                continue
            r, beta, n = corr(base, rets)
            if r is not None:
                links.append({'kind': 'stock', 'symbol': sym, 'corr': round(r, 2), 'beta': round(beta, 3), 'weeks': n})
        pos = sorted([l for l in links if l['corr'] > 0.25], key=lambda l: -l['corr'])
        neg = sorted([l for l in links if l['corr'] < -0.2], key=lambda l: l['corr'])
        out[theme] = {'proxy': proxy, 'label': label, 'with': [l for l in pos if l['kind'] == 'fund'][:4] + [l for l in pos if l['kind'] == 'stock'][:3],
                      'against': [l for l in neg if l['kind'] == 'fund'][:2] + [l for l in neg if l['kind'] == 'stock'][:2]}
    return out


def build(prices, today=None, opener=urllib.request.urlopen):
    """prices: {symbol: {'t','c'}} daily closes, at least for REACTION_ASSETS and THEME_PROXIES symbols (6+ years for reactions)."""
    today = today or dt.date.today().isoformat()
    events = calendar(opener)
    arch = archive(events) if events else (json.loads(ARCHIVE.read_text()) if ARCHIVE.exists() else [])
    try:
        fomc = fomc_dates(get(FOMC_URL, opener).decode('utf-8', 'ignore'))
    except Exception:
        fomc = []
    family_dates = {k: sorted({e['at'][:10] for e in arch if e.get('family') == k}) for k in FAMILIES}
    family_dates['fomc'] = sorted(set(family_dates['fomc']) | set(fomc))
    react = {}
    for fam, dates in family_dates.items():
        past = [d for d in dates if d < today]
        rows = []
        for sym, label in REACTION_ASSETS:
            if sym in prices:
                r = reactions(past, prices[sym], today)
                if r:
                    rows.append({'symbol': sym, 'label': label, **{k: (round(v, 5) if isinstance(v, float) else v) for k, v in r.items()}})
        react[fam] = {'label': FAMILIES[fam][0], 'dates': past[-40:], 'next': next((d for d in dates if d >= today), None), 'assets': rows}
    # From the archive, so a rate-limited fetch (ForexFactory allows few requests) never empties the calendar.
    cutoff = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=2)).isoformat(timespec='minutes')
    upcoming = [e for e in arch if e['at'] >= cutoff][:120]
    return {'generated_at': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'upcoming': upcoming, 'families': react,
            'sensitivity': sensitivities(prices, today), 'sources': {'calendar': 'ForexFactory weekly calendar', 'fomc': FOMC_URL}}


if __name__ == '__main__' and sys.argv[1:] == ['dry']:
    import yfinance as yf
    syms = sorted({s for s, _ in REACTION_ASSETS} | {p for p, _ in THEME_PROXIES.values()})
    d = yf.download(syms, period='6y', interval='1d', auto_adjust=True, progress=False, group_by='ticker')
    prices = {s: {'t': [x.strftime('%Y-%m-%d') for x in d[s].dropna(subset=['Close']).index], 'c': [float(v) for v in d[s]['Close'].dropna()]} for s in syms}
    body = build(prices)
    print(json.dumps({'upcoming': len(body['upcoming']), 'families': {k: (v['label'], len(v['dates']), v['next'], [(a['label'], a['n'], round(a['avg_abs_day'] * 100, 2)) for a in v['assets'][:3]]) for k, v in body['families'].items()},
                      'oil': body['sensitivity'].get('oil and energy'), 'bytes': len(json.dumps(body))}, indent=1))
