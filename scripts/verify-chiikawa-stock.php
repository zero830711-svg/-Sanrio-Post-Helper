<?php
declare(strict_types=1);
$config=require $argv[1];
$key=(string)($config['sync_key']??'');
if($key==='')throw new RuntimeException('Private configuration unavailable');
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/';
function chii_stock_probe(string $endpoint,array $payload,string $key,int $timeout=55):array{
 $c=curl_init($endpoint);curl_setopt_array($c,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($payload),CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>$timeout,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Origin: https://zero830711-svg.github.io','Content-Type: application/json']]);
 $d=json_decode((string)curl_exec($c),true);$status=curl_getinfo($c,CURLINFO_HTTP_CODE);curl_close($c);
 return [$status,is_array($d)?$d:[]];
}
// The daily pair is identical to the Today tab rotation. During the morning
// prefetch window, cache both maker checks before the user opens the app.
// Outside this window the existing schedule still collects Rakuten snapshots.
if(in_array('--prefetch', $argv,true)){
 $local=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 $hour=(int)$local->format('G');
 if($hour<6||$hour>=9){echo "Chiikawa morning prefetch window closed\n";exit(0);}
 // Warm the seven official Rakuten shop caches on the hosting server as well.
 // This is especially useful when the public storefront snapshot cannot be fetched.
 // Each call uses the same validated stock-only endpoint as the app.
 foreach(['casmin','gourmandise','cocobeaumo','sp-rendez-vous','marushin-onlineshop','lecdirect','lecdirect-2'] as $shop){
  [$status,$d]=chii_stock_probe($base.'product-flow.php?action=chiikawa-stock',['shop'=>$shop],$key,12);
  if($status!==200||empty($d['ok'])||!is_array($d['items']??null)){echo "Chiikawa morning Rakuten $shop: unavailable (HTTP $status)\n";continue;}
  foreach($d['items'] as $row)if(($row['inStock']??false)!==true||empty($row['image'])||empty($row['affiliate']))throw new RuntimeException('Unverified morning Rakuten offer returned');
  echo "Chiikawa morning Rakuten $shop: ".count($d['items'])." verified candidates\n";
 }
 $makers=['スケーター','グルマンディーズ','粧美堂','カミオジャパン','マリモクラフト','サンスター文具','丸眞','エンスカイ','バンダイ','サン・アロー'];
 $rotation=intdiv($local->setTime(0,0)->getTimestamp(),86400)*2;
 foreach([0,1] as $offset){
  if($offset) sleep(6);
  $maker=$makers[($rotation+$offset)%count($makers)];
  [$status,$d]=chii_stock_probe($base.'amazon-creators.php?action=chiikawa-stock',['maker'=>$maker],$key);
  if($status===200&&!empty($d['ok'])&&is_array($d['items']??null)){
   foreach($d['items'] as $row)if(($row['inStock']??false)!==true||($row['seller']??'')!=='Amazon.co.jp'||($row['maker']??'')!==$maker||empty($row['image']))throw new RuntimeException('Unverified Amazon offer returned');
   echo "Chiikawa morning Amazon $maker: ".count($d['items'])." verified candidates\n";
  }else echo "Chiikawa morning Amazon $maker: unavailable (HTTP $status)\n";
  if(in_array((int)($d['upstreamStatus']??0),[401,403,429],true))break;
 }
 exit(0);
}
$total=0;$ok=0;$first=null;
foreach(['casmin','gourmandise','cocobeaumo','sp-rendez-vous','marushin-onlineshop','lecdirect','lecdirect-2'] as $shop){
 [$status,$d]=chii_stock_probe($base.'product-flow.php?action=chiikawa-stock',['shop'=>$shop],$key);
 if($status===200&&!empty($d['ok'])&&is_array($d['items']??null)){
  $ok++;foreach($d['items'] as $row){if(($row['inStock']??false)!==true||empty($row['image'])||empty($row['affiliate']))throw new RuntimeException('Unverified listing returned');}
  $first=$first??($d['items'][0]??null);
  $total+=count($d['items']);echo "Chiikawa Rakuten ".$shop.": ".count($d['items'])." verified stock candidates (".($d['method']??'api').", API rows ".($d['rawCount']??0).", rejected ".json_encode($d['rejected']??[]).")\n";
 }else echo "Chiikawa Rakuten ".$shop.": unavailable (HTTP ".$status.")\n";
}
if($first!==null){
 [$status,$d]=chii_stock_probe($base.'product-flow.php?action=chiikawa-stock-check',['url'=>$first['url'],'code'=>$first['code']??''],$key);
 if($status!==200||empty($d['ok'])||($d['url']??'')!==$first['url']||!in_array($d['status']??'',['in_stock','out_of_stock','unknown'],true)||!is_int($d['checkedAt']??null))throw new RuntimeException('Exact stock-check contract invalid');
 if(($d['status']??'')==='in_stock'&&(($d['item']['url']??'')!==$first['url']||($d['item']['inStock']??false)!==true||empty($d['item']['affiliate'])||empty($d['item']['image'])))throw new RuntimeException('Exact stock-check returned mismatched offer');
 echo "Exact same-product stock check response verified: ".$d['status']." (".($d['method']??'public page').")\n";
}
[$status,$d]=chii_stock_probe($base.'amazon-creators.php?action=chiikawa-stock',['maker'=>'スケーター'],$key);
if($status===200&&!empty($d['ok'])&&is_array($d['items']??null)){
 $ok++;foreach($d['items'] as $row){if(($row['inStock']??false)!==true||($row['seller']??'')!=='Amazon.co.jp'||empty($row['image']))throw new RuntimeException('Unverified Amazon offer returned');}
 $total+=count($d['items']);echo "Chiikawa Amazon stock candidates: ".count($d['items'])."\n";
}else echo "Chiikawa Amazon unavailable (HTTP ".$status.")\n";
if(!$ok||!$total)throw new RuntimeException('No verified buyable Chiikawa offers from live API');
echo "Verified Chiikawa shopping candidates total: ".$total."\n";
