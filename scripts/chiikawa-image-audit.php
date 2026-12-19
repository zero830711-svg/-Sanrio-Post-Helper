<?php
declare(strict_types=1);
// Read-only production audit. Print aggregate counts only, not credentials,
// listing URLs, user drafts or response contents.
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';
$config=require $argv[1];
$origin='https://zero830711-svg.github.io';
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/';
$key=(string)($config['sync_key']??'');
if($key==='')throw new RuntimeException('Audit configuration unavailable');
function audit_run(array $requests,bool $image=false):array{
 $out=[];
 foreach(array_chunk($requests,$image?12:6,true) as $slice){
  $multi=curl_multi_init();$jobs=[];
  foreach($slice as $id=>$req){
   $curl=curl_init($req['url']);$state=(object)['data'=>''];
   curl_setopt_array($curl,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>$image?11:35,
    CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_HTTPHEADER=>$req['headers']??[],CURLOPT_USERAGENT=>'SanrioPostHelper News/1.0',
    CURLOPT_WRITEFUNCTION=>static function($c,$part)use($state,$image){
     $cap=$image?192000:5000000;
     if(strlen($state->data)+strlen($part)>$cap){$state->data.=substr($part,0,max(0,$cap-strlen($state->data)));return 0;}
     $state->data.=$part;return strlen($part);
    }]);
   if($image)curl_setopt($curl,CURLOPT_RANGE,'0-191999');
   if(isset($req['body']))curl_setopt_array($curl,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($req['body'],JSON_THROW_ON_ERROR)]);
   curl_multi_add_handle($multi,$curl);$jobs[$id]=[$curl,$state];
  }
  do{$s=curl_multi_exec($multi,$running);if($running)curl_multi_select($multi,.2);}while($running&&$s===CURLM_OK);
  foreach($jobs as $id=>[$c,$state]){
   $status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);
   if($image){$dim=in_array($status,[200,206],true)?@getimagesizefromstring($state->data):false;$out[$id]=$dim&&in_array($dim['mime'],['image/jpeg','image/png','image/webp'],true)&&$dim[0]>10&&$dim[1]>10&&$dim[0]*$dim[1]<=30000000;}
   else $out[$id]=$status===200?json_decode($state->data,true):null;
   curl_multi_remove_handle($multi,$c);curl_close($c);
  }
  curl_multi_close($multi);
 }
 return $out;
}
$hdr=['Authorization: Bearer '.$key,'Origin: '.$origin,'Content-Type: application/json'];
$get=static fn(string $path)=>['url'=>$base.$path,'headers'=>$hdr];
$paths=['extra'=>'chiikawa-collect.php?source=feeds','market'=>'otaota.php?action=market','list'=>'otaota.php?action=list','bandai'=>'otaota.php?action=bandai','takara'=>'otaota.php?action=takara'];
$r=audit_run(array_map($get,$paths));$feeds=$r['extra']['feeds']??[];
foreach(['market','list','bandai','takara'] as $s)$feeds[$s]=$r[$s]??[];
$details=[];
foreach(['list','bandai','takara'] as $s)foreach(($feeds[$s]['items']??[]) as $i=>$item){
 $url=chii_url($s,(string)($item['url']??''));if(!$url)continue;
 $details[$s.':'.$i]=$s==='list'?$get('news.php?action=detail&url='.rawurlencode($url)):$get('otaota.php?action=manufacturer_detail')+['body'=>['url'=>$url]];
}
$galleries=audit_run($details);
$galleryBySource=[];$thumbBySource=[];$checks=[];
foreach($feeds as $source=>$state)foreach(($state['items']??[]) as $i=>$item){
 if(isset(CHII_EXTRA_FEEDS[$source]))$images=chii_extra_photo_list($source,$item);
 elseif($source==='market')$images=$item['images']??[];
 else $images=$galleries[$source.':'.$i]['item']['images']??[];
 $thumbnail=$source==='market'?($item['image']??''):(isset(CHII_EXTRA_FEEDS[$source])?($images[0]??''):($item['thumbnail']??$item['image']??''));
 $allow=static function($url)use($source):bool{
  if(!is_string($url))return false;
  if(isset(CHII_EXTRA_FEEDS[$source]))return chii_extra_image($source,$url);
  if($source==='market')return (bool)preg_match('~^https://cdn\.shopify\.com/s/files/1/0626/7142/1681/(?:files|products)/[A-Za-z0-9_.%-]+\.(?:png|jpe?g|webp)(?:\?v=[0-9]+)?$~iD',$url);
  return news_image_url($url)!=='';
 };
 $galleryBySource[$source][$i]=array_values(array_filter($images,$allow));
 $thumbBySource[$source][$i]=$allow($thumbnail)?$thumbnail:'';
 foreach(array_merge([$thumbBySource[$source][$i]],$galleryBySource[$source][$i]) as $url)if($url!=='')$checks[$url]=['url'=>$url];
}
$seen=audit_run($checks,true);
$tot=[0,0,0,0,0];
foreach($feeds as $s=>$state){
 $count=count($state['items']??[]);$thumbs=$photos=$badThumb=$badGallery=0;
 foreach(($state['items']??[]) as $i=>$_){
  $url=$thumbBySource[$s][$i];$images=$galleryBySource[$s][$i];$good=array_filter($images,static fn($u)=>!empty($seen[$u]));
  if($url!==''&&($seen[$url]??false))$thumbs++;elseif($url!=='')$badThumb++;
  if($good)$photos++;if($images&&count($good)!==count($images))$badGallery++;
 }
 printf("Photo audit %s: rows=%d thumbs=%d galleries=%d thumb_fetch_error=%d gallery_fetch_error=%d unavailable=%s\n",$s,$count,$thumbs,$photos,$badThumb,$badGallery,empty($state['failed'])&&!empty($state)?'no':'yes');
 foreach([$count,$thumbs,$photos,$badThumb,$badGallery] as $i=>$n)$tot[$i]+=$n;
}
printf("Photo audit total: sources=%d rows=%d thumbs=%d galleries=%d thumb_fetch_error=%d gallery_fetch_error=%d\n",count($feeds),...$tot);
$kamakura='https://www.chiikawamogumogu.jp/2026/12/01/post-2848/';
foreach(($feeds['mogumogu']['items']??[]) as $row)if(($row['url']??'')===$kamakura){
 $images=chii_extra_photo_list('mogumogu',$row);
 if(!$images)throw new RuntimeException('Kamakura photo is missing');
 $endpoint=$base.'chiikawa-collect.php?'.http_build_query(['source'=>'photo','feed'=>'mogumogu','url'=>$kamakura,'image'=>$images[0]],'','&',PHP_QUERY_RFC3986);
 $result=audit_run([['url'=>$endpoint,'headers'=>$hdr]],true);
 if(empty($result[0]))throw new RuntimeException('Kamakura authenticated photo fallback unavailable');
 echo "Kamakura official thumbnail and authenticated photo response verified\n";
 break;
}
