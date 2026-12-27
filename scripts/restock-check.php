<?php
ini_set('display_errors','0');
$c=require $argv[1];
function data($path){
 global $c;
 $ch=curl_init('https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/'.$path);
 curl_setopt_array($ch,[CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$c['sync_key']],CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>30]);
 $r=json_decode(curl_exec($ch),true);
 if(!is_array($r)||!($r['ok']??false))throw new RuntimeException('Request failed: '.curl_getinfo($ch,CURLINFO_RESPONSE_CODE));
 return $r;
}
$flash=data('flash-push.php?action=snapshot');
echo 'Flash age sec '.(time()-intdiv($flash['checked']??0,1000))."\n";
$counts=[];
foreach(data('daily-pipeline.php?action=workspace')['rows'] as $r){
 if($r['s']!=='stock'||!$r['v'])continue;
 $s=$r['v']['state'];$ids=json_decode($r['v']['identity'],true)[0]??[];
 $k=$s.':'.(int)(bool)preg_grep('/^rakuten:/',$ids).':'.(int)(bool)preg_grep('/^asin:/',$ids);$counts[$k]=($counts[$k]??0)+1;
}
echo 'Stock groups '.json_encode($counts)."\n";
