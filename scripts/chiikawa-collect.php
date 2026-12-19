<?php
declare(strict_types=1);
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
$bad=false;$stats=[];
foreach(['market','list','bandai','takara'] as $source){
 $r=call_chii($base,$key,$source,true);$stats[$source]=$r;
 if(isset($r['error'])||($r['quality']??'')==='failed'){$bad=true;echo $source.": unavailable\n";continue;}
 echo sprintf("%s: %s; stored %d, new %d, changed %d\n",$source,$r['quality'],(int)$r['items'],(int)$r['new'],(int)$r['changed']);
}
if(($argv[2]??'')==='verify'&&!isset($stats['market']['error'])&&($stats['market']['quality']??'')!=='failed'){
 $r=call_chii($base,$key,'market',true);
 if(isset($r['error'])||($r['quality']??'')==='failed'||!array_key_exists('new',$r)||$r['new']!==0||$r['changed']!==0){$bad=true;echo "Market repeat check failed\n";}
 else echo "Market repeat: no new records or changes\n";
}
$r=call_chii($base,$key,'report',false);
if(isset($r['error'])||!isset($r['counts'])){$bad=true;echo "Database report unavailable\n";}
else echo sprintf("Database totals: %d identities, %d source listings, %d events, %d runs\n",(int)$r['counts']['items'],(int)$r['counts']['listings'],(int)$r['counts']['events'],(int)$r['counts']['runs']);
if($bad)exit(1);
