"""Daily read-only WordPress publication/update inventory; private MySQL only.
No new API credentials, content/SEO changes, or new schedules."""
import datetime as dt, ftplib, hashlib, html, io, json, os, secrets, ssl
from urllib import request
from urllib.parse import urlencode, urlsplit
from zoneinfo import ZoneInfo
from html.parser import HTMLParser

SITES=[('https://sanrio-fan.site','sph_metrics_daily'),('https://smart-worklab.com','swl_metrics_daily')]
class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self,*args): return None
class Plain(HTMLParser):
    def __init__(self): super().__init__(); self.parts=[]
    def handle_data(self,data):self.parts.append(data)
def title(raw):
    p=Plain();p.feed(raw);p.close()
    return ' '.join(''.join(p.parts).split())[:180]
def fetch(url,data=None,headers=None):
    req=request.Request(url,None if data is None else json.dumps(data,ensure_ascii=False).encode(),
                        {'User-Agent':'SanrioSiteMetrics/1.0','Content-Type':'application/json',**(headers or {})})
    with request.build_opener(NoRedirect).open(req,timeout=30) as r:
        body=r.read(2_000_001)
        if len(body)>2_000_000:raise ValueError('response cap')
        return json.loads(body)
def parse(row,site,now):
    url=row['link'];u=urlsplit(url)
    if u.scheme!='https' or u.netloc!=urlsplit(site).netloc or not u.path.endswith('/') or u.path=='/' or u.query or u.fragment or len(url)>1024:raise ValueError('url')
    if type(row['id']) is not int or row['id']<1:raise ValueError('id')
    pub,mod=(dt.datetime.fromisoformat(row[n]).replace(tzinfo=dt.timezone.utc) for n in ('date_gmt','modified_gmt'))
    if not dt.datetime(2000,1,1,tzinfo=dt.timezone.utc)<=pub<=mod<=now+dt.timedelta(minutes=5):raise ValueError('dates')
    return dict(id=row['id'],url=url,title=title(row['title']['rendered']) or u.path,published=pub.isoformat(),modified=mod.isoformat())
def collect(site, get=fetch, now=None):
    now=now or dt.datetime.now(dt.timezone.utc)
    rows={};states={}
    for order in ('date','modified'):
        try:
            batch=get(site+'/wp-json/wp/v2/posts?'+urlencode({'per_page':100,'orderby':order,'order':'desc','_fields':'id,link,date_gmt,modified_gmt,title'}))
            if not isinstance(batch,list) or len(batch)>100:raise ValueError('shape')
            parsed=[parse(r,site,now) for r in batch]
            if len({r['id'] for r in parsed})!=len(parsed):raise ValueError('duplicate')
            for r in parsed:
                if r['id'] in rows and rows[r['id']]['url']!=r['url']:raise ValueError('URL changed')
                rows[r['id']]=r
            states[order]='ok'
        except Exception:states[order]='unavailable'
    state='ok' if all(v=='ok' for v in states.values()) else 'partial' if rows else 'unavailable'
    return {'schema':1,'at':now.isoformat(),'state':state,'sources':states,'rows':list(rows.values())}
def save(site,table,data,day):
    env=os.environ;key=secrets.token_hex(32)
    php="""<?php
ini_set('display_errors','0');
header('Cache-Control: no-store, private');header('Content-Type: application/json');
if(time()>EXPIRES || !hash_equals('DIGEST',hash('sha256',$_SERVER['HTTP_X_METRICS']??''))){http_response_code(403);exit;}
$c=require __DIR__.'/config.php';
$db=new PDO($c['db_dsn'],$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$b=json_decode(file_get_contents('php://input',false,null,0,400000),true,512,JSON_THROW_ON_ERROR);
if(!is_array($b)||!preg_match('/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/D',$b['day']??'')||($b['data']['schema']??null)!==1||count($b['data']['rows']??[])>200){http_response_code(400);exit;}
$p=json_encode($b['data'],JSON_THROW_ON_ERROR);
$q=$db->prepare("INSERT INTO TABLE_NAME(source,report_day,payload) VALUES('article_life',?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)");
$q->execute([$b['day'],$p]);
$q=$db->prepare("SELECT payload FROM TABLE_NAME WHERE source='article_life' AND report_day=?");
$q->execute([$b['day']]);if($q->fetchColumn()!==$p){http_response_code(500);exit;}echo '{"ok":true}';
""".replace('TABLE_NAME',table).replace('DIGEST',hashlib.sha256(key.encode()).hexdigest()).replace('EXPIRES',str(int(dt.datetime.now().timestamp())+300))
    name='metrics-'+secrets.token_hex(16)+'.php'
    with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=40) as f:
        f.connect(env['HOST']);f.login(env['USER_FTP'],env['PASS_FTP']);f.prot_p();f.cwd(env['DIR'])
        try:
            f.storbinary('STOR '+name,io.BytesIO(php.encode()))
            if fetch('https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/'+name,{'day':day,'data':data},{'X-Metrics':key}).get('ok') is not True:raise RuntimeError('save')
        finally:f.delete(name)
def main():
    now=dt.datetime.now(dt.timezone.utc);day=str(now.astimezone(ZoneInfo('Asia/Tokyo')).date());failed=False
    for site,table in SITES:
        try:
            data=collect(site,now=now);save(site,table,data,day)
            print('Article inventory',site,data['state'],'articles',len(data['rows']),'MySQL verified',flush=True)
            failed=failed or data['state']!='ok'
        except Exception as e:
            print('Article inventory',site,'unavailable',type(e).__name__,flush=True);failed=True
    if failed:raise SystemExit(1)
if __name__=='__main__':main()
