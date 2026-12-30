from collections import Counter
def top(rows):
    return rows.most_common(12)
def aggregate(rows,axis):
    result={}
    for row in rows:
        key=row['keys'][axis] if axis else 'total'
        a=result.setdefault(key,[0,0,0])
        a[0]+=row['clicks'];a[1]+=row['impressions'];a[2]+=row['position']*row['impressions']
    return sorted([[k,int(c),int(i),round(c*100/i,2),round(p/i,1)] for k,(c,i,p) in result.items() if i],key=lambda a:-a[2])
def window(source,start,stop):
    return [r for day,rs in collected.get(source,{}).items() if start<=day<stop for r in rs]
def since(days):return str(end-dt.timedelta(days=days))
# Use only the latest returned final Search Console day as the comparison endpoint.
# Missing days and anonymized queries must not be treated as zero measurements.
if source_health['gsc_total']['latest']:
    reported=dt.date.fromisoformat(source_health['gsc_total']['latest'])+dt.timedelta(days=1)
    end=min(end,reported)
now=since(0)
pages=Counter();traffic=Counter()
for rows in collected.get('ga4',{}).values():
    for r in rows:
        page,channel=[x['value'] for x in r['dimensionValues']]
        views=int(r['metricValues'][0]['value'])
        pages[page.split('?')[0]]+=views;traffic[channel]+=views
recent=aggregate(window('gsc_query',since(7),now),1)
prior={r[0]:r[2] for r in aggregate(window('gsc_query',since(14),since(7)),1)}
terms=[]
for word,_,count,*rest in recent:
    before=prior.get(word,0)
    if before and count>=max(10,2*before) and 3<=len(word)<=60 and word not in ('サンリオ','サンリオグッズ'):
        terms.append([word,count,before])
terms=terms[:12] if not failed and source_health['gsc_total']['status']=='ok' and source_health['gsc_query']['status']=='ok' else []
report=dict(health=health,at=dt.datetime.now(dt.timezone.utc).isoformat(),start=source_health['gsc_total']['requested']['startDate'],end=source_health['gsc_total']['latest'] or since(1),gaDays=sorted(collected.get('ga4',{})),pages=top(pages),traffic=top(traffic),views=sum(pages.values()),terms=terms,
 total=aggregate(window('gsc_total',since(28),now),0),queries=aggregate(window('gsc_query',since(28),now),1)[:15],search=aggregate(window('gsc_page',since(28),now),1)[:15])
import concurrent.futures as futures, time, random
site='https://sanrio-fan.site/'
day_jp=str(dt.datetime.now(ZoneInfo('Asia/Tokyo')).date())
history=post('https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/'+name,{'history':True},{'X-Metrics':key})
seen={};audit=[];meta={};attempted=[];reserved=[]
for snapshot in history:
    stamp=snapshot.get('scanDate',str(dt.datetime.fromisoformat(snapshot['at']).astimezone(ZoneInfo('Asia/Tokyo')).date()))
    for item in snapshot.get('audit',[]):seen.setdefault(item[0],stamp)
    if stamp==day_jp and not reserved:
        audit=snapshot['audit'];meta=snapshot.get('features',{});attempted=snapshot.get('attempted',[a[0] for a in audit]);reserved=snapshot.get('reserved',attempted)
catalog={};catalog_status='bounded'
for page in range(1,16):
    try:
        with u.urlopen(site+'wp-json/wp/v2/posts?per_page=100&_fields=link,date&page='+str(page),timeout=12) as response:
            batch=json.load(response)
        for item in batch:
            if item['link'].startswith(site):catalog[item['link']]=item['date'][:10]
        if len(batch)<100:
            catalog_status='complete';break
    except Exception:
        catalog_status='unavailable';break
recent=list(catalog)[:20]
# The controlled link study uses the existing daily URL-inspection allowance.
import pathlib
study_manifest=json.loads(pathlib.Path('scripts/sanrio-crawl-study-cohort.json').read_text()) if 'quality' in globals() else {}
study=quality['study_groups'](day_jp,study_manifest) if study_manifest else {}
study_urls=[url for urls in study.values() for url in urls]
for url in study_urls:catalog.setdefault(url,'')
catalog.setdefault(site,'')
for k,_ in pages.most_common(100):
    if k.startswith('/') and len(k)<400 and '?' not in k:catalog.setdefault(site+k.lstrip('/'),'')
rest=list(catalog);random.Random(day_jp).shuffle(rest)
rest.sort(key=lambda k:seen.get(k,''))
queue=[k for k in dict.fromkeys(study_urls+recent+rest) if k not in reserved][:max(0,100-len(reserved))]
# Reserve the day's entire bounded batch in the same private DB before sending requests.
# An interrupted run is intentionally not re-issued on the same day.
if queue:
    reserved=list(dict.fromkeys(reserved+queue))
    pending=dict(report,terms=[],audit=audit,features=meta,attempted=attempted,reserved=reserved,scanDate=day_jp,poolSize=len(catalog),inspectionHealth=dict(status='degraded',errors=max(0,len(attempted)-len(audit)),reserved=len(reserved),attempted=len(attempted),verified=len(audit)),health=dict(health,failed=sorted(failed|{'inspection_pending'})))
    save([['dashboard',day_jp,pending]])
def inspect(link):
    try:
        info=post('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',dict(inspectionUrl=link,siteUrl=site,languageCode='ja-JP'),{'Authorization':'Bearer '+env['TOKEN']})['inspectionResult']['indexStatusResult']
        return ([link,info.get('verdict','UNKNOWN'),info.get('coverageState',''),info.get('lastCrawlTime',''),info.get('googleCanonical','')],[catalog[link],bool(info.get('sitemap')),bool(info.get('referringUrls'))])
    except err.HTTPError as e:return e.code
    except Exception:return -1
stop=False
with futures.ThreadPoolExecutor(max_workers=4) as pool:
    for i in range(0,len(queue),4):
        if i and i%20==0:f.voidcmd('NOOP')
        batch=queue[i:i+4]
        attempted.extend(batch)
        for result in pool.map(inspect,batch):
            if isinstance(result,int):
                print('Inspection error',result)
                if result in (401,403,429):stop=True
            else:
                item,features=result
                audit.append(item);meta[item[0]]=features
        if stop:break
        time.sleep(.55)
# A same-day rerun honors the 100 attempted-URL cap, including unsuccessful calls.
# The failed/attempted counts survive restarts and are never called a successful inspection.
errors=max(0,len(attempted)-len(audit))
target=min(100,len(set(catalog)|set(reserved)))
if not audit or stop or errors or catalog_status!='complete' or len(attempted)<target:failed.add('inspection')
inspection_health=dict(pool=len(catalog),catalogStatus=catalog_status,target=target,reserved=len(reserved),attempted=len(attempted),verified=len(audit),errors=errors,status='degraded' if 'inspection' in failed else 'ok')
health.update(inspection=inspection_health,failed=sorted(failed))
report.update(audit=audit,features=meta,attempted=attempted,reserved=reserved,scanDate=day_jp,poolSize=len(catalog),inspectionHealth=inspection_health,health=health)
if study:
    study_result=quality['study_summary'](study,audit,study_manifest.get('interventionAt'))
    report['crawlStudy']=dict(day=day_jp,groups=study_result)
    health['crawlStudy']=report['crawlStudy']
    print('Crawl study inspection',json.dumps(study_result,ensure_ascii=False),flush=True)
if failed:terms=[];report['terms']=[]
save([['dashboard',day_jp,report],['health',day_jp,health]])
unknown=[a for a in audit if '認識されていません' in a[2] or 'unknown to google' in a[2].lower()]
print('Inspection totals: pool, attempts, verified, indexed, unknown, daily-unknown, daily-indexed',len(catalog),len(attempted),len(audit),sum(a[1]=='PASS' for a in audit),len(unknown),sum('/sf-daily-product-' in a[0] for a in unknown),sum('/sf-daily-product-' in a[0] and a[1]=='PASS' for a in audit))
