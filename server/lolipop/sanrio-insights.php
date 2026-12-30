<?php
declare(strict_types=1);
ini_set('display_errors','0');
$config=require __DIR__.'/config.php';
$origin=$_SERVER['HTTP_ORIGIN']??'';
header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
header('Content-Type: application/json; charset=utf-8');
if(in_array($origin,$config['allowed_origins']??[],true)){
 header('Access-Control-Allow-Origin: '.$origin);header('Vary: Origin');
}
header('Access-Control-Allow-Headers: Authorization, Content-Type');header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
if(($_SERVER['REQUEST_METHOD']??'')==='OPTIONS')exit;
$token=preg_match('/^Bearer (.+)$/D',$_SERVER['HTTP_AUTHORIZATION']??'',$m)?$m[1]:'';
if(empty($config['sync_key'])||!hash_equals((string)$config['sync_key'],$token)){http_response_code(401);echo '{"ok":false}';exit;}
try{
 $db=new PDO($config['db_dsn'],$config['db_user'],$config['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
 $rows=$db->query("SELECT report_day,payload FROM sph_metrics_daily WHERE source='dashboard' ORDER BY report_day DESC LIMIT 29");
 $out=null;$history=[];$scans=[];
 foreach($rows as $r){
  $v=json_decode($r['payload'],true,512,JSON_THROW_ON_ERROR);
  if(!$out)$out=$v;
  $scan=$v['scanDate']??$r['report_day'];
  if(isset($scans[$scan]))continue;
  $scans[$scan]=true;
  foreach($v['audit'] as $a){
   $url=$a[0];
   if(!isset($history[$url]))$history[$url]=array_merge($a,[$v['scanDate']??$r['report_day'],'',$v['features'][$url]??null]);
   elseif(!$history[$url][6])$history[$url][6]=$a[1];
  }
 }
 if(!$out){http_response_code(503);exit;}
 $out['history']=array_values($history);
 echo json_encode($out,JSON_THROW_ON_ERROR);
}catch(Throwable $e){http_response_code(503);echo '{"ok":false}';}
