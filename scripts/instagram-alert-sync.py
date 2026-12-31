"""Sync unverified, public post URLs to an owner-only reader. Never log URLs or secrets."""
import datetime as dt
import ftplib
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import secrets
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("pilot", ROOT / "scripts/instagram-alert-pilot.py")
pilot = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(pilot)
HOST_URL = "https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/"
READER = "sanrio-ig-alert-candidates.php"
# Temporary writer: one-time random authorization, expiration, strict source and row validation.
WRITER = r'''<?php
ini_set('display_errors','0');
header('Cache-Control: no-store');
if(time()>EXPIRY || !hash_equals('DIGEST', hash('sha256', $_SERVER['HTTP_X_METRICS']??''))){http_response_code(403);exit;}
try {
 $raw=file_get_contents('php://input',false,null,0,65537);
 $v=json_decode($raw,true,512,JSON_THROW_ON_ERROR);
 $day=$v['day']??'';
 if(strlen($raw)>65536 || !preg_match('/^20\d{2}-\d{2}-\d{2}$/D',$day) || !in_array($v['state']??'', ['ok','error'],true) || !is_array($v['rows']??null)||count($v['rows'])>100)throw new Exception();
 $c=require __DIR__.'/config.php';
 $db=new PDO($c['db_dsn'],$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
 $db->beginTransaction();
 $get=$db->prepare("SELECT payload FROM sph_metrics_daily WHERE source='ig_alert_hk' AND report_day=? FOR UPDATE");
 $get->execute([$day]);$old=json_decode((string)$get->fetchColumn(),true)?:[];
 $rows=[];foreach(array_merge($old['rows']??[],$v['rows']) as $r){
  if(!is_array($r)||!is_string($r['url']??null)||!preg_match('~^https://www\.instagram\.com/(?:p|reel)/([A-Za-z0-9_-]{5,30})/$~D',$r['url'],$m))throw new Exception();
  $date=$r['alertDay']??null;if($date!==null&&(!is_string($date)||!preg_match('/^20\d{2}-\d{2}-\d{2}$/D',$date)))throw new Exception();
  if(!isset($rows[$m[1]]))$rows[$m[1]]=['url'=>$r['url'],'alertDay'=>$date];
  elseif($rows[$m[1]]['alertDay']===null&&$date!==null)$rows[$m[1]]['alertDay']=$date;
 }
 $payload=['at'=>$v['at'],'state'=>$v['state'],'lastSuccessAt'=>$v['state']==='ok'?$v['at']:($old['lastSuccessAt']??null),'rows'=>array_slice(array_values($rows),0,100)];
 $encoded=json_encode($payload,JSON_THROW_ON_ERROR);
 $q=$db->prepare("INSERT INTO sph_metrics_daily(source,report_day,payload) VALUES('ig_alert_hk',?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)");$q->execute([$day,$encoded]);
 $get->execute([$day]);if($get->fetchColumn()!==$encoded)throw new Exception();
 $db->commit();
 echo json_encode(['ok'=>true,'count'=>count($payload['rows'])]);
} catch(Throwable $e){http_response_code(500);echo '{"ok":false}';}
'''
def request(url, data=None, headers=None):
    req=urllib.request.Request(url, None if data is None else json.dumps(data).encode(),
        {"Content-Type":"application/json",**(headers or {})})
    with urllib.request.build_opener(pilot.NoRedirect()).open(req, timeout=25) as response:
        return json.load(response)

def persist(state, rows):
    now=dt.datetime.now(dt.timezone(dt.timedelta(hours=9)))
    reader=(ROOT/"server/lolipop"/READER).read_bytes()
    env=os.environ
    host=urllib.parse.urlsplit(env["HOST"] if "://" in env["HOST"] else "ftp://"+env["HOST"])
    with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=35) as f:
        f.connect(host.hostname,host.port or 21);f.login(env["USER_FTP"],env["PASS_FTP"]);f.prot_p();f.cwd(env["DIR"])
        def read(name):
            b=io.BytesIO()
            def receive(chunk):
                if b.tell()+len(chunk)>500000:raise RuntimeError("read limit")
                b.write(chunk)
            f.retrbinary("RETR "+name,receive);return b.getvalue()
        try: previous=read(READER)
        except ftplib.error_perm as e:
            if not str(e).startswith("550"):raise
            previous=None
        if previous is None:
            stage=READER+"."+secrets.token_hex(8)+".tmp"
            try:
                f.storbinary("STOR "+stage,io.BytesIO(reader))
                if read(stage)!=reader:raise RuntimeError("stage mismatch")
                # Do not overwrite an existing concurrent deployment.
                try: read(READER)
                except ftplib.error_perm as e:
                    if not str(e).startswith("550"):raise
                else: raise RuntimeError("reader appeared")
                f.rename(stage,READER)
            finally:
                try:f.delete(stage)
                except ftplib.error_perm:pass
        if read(READER)!=reader:raise RuntimeError("reader differs; no overwrite")
        try: request(HOST_URL+READER)
        except urllib.error.HTTPError as e:
            if e.code!=401:raise RuntimeError("unauthenticated verification") from None
        else: raise RuntimeError("reader must deny unauthenticated access")
        key=secrets.token_hex(32)
        name="ig-alert-"+secrets.token_hex(16)+".php"
        php=WRITER.replace("EXPIRY",str(int(now.timestamp())+600)).replace("DIGEST",hashlib.sha256(key.encode()).hexdigest())
        try:
            f.storbinary("STOR "+name,io.BytesIO(php.encode()))
            result=request(HOST_URL+name,{"day":now.date().isoformat(),"at":now.isoformat(),"state":state,"rows":rows},{"X-Metrics":key})
            if result.get("ok") is not True or not isinstance(result.get("count"),int):raise RuntimeError("snapshot write")
            print("[instagram-alert-sync] private MySQL readback verified; state="+state+" candidates="+str(result["count"]),flush=True)
        finally:
            f.delete(name)
if __name__=="__main__":
    try: sys.exit(pilot.main(persist))
    except Exception:
        print("[instagram-alert-sync] failed: private snapshot or reader verification",flush=True)
        sys.exit(1)
