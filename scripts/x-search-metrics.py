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
auth={'Authorization':'Bearer '+env['TOKEN']}
today=dt.datetime.now(ZoneInfo('Asia/Tokyo')).date()
end=dt.datetime.now(ZoneInfo('America/Los_Angeles')).date()
handles=('sanrio_fan_jp','otarhythm')
base='https://www.googleapis.com/webmasters/v3/sites'
properties={}
for entry in request(base,headers=auth).get('siteEntry',[]):
    url=entry.get('siteUrl','')
    if not url.startswith('sc-creator-profile:') or entry.get('permissionLevel') not in ('siteOwner','siteFullUser','siteRestrictedUser'):continue
    prop=entry.get('platformProperty') or {}
    name=str(prop.get('handle','')).lstrip('@').lower()
    if not name:name=url.rstrip('/').split('/')[-1].lstrip('@').lower()
    if name in handles and (str(prop.get('platform','')).lower() in ('x','twitter') or url.startswith(('sc-creator-profile:twitter.com/','sc-creator-profile:x.com/'))):
        properties[name]=url
print('Verified matching X properties:',len(properties))
def report(url,dimensions,scope):
    result=[]
    for start in range(0,50000,25000):
        body=dict(startDate=str(end-dt.timedelta(days=27)),endDate=str(end),type='web',scope=scope,dataState='all',dimensions=['date']+dimensions,startRow=start,rowLimit=25000)
        resp=request(base+'/'+quote(url,safe='')+'/searchAnalytics/query',body,auth)
        rows=resp.get('rows',[])
        result.extend([*r['keys'],int(r['clicks']),int(r['impressions'])] for r in rows)
        if len(rows)<25000:break
    return dict(state='ok' if result else 'empty',rows=result,limited=len(result)>=50000)
data=dict(at=dt.datetime.now(dt.timezone.utc).isoformat(),end=str(end),profiles={})
failed=False
for handle in handles:
    profile=data['profiles'][handle]={'verified':handle in properties}
    if not profile['verified']:
        failed=True
        continue
    for k,dims in [('total',[]),('posts',['page']),('queries',['query']),('postQueries',['page','query']),('ai',[]),('aiPosts',['page'])]:
        try:
            profile[k]=report(properties[handle],dims,'generativeAi' if k.startswith('ai') else 'overall')
        except err.HTTPError as e:
            profile[k]=dict(state='http'+str(e.code))
            failed=True
        except Exception:
            profile[k]=dict(state='unavailable')
            failed=True
    print('API states:',{k:v['state'] for k,v in profile.items() if isinstance(v,dict)})
def persist(table):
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
            save([['x_search',str(today),data]])
            print('X MySQL verified',flush=True)
        finally:
            f.delete(name)

persist('sph_metrics_daily')
if failed:raise SystemExit('Check X property access or report status')
