<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';
$config=require $argv[1];
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/chiikawa-collect.php?';
$key=(string)($config['sync_key']??'');if(!$key)throw new RuntimeException('config missing');
function photo_quality_get(string $u,string $key='',bool $image=false):array{
 $c=curl_init($u);$headers=$key?['Authorization: Bearer '.$key,'Origin: https://zero830711-svg.github.io']:[];
 curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>$image?15:30,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_HTTPHEADER=>$headers]);
 $b=curl_exec($c);$status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
 if(!is_string($b)||$status!==200)return [];
 return $image?(@getimagesizefromstring($b)?:[]):(json_decode($b,true)??[]);
}
$r=photo_quality_get($base.'source=feeds',$key);if(empty($r['ok']))throw new RuntimeException('feeds unavailable');
$makers=['agatsuma','shobido','heart','maxfactory','sunstar','lec','yamaka','morishita','marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco','sunarrow','skater','bushiroad','epoch','marumiya','dreams','gourmandise','ensky','kitan','bandai_capsule','parade_caps','parade_prize','furyu','taito','namco','gigo','sega'];
foreach($makers as $s){
 $items=$r['feeds'][$s]['items']??[];$row=null;
 foreach($items as $item){if($s==='agatsuma'&&$item['url']!=='https://www.agatsuma.co.jp/product/chiikawa/2171')continue;if(chii_extra_photo_list($s,$item)){$row=$item;break;}}
 if(!$row){echo "$s: no available sample (not zero images)\n";continue;}
 $list=chii_extra_photo_list($s,$row);$gallery=$list;$live=false;
 if(chii_maker_gallery_supported($s)){
  $g=photo_quality_get($base.http_build_query(['source'=>'gallery','feed'=>$s,'url'=>$row['url']]),$key);
  if(!empty($g['ok'])&&!empty($g['images'])){$gallery=$g['images'];$live=true;}
 }
 $size=photo_quality_get($base.http_build_query(['source'=>'photo','feed'=>$s,'url'=>$row['url'],'image'=>$gallery[0]]),$key,true);
 printf("%s: %d candidates; sample %d -> %d photos; size %s; detail refresh %s\n",$s,count($items),count($list),count($gallery),$size?$size[0].'x'.$size[1]:'unverified',$live?'ok':'not checked or unavailable');
 if($s==='agatsuma'){
  if(count($gallery)!==5||!$size||$size[0]<1000)throw new RuntimeException('Agatsuma high resolution gallery not verified');
  foreach(array_slice($gallery,1) as $u){$dim=photo_quality_get($base.http_build_query(['source'=>'photo','feed'=>$s,'url'=>$row['url'],'image'=>$u]),$key,true);if(!$dim||max($dim[0],$dim[1])<640)throw new RuntimeException('Agatsuma photo detail failed');echo "Agatsuma photo: ".$dim[0]."x".$dim[1]."\n";}
 }
}
