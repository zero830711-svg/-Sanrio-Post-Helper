<?php
declare(strict_types=1);
function watchTargets(array $v):array{
 [$ids,$urls]=array_pad((array)json_decode($v['identity']??'[]',true),2,[]);
 if(!is_array($ids)||!is_array($urls))return [];
 $out=[];
 foreach(['asin'=>'~^(?:amzn\.(?:to|asia)|a\.co|link\.amazon|(?:[\w-]+\.)*amazon\.co\.jp)$~i','rakuten'=>'~^(?:(?:a\.)?r10\.to|(?:[\w-]+\.)*rakuten\.co\.jp)$~i'] as $type=>$host){
  $keys=array_unique(array_filter($ids,fn($id)=>is_string($id)&&strpos($id,$type.':')===0));
  if(count($keys)!==1||!preg_match('/^(?:asin:[A-Z0-9]{10}|rakuten:[\w-]+:[\w.-]{2,80})$/D',reset($keys)))continue;
  foreach($urls as $url)if(is_string($url)&&preg_match($host,parse_url($url,PHP_URL_HOST)?:'')){$out[]=reset($keys);break;}
 }
 return $out;
}
function watchAmazonHit($items,$asin):bool{
 foreach($items as $item){
  if(($item['asin']??'')!==$asin)continue;
  foreach($item['offersV2']['listings']??[] as $o)
   if(($o['isBuyBoxWinner']??false)===true&&strtoupper($o['condition']['value']??'')==='NEW'&&in_array($o['availability']['type']??'',['IN_STOCK','INSTOCKSCARCE'],true))return true;
 }
 return false;
}
function watchAmazon(string $asin):?bool{
 if(!defined('SPH_AMAZON_TEST'))define('SPH_AMAZON_TEST',true);
 require_once __DIR__.'/amazon-creators.php';
 $s=am_validate(am_read(am_dir().'/settings.php'));
 $transport=null;
 $call=$transport??'am_http';$tokenPath=am_dir().'/token.php';$fingerprint=hash('sha256',json_encode($s));$cache=$transport?[]:am_read($tokenPath);
 if(($cache['fingerprint']??'')===$fingerprint&&($cache['expires']??0)>time()+60)$token=$cache['token'];
 else{
  $r=$call(am_endpoint($s['version']),['grant_type'=>'client_credentials','client_id'=>$s['credentialId'],'client_secret'=>$s['secret'],'scope'=>'creatorsapi::default'],[]);
  $token=$r['data']['access_token']??'';if($r['status']!==200||!is_string($token)||!preg_match('/^[\x21-\x7E]{10,10000}$/D',$token))throw new AmConnectionException($r['status'],true);
  if(!$transport)am_write($tokenPath,['fingerprint'=>$fingerprint,'token'=>$token,'expires'=>time()+min(3600,max(0,(int)($r['data']['expires_in']??0)))]);
 }

 $payload=['keywords'=>$asin,'searchIndex'=>'All','itemCount'=>10,'itemPage'=>1,'marketplace'=>'www.amazon.co.jp','partnerTag'=>$s['partnerTag'],'resources'=>['offersV2.listings.availability','offersV2.listings.condition','offersV2.listings.isBuyBoxWinner']];
 $r=am_http('https://creatorsapi.amazon/catalog/v1/searchItems',$payload,['Authorization: Bearer '.$token,'x-marketplace: www.amazon.co.jp']);
 if($r['status']!==200){
  if($r['status']===401&&is_file($tokenPath))unlink($tokenPath);
  throw new RuntimeException('Amazon status',(int)$r['status']);
 }
 $items=$r['data']['searchResult']['items']??[];
 if(watchAmazonHit($items,$asin))return true;
 foreach($items as $item)if(($item['asin']??'')===$asin)
  foreach($item['offersV2']['listings']??[] as $o)
   if(($o['isBuyBoxWinner']??false)===true&&strtoupper($o['condition']['value']??'')==='NEW'&&($o['availability']['type']??'')==='OUT_OF_STOCK')return false;
 return null;
}
function watchRakutenHit($items,$shop,$slug,$expected=1):bool{
 foreach($items as $i){
  if((string)($i['availability']??'')!==(string)$expected||explode(':',$i['itemCode']??'')[0]!==$shop||preg_match('/予約|取り?寄せ|入荷待ち/u',$i['itemName']??''))continue;
  $url=html_entity_decode($i['itemUrl']??'',ENT_QUOTES|ENT_HTML5,'UTF-8');
  if(parse_url($url,PHP_URL_HOST)==='hb.afl.rakuten.co.jp'){parse_str(parse_url($url,PHP_URL_QUERY)?:'',$q);$url=$q['pc']??'';}
  if(parse_url($url,PHP_URL_HOST)==='item.rakuten.co.jp'&&trim(parse_url($url,PHP_URL_PATH)?:'','/')===$shop.'/'.$slug)return true;
 }
 return false;
}
function stockRows($data){
 if(!is_array($data)||isset($data['error'])||isset($data['errors']))return null;
 $rows=$data['items']??$data['Items']??null;
 if(!is_array($rows))return in_array($data['count']??null,[0,'0'],true)?[]:null;
 return array_map(static fn($row)=>$row['Item']??$row['item']??$row,$rows);
}
function watchRakuten($shop,$slug):?bool{
 $s=require __DIR__.'/.rakuten-settings.php';
 $params=['applicationId'=>$s['applicationId'],'affiliateId'=>$s['affiliateId'],'shopCode'=>$shop,'keyword'=>$slug,'availability'=>0,'hits'=>30,'formatVersion'=>2,'elements'=>'count,itemCode,itemName,itemUrl,availability'];
 $ch=curl_init('https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701?'.http_build_query($params,'','&',PHP_QUERY_RFC3986));
 curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>15,CURLOPT_HTTPHEADER=>['accessKey: '.$s['accessKey'],'Origin: https://fan-info.zombie.jp'],CURLOPT_REFERER=>'https://fan-info.zombie.jp/']);
 $r=json_decode((string)curl_exec($ch),true);
 $code=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);
 $items=stockRows($r);
 if($code!==200||$items===null)throw new RuntimeException('Rakuten status',$code);
 if(watchRakutenHit($items,$shop,$slug))return true;
 return watchRakutenHit($items,$shop,$slug,0)?false:null;
}
if(defined('RESTOCK_TEST'))return;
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

define('FLASH_TEST',true);
require_once __DIR__.'/flash-push.php';
try{
 $db=flashConnect($config);
 $db->exec('CREATE TABLE IF NOT EXISTS sph_restock_v1 (id INT PRIMARY KEY, body MEDIUMTEXT NOT NULL)');
 if(($_GET['action']??'')==='seed'&&$_SERVER['REQUEST_METHOD']==='POST'){
  $input=json_decode(file_get_contents('php://input',false,null,0,100000),true);
  if(!is_array($input)||count($input)>12)done([],400);
  $seed=[];
  foreach($input as $v){
   if(!is_array($v)||!is_string($v['identity']??null)||strlen($v['identity'])>5000||!is_string($v['id']??null)||strlen($v['id'])>180||(int)($v['clicks']??0)<50)continue;
   $ids=watchTargets($v);
   if(!$ids||!in_array($v['key']??null,$ids,true))continue;
   $seed[$v['key']]=['id'=>$v['id'],'title'=>mb_substr((string)($v['title']??''),0,48),'identity'=>$v['identity'],'clicks'=>(int)$v['clicks']];
  }
  $db->prepare('REPLACE INTO sph_restock_v1 VALUES(2,?)')->execute([json_encode(['at'=>time(),'list'=>$seed])]);
  done(['count'=>count($seed)]);
 }
 $tick=$_SERVER['REQUEST_METHOD']==='POST';
 if($tick&&!$db->query("SELECT GET_LOCK(CONCAT('restock:',MD5(DATABASE())),0)")->fetchColumn())done([],409);
 $state=json_decode($db->query('SELECT body FROM sph_restock_v1 WHERE id=1')->fetchColumn()?:'{}',true);
 $now=time();
 if(!$tick||(!in_array('APIエラー',array_column($state['status']['checks']??[],'result'),true)&&$now-($state['checked']??0)<240)||$now-($state['checked']??0)<60)done($state['status']??[]);
 $groups=$priority=$history=[];$waiting=$manual=$errors=$found=$sent=0;
 foreach($db->query("SELECT * FROM sph_work_state_v1 WHERE body LIKE '%\"s\":\"stock\"%'") as $row){
  $r=json_decode($row['body'],true);$v=$r['v']??[];
  if(($r['s']??'')!=='stock'||(($v['state']??'')!=='waiting'&&empty($v['pending'])))continue;
  ++$waiting;$keys=watchTargets($v);if(isset($v['pending'])||isset($v['waitKey']))$keys=array_intersect($keys,$v['pending']??[$v['waitKey']]);if(!$keys)++$manual;
  foreach($keys as $k){
   $groups[$k][]=[$row,$r];
   $history[$k]=$state['history'][$k]??0;
   $priority[$k]=max($priority[$k]??0,(int)($v['clicks']??0));
  }
 }
 $seed=json_decode($db->query('SELECT body FROM sph_restock_v1 WHERE id=2')->fetchColumn()?:'{}',true);
 $auto=[];$checks=[];
 $lookup=$db->prepare('SELECT body FROM sph_work_state_v1 WHERE uid=?');
 foreach(($seed['list']??[]) as $k=>$v){
  if(isset($groups[$k]))continue;
  $lookup->execute([hash('sha256','stock|'.$v['id'])]);
  $existing=json_decode($lookup->fetchColumn()?:'{}',true);
  if($existing&&(!($existing['v']['auto']??false)||!in_array($existing['v']['state']??'',['waiting','available'],true)||$existing['v']['identity']!==$v['identity']))continue;
  $auto[$k]=[$v,$existing];$groups[$k]=[];
  $priority[$k]=$v['clicks'];$history[$k]=$state['history'][$k]??0;
 }
 $keys=array_keys($groups);
 foreach($keys as $k)$checks[$k]=$state['status']['checks'][$k]??['at'=>0,'result'=>'未確認'];
 $weight=fn($k)=>($now-$history[$k])*(isset($auto[$k])?1:2)*(1+min(2,log10(1+$priority[$k])/2));
 usort($keys,fn($a,$b)=>($weight($b)<=>$weight($a))?:($priority[$b]<=>$priority[$a]));
 $devices=$db->query('SELECT val FROM sph_flash WHERE LENGTH(id)=64')->fetchAll(PDO::FETCH_COLUMN);
 $update=$db->prepare('UPDATE sph_work_state_v1 SET stamp=?,body=? WHERE uid=? AND stamp=?');
 foreach(array_slice($keys,0,3) as $n=>$k){
  if($n)usleep(1200000);
  $history[$k]=$now;$parts=explode(':',$k);$am=$parts[0]==='asin';
  $title=$auto[$k][0]['title']??$groups[$k][0][1]['v']['title']??$k;
  $checks[$k]=['at'=>$now,'title'=>$title,'result'=>'APIエラー'];
  try{$hit=$am?watchAmazon($parts[1]):watchRakuten($parts[1],$parts[2]);}catch(Throwable $e){++$errors;$checks[$k]['http']=(int)$e->getCode();continue;}
  $checks[$k]['result']=$hit===null?'判定保留':($hit?'在庫あり':'在庫なし');
  if(isset($auto[$k])){
   if($hit!==false)continue;
   [$v,$old]=$auto[$k];
   $lookup->execute([hash('sha256','stock|'.$v['id'])]);
   $current=json_decode($lookup->fetchColumn()?:'{}',true);
   if($current!==$old&&(!($current['v']['auto']??false)||$current['v']['identity']!==$v['identity']))continue;
   $old=$current;
   $pending=$old['v']['pending']??[];
   $pending[]=$k;
   $stamp=max((int)(microtime(true)*1000),($old['t']??0)+1);
   $uid=hash('sha256','stock|'.$v['id']);
   $body=json_encode(['s'=>'stock','k'=>$v['id'],'t'=>$stamp,'v'=>$v+['auto'=>true,'pending'=>array_values(array_unique($pending)),'waitKey'=>$k,'at'=>$stamp,'state'=>'waiting','source'=>'自動監視']],JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
   if($old){$q=$db->prepare('UPDATE sph_work_state_v1 SET stamp=?,body=? WHERE uid=? AND stamp=?');$q->execute([$stamp,$body,$uid,$old['t']]);}
   else{$q=$db->prepare('INSERT IGNORE INTO sph_work_state_v1(uid,stamp,body) VALUES(?,?,?)');$q->execute([$uid,$stamp,$body]);}
   if($q->rowCount()&&($old['v']['state']??'')!=='waiting')++$waiting;
   continue;
  }
  if(!$hit)continue;
  $changed=false;$shop=$am?'Amazon':'楽天';
  foreach($groups[$k] as [$row,$r]){
   if(!isset($r['v']['pending'])&&!isset($r['v']['waitKey'])){
    $lookup->execute([$row['uid']]);$previous=json_decode($lookup->fetchColumn()?:'{}',true);
    if(($previous['v']['identity']??'')!==$r['v']['identity'])continue;
    if(isset($previous['v']['pending']))$r=$previous;
    elseif($previous['t']==$row['stamp'])$r['v']['pending']=watchTargets($r['v']);
   }
   if(isset($r['v']['pending'])){
    $lookup->execute([$row['uid']]);$latest=json_decode($lookup->fetchColumn()?:'{}',true);
    if(!isset($latest['v']['pending'])&&$latest['t']==$row['stamp'])$latest['v']['pending']=$r['v']['pending'];
    if(!in_array($k,$latest['v']['pending']??[],true)||$latest['v']['identity']!==$r['v']['identity'])continue;
    $r=$latest;$row['stamp']=$r['t'];
    $r['v']['pending']=array_values(array_diff($r['v']['pending'],[$k]));
   }
   $r['t']=max((int)$row['stamp']+1,(int)(microtime(true)*1000));
   $r['v']=array_merge($r['v'],['at'=>$r['t'],'state'=>'available','restocked'=>true,'source'=>$shop.' API','confirmedId'=>$k]);
   $update->execute([$r['t'],json_encode($r,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR),$row['uid'],$row['stamp']]);
   if($update->rowCount()){$changed=true;if(empty($r['v']['pending']))--$waiting;}
  }
  if(!$changed)continue;
  ++$found;
  if($devices)try{
   [$run,$private,$public]=flashDeliverySetup($db);
   foreach($devices as $sub){
    $code=pushMessage(json_decode($sub,true),'再入荷確認｜'.$shop.' '.mb_substr($title?:end($parts),0,40).' 「今日」で投稿準備',$private,$public);
    if($code>=200&&$code<300)++$sent;else ++$errors;
   }
  }catch(Throwable $e){++$errors;}
 }
 $status=['batchAt'=>$now,'checks'=>$checks,'auto'=>count($auto),'checked'=>time(),'waiting'=>$waiting,'manual'=>$manual,'products'=>count($keys),'attempted'=>min(3,count($keys)),'errors'=>$errors,'found'=>$found,'sent'=>$sent,'devices'=>count($devices)];
 $db->prepare('REPLACE INTO sph_restock_v1 VALUES(1,?)')->execute([json_encode(['checked'=>$now,'history'=>$history,'status'=>$status])]);
 done($status);
}catch(Throwable $e){done([],500);}
