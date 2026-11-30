"""Market prices for G.T.R.'s Funds tab: indices, popular stocks and ETFs, oil, gold, VIX, and the
stocks inside GreatLink funds. Runs on GitHub's servers (Yahoo Finance blocks Cloudflare's) and pushes
to the app's FEEDS store. Usage:
  python feeds/markets.py push         # fetch everything and push (GitHub workflow, twice a day)
  python feeds/markets.py resolve      # only refresh the holding-name -> ticker map
  python feeds/markets.py dry          # fetch a few symbols and print sizes, no push
"""
import datetime as dt, json, math, re, sys, time, warnings
from common import push, DATA, STATE

warnings.filterwarnings('ignore')
TICKERS = STATE / 'tickers.json'   # holding name -> ticker cache (with manual fixes)
BATCH_BYTES = 450_000

# (symbol, display name, group)
WATCHLIST = [
    ('^GSPC', 'S&P 500', 'Indices'), ('^NDX', 'Nasdaq 100', 'Indices'), ('^DJI', 'Dow Jones', 'Indices'),
    ('^RUT', 'Russell 2000', 'Indices'), ('^STI', 'Straits Times Index', 'Indices'), ('^HSI', 'Hang Seng', 'Indices'),
    ('^N225', 'Nikkei 225', 'Indices'), ('^KS11', 'KOSPI', 'Indices'),
    ('^TWII', 'Taiwan Weighted', 'Indices'), ('^BSESN', 'India Sensex', 'Indices'), ('^FTSE', 'FTSE 100', 'Indices'),
    ('^GDAXI', 'DAX', 'Indices'), ('^STOXX50E', 'Euro Stoxx 50', 'Indices'),
    ('SPY', 'SPDR S&P 500 ETF', 'ETFs'), ('QQQ', 'Invesco QQQ (Nasdaq 100)', 'ETFs'), ('VOO', 'Vanguard S&P 500 ETF', 'ETFs'),
    ('VT', 'Vanguard Total World', 'ETFs'), ('ES3.SI', 'SPDR STI ETF', 'ETFs'), ('GLD', 'SPDR Gold', 'ETFs'),
    ('TLT', 'US Treasury 20Y+ ETF', 'ETFs'), ('SOXX', 'Semiconductor ETF', 'ETFs'), ('EEM', 'Emerging markets ETF', 'ETFs'),
    ('XLV', 'US healthcare ETF', 'ETFs'), ('VNQ', 'US real estate (REIT) ETF', 'ETFs'),
    ('NVDA', 'Nvidia', 'Stocks'), ('AAPL', 'Apple', 'Stocks'), ('MSFT', 'Microsoft', 'Stocks'), ('GOOGL', 'Alphabet', 'Stocks'),
    ('AMZN', 'Amazon', 'Stocks'), ('META', 'Meta Platforms', 'Stocks'), ('TSLA', 'Tesla', 'Stocks'), ('AVGO', 'Broadcom', 'Stocks'),
    ('TSM', 'TSMC (US listing)', 'Stocks'), ('AMD', 'AMD', 'Stocks'), ('MU', 'Micron', 'Stocks'), ('NFLX', 'Netflix', 'Stocks'),
    ('ASML', 'ASML', 'Stocks'), ('BRK-B', 'Berkshire Hathaway', 'Stocks'), ('JPM', 'JPMorgan Chase', 'Stocks'), ('LLY', 'Eli Lilly', 'Stocks'),
    ('D05.SI', 'DBS', 'Stocks'), ('O39.SI', 'OCBC', 'Stocks'), ('U11.SI', 'UOB', 'Stocks'), ('Z74.SI', 'Singtel', 'Stocks'),
    ('^VIX', 'VIX (fear index)', 'Macro'), ('CL=F', 'WTI crude oil', 'Macro'), ('BZ=F', 'Brent crude oil', 'Macro'),
    ('GC=F', 'Gold', 'Macro'), ('SI=F', 'Silver', 'Macro'), ('^TNX', 'US 10-year yield', 'Macro'), ('DX-Y.NYB', 'US dollar index', 'Macro'),
    ('SGD=X', 'USD/SGD', 'Macro'), ('BTC-USD', 'Bitcoin', 'Macro'),
]
# Exchanges to prefer when a holding name matches several listings (primary listings first).
EXCHANGES = ('NMS', 'NYQ', 'NGM', 'NCM', 'ASE', 'PCX', 'SES', 'HKG', 'TAI', 'TWO', 'KSC', 'KOE', 'JPX', 'SHH', 'SHZ',
             'NSI', 'BSE', 'LSE', 'GER', 'PAR', 'AMS', 'EBS', 'MCE', 'MIL', 'STO', 'CPH', 'HEL', 'ASX', 'TOR', 'JKT', 'KLS', 'SET', 'VSE')
NOT_STOCK = re.compile(r'\b(fund|portfolio|bond|treasury|note|coupon|maturity|tba|fnma|fncl|gnma|umbs|cash|futures?|emini|'
                       r'gold|etf|trust fund|class [a-z]|series|deposit|%|\d+/\d+/\d+)\b', re.I)


# Fixes for names Yahoo's search gets wrong or misses (checked by hand, 29 Oct 2026). Matched on the
# cleaned name, so "Taiwan Semiconductor Manufacturing Co. Ltd" and "Taiwan Semiconductor" both hit.
MANUAL = {
    'taiwan semiconductor manufacturing': 'TSM', 'taiwan semiconductor': 'TSM', 'samsung electronics': '005930.KS',
    'sk hynix': '000660.KS', 'eli lilly': 'LLY', 'dbs group holdings': 'D05.SI', 'united overseas bank': 'U11.SI',
    'aia group': '1299.HK', 'tencent holdings': '0700.HK', 'alibaba group holding': 'BABA', 'hoa phat group': 'HPG.VN',
    'joint stock commercial bank for foreign trade of vietnam': 'VCB.VN', 'mobile world investment': 'MWG.VN',
    'vinhomes': 'VHM.VN', 'masan group': 'MSN.VN', 'sacombank': 'STB.VN', 'military commercial joint': 'MBB.VN',
    'singapore': None, 'singapore telecommunications': 'Z74.SI', 'telecommunications singapore telecommunications lt': 'Z74.SI',
    'keppel corporation': 'BN4.SI', 'capitaland integrated commercial trust reit': 'C38U.SI', 'sea ltd-adr': 'SE', 'sea': 'SE',
    'hitachi': '6501.T', 'murata manufacturing': '6981.T', 'recruit holdings': '6098.T', 'softbank group': '9984.T',
    'novartis ag (reg)': 'NVS', 'novartis': 'NVS', 'bhp group': 'BHP', 'bank central asia tbk pt': 'BBCA.JK',
    'realtek semiconductor': '2379.TW', 'unimicron technology': '3037.TW', 'elite material': '2383.TW',
    'ase technology holding': 'ASX', 'ase technology': 'ASX', 'contemporary amperex tec a': '300750.SZ', 'naspers n': 'NPN.JO',
    'finecobank spa': 'FBK.MI', 'otp bank': 'OTP.BD', 'roche holding ag': 'ROG.SW', 'alphabet': 'GOOGL',
    'delta electronics thailand pcl': 'DELTA.BK', 'samsung electronics nv pfd': '005935.KS', 'sk square': '402340.KS',
    'shanghai biren technology': '6082.HK', 'zinka logistics solutions': 'BLACKBUCK.NS', 'paras defence & space': 'PARAS.NS',
    'gaztransport et techniga sa': 'GTT.PA', 'tencent': '0700.HK',
}
SUFFIX = re.compile(r'\b(limited|ltd|inc|corp|corporation|company|co|plc|n\.?v|s\.?a|ag|pcl|holdings? company)\b\.?', re.I)


def clean_name(name):
    name = re.sub(r'\(US[0-9A-Z]{10}\)|\(REG\)|\b\d{6,}\b', '', name.strip())
    name = re.sub(r'\s*-\s*(Cl\s+)?[A-Z]$|\s+(Class|Cl)\s+[A-Z]\b|\.-?(Cl\s+)?[A-Z]$', '', name)
    name = SUFFIX.sub('', name).replace('.', ' ')
    return re.sub(r'\s+', ' ', name).strip(' ,-&')


def manual(name):
    keys = {clean_name(k).lower(): v for k, v in MANUAL.items()}
    key = clean_name(name).lower()
    return keys[key] if key in keys else ...


def holding_names():
    names = set()
    path = DATA / 'greatlink' / 'holdings.json'
    if path.exists():
        for fund in json.loads(path.read_text())['funds']:
            for group in [fund['holdings'], *fund.get('underlying', [])]:
                names.update(h['name'] for h in group if not NOT_STOCK.search(h['name']))
    return sorted(names)


def resolve(names, cache, search=None):
    """Map holding names to Yahoo tickers; cached, and a None result is remembered so it isn't retried daily."""
    import yfinance as yf
    search = search or (lambda q: yf.Search(q, max_results=8, news_count=0).quotes)
    for name in names:
        fixed = manual(name)
        if fixed is not ...:
            cache[name] = fixed and {'symbol': fixed, 'name': clean_name(name), 'manual': True}
            continue
        if name in cache:
            continue
        try:
            quotes = [q for q in search(clean_name(name)) if q.get('quoteType') == 'EQUITY']
        except Exception:
            continue
        ranked = sorted(quotes, key=lambda q: EXCHANGES.index(q['exchange']) if q.get('exchange') in EXCHANGES else 99)
        ranked = [q for q in ranked if not re.search(r'\d+\.BK$', q['symbol'])]  # Thai depositary receipts, not the stock
        best = ranked[0] if ranked and ranked[0].get('exchange') in EXCHANGES else None
        cache[name] = best and {'symbol': best['symbol'], 'name': best.get('longname') or best.get('shortname') or name}
        time.sleep(0.4)
    return cache


def _r(x):
    return None if x is None or (isinstance(x, float) and math.isnan(x)) else float(f'{x:.5g}')


def history(symbols):
    """Two years of daily OHLC (for indicators) and ten years of weekly closes (for the long view)."""
    import yfinance as yf
    out = {}
    for i in range(0, len(symbols), 40):
        chunk = symbols[i:i + 40]
        daily = yf.download(chunk, period='2y', interval='1d', auto_adjust=True, progress=False, group_by='ticker', threads=True)
        weekly = yf.download(chunk, period='10y', interval='1wk', auto_adjust=True, progress=False, group_by='ticker', threads=True)
        for s in chunk:
            try:
                d = daily[s].dropna(subset=['Close']) if len(chunk) > 1 else daily.dropna(subset=['Close'])
                w = weekly[s].dropna(subset=['Close']) if len(chunk) > 1 else weekly.dropna(subset=['Close'])
            except KeyError:
                continue
            if len(d) < 30:
                continue
            out[s] = {
                'daily': {'t': [x.strftime('%Y-%m-%d') for x in d.index], 'o': [_r(v) for v in d['Open']], 'h': [_r(v) for v in d['High']],
                          'l': [_r(v) for v in d['Low']], 'c': [_r(v) for v in d['Close']]},
                'weekly': {'t': [x.strftime('%Y-%m-%d') for x in w.index], 'c': [_r(v) for v in w['Close']]},
            }
    return out


def change(closes, dates, days):
    if not closes:
        return None
    end = dt.date.fromisoformat(dates[-1])
    target = (end - dt.timedelta(days=days)).isoformat()
    base = next((c for t, c in zip(reversed(dates), reversed(closes)) if t <= target), None)
    return None if not base else closes[-1] / base - 1


def summary(symbol, name, group, data, currency=''):
    c, t = data['daily']['c'], data['daily']['t']
    ytd_base = next((x for d_, x in zip(reversed(t), reversed(c)) if d_ < t[-1][:4] + '-01-01'), None)
    return {'s': symbol, 'name': name, 'group': group, 'currency': currency, 'last': c[-1], 'date': t[-1],
            'd1': c[-1] / c[-2] - 1 if len(c) > 1 and c[-2] else None, 'm1': change(c, t, 30), 'm6': change(c, t, 182),
            'y1': change(c, t, 365), 'ytd': c[-1] / ytd_base - 1 if ytd_base else None, 'spark': c[-60:]}


def batches(items, limit=BATCH_BYTES):
    batch, size = [], 0
    for item in items:
        n = len(json.dumps(item, separators=(',', ':')))
        if batch and size + n > limit:
            yield batch
            batch, size = [], 0
        batch.append(item)
        size += n
    if batch:
        yield batch


def run(dry=False):
    cache = json.loads(TICKERS.read_text()) if TICKERS.exists() else {}
    names = holding_names()
    resolve(names, cache)
    TICKERS.parent.mkdir(exist_ok=True)
    TICKERS.write_text(json.dumps(cache, indent=1, sort_keys=True))
    listed = {s for s, _, _ in WATCHLIST}
    extra = sorted({v['symbol'] for v in cache.values() if v and v['symbol'] not in listed})
    labels = {s: (n, g) for s, n, g in WATCHLIST}
    for v in cache.values():
        if v and v['symbol'] not in labels:
            labels[v['symbol']] = (v['name'], 'Fund holdings')
    symbols = [s for s, _, _ in WATCHLIST] + extra
    if dry:
        symbols = symbols[:5]
    data = history(symbols)
    now = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
    items = [{'s': s, 'name': labels[s][0], 'group': labels[s][1], **data[s]} for s in symbols if s in data]
    index = {'generated_at': now, 'symbols': [summary(i['s'], i['name'], i['group'], i) for i in items],
             'aliases': {name: v['symbol'] for name, v in cache.items() if v and v['symbol'] in data}}
    missing = [s for s in symbols if s not in data]
    if dry:
        print(json.dumps({'symbols': len(items), 'missing': missing, 'bytes': len(json.dumps(items)), 'index_bytes': len(json.dumps(index))}))
        return 0
    # one KV write per numbered batch, found through the index's "where" (Cloudflare free tier: 1,000 writes a day, 31 Oct 2026)
    where = {}
    for n, batch in enumerate(batches(items)):
        push('markets', {'generated_at': now, 'batch': n, 'symbols': batch})
        where.update({i['s']: n for i in batch})
    index['where'] = where
    try:  # stage 3: calendar, past reactions and theme sensitivities (6 years of daily closes for the reaction assets)
        import macro as calendar, yfinance as yf
        need = sorted({s for s, _ in calendar.REACTION_ASSETS} | {p for p, _ in calendar.THEME_PROXIES.values()})
        long = yf.download(need, period='6y', interval='1d', auto_adjust=True, progress=False, group_by='ticker')
        prices = {i['s']: {'t': i['daily']['t'], 'c': i['daily']['c']} for i in items}
        for s in need:
            try:
                d = long[s].dropna(subset=['Close'])
                prices[s] = {'t': [x.strftime('%Y-%m-%d') for x in d.index], 'c': [float(v) for v in d['Close']]}
            except KeyError:
                pass
        macro = push('macro', calendar.build(prices))
    except Exception as error:
        macro = f'macro failed: {error}'
    result = push('markets-index', index)
    print(json.dumps({'pushed': len(items), 'missing': missing, 'aliases': len(index['aliases']), 'result': result, 'macro': macro}))
    return 0


def main(argv):
    cmd = argv[0] if argv else ''
    if cmd == 'push':
        return run()
    if cmd == 'dry':
        return run(dry=True)
    if cmd == 'resolve':
        cache = json.loads(TICKERS.read_text()) if TICKERS.exists() else {}
        resolve(holding_names(), cache)
        TICKERS.write_text(json.dumps(cache, indent=1, sort_keys=True))
        print(json.dumps({k: v and v['symbol'] for k, v in sorted(cache.items())}, indent=1))
        return 0
    print(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
