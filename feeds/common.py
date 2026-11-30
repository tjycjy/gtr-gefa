"""Shared settings for G.T.R.'s data collectors (run by .github/workflows/feeds.yml on GitHub's servers).

They fetch public data only (GreatLink prices, market prices, economic calendar, news headlines) and push it to the
app's server at GTR_FEED_URL with the secret GTR_FEED_TOKEN. No client data is ever read or sent.
"""
import datetime as dt, json, os, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'app' / 'data'          # GreatLink catalogue, fund holdings and price history files
STATE = ROOT / 'feeds' / 'state'      # archives kept between runs (committed back by the workflow)
SGT = dt.timezone(dt.timedelta(hours=8))
UA = {'User-Agent': 'Mozilla/5.0 (G.T.R. data collector)'}


def push(kind, payload, opener=urllib.request.urlopen):
    base = os.environ.get('GTR_FEED_URL', '').rstrip('/')
    token = os.environ.get('GTR_FEED_TOKEN', '')
    if not base or not token:
        raise ValueError('GTR_FEED_URL and GTR_FEED_TOKEN are required')
    request = urllib.request.Request(base + '/api/feeds/push', data=json.dumps({'kind': kind, 'payload': payload}).encode(), method='POST',
                                     headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token, 'User-Agent': UA['User-Agent']})
    with opener(request, timeout=60) as response:
        return json.load(response)
