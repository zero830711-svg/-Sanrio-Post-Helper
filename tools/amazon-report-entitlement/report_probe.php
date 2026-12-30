<?php
ini_set('display_errors','0');
header('Cache-Control: no-store');
header('Content-Type: application/json');
function rp_summary(array $payload):array{
 if(!isset($payload['reports'])||!is_array($payload['reports'])||!array_is_list($payload['reports']))return ['state'=>'invalid_schema','status'=>200];
 $out=['state'=>'listed','status'=>200,'report_count'=>0,'creator_central'=>0,'creator_connections'=>0,'unknown'=>0];
 foreach($payload['reports'] as $row){
  if(!is_array($row)||!is_string($row['filename']??null)||!is_string($row['md5']??null)||!is_string($row['lastModified']??null)||!is_int($row['size']??null)&&!is_float($row['size']??null))return ['state'=>'invalid_schema','status'=>200];
  $out['report_count']++;
  $kind=$row['reportType']??null;
  $out[$kind==='CREATOR_CENTRAL'?'creator_central':($kind==='CREATOR_CONNECTIONS'?'creator_connections':'unknown')]++;
 }
 return $out;
}
if(defined('RP_TEST'))return;
if(($_SERVER['REQUEST_METHOD']??'')!=='POST'||time()>__EXPIRY__||!hash_equals('__DIGEST__',hash('sha256',$_SERVER['HTTP_X_REPORT_PROBE']??''))){http_response_code(403);exit;}
function rp_out(string $state,int $status=0):array{return ['state'=>$state,'status'=>$status];}
function rp_run():array{
 if(!is_file(__DIR__.'/amazon-creators.php'))return rp_out('existing_route_missing');
 define('SPH_AMAZON_TEST',true);
 require __DIR__.'/amazon-creators.php';
 $dir=__DIR__.'/.amazon-creators-private';
 if(!is_file($dir.'/settings.php')||!is_file($dir.'/search.lock.php'))return rp_out('existing_route_missing');
 $lock=fopen($dir.'/search.lock.php','r');
 if(!$lock)return rp_out('busy');
 try{
  if(!flock($lock,LOCK_EX|LOCK_NB))return rp_out('busy');
  if(time()-(int)stream_get_contents($lock)<5)return rp_out('busy');
  foreach(['auto.php','chiikawa-stock.php','sanrio-stock.php'] as $file){
   $backoff=am_read($dir.'/'.$file);
   if(($backoff['nextAt']??0)>time()&&in_array((int)($backoff['upstreamStatus']??0),[401,403,429],true))return rp_out('provider_backoff');
  }
  $s=am_validate(am_read($dir.'/settings.php'));
  $cache=am_read($dir.'/token.php');
  $token='';
  if(($cache['fingerprint']??'')===hash('sha256',json_encode($s))&&($cache['expires']??0)>time()+60)$token=$cache['token']??'';
  if(!is_string($token)||!preg_match('/^[\x21-\x7E]{10,10000}$/D',$token)){
   $r=am_http(am_endpoint($s['version']),['grant_type'=>'client_credentials','client_id'=>$s['credentialId'],'client_secret'=>$s['secret'],'scope'=>'creatorsapi::default'],[]);
   $token=$r['data']['access_token']??'';
   if($r['status']!==200||!is_string($token)||!preg_match('/^[\x21-\x7E]{10,10000}$/D',$token))return rp_out('oauth_unavailable',(int)$r['status']);
  }
  $body='';$c=curl_init('https://creatorsapi.amazon/reports/v1/listReports');
  curl_setopt_array($c,[CURLOPT_POST=>true,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$token,'x-marketplace: www.amazon.co.jp','Accept: application/json','Content-Length: 0'],CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>25,CURLOPT_WRITEFUNCTION=>static function($c,$chunk)use(&$body){if(strlen($body)+strlen($chunk)>2000000)return 0;$body.=$chunk;return strlen($chunk);}]);
  $ok=curl_exec($c);$status=(int)curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
  if($ok===false)return rp_out('transport_or_response_limit',$status);
  if($status!==200)return rp_out(in_array($status,[401,403],true)?'report_access_denied':($status===429?'rate_limited':'upstream_unavailable'),$status);
  $payload=json_decode($body,true);
  return is_array($payload)?rp_summary($payload):rp_out('invalid_schema',200);
 }finally{flock($lock,LOCK_UN);fclose($lock);}
}
try{$result=rp_run();}catch(Throwable $ignored){$result=rp_out('local_or_transport_unavailable');}
echo json_encode($result,JSON_THROW_ON_ERROR);
