<?php
declare(strict_types=1);
// Explicit, authenticated pre-share check. No cached discovery results or link redirect requests.
if(!defined('SPH_FLOW_TEST'))define('SPH_FLOW_TEST',true);
require_once __DIR__.'/product-flow.php';
function ds_target(array $input):?array{
 $url=$input['url']??null;$code=$input['code']??'';
 if(!is_string($url)||!is_string($code)||!preg_match('~\Ahttps://item\.rakuten\.co\.jp/([a-zA-Z0-9_-]{1,80})/([a-zA-Z0-9_-]{2,80})/\z~D',$url,$m))return null;
 // Sanrio daily editorial feed is confined to direct manufacturer-store product pages.
 if(!in_array($m[1],['sanrio','thank-you-mart','gourmandise','casmin','cocobeaumo','sun-star','marushin-onlineshop'],true))return null;
 if($code!==''&&!preg_match('/^'.preg_quote($m[1],'/').':[a-zA-Z0-9_-]{1,100}$/D',$code))return null;
 return ['url'=>$url,'shop'=>$m[1],'slug'=>$m[2],'code'=>$code];
}
function ds_result(array $target,array $data,int $at):array{
 $result=['url'=>$target['url'],'status'=>'unknown','price'=>null,'checkedAt'=>$at];
 if(isset($data['error'])||isset($data['errors']))return $result;
 $rows=lw_rakuten_search_data($data)['items']??[];
 $matches=[];
 foreach($rows as $row){
  if(!is_array($row)||pf_blocked_shop($row))continue;
  $p=lw_product((string)($row['itemUrl']??''));
  $c=$row['itemCode']??null;
  if(!$p||$p['url']!==$target['url']||!is_string($c)||!preg_match('/^'.preg_quote($target['shop'],'/').':[a-zA-Z0-9_-]+$/D',$c)||($target['code']!==''&&$c!==$target['code']))continue;
  if(($row['shopCode']??$target['shop'])!==$target['shop'])continue;
  $matches[]=$row;
 }
 if(count($matches)!==1)return $result;
 $row=$matches[0];$available=(string)($row['availability']??'');
 // Marketplace reservations and back-orders do not establish immediate availability.
 $name=(string)($row['itemName']??'');
 if(preg_match('/予約|取り?寄せ|入荷待ち/u',$name))return $result;
 if($available==='0')return array_replace($result,['status'=>'out_of_stock']);
 $price=filter_var($row['itemPrice']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>100000000]]);
 if($available==='1'&&$price!==false)return array_replace($result,['status'=>'in_stock','price'=>$price]);
 return $result;
}
function ds_lookup(array $target,array $settings):array{
 $settings=lw_validate_settings($settings);
 $lock=fopen(pf_dir().'/rakuten-api.lock','c+');
 if(!$lock||!flock($lock,LOCK_EX|LOCK_NB))throw new RuntimeException('API busy');
 try{
  chmod(pf_dir().'/rakuten-api.lock',0600);rewind($lock);$last=(float)stream_get_contents($lock);$wait=1.1-(microtime(true)-$last);if($wait>0)usleep((int)($wait*1000000));
  rewind($lock);ftruncate($lock,0);fwrite($lock,(string)microtime(true));fflush($lock);
  $params=['applicationId'=>$settings['applicationId'],'formatVersion'=>2,'availability'=>0,'hits'=>30,'elements'=>'count,itemCode,itemName,itemUrl,itemPrice,availability,shopCode'];
  if($target['code']!=='')$params['itemCode']=$target['code'];
  else{$params['shopCode']=$target['shop'];$params['keyword']=$target['slug'];}
  $ch=curl_init('https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701?'.http_build_query($params,'','&',PHP_QUERY_RFC3986));$body='';
  curl_setopt_array($ch,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>9,CURLOPT_HTTPHEADER=>['accessKey: '.$settings['accessKey'],'Origin: https://fan-info.zombie.jp'],CURLOPT_REFERER=>'https://fan-info.zombie.jp/',CURLOPT_WRITEFUNCTION=>static function($ch,$bytes)use(&$body){if(strlen($body)+strlen($bytes)>500000)return 0;$body.=$bytes;return strlen($bytes);}]);
  $ok=curl_exec($ch);$status=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);curl_close($ch);
  $data=json_decode($body,true);
  if($ok===false||$status!==200||!is_array($data))throw new RuntimeException('API error');
  return ds_result($target,$data,time());
 }finally{flock($lock,LOCK_UN);fclose($lock);}
}
function ds_check(array $items,array $settings,?callable $lookup=null):array{
 if(count($items)<1||count($items)>4||!array_is_list($items))throw new InvalidArgumentException();
 $targets=[];$seen=[];
 foreach($items as $input){
  $target=is_array($input)?ds_target($input):null;
  if(!$target||isset($seen[$target['url']]))throw new InvalidArgumentException();
  $seen[$target['url']]=true;$targets[]=$target;
 }
 $rows=[];$lookup=$lookup??'ds_lookup';
 foreach($targets as $target){
  try{$rows[]=$lookup($target,$settings);}
  catch(Throwable){$rows[]=['url'=>$target['url'],'status'=>'unknown','price'=>null,'checkedAt'=>time()];}
 }
 return $rows;
}
if(defined('SPH_DAILY_STOCK_TEST'))return;
$config=require __DIR__.'/config.php';$origin=$_SERVER['HTTP_ORIGIN']??'';
header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
if(in_array($origin,$config['allowed_origins']??[],true)){header('Access-Control-Allow-Origin: '.$origin);header('Vary: Origin');}
header('Access-Control-Allow-Headers: Authorization, Content-Type');header('Access-Control-Allow-Methods: POST, OPTIONS');
if(($_SERVER['REQUEST_METHOD']??'')==='OPTIONS')exit;
$token=preg_match('/^Bearer (.+)$/D',$_SERVER['HTTP_AUTHORIZATION']??'',$m)?$m[1]:'';
if(empty($config['sync_key'])||!hash_equals((string)$config['sync_key'],$token))pf_out(['ok'=>false],401);
if(($_SERVER['REQUEST_METHOD']??'')!=='POST'||!in_array($origin,$config['allowed_origins']??[],true))pf_out(['ok'=>false],403);
try {
 $raw=(string)file_get_contents('php://input',false,null,0,8193);$input=json_decode($raw,true);
 if(strlen($raw)>8192||!is_array($input)||!is_array($input['items']??null))throw new InvalidArgumentException();
 @set_time_limit(55);
 pf_out(['ok'=>true,'items'=>ds_check($input['items'],lw_settings())]);
}catch(InvalidArgumentException){pf_out(['ok'=>false],400);}catch(Throwable){pf_out(['ok'=>false],503);}
