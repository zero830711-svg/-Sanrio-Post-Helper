<?php
$config=require $argv[1];$feed=json_decode(file_get_contents(__DIR__.'/../data/sanrio-overseas.json'),true);
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/sanrio-overseas-photo.php';
$request=static function($id,$image,$auth=true,$mode='share')use($config,$base){
 $headers=['Origin: https://zero830711-svg.github.io'];if($auth)$headers[]='Authorization: Bearer '.$config['sync_key'];
 $c=curl_init($base.'?'.http_build_query(['id'=>$id,'image'=>$image,'mode'=>$mode]));curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>45,CURLOPT_HTTPHEADER=>$headers]);
 $b=curl_exec($c);$status=curl_getinfo($c,CURLINFO_HTTP_CODE);curl_close($c);return [$status,$b];
};
$verified=0;
foreach(['huashan','giftgate','toptoy'] as $source){
 $rows=array_values(array_filter($feed['items'],static fn($r)=>$r['sourceId']===$source&&!empty($r['images'])));
 if(!$rows)continue;$r=$rows[0];$image=$r['images'][0];[$status,$b]=$request($r['identity'],$image);$size=is_string($b)?@getimagesizefromstring($b):false;
 if($status===200&&$size){echo "$source: exact snapshot photo verified ".$size[0].'x'.$size[1]."\n";$verified++;}else echo "$source: publisher photo failed HTTP $status\n";
}
if($verified<2)throw new RuntimeException('Expected at least two working independent official photo sources');
foreach(['hk711','cn_weibo'] as $source){
 $r=current(array_filter($feed['items'],static fn($r)=>$r['sourceId']===$source&&count($r['images']??[])>1));
 if(!$r)throw new RuntimeException('Missing reported issue fixture: '.$source);
 foreach(($source==='hk711'?[0,1,8,17]:[0,1,8]) as $n){
  if(empty($r['images'][$n]))continue;
  [$status,$b]=$request($r['identity'],$r['images'][$n],true,'preview');
  $size=is_string($b)?@getimagesizefromstring($b):false;
  if($status!==200||!$size||max($size[0],$size[1])>720)throw new RuntimeException("$source photo ".($n+1)." preview failed HTTP $status");
  echo "$source photo ".($n+1)." preview verified ".$size[0].'x'.$size[1]."
";
 }
 if($source==='hk711'){[$status,$b]=$request($r['identity'],$r['images'][1],true,'share');$size=is_string($b)?@getimagesizefromstring($b):false;if($status!==200||!$size||strlen($b)>6000000)throw new RuntimeException('Large HK share photo failed');echo "HK large share photo verified ".$size[0].'x'.$size[1]."
";}
}

foreach(['niceghost','toytron'] as $source){
 $rows=array_values(array_filter($feed['items'],static fn($r)=>$r['sourceId']===$source&&!empty($r['images'])));
 if(!$rows)throw new RuntimeException('Missing source fixture: '.$source);
 $ok=false;foreach(array_slice($rows,0,2)as $r){foreach(array_slice($r['images'],0,2)as $u){[$status,$b]=$request($r['identity'],$u,true,'preview');$size=is_string($b)?@getimagesizefromstring($b):false;if($status===200&&$size&&max($size[0],$size[1])<=720){echo "$source photo preview verified ".$size[0].'x'.$size[1]."\n";$ok=true;break 2;}}}
 if(!$ok)throw new RuntimeException('New official photo source verification failed: '.$source);
}
[$status]=$request('giftgate:'.str_repeat('0',24),'https://evil.example/p.jpg');if($status!==404)throw new RuntimeException('Unregistered image was not rejected');
[$status]=$request('test:'.str_repeat('0',24),'https://evil.example/p.jpg',false);if($status!==401)throw new RuntimeException('Unauthenticated request was not rejected');
echo "Sanrio overseas photo API authorization and identity verified\n";
