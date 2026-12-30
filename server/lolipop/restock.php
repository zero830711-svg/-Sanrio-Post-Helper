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
function watchAmazonObservation(array $items,string $asin):array{
 $result=['stock'=>null,'price'=>null,'offer'=>''];
 $matches=[];
 foreach($items as $item){
  if(!is_array($item)||($item['asin']??'')!==$asin)continue;
  foreach($item['offersV2']['listings']??[] as $offer){
   if(($offer['isBuyBoxWinner']??false)!==true||strtoupper((string)($offer['condition']['value']??''))!=='NEW')continue;
   $matches[]=$offer;
  }
 }
 if(count($matches)!==1)return $result;
 $o=$matches[0];$status=str_replace('_','',strtoupper((string)($o['availability']['type']??'')));
 if($status==='OUTOFSTOCK')return array_replace($result,['stock'=>false]);
 if(!in_array($status,['INSTOCK','INSTOCKSCARCE'],true))return $result;
 $money=$o['price']['money']??[];$seller=$o['merchantInfo']['id']??'';
 $price=watchYen($money['amount']??null);
 // Compare the same new buy-box seller, not different third-party offers.
 if(($money['currency']??'')!=='JPY'||!is_string($seller)||!preg_match('/^[A-Z0-9_-]{5,64}$/Di',$seller))$price=null;
 return ['stock'=>true,'price'=>$price,'offer'=>$price===null?'':'amazon:'.$seller];
}
function watchAmazonHit($items,$asin):bool{return watchAmazonObservation($items,$asin)['stock']===true;}
function watchYen($value):?int{
 if(!is_int($value)&&!is_float($value)&&!(is_string($value)&&preg_match('/^\d{1,9}(?:\.0+)?$/D',$value)))return null;
 $n=(float)$value;return is_finite($n)&&$n>=1&&$n<=100000000&&floor($n)===$n?(int)$n:null;
}
function watchAmazon(string $asin):array{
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

 $payload=['keywords'=>$asin,'searchIndex'=>'All','itemCount'=>10,'itemPage'=>1,'marketplace'=>'www.amazon.co.jp','partnerTag'=>$s['partnerTag'],'resources'=>['offersV2.listings.availability','offersV2.listings.condition','offersV2.listings.isBuyBoxWinner','offersV2.listings.price','offersV2.listings.merchantInfo']];
 $r=am_http('https://creatorsapi.amazon/catalog/v1/searchItems',$payload,['Authorization: Bearer '.$token,'x-marketplace: www.amazon.co.jp']);
 if($r['status']!==200){
  if($r['status']===401&&is_file($tokenPath))unlink($tokenPath);
  throw new RuntimeException('Amazon status',(int)$r['status']);
 }
 $items=$r['data']['searchResult']['items']??[];
 return watchAmazonObservation(is_array($items)?$items:[],$asin);
}
function watchRakutenObservation(array $items,string $shop,string $slug):array{
 $result=['stock'=>null,'price'=>null,'offer'=>''];$matches=[];
 foreach($items as $i){
  if(!is_array($i)||!is_string($i['itemCode']??null)||!preg_match('/^'.preg_quote($shop,'/').':[a-zA-Z0-9_-]+$/D',$i['itemCode'])||preg_match('/予約|取り?寄せ|入荷待ち/u',$i['itemName']??''))continue;
  $url=html_entity_decode((string)($i['itemUrl']??''),ENT_QUOTES|ENT_HTML5,'UTF-8');
  $p=parse_url($url);
  if(($p['scheme']??'')==='https'&&($p['host']??'')==='hb.afl.rakuten.co.jp'&&!isset($p['user'])&&!isset($p['pass'])&&!isset($p['port'])){
   parse_str($p['query']??'',$q);$url=is_string($q['pc']??null)?$q['pc']:'';$p=parse_url($url);
  }
  if(($p['scheme']??'')!=='https'||($p['host']??'')!=='item.rakuten.co.jp'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||trim($p['path']??'','/')!==$shop.'/'.$slug)continue;
  // Product variants with separate selection are not comparable observations.
  if(isset($p['query'])){parse_str($p['query'],$params);if(isset($params['variantId'])||isset($params['sku']))continue;}
  $matches[]=$i;
 }
 if(count($matches)!==1)return $result;
 $i=$matches[0];$stock=(string)($i['availability']??'');
 if($stock==='0')return array_replace($result,['stock'=>false]);
 if($stock!=='1'||preg_match('/在庫切れ|売り?切れ|完売/u',$i['itemName']??''))return $result;
 $price=watchYen($i['itemPrice']??null);
 return ['stock'=>true,'price'=>$price,'offer'=>$price===null?'':'rakuten:'.$i['itemCode']];
}
function watchRakutenHit($items,$shop,$slug,$expected=1):bool{return watchRakutenObservation($items,$shop,$slug)['stock']===((string)$expected==='1');}
function stockRows($data){
 if(!is_array($data)||isset($data['error'])||isset($data['errors']))return null;
 $rows=$data['items']??$data['Items']??null;
 if(!is_array($rows))return in_array($data['count']??null,[0,'0'],true)?[]:null;
 return array_map(static fn($row)=>$row['Item']??$row['item']??$row,$rows);
}
function watchRakuten($shop,$slug):array{
 $s=require __DIR__.'/.rakuten-settings.php';
 $params=['applicationId'=>$s['applicationId'],'affiliateId'=>$s['affiliateId'],'shopCode'=>$shop,'keyword'=>$slug,'availability'=>0,'hits'=>30,'formatVersion'=>2,'elements'=>'count,itemCode,itemName,itemUrl,availability,itemPrice'];
 $ch=curl_init('https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701?'.http_build_query($params,'','&',PHP_QUERY_RFC3986));
 curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>15,CURLOPT_HTTPHEADER=>['accessKey: '.$s['accessKey'],'Origin: https://fan-info.zombie.jp'],CURLOPT_REFERER=>'https://fan-info.zombie.jp/']);
 $r=json_decode((string)curl_exec($ch),true);
 $code=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);
 $items=stockRows($r);
 if($code!==200||$items===null)throw new RuntimeException('Rakuten status',$code);
 return watchRakutenObservation($items,$shop,$slug);
}
// Only current, exact linked products participate in price comparison. A first
// observation is a baseline, not a drop. Unknown / expired observations do not
// support candidates, and comparison is never between different offers.
function watchPriceLink(array $seed,string $key):bool{
 $url=$seed['priceLink']??'';
 if(!is_string($url)||strlen($url)>2048||!preg_match('/^https:\/\//D',$url)||!in_array($url,(array)(json_decode((string)($seed['identity']??'[]'),true)[1]??[]),true))return false;
 $p=parse_url($url);if(isset($p['user'])||isset($p['pass'])||isset($p['port']))return false;
 $host=strtolower((string)($p['host']??''));$path=$p['path']??'';
 if(!in_array($key,watchTargets($seed),true))return false;
 $amazon=str_starts_with($key,'asin:');
 // Confirmed short-link mapping is authenticated and established on the client.
 // Direct search URLs and mismatched item URLs cannot enroll in price tracking.
 if(in_array($host,$amazon?['amzn.to','amzn.asia','a.co','link.amazon']:['a.r10.to','r10.to'],true))
  return preg_match('~^/(?:d/)?[A-Za-z0-9_-]{3,80}/?$~D',$path)===1;
 if(!$amazon&&in_array($host,['hb.afl.rakuten.co.jp','hbb.afl.rakuten.co.jp'],true)){
  if(!preg_match('~^/hgc/[A-Za-z0-9._-]{8,128}/?$~D',$path))return false;
  parse_str($p['query']??'',$q);if(!is_string($q['pc']??null))return false;
  $p=parse_url($q['pc']);$host=strtolower((string)($p['host']??''));$path=$p['path']??'';
 }
 if(($p['scheme']??'')!=='https'||isset($p['user'])||isset($p['pass'])||isset($p['port']))return false;
 if($amazon)return in_array($host,['amazon.co.jp','www.amazon.co.jp','m.amazon.co.jp'],true)&&preg_match('~/(?:dp|gp/product|gp/aw/d)/([A-Z0-9]{10})(?:/|$)~i',$path,$m)&&$key==='asin:'.strtoupper($m[1]);
 parse_str($p['query']??'',$params);
 return $host==='item.rakuten.co.jp'&&!isset($params['variantId'])&&!isset($params['sku'])&&preg_match('~^/([a-z0-9_-]+)/([a-z0-9_-]+)/?$~iD',$path,$m)&&$key==='rakuten:'.$m[1].':'.$m[2];
}
function watchFreshPrice(?array $event,int $now):bool{
 return is_array($event)&&is_int($event['at']??null)&&is_int($event['checkedAt']??null)&&is_int($event['oldCheckedAt']??null)&&$event['oldCheckedAt']<=$event['at']&&$event['oldCheckedAt']>$now-86400&&$event['at']<=$event['checkedAt']&&$event['checkedAt']<=$now
  &&$event['at']>$now-86400&&$event['checkedAt']>$now-21600&&watchYen($event['oldPrice']??null)!==null&&watchYen($event['price']??null)!==null&&$event['price']<$event['oldPrice'];
}
function watchPriceUpdate(?array $previous,?array $event,array $current,array $seed,string $key,int $now):array{
 $price=watchYen($current['price']??null);$offer=$current['offer']??'';
 $baseline=null;$drop=null;
 $oldValid=is_array($previous)&&($previous['at']??0)>$now-86400&&($previous['at']??0)<=$now&&watchYen($previous['price']??null)!==null;
 // API errors / no product / reservations / no price do not imply OOS or a drop.
 if(($current['stock']??null)!==true||$price===null||!is_string($offer)||$offer===''){
  if(($current['stock']??null)===null&&$oldValid)$baseline=$previous;
  return [$baseline,null];
 }
 $baseline=['price'=>$price,'offer'=>$offer,'at'=>$now];
 if(!watchPriceLink($seed,$key))return [null,null];
 if(watchFreshPrice($event,$now)&&($event['offer']??'')===$offer&&$price<=($event['price']??0)){
  $drop=array_replace($event,['price'=>$price,'checkedAt'=>$now,'id'=>$seed['id'],'title'=>$seed['title']]);
  return [$baseline,$drop];
 }
 if(!$oldValid||($previous['offer']??'')!==$offer)return [$baseline,null];
 $old=(int)$previous['price'];$diff=$old-$price;
 // Filter trivial fluctuations: at least 50 yen and 5%, or 200 yen absolute.
 if($diff>=200||($diff>=50&&$diff*100>=5*$old)){
  $drop=['key'=>$key,'id'=>$seed['id'],'title'=>$seed['title'],'oldPrice'=>$old,'price'=>$price,'at'=>$now,'checkedAt'=>$now,'oldCheckedAt'=>$previous['at'],'offer'=>$offer];
 }
 return [$baseline,$drop];
}
function watchPublicPriceDrops(array $events,int $now,array $seed):array{
 $out=[];
 foreach($events as $key=>$event){
  if(!isset($seed[$key])||!watchPriceLink($seed[$key],$key)||!watchFreshPrice($event,$now)||($event['id']??'')!==($seed[$key]['id']??null))continue;
  $out[]=array_intersect_key($event,array_flip(['key','id','title','oldPrice','price','at','checkedAt','oldCheckedAt']));
 }
 usort($out,fn($a,$b)=>$b['at']<=>$a['at']?:($b['oldPrice']-$b['price'])<=>($a['oldPrice']-$a['price']));
 return array_slice($out,0,12);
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
   if(!is_array($v)||!is_string($v['identity']??null)||strlen($v['identity'])>5000||!is_string($v['id']??null)||strlen($v['id'])>180||((int)($v['clicks']??0)<50&&(int)($v['reward']??0)<=0))continue;
   $ids=watchTargets($v);
   if(!$ids||!in_array($v['key']??null,$ids,true))continue;
   $seed[$v['key']]=['id'=>$v['id'],'title'=>mb_substr((string)($v['title']??''),0,48),'identity'=>$v['identity'],'clicks'=>max(0,min(10000000,(int)($v['clicks']??0))),'reward'=>max(0,min(10000000,(int)($v['reward']??0)))];
   if(watchPriceLink($v,(string)$v['key']))$seed[$v['key']]['priceLink']=$v['priceLink'];
  }
  $db->prepare('REPLACE INTO sph_restock_v1 VALUES(2,?)')->execute([json_encode(['at'=>time(),'list'=>$seed])]);
  done(['count'=>count($seed)]);
 }
 $tick=$_SERVER['REQUEST_METHOD']==='POST';
 if($tick&&!$db->query("SELECT GET_LOCK(CONCAT('restock:',MD5(DATABASE())),0)")->fetchColumn())done([],409);
 $state=json_decode($db->query('SELECT body FROM sph_restock_v1 WHERE id=1')->fetchColumn()?:'{}',true);
 $now=time();
 $seed=json_decode($db->query('SELECT body FROM sph_restock_v1 WHERE id=2')->fetchColumn()?:'{}',true);
 $seedRows=is_array($seed['list']??null)?$seed['list']:[];
 $priceBases=array_intersect_key(is_array($state['priceBases']??null)?$state['priceBases']:[],$seedRows);$priceEvents=array_intersect_key(is_array($state['priceEvents']??null)?$state['priceEvents']:[],$seedRows);
 if(!$tick||(!in_array('APIエラー',array_column($state['status']['checks']??[],'result'),true)&&$now-($state['checked']??0)<240)||$now-($state['checked']??0)<60)done(array_replace($state['status']??[],['priceWatch'=>count(array_filter($seedRows,fn($v,$k)=>watchPriceLink($v,$k),ARRAY_FILTER_USE_BOTH)),'priceDrops'=>watchPublicPriceDrops($priceEvents,$now,$seedRows)]));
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
 $auto=[];$checks=[];
 $lookup=$db->prepare('SELECT body FROM sph_work_state_v1 WHERE uid=?');
 foreach($seedRows as $k=>$v){
  if(isset($groups[$k]))continue;
  $lookup->execute([hash('sha256','stock|'.$v['id'])]);
  $existing=json_decode($lookup->fetchColumn()?:'{}',true);
  if($existing&&(!($existing['v']['auto']??false)||!in_array($existing['v']['state']??'',['waiting','available'],true)||$existing['v']['identity']!==$v['identity']))continue;
  $auto[$k]=[$v,$existing];$groups[$k]=[];
  $priority[$k]=$v['clicks'];$history[$k]=$state['history'][$k]??0;
 }
 // Price monitoring keeps using the existing capped 3 lookups per tick; manual
 // stock records remain authoritative. Only seeds with their exact link qualify.
 $priceSeeds=[];
 foreach($seedRows as $k=>$v){
  if(!watchPriceLink($v,$k))continue;
  $priceSeeds[$k]=$v;
  if(!isset($groups[$k])){$groups[$k]=[];$history[$k]=$state['history'][$k]??0;}
  $priority[$k]=max($priority[$k]??0,(int)($v['clicks']??0)+min(100000,5*(int)($v['reward']??0)));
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
  $title=$auto[$k][0]['title']??$priceSeeds[$k]['title']??$groups[$k][0][1]['v']['title']??$k;
  $checks[$k]=['at'=>$now,'title'=>$title,'result'=>'APIエラー'];
  try{$obs=$am?watchAmazon($parts[1]):watchRakuten($parts[1],$parts[2]);}catch(Throwable $e){++$errors;$checks[$k]['http']=(int)$e->getCode();unset($priceEvents[$k]);continue;}
  $hit=$obs['stock'];
  if(isset($priceSeeds[$k])){
   [$b,$d]=watchPriceUpdate($priceBases[$k]??null,$priceEvents[$k]??null,$obs,$priceSeeds[$k],$k,time());
   if($b)$priceBases[$k]=$b;else unset($priceBases[$k]);if($d)$priceEvents[$k]=$d;else unset($priceEvents[$k]);
  }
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
 // Price baselines are private and kept at most 24h (including Amazon).
 $nowEnd=time();
 $priceBases=array_filter($priceBases,fn($b)=>($b['at']??0)>$nowEnd-86400&&($b['at']??0)<=$nowEnd);
 $priceEvents=array_filter($priceEvents,fn($d)=>watchFreshPrice($d,$nowEnd));
 $status=['priceWatch'=>count($priceSeeds),'priceDrops'=>watchPublicPriceDrops($priceEvents,$nowEnd,$seedRows),'batchAt'=>$now,'checks'=>$checks,'auto'=>count($auto),'checked'=>time(),'waiting'=>$waiting,'manual'=>$manual,'products'=>count($keys),'attempted'=>min(3,count($keys)),'errors'=>$errors,'found'=>$found,'sent'=>$sent,'devices'=>count($devices)];
 $db->prepare('REPLACE INTO sph_restock_v1 VALUES(1,?)')->execute([json_encode(['checked'=>$now,'history'=>$history,'status'=>$status,'priceBases'=>$priceBases,'priceEvents'=>$priceEvents])]);
 done($status);
}catch(Throwable $e){done([],500);}
