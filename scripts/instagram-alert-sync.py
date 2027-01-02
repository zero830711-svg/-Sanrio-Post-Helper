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
# Only previously verified deployment hashes may be replaced.
PREVIOUS_READER_SHA256 = {"8e714cf6daae0758d344fa19ee643b33b464a9415bc7dff8ceb5e2712b8e5918","371f0c75934be0c23757d8a4a76a92778670ca37ad04a4727d6e3d5c6fa31c19"}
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
  foreach(['searchTitle'=>160,'searchExcerpt'=>800] as $field=>$max){if(is_string($r[$field]??null)&&trim($r[$field])!=='')$rows[$m[1]][$field]=mb_substr(trim($r[$field]),0,$max);}
 }
 $payload=['at'=>$v['at'],'state'=>$v['state'],'lastSuccessAt'=>$v['state']==='ok'?$v['at']:($old['lastSuccessAt']??null),'rows'=>array_slice(array_values($rows),0,100)];
 $encoded=json_encode($payload,JSON_THROW_ON_ERROR);
 $q=$db->prepare("INSERT INTO sph_metrics_daily(source,report_day,payload) VALUES('ig_alert_hk',?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)");$q->execute([$day,$encoded]);
 $get->execute([$day]);if($get->fetchColumn()!==$encoded)throw new Exception();
 $db->commit();
 // Verify the actual authenticated GET reader over HTTPS, with the same key used by the app.
 // The sync key and response contents never leave this temporary server-side probe.
 $endpoint='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/sanrio-ig-alert-candidates.php';
 $origin='https://zero830711-svg.github.io';
 function iga_probe($endpoint,$origin,$token,$data=null){
  $c=curl_init($endpoint);$body='';$allowed='';
  $opts=[CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$token,'Origin: '.$origin,'Content-Type: application/json'],CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>$data===null?15:60,CURLOPT_WRITEFUNCTION=>static function($c,$chunk)use(&$body){if(strlen($body)+strlen($chunk)>100000)return 0;$body.=$chunk;return strlen($chunk);},CURLOPT_HEADERFUNCTION=>static function($c,$line)use(&$allowed){if(stripos($line,'Access-Control-Allow-Origin:')===0)$allowed=trim(substr($line,strlen('Access-Control-Allow-Origin:')));return strlen($line);}];
  if($data!==null){$opts[CURLOPT_POST]=true;$opts[CURLOPT_POSTFIELDS]=json_encode($data,JSON_THROW_ON_ERROR);}
  curl_setopt_array($c,$opts);$ok=curl_exec($c);$status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
  return [$ok===false?0:$status,json_decode($body,true),$allowed];
 }
 [$http,$snapshot,$cors]=iga_probe($endpoint,$origin,(string)$c['sync_key']);
 if($http!==200||$cors!==$origin||($snapshot['ok']??false)!==true||($snapshot['account']??'')!=='sanriogiftgatehk'||!is_array($snapshot['rows']??null))throw new Exception();
 foreach($payload['rows'] as $r){if(!in_array($r['url'],array_column($snapshot['rows'],'url'),true))throw new Exception();}
 $ai='not_requested';$aiReason='none';
 if(($v['verifyAI']??false)===true){
  // Smoke test only on one of the public posts Work already checked on the profile.
  $verifiedSources=[
   'https://www.instagram.com/p/DhmNh34BMq0/'=>'香港の福袋型のお年玉袋。',
   'https://www.instagram.com/p/DhnBBv0BFQr/'=>'香港の荃灣千色の新年テーマ売場の案内。',
   'https://www.instagram.com/p/DhmzS0Mxdal/'=>'香港のAPITA太古城店の新年テーマ売場の案内。',
   'https://www.instagram.com/p/Dhk0VDJBlw7/'=>'サンリオの旧正月DIY飾りセットの紹介。'
  ];
  $ai='no_verified_sample';
  foreach($verifiedSources as $url=>$memo){
   if(!in_array($url,array_column($snapshot['rows'],'url'),true))continue;
   $reviewed=false;foreach($snapshot['rows'] as $r){if($r['url']===$url&&($r['ownerVerified']??false)===true)$reviewed=true;}
   [$status,$response,$aiCors]=iga_probe($endpoint,$origin,(string)$c['sync_key'],$reviewed?['url'=>$url,'useReviewed'=>true]:['url'=>$url,'title'=>'','memo'=>$memo,'confirmed'=>true]);
   $ai=$status===200&&$aiCors===$origin&&($response['ok']??false)===true&&($response['configured']??false)===true&&is_array($response['draft']??null)?'verified':($status===200&&($response['configured']??null)===false?'not_configured':'failed_http_'.(int)$status);
   if($ai!=='verified'){
    $reasons=[
     '監視候補と投稿者・原文を確認してください。'=>'candidate',
     '確認した原文・メモを入力してください。'=>'memo',
     'AIが処理中です。少し待ってください。'=>'busy',
     '今日の既存AI利用上限です。ChatGPT用依頼文をご利用ください。'=>'daily_limit',
     'Groqの利用上限です。ChatGPT用依頼文をご利用ください。'=>'provider_limit',
     '文章AIを取得できませんでした。ChatGPT用依頼文をご利用ください。'=>'provider_error',
     'AI生成が完了しませんでした。'=>'incomplete',
     '生成文を確認できませんでした。'=>'json',
     '生成文の形式・文字数を確認できませんでした。'=>'format',
     '海外情報の表示を確認できませんでした。'=>'prefix',
     '紹介リンクのない広告表記を検出しました。'=>'pr',
     '資料にない数値を検出しました。'=>'unsupported_number'
    ];
    $aiReason=$reasons[$response['error']??'']??'other';
   }
   break;
  }
 }
 echo json_encode(['ok'=>true,'count'=>count($payload['rows']),'readerCount'=>count($snapshot['rows']),'ai'=>$ai,'aiReason'=>$aiReason]);
} catch(Throwable $e){http_response_code(500);echo '{"ok":false}';}
'''
def request(url, data=None, headers=None, timeout=25):
    req=urllib.request.Request(url, None if data is None else json.dumps(data).encode(),
        {"Content-Type":"application/json",**(headers or {})})
    with urllib.request.build_opener(pilot.NoRedirect()).open(req, timeout=timeout) as response:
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
        if previous is not None and previous != reader and hashlib.sha256(previous).hexdigest() not in PREVIOUS_READER_SHA256:
            raise RuntimeError("reader differs; no overwrite")
        if previous != reader:
            stage=READER+"."+secrets.token_hex(8)+".tmp"
            try:
                f.storbinary("STOR "+stage,io.BytesIO(reader))
                if read(stage)!=reader:raise RuntimeError("stage mismatch")
                # Compare the previously read bytes immediately before the atomic rename.
                try: current=read(READER)
                except ftplib.error_perm as e:
                    if not str(e).startswith("550"):raise
                    current=None
                if current!=previous:raise RuntimeError("reader changed concurrently")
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
            verify_ai=env.get("IG_ALERT_VERIFY_AI")=="true" and state=="ok"
            result=request(HOST_URL+name,{"day":now.date().isoformat(),"at":now.isoformat(),"state":state,"rows":rows,"verifyAI":verify_ai},{"X-Metrics":key},timeout=100 if verify_ai else 40)
            if result.get("ok") is not True or not isinstance(result.get("count"),int) or not isinstance(result.get("readerCount"),int):raise RuntimeError("snapshot write or authenticated reader")
            print("[instagram-alert-sync] private MySQL readback verified; state="+state+" candidates="+str(result["count"])+" authenticated_reader="+str(result["readerCount"]),flush=True)
            ai=result.get("ai","unknown")
            if ai in {"verified","not_configured","not_requested","no_verified_sample"} or isinstance(ai,str) and ai.startswith("failed_http_") and ai[12:].isdigit():
                reason=result.get("aiReason","other")
                if reason not in {"none","candidate","memo","busy","daily_limit","provider_limit","provider_error","incomplete","json","format","prefix","pr","unsupported_number","other"}:reason="other"
                print("[instagram-alert-sync] AI smoke="+ai+" reason="+reason,flush=True)
        finally:
            f.delete(name)
if __name__=="__main__":
    try: sys.exit(pilot.main(persist))
    except Exception:
        print("[instagram-alert-sync] failed: private snapshot or reader verification",flush=True)
        sys.exit(1)
