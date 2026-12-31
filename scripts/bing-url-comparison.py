"""Bounded read-only Bing URL records for URLs already inspected in Search Console.
No Google inspection, index submission, or site changes. Only private MySQL.
"""
import datetime as dt
import ftplib
import hashlib
import io
import json
import os
import re
import secrets
import ssl
import urllib.error
import urllib.request
from urllib.parse import urlencode, urlsplit
from zoneinfo import ZoneInfo

DOMAINS = [('https://sanrio-fan.site/', 'sph_metrics_daily', 'dashboard'),
           ('https://smart-worklab.com/', 'swl_metrics_daily', 'swl_inspect')]
CAP = 10
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args): return None

def request(url, data=None, headers=None, timeout=20):
    req = urllib.request.Request(url, None if data is None else json.dumps(data).encode(),
                                 {'Content-Type':'application/json', **(headers or {})})
    with urllib.request.build_opener(NoRedirect).open(req, timeout=timeout) as r:
        return json.load(r)

def safe_url(url, site):
    try:
        if not isinstance(url,str) or len(url)>1024 or any(ord(c)<32 for c in url): return False
        p = urlsplit(url)
        return p.scheme=='https' and p.netloc==urlsplit(site).netloc and p.path.startswith('/') and not p.query and not p.fragment
    except ValueError: return False

def targets(history, site):
    seen={}
    for snapshot in history:
        for a in snapshot.get('audit',[]):
            if isinstance(a,list) and len(a)>=3 and safe_url(a[0],site) and a[0] not in seen:
                seen[a[0]]=a
    # Recent unregistered URLs get priority; retain some registered controls.
    unknown=[u for u,a in seen.items() if a[1]!='PASS']
    indexed=[u for u,a in seen.items() if a[1]=='PASS']
    return list(dict.fromkeys(unknown[:8]+indexed[:2]+unknown[8:]+indexed[2:]))[:CAP]

def bing_date(value, now):
    if not isinstance(value,str): return None
    m=re.fullmatch(r'/Date\((-?\d{1,16})(?:[+-]\d{4})?\)/',value)
    if not m:return None
    try:
        d=dt.datetime.fromtimestamp(int(m[1])/1000,dt.timezone.utc)
        return d.isoformat() if 2000<=d.year and d<=now+dt.timedelta(days=1) else None
    except (ValueError, OverflowError, OSError):return None

def collect(site, history, api_key, fetch=request, *, now=None):
    now=now or dt.datetime.now(dt.timezone.utc)
    queue=targets(history,site);rows=[];stop=False
    for url in queue:
        if stop:
            rows.append({'url':url,'state':'not_attempted'})
            continue
        try:
            endpoint='https://ssl.bing.com/webmaster/api.svc/json/GetUrlInfo?'+urlencode({
                'siteUrl':site,'url':json.dumps(url,ensure_ascii=False),'apikey':api_key})
            d=fetch(endpoint)['d']
            if not isinstance(d,dict) or d.get('Url')!=url:
                rows.append({'url':url,'state':'unverified_url'});continue
            # IsPage is an API field, not a documented current index verdict.
            c=bing_date(d.get('LastCrawledDate'),now)
            discovery=bing_date(d.get('DiscoveryDate'),now)
            status=d.get('HttpStatus')
            rows.append({'url':url,'state':'ok','crawl':c,'discovery':discovery,
                         'http':status if type(status) is int and 100<=status<=599 else None,
                         'isPage':d.get('IsPage') if type(d.get('IsPage')) is bool else None})
        except urllib.error.HTTPError as e:
            rows.append({'url':url,'state':'http'+str(e.code)})
            stop=e.code in (401,403,429)
        except Exception:
            rows.append({'url':url,'state':'unavailable'})
    return {'at':now.isoformat(),'planned':len(queue),'rows':rows}

def run():
    env=os.environ
    day=str(dt.datetime.now(ZoneInfo('Asia/Tokyo')).date())
    failed=False
    for site,table,source in DOMAINS:
        key=secrets.token_hex(32)
        php="""<?php
ini_set('display_errors','0');
header('Cache-Control: no-store, private');
header('Content-Type: application/json');
if(time()>EXPIRES || !hash_equals('DIGEST',hash('sha256',$_SERVER['HTTP_X_METRICS']??''))){http_response_code(403);exit;}
$c=require __DIR__.'/config.php';
$db=new PDO($c['db_dsn'],$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$body=json_decode(file_get_contents('php://input'),true,512,JSON_THROW_ON_ERROR);
if(isset($body['history'])){
 $q=$db->query("SELECT payload FROM TABLE_NAME WHERE source='INSPECTION_SOURCE' ORDER BY report_day DESC LIMIT 4");
 $out=[];foreach($q as $r){$a=json_decode($r['payload'],true,512,JSON_THROW_ON_ERROR);$out[]=['audit'=>$a['audit']??[]];}
 echo json_encode($out,JSON_THROW_ON_ERROR);exit;
}
$payload=json_encode($body['data'],JSON_THROW_ON_ERROR);
$q=$db->prepare("INSERT INTO TABLE_NAME(source,report_day,payload) VALUES('bing_url_info',?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)");
$q->execute([$body['day'],$payload]);
$q=$db->prepare("SELECT payload FROM TABLE_NAME WHERE source='bing_url_info' AND report_day=?");$q->execute([$body['day']]);
if($q->fetchColumn()!==$payload){http_response_code(500);exit;}echo '{"ok":true}';
""".replace('TABLE_NAME',table).replace('INSPECTION_SOURCE',source).replace('DIGEST',hashlib.sha256(key.encode()).hexdigest()).replace('EXPIRES',str(int(dt.datetime.now().timestamp())+600))
        name='metrics-'+secrets.token_hex(16)+'.php'
        try:
            with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=40) as f:
                f.connect(env['HOST']);f.login(env['USER_FTP'],env['PASS_FTP']);f.prot_p();f.cwd(env['DIR'])
                try:
                    f.storbinary('STOR '+name,io.BytesIO(php.encode()))
                    endpoint='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/'+name
                    headers={'X-Metrics':key}
                    history=request(endpoint,{'history':True},headers)
                    data=collect(site,history,env['BING'])
                    if request(endpoint,{'day':day,'data':data},headers).get('ok') is not True:raise RuntimeError()
                    counts={}
                    for r in data['rows']:counts[r['state']]=counts.get(r['state'],0)+1
                    print('Bing URL comparison',site,'planned',data['planned'],'states',counts,'MySQL verified',flush=True)
                    if any(k in counts for k in ['http401','http403','http429']) or (data['planned'] and counts.get('unavailable')==data['planned']):failed=True
                finally:
                    f.delete(name)
        except Exception as e:
            print('Bing URL comparison',site,'unavailable',type(e).__name__,flush=True)
            # Do not fall back to a stale result as today's data.
            failed=True
    if failed:raise SystemExit(1)
if __name__=='__main__':run()
