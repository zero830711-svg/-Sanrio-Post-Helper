<?php
declare(strict_types=1);
$config=require $argv[1];
$key=(string)($config['sync_key']??'');
if($key==='')throw new RuntimeException('Private configuration unavailable');
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/';
function chii_stock_probe(string $endpoint,array $payload,string $key):array{
 $c=curl_init($endpoint);curl_setopt_array($c,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($payload),CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>55,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Origin: https://zero830711-svg.github.io','Content-Type: application/json']]);
 $d=json_decode((string)curl_exec($c),true);$status=curl_getinfo($c,CURLINFO_HTTP_CODE);curl_close($c);
 return [$status,is_array($d)?$d:[]];
}
$total=0;$ok=0;
foreach(['casmin','gourmandise','cocobeaumo','sp-rendez-vous'] as $shop){
 [$status,$d]=chii_stock_probe($base.'product-flow.php?action=chiikawa-stock',['shop'=>$shop],$key);
 if($status===200&&!empty($d['ok'])&&is_array($d['items']??null)){
  $ok++;foreach($d['items'] as $row){if(($row['inStock']??false)!==true||empty($row['image'])||empty($row['affiliate']))throw new RuntimeException('Unverified listing returned');}
  $total+=count($d['items']);echo "Chiikawa Rakuten ".$shop.": ".count($d['items'])." verified stock candidates (".($d['method']??'api').", API rows ".($d['rawCount']??0).", rejected ".json_encode($d['rejected']??[]).")\n";
 }else echo "Chiikawa Rakuten ".$shop.": unavailable (HTTP ".$status.")\n";
}
[$status,$d]=chii_stock_probe($base.'amazon-creators.php?action=chiikawa-stock',['maker'=>'スケーター'],$key);
if($status===200&&!empty($d['ok'])&&is_array($d['items']??null)){
 $ok++;foreach($d['items'] as $row){if(($row['inStock']??false)!==true||($row['seller']??'')!=='Amazon.co.jp'||empty($row['image']))throw new RuntimeException('Unverified Amazon offer returned');}
 $total+=count($d['items']);echo "Chiikawa Amazon stock candidates: ".count($d['items'])."\n";
}else echo "Chiikawa Amazon unavailable (HTTP ".$status.")\n";
if(!$ok||!$total)throw new RuntimeException('No verified buyable Chiikawa offers from live API');
echo "Verified Chiikawa shopping candidates total: ".$total."\n";
