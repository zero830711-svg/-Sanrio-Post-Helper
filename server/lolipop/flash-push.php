<?php
declare(strict_types=1);
require_once __DIR__.'/flash-store.php';
function done($data=[], $status=200){
 http_response_code($status);echo json_encode(['ok'=>$status===200]+$data);exit;
}
function enc($s){return rtrim(strtr(base64_encode($s),'+/','-_'),'=');}
function dec($s){return base64_decode(strtr($s,'-_','+/'),true)?:'';}
function pair(){
 $k=openssl_pkey_new(['private_key_type'=>OPENSSL_KEYTYPE_EC,'curve_name'=>'prime256v1']);
 $e=openssl_pkey_get_details($k)['ec'];
 return [$k,"\x04".str_pad($e['x'],32,"\0",STR_PAD_LEFT).str_pad($e['y'],32,"\0",STR_PAD_LEFT)];
}
function validEndpoint($url){
 return preg_match('~^https://(?:web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)/[a-zA-Z0-9_:/%.=-]{10,2000}$~D',$url);
}
function pushMessage($sub,$title,$private,$public,int $ttl=1800){
 $url=$sub['endpoint'];
 if(!validEndpoint($url))return 400;
 $jwt=enc('{"typ":"JWT","alg":"ES256"}').'.'.enc(json_encode(['aud'=>'https://'.parse_url($url,PHP_URL_HOST),'exp'=>time()+3600,'sub'=>'https://zero830711-svg.github.io/-Sanrio-Post-Helper/']));
 if(!openssl_sign($jwt,$sig,$private,OPENSSL_ALGO_SHA256))throw new Exception();
 $len=ord($sig[3]);$raw='';
 foreach([substr($sig,4,$len),substr($sig,6+$len)] as $part)$raw.=str_pad(substr($part,-32),32,"\0",STR_PAD_LEFT);
 [$key,$pub]=pair();$client=dec($sub['keys']['p256dh']);
 $peer="-----BEGIN PUBLIC KEY-----\n".chunk_split(base64_encode(hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200').$client),64,"\n")."-----END PUBLIC KEY-----\n";
 $shared=openssl_pkey_derive($peer,$key,32);
 if(!$shared)throw new Exception();
 $ikm=hash_hkdf('sha256',$shared,32,"WebPush: info\0".$client.$pub,dec($sub['keys']['auth']));
 $salt=random_bytes(16);
 $cek=hash_hkdf('sha256',$ikm,16,"Content-Encoding: aes128gcm\0",$salt);
 $nonce=hash_hkdf('sha256',$ikm,12,"Content-Encoding: nonce\0",$salt);
 $cipher=openssl_encrypt($title."\x02",'aes-128-gcm',$cek,OPENSSL_RAW_DATA,$nonce,$tag);
 if(!$cipher)throw new Exception();
 $body=$salt.pack('N',4096).chr(65).$pub.$cipher.$tag;
 $ch=curl_init($url);
 curl_setopt_array($ch,[CURLOPT_POSTFIELDS=>$body,CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>6,CURLOPT_HTTPHEADER=>[
 'Content-Type: application/octet-stream','Content-Encoding: aes128gcm','TTL: '.$ttl,'Urgency: high','Authorization: vapid t='.$jwt.'.'.enc($raw).', k='.$public]]);
 curl_exec($ch);return curl_getinfo($ch,CURLINFO_HTTP_CODE);
}
function flashPushRows(array $rows,int $stamp,int $now):array{
 // A row without an explicit deadline is a backlog discovery or a legacy snapshot row.
 return array_values(array_filter($rows,static function($row)use($stamp,$now){
  $at=$row['at']??null;$until=$row['pushUntil']??null;
  return is_int($at)&&is_int($until)&&$at>max($stamp,$now-3600000)&&$at<=$now+60000&&$until>$now&&$until>$at&&$until<=$at+3600000;
 }));
}
function flashDeliverySetup(PDO $db):array{
 $db->exec("CREATE TABLE IF NOT EXISTS sph_flash (id VARCHAR(64) PRIMARY KEY, val TEXT NOT NULL, stamp BIGINT NOT NULL)");
 $run=function($sql,...$params)use($db){$q=$db->prepare($sql);$q->execute($params);return $q;};
 $v=$run("SELECT val FROM sph_flash WHERE id='key'")->fetchColumn();
 if(!$v){
  [$k,$pub]=pair();if(!openssl_pkey_export($k,$pem))throw new Exception();
  $run("INSERT IGNORE INTO sph_flash VALUES ('key',?,0)",json_encode([$pem,enc($pub)]));
  $v=$run("SELECT val FROM sph_flash WHERE id='key'")->fetchColumn();
 }
 [$private,$public]=json_decode($v,true);
 return [$run,$private,$public];
}
function flashSendTick(PDO $db,Closure $run,string $private,string $public,?array $snapshot=null):int{
 // Only stored/scanned data can drive delivery. External callers never pass a message.
 $run("INSERT IGNORE INTO sph_flash VALUES ('tick','',0)");
 if(!$run("UPDATE sph_flash SET stamp=? WHERE id='tick' AND stamp<?",time(),time()-45)->rowCount())return 200;
 $devices=$run("SELECT * FROM sph_flash WHERE LENGTH(id)=64")->fetchAll(PDO::FETCH_ASSOC);
 if(!$devices)return 200;
 try{
  // Once the local scanner exists, never reintroduce GitHub-only detections with different timestamps.
  $feed=$snapshot??flashLocalSnapshot($db)??flashGithubSnapshot();
 }catch(Throwable $error){return 502;}
 $failed=false;
 foreach($devices as $device){
  $now=(int)(microtime(true)*1000);
  $rows=flashPushRows($feed['rows'],(int)$device['stamp'],$now);
  if(!$rows)continue;
  $first=$rows[0];
  $msg=$first['source'].'　'.mb_substr($first['title'],0,90,'UTF-8').(count($rows)>1?' ほか'.(count($rows)-1).'件':'');
  $ttl=min(1800,intdiv(min(array_column($rows,'pushUntil'))-$now,1000));
  $status=pushMessage(json_decode($device['val'],true),$msg,$private,$public,$ttl);
  if($status>=200&&$status<300)$run('UPDATE sph_flash SET stamp=? WHERE id=? AND stamp=?',$first['at'],$device['id'],$device['stamp']);
  elseif(in_array($status,[404,410]))$run('DELETE FROM sph_flash WHERE id=?',$device['id']);
  else $failed=true;
 }
 return $failed?502:200;
}

if(defined('FLASH_TEST'))return;
ini_set('display_errors','0');
header('Cache-Control: no-store');
header('Content-Type: application/json');
try{
 $c=require __DIR__.'/config.php';
 $origin=$_SERVER['HTTP_ORIGIN']??'';
 if(in_array($origin,$c['allowed_origins'],true))header('Access-Control-Allow-Origin: '.$origin);
 header('Access-Control-Allow-Headers: Authorization, Content-Type');
 header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
 header('Vary: Origin');
 if($_SERVER['REQUEST_METHOD']==='OPTIONS')done();
 $action=$_GET['action']??'';
 if($_SERVER['REQUEST_METHOD']==='GET'&&$action==='snapshot'){
  $snapshot=flashLocalSnapshot(flashConnect($c));
  if($snapshot===null)done([],404);
  done(flashPublicSnapshot($snapshot));
 }
 if($_SERVER['REQUEST_METHOD']!=='POST')done([],405);
 if($action!=='tick'&&(!$c['sync_key']||!hash_equals('Bearer '.$c['sync_key'],$_SERVER['HTTP_AUTHORIZATION']??'')))done([],401);
 $db=flashConnect($c);
 [$run,$private,$public]=flashDeliverySetup($db);
 if($action==='key')done(['key'=>$public]);
 if($action==='tick'){
  done([],flashSendTick($db,$run,$private,$public));
 }
 $sub=json_decode(file_get_contents('php://input',false,null,0,5000),true);
 if(!validEndpoint($sub['endpoint']??''))done([],400);
 $id=hash('sha256',$sub['endpoint']);
 if($action==='remove'){$run('DELETE FROM sph_flash WHERE id=?',$id);done();}
 if($action==='status')done(['registered'=>(bool)$run('SELECT 1 FROM sph_flash WHERE id=?',$id)->fetchColumn()]);
 if($action==='subscribe'&&strlen(dec($sub['keys']['p256dh']??''))===65&&strlen(dec($sub['keys']['auth']??''))===16){
  $run('INSERT INTO sph_flash VALUES (?,?,?) ON DUPLICATE KEY UPDATE val=VALUES(val)',$id,json_encode($sub),time()*1000);
  done();
 }
 if($action==='test'){
  $saved=$run('SELECT val FROM sph_flash WHERE id=?',$id)->fetchColumn();
  if(!$saved)done([],404);
  $code=pushMessage(json_decode($saved,true),'テスト通知です。速報を受け取れます。',$private,$public);
  done([],$code>=200&&$code<300?200:502);
 }
 done([],400);
}catch(Throwable $e){done([],500);}
