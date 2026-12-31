<?php
declare(strict_types=1);
// Scoped deployment verification. No private item bodies or tokens in logs.
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';
$config=require $argv[1];$key=(string)($config['sync_key']??'');
if(!$key)throw new RuntimeException('missing private key');
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/chiikawa-collect.php';
function growth_call(string $base,string $key,string $source,bool $post=false):array{
 $c=curl_init($base.'?source='.rawurlencode($source));
 curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_POST=>$post,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>100,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Accept: application/json']]);
 $r=json_decode((string)curl_exec($c),true);$status=curl_getinfo($c,CURLINFO_HTTP_CODE);curl_close($c);
 if($status!==200||empty($r['ok']))throw new RuntimeException('collection HTTP '.$status.' '.$source);
 return $r;
}
foreach(['market','seven','movie','chiikawaland'] as $src){
 try{$r=growth_call($base,$key,$src,true);echo $src.' quality '.($r['quality']??'unknown').' items '.($r['items']??0)."\n";}
 catch(Throwable $e){echo $src." unavailable\n";}
}
$d=growth_call($base,$key,'today');
$day=cm_today_verify();
if(($d['asOf']??'')!==$day||!is_array($d['candidates']??null))throw new RuntimeException('today readback');
function cm_today_verify():string{return (new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo')))->format('Y-m-d');}
$counts=[];$photos=[];
foreach($d['candidates'] as $entry){$i=$entry['item'];$s=$i['extraSource']??(!empty($i['market'])?'market':$i['source']);$counts[$s]=($counts[$s]??0)+1;if(!empty($i['image'])||!empty($i['images']))$photos[$s]=($photos[$s]??0)+1;}
echo 'Today official candidates '.count($d['candidates']).' by source '.json_encode($counts,JSON_UNESCAPED_UNICODE).' photo-backed '.json_encode($photos,JSON_UNESCAPED_UNICODE)."\n";
$feeds=growth_call($base,$key,'feeds');foreach(['seven','movie'] as $s){
 $feed=$feeds['feeds'][$s]??[];$items=array_filter($feed['items']??[],fn($i)=>$s==='movie'||($i['url']??'')===CHII_SEJ_STAMP);
 $verified=0;
 foreach($items as $item){$p=chii_extra_photo_list($s,$item)[0]??null;if(!$p)continue;
  $u=$base.'?'.http_build_query(['source'=>'photo','feed'=>$s,'url'=>$item['url'],'image'=>$p],'','&',PHP_QUERY_RFC3986);
  $c=curl_init($u);curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_TIMEOUT=>15,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key]]);
  $raw=curl_exec($c);$status=curl_getinfo($c,CURLINFO_HTTP_CODE);curl_close($c);if($status===200&&is_string($raw)&&@getimagesizefromstring($raw))$verified++;
 }
 echo 'Official phase '.$s.' stored '.count($items).' photo verified '.$verified."\n";
}
