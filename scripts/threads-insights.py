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

base='https://graph.threads.net/v1.0/'
def get(path,**args):
    try:
        return request(base+path+'?'+urlencode(args),headers=auth)
    except err.HTTPError as e:
        raise SystemExit('Threads '+path.split('/')[-1]+' HTTP '+str(e.code)) from None

user=get('me',fields='id,username')
if user['username'].lower()!='fansanrio_jp':
    raise SystemExit('Unexpected Threads account')
print('Threads identity verified',flush=True)
now=dt.datetime.now(ZoneInfo('Asia/Tokyo'))
since=(now-dt.timedelta(days=27)).replace(hour=0,minute=0,second=0,microsecond=0)
posts=get('me/threads',fields='id,timestamp,permalink,text',limit=50,since=int(since.timestamp()))['data']
metrics=['views','likes','replies','reposts','quotes']
def read_post(p):
    pid=p['id']
    if not pid.isdigit():raise ValueError('Invalid media ID')
    result=get(pid+'/insights',metric=','.join(metrics))['data']
    row={m['name']:m['values'][0]['value'] for m in result if m.get('values') and m['name'] in metrics}
    if not row:raise ValueError('Missing metrics')
    return dict(row,day=dt.datetime.fromisoformat(p['timestamp']).astimezone(now.tzinfo).date().isoformat(),
                title=(p.get('text') or '画像・動画投稿')[:75],url=p.get('permalink'))
with ThreadPoolExecutor(max_workers=3) as pool:
    rows=list(pool.map(read_post,posts))
data={'at':now.isoformat(),'posts':rows}
print('Threads media insights verified' if rows else 'No recent media',flush=True)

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
            save([['threads',str(today),data]])
            print('Threads MySQL verified',flush=True)
        finally:
            f.delete(name)

persist('sph_metrics_daily')
