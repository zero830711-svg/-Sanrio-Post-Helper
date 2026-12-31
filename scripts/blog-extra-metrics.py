import os,datetime as dt,json,urllib.request as u,urllib.error as err,ftplib,ssl,secrets,hashlib,io,re
from urllib.parse import urlencode,quote
from zoneinfo import ZoneInfo
from concurrent.futures import ThreadPoolExecutor
env=os.environ
class NoRedirect(u.HTTPRedirectHandler):
    def redirect_request(self,*args):return None
def request(url,data=None,headers=None,timeout=35):
    req=u.Request(url,None if data is None else json.dumps(data).encode(),{'Content-Type':'application/json',**(headers or {})})
    with u.build_opener(NoRedirect).open(req,timeout=timeout) as res:return json.load(res)
def attempt(fn):
    try:
        rows=fn()
        return dict(state='ok' if rows else 'empty',rows=rows)
    except err.HTTPError as e:return dict(state='http'+str(e.code))
    except Exception as e:return dict(state=type(e).__name__)
today=dt.datetime.now(ZoneInfo('Asia/Tokyo')).date()
end=dt.datetime.now(ZoneInfo('America/Los_Angeles')).date()-dt.timedelta(days=1)
weekly=today.weekday()==0 or env.get('MANUAL')=='true'
def ai(site,dims):
    body=dict(startDate=str(end-dt.timedelta(days=27)),endDate=str(end),type='web',scope='generativeAi',dimensions=dims,dataState='all',rowLimit=25000)
    r=request('https://www.googleapis.com/webmasters/v3/sites/'+quote(site,safe='')+'/searchAnalytics/query',body,{'Authorization':'Bearer '+env['TOKEN']})
    return [[*x['keys'],x['clicks'],x['impressions']] for x in r.get('rows',[])]
def bing(site,method):
    r=request('https://ssl.bing.com/webmaster/api.svc/json/'+method+'?'+urlencode(dict(siteUrl=site,apikey=env['BING'])))['d']
    if not isinstance(r,list):raise ValueError()
    items=[]
    for x in r:
        m=re.search(r'Date\((\d+)',str(x.get('Date','')))
        if not m:continue
        date=dt.datetime.fromtimestamp(int(m[1])/1000,dt.timezone.utc).date()
        if date<end-dt.timedelta(days=35):continue
        items.append(dict(day=str(date),**{k:x[k] for k in ('Clicks','Impressions','Query','Page','AvgImpressionPosition','CrawlErrors','CrawledPages','InIndex','InLinks') if k in x}))
    return sorted(items,key=lambda a:a['day'],reverse=True)[:1500]
def psi(url):
    r=request('https://www.googleapis.com/pagespeedonline/v5/runPagespeed?'+urlencode(dict(url=url,strategy='mobile',key=env['SPEED'],locale='ja')),timeout=110)['lighthouseResult']
    if r.get('runtimeError'):raise ValueError()
    a=r['audits']
    values=[a.get(k,{}).get('numericValue') for k in ['largest-contentful-paint','cumulative-layout-shift','total-blocking-time','server-response-time']]
    tips=[x['title'] for x in a.values() if x.get('score') is not None and x['score']<.9 and x.get('scoreDisplayMode')=='metricSavings' and x.get('title')]
    return dict(values=values,tips=tips[:4])
def crux(url,kind="url"):
    record=request('https://chromeuxreport.googleapis.com/v1/records:queryRecord?key='+env['SPEED'],{kind:url,'formFactor':'PHONE'})['record']
    return dict(period=record['collectionPeriod'],values=[record['metrics'].get(k,{}).get('percentiles',{}).get('p75') for k in ['largest_contentful_paint','cumulative_layout_shift','interaction_to_next_paint']])
def get(site):
    data=dict(end=str(end),at=dt.datetime.now(dt.timezone.utc).isoformat())
    for k,d in [('ai',['date']),('ai_pages',['date','page'])]:
        data[k]=attempt(lambda:ai(site,d))
    for m in ['GetRankAndTrafficStats','GetPageStats','GetQueryStats','GetCrawlStats']:
        data[m]=attempt(lambda:bing(site,m))
    speed=[]
    if weekly:
        targets=[site]
        for path in ['categories?orderby=count&order=desc','posts?orderby=date&order=desc']:
            try:
                links=request(site+'wp-json/wp/v2/'+path+'&per_page=5&_fields=link',timeout=12)
                targets.append(next(x['link'] for x in links if x['link'].startswith(site) and '?' not in x['link']))
            except Exception:pass
        def measure(url):
            return dict(url=url,field=attempt(lambda:crux(url)),lab=attempt(lambda:psi(url)))
        with ThreadPoolExecutor(3) as pool:speed=list(pool.map(measure,dict.fromkeys(targets)))
        speed[0]['origin']=attempt(lambda:crux(site.rstrip('/'),'origin'))
        print(site,'Origin CrUX',speed[0]['origin']['state'])
    print(site,{k:v['state'] for k,v in data.items() if isinstance(v,dict)},[(v['lab']['state'],v['field']['state']) for v in speed],flush=True)
    return data,speed
for site,table in [('https://sanrio-fan.site/','sph_metrics_daily'),('https://smart-worklab.com/','swl_metrics_daily')]:
    data,speed=get(site)
    key=secrets.token_hex(32)
    php="""<?php
    ini_set('display_errors','0');
    if(time()>EXPIRES || !hash_equals('DIGEST',hash('sha256',$_SERVER['HTTP_X_METRICS']??''))){http_response_code(403);exit;}
    $c=require __DIR__.'/config.php';
    $db=new PDO($c['db_dsn'],$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $db->exec('CREATE TABLE IF NOT EXISTS TABLE_NAME (source varchar(16), report_day date, payload longtext NOT NULL, updated_at timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, PRIMARY KEY(source,report_day)) ENGINE=InnoDB');
    $rows=json_decode(file_get_contents('php://input'),true,512,JSON_THROW_ON_ERROR);
    $db->beginTransaction();
    $q=$db->prepare('INSERT INTO TABLE_NAME(source,report_day,payload) VALUES(?,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)');
    foreach($rows as $r){$q->execute([$r[0],$r[1],json_encode($r[2],JSON_THROW_ON_ERROR)]);}
    $db->commit();
    $check=$db->prepare('SELECT payload FROM TABLE_NAME WHERE source=? AND report_day=?');
    foreach($rows as $r){
        $check->execute([$r[0],$r[1]]);
        if($check->fetchColumn()!==json_encode($r[2],JSON_THROW_ON_ERROR)){http_response_code(500);exit;}
    }
    echo json_encode(count($rows));
    """.replace('TABLE_NAME',table).replace('DIGEST',hashlib.sha256(key.encode()).hexdigest()).replace('EXPIRES',str(int(dt.datetime.now().timestamp())+600))
    name='metrics-'+secrets.token_hex(16)+'.php'
    with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=40) as f:
        f.connect(env['HOST'])
        f.login(env['USER_FTP'],env['PASS_FTP'])
        f.prot_p()
        f.cwd(env['DIR'])
        try:
            f.storbinary('STOR '+name,io.BytesIO(php.encode()))
            def save(rows):
                if request('https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/'+name,rows,{'X-Metrics':key})!=len(rows):raise RuntimeError('DB write')
            save([['ext_search',str(today),data]]+([['ext_speed',str(today),speed]] if speed else []))
            print(site,'MySQL verified',flush=True)
            if table=='swl_metrics_daily':
                with open('server/lolipop/sanrio-sites-insights.php','rb') as reader:
                    f.storbinary('STOR sanrio-sites-insights.php',reader)
        finally:
            f.delete(name)
