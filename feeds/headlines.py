"""Latest Singapore and world business headlines from publishers' free public RSS feeds, pushed to G.T.R.
No AI: headlines are shown as they come, newest first (no theme tags or fund links).
  python feeds/headlines.py            # collect and push
  python feeds/headlines.py --dry-run  # collect and print
"""
import datetime as dt, email.utils, html, json, re, sys, urllib.request
import xml.etree.ElementTree as ET
from common import push, SGT, UA

# Free-to-read sources only; any paywalled link that still comes through is dropped.
FEEDS = (
    ('CNA', 'singapore', 'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=10416'),
    ('Mothership', 'singapore', 'https://mothership.sg/feed/'),
    ('CNA', 'world', 'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6936'),
    ('CNA', 'world', 'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6511'),
    ('CNBC', 'world', 'https://www.cnbc.com/id/100727362/device/rss/rss.html'),
    ('CNBC', 'world', 'https://www.cnbc.com/id/19832390/device/rss/rss.html'),
)
PAYWALLED = re.compile(r'bloomberg\.com|ft\.com|wsj\.com|businesstimes\.com\.sg|straitstimes\.com|theedgesingapore\.com|economist\.com|nytimes\.com|barrons\.com|cnbc\.com/pro/|/premium/', re.I)
HOURS, PER_FEED, MAX_ITEMS = 36, 10, 100


def plain(text, limit=240):
    text = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', text or ''))).strip()
    return text if len(text) <= limit else text[:limit - 1].rsplit(' ', 1)[0] + '…'


def parse_xml(raw):
    try:
        return ET.fromstring(raw)
    except ET.ParseError:  # some feeds carry a bare '&' or a stray control character; repair and retry once
        raw = re.sub(rb'&(?!(?:[a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);)', b'&amp;', raw)
        return ET.fromstring(re.sub(rb'[\x00-\x08\x0b\x0c\x0e-\x1f]', b'', raw))


def parse_rss(raw, publisher, region, now):
    items = []
    for item in parse_xml(raw).iter('item'):
        title, link = plain(item.findtext('title'), 300), (item.findtext('link') or '').strip()
        stamp = (item.findtext('pubDate') or '').strip()
        try:
            published = email.utils.parsedate_to_datetime(stamp)
        except (TypeError, ValueError):
            try:
                published = dt.datetime.fromisoformat(stamp)
                published = published if published.tzinfo else published.replace(tzinfo=SGT)  # local ISO time
            except ValueError:
                published = None
        if not title or not link.startswith('http') or not published:
            continue
        if published.tzinfo is None:
            published = published.replace(tzinfo=dt.timezone.utc)
        if now - published > dt.timedelta(hours=HOURS) or published - now > dt.timedelta(hours=1):
            continue
        summary = plain(item.findtext('description'))
        if summary.startswith(title[:40]):
            summary = ''
        items.append({'title': title, 'url': link, 'source': publisher, 'region': region,
                      'published': published.astimezone(SGT).isoformat(timespec='minutes'), 'summary': summary})
    return sorted(items, key=lambda i: i['published'], reverse=True)[:PER_FEED]


def collect(now=None, opener=urllib.request.urlopen):
    now = now or dt.datetime.now(SGT)
    seen, items, errors = set(), [], []
    for publisher, region, url in FEEDS:
        try:
            with opener(urllib.request.Request(url, headers=UA), timeout=30) as response:
                found = parse_rss(response.read(), publisher, region, now)
        except Exception as error:
            errors.append(f'{publisher}: {error}')
            continue
        for item in found:
            key = re.sub(r'[^a-z0-9]', '', item['title'].lower())[:80]
            if not PAYWALLED.search(item['url']) and key not in seen:
                seen.add(key)
                items.append(item)
    if len(items) < 5:
        raise RuntimeError('Too few headlines collected: ' + '; '.join(errors))
    items.sort(key=lambda i: i['published'], reverse=True)
    return {'generated_at': now.isoformat(timespec='seconds'), 'items': items[:MAX_ITEMS], 'errors': errors}


if __name__ == '__main__':
    feed = collect()
    print(json.dumps({'dry_run': True, 'items': len(feed['items']), 'errors': feed['errors'], 'first': feed['items'][:3]} if '--dry-run' in sys.argv
                     else push('headlines', feed), ensure_ascii=False))
