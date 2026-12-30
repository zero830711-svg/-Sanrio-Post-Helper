<?php
ini_set('display_errors','0');
$c=require $argv[1];
function data($path){
 global $c;
 $ch=curl_init('https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/'.$path);
 curl_setopt_array($ch,[CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$c['sync_key']],CURLOPT_RETURNTRANSFER=>true,CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>"",CURLOPT_TIMEOUT=>100]);
 $r=json_decode(curl_exec($ch),true);
 if(!is_array($r)||!($r['ok']??false))throw new RuntimeException('Request failed: '.curl_getinfo($ch,CURLINFO_RESPONSE_CODE));
 return $r;
}
$r=data('restock.php');
if(abs(time()-($r['checked']??0))>300)throw new RuntimeException('Stale monitor');
echo "Monitor ".json_encode(array_intersect_key($r,array_flip(['checked','waiting','manual','products','attempted','errors','found','devices','priceWatch'])))."\n";

$stats=[];
foreach($r['checks']??[] as $k=>$item){
 $key=(str_starts_with($k,'asin:')?'Amazon':'Rakuten').' '.($item['result']??'unknown').' '.($item['http']??'');
 $stats[$key]=($stats[$key]??0)+1;
}
echo 'Price drops '.count($r['priceDrops']??[])."\n";
echo 'Shop summary '.json_encode($stats,JSON_UNESCAPED_UNICODE)."\n";
if(($r['attempted']??0)>0&&($r['errors']??0)>0&&count(array_filter($r['checks']??[],fn($i)=>($i['result']??'')==='APIエラー'&&($i['at']??0)===($r['batchAt']??-1)))>=$r['attempted'])throw new RuntimeException('All stock lookups failed');
