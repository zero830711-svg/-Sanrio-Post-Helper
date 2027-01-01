<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';
// Deployment runner. Never print HTTP bodies, headers, or the synced credentials.
$config=require $argv[1];
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/chiikawa-collect.php';
function call_chii(string $base,string $key,string $source,bool $write):array{
 $c=curl_init($base.'?source='.rawurlencode($source));
 curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_POST=>$write,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>70,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Accept: application/json']]);
 $json=json_decode((string)curl_exec($c),true);$status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
 if($status!==200||empty($json['ok']))return ['error'=>"HTTP ".$status];
 return $json;
}
$key=(string)($config['sync_key']??'');if($key==='')throw new RuntimeException('Missing owner sync configuration');
function call_extra_chii(string $base,string $key,array $sources):array{
 $multi=curl_multi_init();$handles=[];
 foreach($sources as $source){
  $c=curl_init($base.'?source='.rawurlencode($source));
  curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_POST=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>70,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Accept: application/json']]);
  curl_multi_add_handle($multi,$c);$handles[$source]=$c;
 }
 do{$status=curl_multi_exec($multi,$running);if($running)curl_multi_select($multi,0.2);}while($running&&$status===CURLM_OK);
 $results=[];foreach($handles as $source=>$c){
  $json=json_decode((string)curl_multi_getcontent($c),true);$http=curl_getinfo($c,CURLINFO_RESPONSE_CODE);
  $results[$source]=$http===200&&!empty($json['ok'])?$json:['error'=>'HTTP '.$http];
  curl_multi_remove_handle($multi,$c);curl_close($c);
 }curl_multi_close($multi);return $results;
}
if(($argv[2]??'')==='priority'){
 $ok=0;
 foreach([['list','takara','bandai'],['stale','shindaikin','gashaonline'],['kitan','parade_caps','gourmandise']] as $group){
  foreach(call_extra_chii($base,$key,$group) as $src=>$r){
   $quality=$r['quality']??'failed';
   if(in_array($quality,['live','partial'],true))$ok++;
   echo sprintf("%s: %s; new %d, changed %d\n",$src,in_array($quality,['live','partial','failed'],true)?$quality:'other',(int)($r['new']??0),(int)($r['changed']??0));
  }
 }
 exit($ok?0:1);
}
$bad=false;$extra=array_keys(CHII_EXTRA_FEEDS);$stats=[];
foreach(['market','list','bandai','takara'] as $source)$stats[$source]=call_chii($base,$key,$source,true);
// A blocked optional feed must not stop the other feeds from being stored and shown.
foreach(array_chunk(array_values(array_diff($extra,array_keys(CHII_MARKET_VENDOR_MAKERS))),4) as $batch)$stats+=call_extra_chii($base,$key,$batch);
foreach(array_keys(CHII_MARKET_VENDOR_MAKERS) as $source)$stats[$source]=call_chii($base,$key,$source,true);
foreach($stats as $source=>$r){
 if(isset($r['error'])||($r['quality']??'')==='failed'){if(!in_array($source,$extra,true))$bad=true;echo $source.": unavailable\n";continue;}
 echo sprintf("%s: %s; stored %d, new %d, changed %d\n",$source,$r['quality'],(int)$r['items'],(int)$r['new'],(int)$r['changed']);
}
if(($argv[2]??'')==='verify'&&!isset($stats['market']['error'])){
 // Read the same market list as the iPhone application without printing credentials or item payloads.
 $c=curl_init('https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/otaota.php?action=market');
 curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>6,CURLOPT_TIMEOUT=>35,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Accept: application/json']]);
 $market=json_decode((string)curl_exec($c),true);$http=curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
 $counts=[];$withPhotos=0;
 if($http===200&&!empty($market['ok']))foreach($market['items']??[] as $item){
  $day=$item['dateFacts']['release']??'';
  if(preg_match('/^20\d{2}-\d{2}-\d{2}$/D',$day)&&($item['releaseCollection']??'')==='https://chiikawamarket.jp/collections/'.str_replace('-','',$day)){
   $counts[$day]=($counts[$day]??0)+1;
   if(!empty($item['image']))$withPhotos++;
  }
 }
 echo 'Market app endpoint: HTTP '.$http.'; verified dated listings '.array_sum($counts).'; with photos '.$withPhotos.'; dates '.json_encode($counts)."\n";
}
if(($argv[2]??'')==='verify'&&!isset($stats['market']['error'])&&($stats['market']['quality']??'')!=='failed'){
 $r=call_chii($base,$key,'market',true);
 if(isset($r['error'])||($r['quality']??'')==='failed'||!array_key_exists('new',$r)||$r['new']!==0||$r['changed']!==0){$bad=true;echo "Market repeat check failed\n";}
 else echo "Market repeat: no new records or changes\n";
}
$r=call_chii($base,$key,'report',false);
if(isset($r['error'])||!isset($r['counts'])){$bad=true;echo "Database report unavailable\n";}
else echo sprintf("Database totals: %d identities, %d source listings, %d events, %d runs\n",(int)$r['counts']['items'],(int)$r['counts']['listings'],(int)$r['counts']['events'],(int)$r['counts']['runs']);
$r=call_chii($base,$key,'feeds',false);
if(count($r['feeds']??[])!==count($extra)){echo "Added source views unavailable\n";$bad=true;}
else foreach($extra as $source){
 $view=$r['feeds'][$source]??[];
 if(($stats[$source]['quality']??'')==='live'&&(int)($stats[$source]['items']??0)>0&&empty($view['items'])){echo $source.": collected rows are missing from the app view\n";$bad=true;}
 echo sprintf("%s view: %d, %s\n",$source,count($view['items']??[]),empty($view['failed'])?'live':(!empty($view['snapshot'])?'previous data':(!empty($view['partial'])?'partial':'unavailable')));
}
// Verify each new maker's actual stored gallery and one registered photo.
if(($argv[2]??'')==='verify'){
 foreach(['marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco','sunarrow','skater','bushiroad'] as $source){
  $items=$r['feeds'][$source]['items']??[];$candidate=null;$photoCount=0;$priceCount=0;
  foreach($items as $item){
   if(!empty($item['price']))$priceCount++;
   $photos=chii_extra_photo_list($source,$item);
   if($photos){$photoCount++;$candidate??=[$item['url'],$photos[0]];}
  }
  $verified=false;
  if($candidate){
   $query=http_build_query(['source'=>'photo','feed'=>$source,'url'=>$candidate[0],'image'=>$candidate[1]],'','&',PHP_QUERY_RFC3986);
   $c=curl_init($base.'?'.$query);
   curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>8,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key]]);
   $raw=curl_exec($c);$status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
   $size=is_string($raw)&&strlen($raw)<=6000000?@getimagesizefromstring($raw):false;
   $verified=$status===200&&str_starts_with((string)($size['mime']??''),'image/');
  }
  echo sprintf("Expanded maker %s: %d items, %d with photos, %d with prices, sample photo %s\n",$source,count($items),$photoCount,$priceCount,$verified?'verified':'unverified');
 }
}
// This public campaign has two official product photos. Check exact app-view
// provenance after deployment without logging response bodies or authorization.
$campaignDay=(new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo')))->format('Y-m-d');
if(($argv[2]??'')==='verify'&&$campaignDay>='2026-12-20'&&$campaignDay<='2027-01-30'){
 $season=null;
 foreach(($r['feeds']['seven']['items']??[]) as $candidate){
  if(($candidate['url']??'')===CHII_SEJ_EHOMAKI&&($candidate['dateFacts']['reservation']??'')==='2026-12-21'){$season=$candidate;break;}
 }
 if(!$season)echo "Seven seasonal campaign: confirmed listing not in app view yet\n";
 else{
  $images=chii_extra_photo_list('seven',$season);$ok=0;
  foreach(array_slice($images,0,2) as $image){
   $query=http_build_query(['source'=>'photo','feed'=>'seven','url'=>CHII_SEJ_EHOMAKI,'image'=>$image],'','&',PHP_QUERY_RFC3986);
   $c=curl_init($base.'?'.$query);
   curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>14,
    CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key]]);
   $raw=curl_exec($c);$status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
   $size=is_string($raw)&&strlen($raw)<=6000000?@getimagesizefromstring($raw):false;
   if($status===200&&($size['mime']??'')==='image/jpeg')$ok++;
  }
  echo sprintf("Seven seasonal campaign: reservation 2026-12-21; %d official photos registered, %d verified\n",count($images),$ok);
 }
}
if($bad)exit(1);
