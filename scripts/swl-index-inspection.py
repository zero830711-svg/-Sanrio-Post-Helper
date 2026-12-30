"""Read-only, at most 20 daily Smart Work Lab URL-inspection reservations.
No index requests or site/content changes. Saves only in existing private table.
"""
import datetime as dt
from zoneinfo import ZoneInfo
from urllib.error import HTTPError
from urllib.parse import urlsplit
from concurrent.futures import ThreadPoolExecutor
import time

SITE='https://smart-worklab.com/'
CAP=20

def run_inspections(post, token, history, save, catalog_fetch, *, now=None):
    day=str((now or dt.datetime.now(dt.timezone.utc)).astimezone(ZoneInfo('Asia/Tokyo')).date())
    last={};reserved=[];attempted=[];audit=[]
    for s in history:
        for a in s.get('audit',[]):last.setdefault(a[0],s.get('scanDate',''))
        if s.get('scanDate')==day and not reserved:
            reserved=list(s.get('reserved',[]));attempted=list(s.get('attempted',[]));audit=list(s.get('audit',[]))
    catalog={};catalog_ok=False
    try:
        for page in range(1,6):
            batch=catalog_fetch(SITE+'wp-json/wp/v2/posts?per_page=100&_fields=link,date&page='+str(page))
            if not isinstance(batch,list):raise ValueError('catalog')
            for r in batch:
                link=r['link'];u=urlsplit(link)
                if u.scheme!='https' or u.netloc!='smart-worklab.com' or u.query or u.fragment or not u.path.endswith('/'):raise ValueError('url')
                catalog[link]=r['date'][:10]
            if len(batch)<100:catalog_ok=True;break
    except Exception:pass
    recent=list(catalog)[:5];rest=sorted(catalog,key=lambda v:(last.get(v,''),v));queue=[x for x in dict.fromkeys(recent+rest) if x not in reserved][:max(0,CAP-len(reserved))] if catalog_ok else []
    def status():
        failed=max(0,len(attempted)-len(audit))
        return {'scanDate':day,'status':'ok' if catalog_ok and len(attempted)>=min(CAP,len(set(reserved)|set(catalog))) and len(audit)>0 and not failed else 'degraded','catalogComplete':catalog_ok,'pool':len(catalog),'reserved':reserved,'attempted':attempted,'audit':audit,'errors':failed,'at':dt.datetime.now(dt.timezone.utc).isoformat()}
    if queue:
        reserved=list(dict.fromkeys(reserved+queue));pending=status();pending['status']='degraded';save([['swl_inspect',day,pending]])
        def inspect(url):
            try:
                raw=post('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',{'inspectionUrl':url,'siteUrl':SITE,'languageCode':'ja-JP'},{'Authorization':'Bearer '+token})['inspectionResult']['indexStatusResult']
                return [url,raw.get('verdict','UNKNOWN'),raw.get('coverageState',''),raw.get('lastCrawlTime',''),raw.get('googleCanonical',''),catalog[url]]
            except HTTPError as e:return e.code
            except Exception:return -1
        with ThreadPoolExecutor(max_workers=2) as pool:
            for i in range(0,len(queue),2):
                batch=queue[i:i+2];attempted.extend(batch);stop=False
                for r in pool.map(inspect,batch):
                    if isinstance(r,int):
                        print('SWL inspection error code',r,flush=True)
                        if r in (401,403,429):stop=True
                    else:audit.append(r)
                if stop:break
                time.sleep(.55)
    out=status();save([['swl_inspect',day,out]])
    print('SWL inspection aggregate',{'status':out['status'],'pool':out['pool'],'reserved':len(reserved),'attempted':len(attempted),'verified':len(audit),'indexed':sum(r[1]=='PASS' for r in audit),'errors':out['errors']},flush=True)
    return out
