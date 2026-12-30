"""Read only private aggregate article metrics. Never send test events, query
individual visitors, modify analytics settings, or merge first-party with GA4."""
import argparse,base64,datetime as dt,json,os,re
from pathlib import Path
from urllib.request import Request,build_opener,HTTPRedirectHandler
from urllib.error import HTTPError,URLError
SITE='https://sanrio-fan.site/'
REST=SITE+'wp-json/sf-metrics/v1/summary'
SOURCE='first_party_interaction_v1'
JST=dt.timezone(dt.timedelta(hours=9))
MAX_ROWS=350
MAX_COUNT=28*10000
VALID_STATES={'available','not_yet_measured','no_completed_signals','incomplete'}
def now():return dt.datetime.now(dt.timezone.utc)
def date(value):
    try:
        if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',value):return None
        return dt.date.fromisoformat(value)
    except ValueError:return None
def unavailable(at=None):
    return dict(source=SOURCE,site=SITE,state='unavailable',fromDate=None,toDate=None,started=None,checkedAt=(at or now()).isoformat(),rows=[])
def validate(raw,at=None):
    at=at or now()
    if not isinstance(raw,dict) or raw.get('ok') is not True or raw.get('site')!=SITE or raw.get('source')!=SOURCE or raw.get('state') not in VALID_STATES:return unavailable(at)
    start=date(raw.get('from'));end=date(raw.get('to'));started=date(raw.get('started'))
    today=at.astimezone(JST).date()
    try:checked=dt.datetime.fromisoformat(raw['checkedAt'])
    except (TypeError,KeyError,ValueError):return unavailable(at)
    if not start or not end or start>end or end>=today or (end-start).days!=27 or today-end>dt.timedelta(days=2) or (started and started>today) or checked.tzinfo is None or not dt.timedelta(0)<=at-checked<=dt.timedelta(hours=3):return unavailable(at)
    rows=raw.get('rows')
    if not isinstance(rows,list) or len(rows)>MAX_ROWS:return unavailable(at)
    result=[];seen=set()
    for row in rows:
        if not isinstance(row,dict):return unavailable(at)
        url=row.get('url');title=row.get('title')
        if not isinstance(url,str) or not re.fullmatch(r'https://sanrio-fan\.site/sf-daily-product-[a-f0-9]{20}/',url) or url in seen or not isinstance(title,str) or not 1<=len(title)<=300:return unavailable(at)
        keys=['views','amazon','rakuten','days']
        if any(type(row.get(k)) is not int or not 0<=row[k]<=(28 if k=='days' else MAX_COUNT) for k in keys):return unavailable(at)
        if type(row.get('saturated')) is not bool or type(row.get('partial')) is not bool:return unavailable(at)
        if row['amazon']>row['views'] or row['rakuten']>row['views']:row=dict(row,partial=True)
        seen.add(url);result.append({k:row[k] for k in ['url','title',*keys,'saturated','partial']})
    state=raw['state']
    if (state=='available' and not result) or (state in {'not_yet_measured','no_completed_signals'} and result):return unavailable(at)
    if state=='available' and not started:return unavailable(at)
    return dict(source=SOURCE,site=SITE,state=state,fromDate=start.isoformat(),toDate=end.isoformat(),started=started.isoformat() if started else None,checkedAt=checked.isoformat(),rows=result)
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):raise RuntimeError('Aggregate redirected')
def fetch():
    at=now()
    user=os.getenv('SANRIO_WP_USER','');password=os.getenv('SANRIO_WP_APP_PASSWORD','')
    if not user or not password:return unavailable(at)
    opener=build_opener(NoRedirect)
    # Check the private reader rejects unauthenticated use; never request a
    # synthetic view, click or any visitor-level data.
    try:
        with opener.open(Request(REST,headers={'Accept':'application/json'}),timeout=12) as r:
            # HTTP 200 (even empty) is not the expected access boundary.
            return unavailable()
    except HTTPError as exc:
        if exc.code not in (401,403):return unavailable()
    except Exception:return unavailable()
    auth='Basic '+base64.b64encode((user+':'+password).encode()).decode()
    try:
        req=Request(REST,headers={'Authorization':auth,'Accept':'application/json','User-Agent':'SanrioPrivateEditorialMetrics/1.0'})
        with opener.open(req,timeout=20) as r:
            body=r.read(1000001)
            if len(body)>1000000:return unavailable()
            result=validate(json.loads(body),now())
            if result['state']!='unavailable':print('Unauthenticated reader rejected; authenticated private aggregate verified.')
            return result
    except Exception:return unavailable()
def load_snapshot(path,at=None):
    at=at or now()
    if not path:return unavailable(at)
    try:
        x=json.loads(Path(path).read_text())
        # Re-validate the serialized private collector result; stale/incorrect
        # dates, bad sites, and fake-looking malformed values remain unavailable.
        raw={**x,'ok':True,'from':x.get('fromDate'),'to':x.get('toDate')}
        return validate(raw,at)
    except Exception:return unavailable(at)
def eligible_rows(snapshot):
    if snapshot.get('state')!='available':return []
    started=date(snapshot.get('started'));end=date(snapshot.get('toDate'))
    if not started or not end or (end-started).days<6:return [] # >=7 complete days of collection
    return [r for r in snapshot.get('rows',[]) if not r['partial'] and not r['saturated'] and r['views']>=10 and r['days']>=1]
def make_evaluator(snapshot,category_for):
    rows=eligible_rows(snapshot)
    total_views=sum(x['views'] for x in rows)
    if len(rows)<5 or total_views<100:return lambda _item:None
    baseline=sum(x['amazon']+x['rakuten'] for x in rows)/total_views
    groups={}
    for row in rows:
        cat=category_for(row['title'])
        if cat and cat not in {'その他','生活雑貨'}:groups.setdefault(cat,[]).append(row)
    def evaluate(item):
        group=groups.get(category_for(item.get('title','')),[])
        views=sum(x['views'] for x in group)
        if len(group)<3 or views<60:return None
        events=sum(x['amazon']+x['rakuten'] for x in group)
        # Deliberately conservative shrinkage towards the observed site baseline.
        # Only slot 2 uses this small bonus; stock, novelty, diversity and
        # article overlap rules still apply.
        smoothed=(events+60*baseline)/(views+60)
        bonus=round(max(-5,min(5,25*(smoothed-baseline))),2)
        return dict(articles=len(group),views=views,amazon=sum(x['amazon'] for x in group),rakuten=sum(x['rakuten'] for x in group),bonus=bonus)
    return evaluate
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--read',type=Path);parser.add_argument('--attach-feed',type=Path);parser.add_argument('--metrics',type=Path);args=parser.parse_args()
    if args.read:
        m=fetch();args.read.write_text(json.dumps(m,ensure_ascii=False));os.chmod(args.read,0o600)
        print('Article interaction metrics:',m['state'],'; measured articles:',len(m['rows']),'; aggregate only.')
    elif args.attach_feed and args.metrics:
        feed=json.loads(args.attach_feed.read_text());assert feed.get('mode')=='apply'
        feed['articleMetrics']=load_snapshot(args.metrics);args.attach_feed.write_text(json.dumps(feed,ensure_ascii=False));os.chmod(args.attach_feed,0o600)
    else:parser.error('Specify --read or --attach-feed and --metrics')
if __name__=='__main__':main()
