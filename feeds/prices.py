"""Today's GreatLink bid prices from Great Eastern's official daily feed, pushed to G.T.R.
(Great Eastern blocks Cloudflare's servers, so the app cannot fetch them itself.)
  python feeds/prices.py            # fetch and push
  python feeds/prices.py --dry-run  # fetch only
"""
import json, sys, urllib.request
from common import push, UA

OFFICIAL = 'https://www.greateasternlife.com/bin/corp-site/fund-prices.json?name=gDaily&mode=daily'


def fetch_official(opener=urllib.request.urlopen):
    request = urllib.request.Request(OFFICIAL, headers={'Accept': 'application/json', **UA})
    with opener(request, timeout=30) as response:
        payload = json.load(response)
    if payload.get('statusCode') != '0' or len([f for f in payload.get('funds', []) if str(f.get('fundName', '')).startswith('GreatLink')]) < 25:
        raise ValueError('Official fund feed incomplete')
    return payload


if __name__ == '__main__':
    payload = fetch_official()
    print(json.dumps({'dry_run': True, 'funds': len(payload['funds'])} if '--dry-run' in sys.argv else push('greatlink', payload)))
