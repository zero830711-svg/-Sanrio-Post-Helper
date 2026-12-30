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
terms=terms[:12]
report=dict(at=dt.datetime.now(dt.timezone.utc).isoformat(),start=since(28),end=since(1),gaDays=sorted(collected.get('ga4',{})),pages=top(pages),traffic=top(traffic),views=sum(pages.values()),terms=terms,
 total=aggregate(window('gsc_total',since(28),now),0),queries=aggregate(window('gsc_query',since(28),now),1)[:15],search=aggregate(window('gsc_page',since(28),now),1)[:15])
site='https://sanrio-fan.site/'
targets=[site]
try:
    with u.urlopen(site+'wp-json/wp/v2/posts?per_page=30&_fields=link',timeout=10) as response:
        targets.extend(x['link'] for x in json.load(response) if x['link'].startswith(site))
except Exception:print('Recent posts unavailable')
targets.extend(site+k.lstrip('/') for k,_ in pages.most_common(80) if k.startswith('/') and len(k)<400 and '?' not in k)
targets=list(dict.fromkeys(targets))
ofs=(end.toordinal()*5)%len(targets)
audit=[]
for link in (targets+targets)[ofs:ofs+min(5,len(targets))]:
    try:
        info=post('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',dict(inspectionUrl=link,siteUrl=site,languageCode='ja-JP'),{'Authorization':'Bearer '+env['TOKEN']})['inspectionResult']['indexStatusResult']
        audit.append([link,info.get('verdict','UNKNOWN'),info.get('coverageState',''),info.get('lastCrawlTime',''),info.get('googleCanonical','')])
    except err.HTTPError as e:
        print('Inspection HTTP',e.code)
        if e.code in (403,429):break
    except Exception:print('Inspection unavailable')
report['audit']=audit
save([['dashboard',now,report]])
print('Dashboard verified; inspected',len(audit))
if not audit:failed.add('inspection')
