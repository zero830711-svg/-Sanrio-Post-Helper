"""Bounded, read-only GA4/GSC collection with explicit source-level completeness.
The only output is data for the existing private daily tables; no public artifacts.
"""
import datetime as dt
from zoneinfo import ZoneInfo
from urllib.error import HTTPError

GA_LIMIT = 10000
GSC_LIMIT = 25000
MAX_PAGES = 4


def range_dates(zone, now=None):
    today = (now or dt.datetime.now(dt.timezone.utc)).astimezone(ZoneInfo(zone)).date()
    return dict(startDate=str(today-dt.timedelta(days=28)), endDate=str(today-dt.timedelta(days=1)))


def _fetch(post, url, auth, body, ga):
    """Do not persist truncated reports, malformed data, or ambiguous partial results."""
    limit=GA_LIMIT if ga else GSC_LIMIT
    offset_name='offset' if ga else 'startRow'
    limit_name='limit' if ga else 'rowLimit'
    rows=[]; first_metadata={}; expected=None
    for _ in range(MAX_PAGES):
        response=post(url,{**body,limit_name:limit,offset_name:len(rows)},auth)
        if not isinstance(response,dict):raise ValueError('report shape')
        batch=response.get('rows',[])
        if not isinstance(batch,list) or len(batch)>limit:raise ValueError('rows shape')
        if ga:
            if 'rowCount' not in response and (batch or not response.get('dimensionHeaders') or not response.get('metricHeaders')):raise ValueError('missing row count')
            count=response.get('rowCount',0)
            if type(count) is not int or count<0 or (expected is not None and expected!=count):raise ValueError('row count changed')
            expected=count
        if not rows:first_metadata=response.get('metadata',{}) if isinstance(response.get('metadata',{}),dict) else {}
        rows.extend(batch)
        if ga and len(rows)==expected:return rows,first_metadata
        if ga and len(rows)>expected:raise ValueError('too many rows')
        if len(batch)<limit:
            if ga:raise ValueError('incomplete GA4 page')
            return rows,first_metadata
    raise OverflowError('pagination bound reached')


def _groups(rows,dims,dates,ga,strip_date,metric_count=2):
    groups={};seen=set()
    for row in rows:
        if ga:
            vals=row['dimensionValues'];metrics=row['metricValues']
            if len(vals)!=len(dims) or len(metrics)!=metric_count:raise ValueError('GA4 dimensions')
            raw=[v['value'] for v in vals]
            day=dt.datetime.strptime(raw[0],'%Y%m%d').date().isoformat()
            if any(int(v['value'])<0 for v in metrics):raise ValueError('GA4 metric')
            key=tuple(raw)
            if strip_date:row={**row,'dimensionValues':vals[1:]}
        else:
            raw=row['keys'];day=raw[0]
            if len(raw)!=len(dims) or not all(isinstance(x,str) for x in raw):raise ValueError('GSC dimensions')
            if any(type(row[x]) not in (int,float) or row[x]<0 for x in ('clicks','impressions','position')):raise ValueError('GSC metric')
            key=tuple(raw)
        if not dates['startDate']<=day<=dates['endDate'] or key in seen:raise ValueError('invalid or duplicate report row')
        seen.add(key);groups.setdefault(day,[]).append(row)
    return groups


def collect(post, token, site, property_id, save, *, strip_ga_date=False, include_extras=False, now=None):
    """Collect independent sources. Save verified nonempty rows; empty != unavailable != zero.
    Final Search Console data only, respecting its Pacific-time dates. GA4 dates are JST.
    """
    auth={'Authorization':'Bearer '+token}
    ga_url=f'https://analyticsdata.googleapis.com/v1beta/properties/{property_id}:runReport'
    from urllib.parse import quote
    gsc_url='https://www.googleapis.com/webmasters/v3/sites/'+quote(site,safe='')+'/searchAnalytics/query'
    ga_dates=range_dates('Asia/Tokyo',now);gsc_dates=range_dates('America/Los_Angeles',now)
    collected={};sources={};failed=[];count=0
    plans=[('ga4',['date','pagePath','sessionSourceMedium'],True),('gsc_total',['date'],False),('gsc_page',['date','page'],False),('gsc_query',['date','query'],False),('gsc',['date','page','query'],False)]
    if include_extras:plans.extend([('ga4_total',['date'],True),('ga4_affclick',['date','eventName','pagePath'],True)])
    for source,dims,ga in plans:
        dates=ga_dates if ga else gsc_dates
        info={'requested':dates,'timezone':'Asia/Tokyo' if ga else 'America/Los_Angeles','dataState':'recent_may_change' if ga else 'final','status':'error','scope':'report_rows_only','days':None,'rows':None,'latest':None,'earliest':None}
        sources[source]=info
        metrics=['eventCount'] if source=='ga4_affclick' else ['screenPageViews','sessions']
        body=dict(dateRanges=[dates],dimensions=[dict(name=d) for d in dims],metrics=[dict(name=m) for m in metrics]) if ga else dict(**dates,dimensions=dims,dataState='final')
        if source=='ga4_affclick':body['dimensionFilter']={'filter':{'fieldName':'eventName','inListFilter':{'values':['amazon_affiliate_click','rakuten_affiliate_click'],'caseSensitive':True}}}
        strip=ga and source=='ga4' and strip_ga_date
        try:
            rows,metadata=_fetch(post,ga_url if ga else gsc_url,auth,body,ga)
            groups=_groups(rows,dims,dates,ga,strip,len(metrics))
            if source=='ga4_affclick' and any(r['dimensionValues'][1]['value'] not in ('amazon_affiliate_click','rakuten_affiliate_click') for r in rows):raise ValueError('unexpected event')
        except HTTPError as e:
            info['error']='http_'+str(e.code)
        except OverflowError:
            info['status']='partial';info['error']='pagination_bound'
        except (ValueError,TypeError,KeyError,IndexError):
            info['error']='invalid_or_incomplete_response'
        except Exception:
            info['error']='request_unavailable'
        else:
            info.update(status='ok' if groups else 'empty',rows=len(rows),days=len(groups),latest=max(groups,default=None),earliest=min(groups,default=None),returnedDates=sorted(groups))
            if ga and metadata.get('subjectToThresholding') is True:info['thresholded']=True
            stored_dims=dims[1:] if strip else dims
            records=[[source,day,dict(dimensions=stored_dims,rows=items,**({'metrics':metrics} if ga else {'dataState':'final'}))] for day,items in groups.items()]
            # Database write/readback errors must abort the job, not be called API errors.
            for i in range(0,len(records),7):save(records[i:i+7])
            count+=len(records);collected[source]=groups
        if source not in ('ga4_total','ga4_affclick') and (info['status'] in ('error','partial') or (source in ('ga4','gsc_total') and info['status']=='empty')):
            failed.append(source)
        if source in ('ga4','gsc_total') and info['latest']:
            age=(dt.date.fromisoformat(dates['endDate'])-dt.date.fromisoformat(info['latest'])).days
            info['lagDays']=age
            if age> (2 if ga else 5):
                info['status']='stale';failed.append(source)
        print('Metrics source',source,info['status'],'days',info['days'],'rows',info['rows'],'latest',info['latest'], 'reason',info.get('error','-'),flush=True)
    return collected, sources, sorted(set(failed)), count


def study_groups(day, manifest):
    """Only the three planned dates; fourteen fixed public URLs inside the existing daily cap."""
    from urllib.parse import urlsplit
    if day not in manifest['days']:return {}
    groups=manifest['groups'];seen=set()
    if set(groups)!={'target','control'}:raise ValueError('study schema')
    for urls in groups.values():
        if not isinstance(urls,list) or len(urls)!=7:raise ValueError('study size')
        for url in urls:
            p=urlsplit(url)
            if p.scheme!='https' or p.netloc!='sanrio-fan.site' or p.query or p.fragment or not p.path.endswith('/') or url in seen:raise ValueError('study URL')
            seen.add(url)
    return groups

def study_summary(groups,audit,intervention_at=None):
    """Count inspected rows, not failed/missing URLs, with actual Google-reported crawl timestamps."""
    result={}
    rows={x[0]:x for x in audit}
    def since_change(value):
        if not value or not intervention_at:return False
        try:return dt.datetime.fromisoformat(value.replace('Z','+00:00'))>=dt.datetime.fromisoformat(intervention_at.replace('Z','+00:00'))
        except (ValueError,TypeError):return False
    for group,urls in groups.items():
        available=[rows[u] for u in urls if u in rows]
        result[group]={'planned':len(urls),'verified':len(available),'unavailable':len(urls)-len(available),
          'indexed':sum(a[1]=='PASS' for a in available),'unknown_to_google':sum('unknown to google' in a[2].lower() or '認識されていません' in a[2] for a in available),
          'last_crawl_reported':sum(bool(a[3]) for a in available),
          'crawled_since_intervention':sum(since_change(a[3]) for a in available) if intervention_at else None}
    return result
