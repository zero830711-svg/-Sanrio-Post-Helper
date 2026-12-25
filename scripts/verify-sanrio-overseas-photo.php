<?php
$config=require $argv[1];$feed=json_decode(file_get_contents(__DIR__.'/../data/sanrio-overseas.json'),true);
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/sanrio-overseas-photo.php';
$request=static function($id,$image,$auth=true)use($config,$base){
 $headers=['Origin: https://zero830711-svg.github.io'];if($auth)$headers[]='Authorization: Bearer '.$config['sync_key'];
 $c=curl_init($base.'?'.http_build_query(['id'=>$id,'image'=>$image]));curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>45,CURLOPT_HTTPHEADER=>$headers]);
 $b=curl_exec($c);$status=curl_getinfo($c,CURLINFO_HTTP_CODE);curl_close($c);return [$status,$b];
};
$verified=0;
foreach(['huashan','giftgate','toptoy'] as $source){
 $rows=array_values(array_filter($feed['items'],static fn($r)=>$r['sourceId']===$source&&!empty($r['images'])));
 if(!$rows)continue;$r=$rows[0];$image=$r['images'][0];[$status,$b]=$request($r['identity'],$image);$size=is_string($b)?@getimagesizefromstring($b):false;
 if($status===200&&$size){echo "$source: exact snapshot photo verified ".$size[0].'x'.$size[1]."\n";$verified++;}else echo "$source: publisher photo failed HTTP $status\n";
}
if($verified<2)throw new RuntimeException('Expected at least two working independent official photo sources');
[$status]=$request('giftgate:'.str_repeat('0',24),'https://evil.example/p.jpg');if($status!==404)throw new RuntimeException('Unregistered image was not rejected');
[$status]=$request('test:'.str_repeat('0',24),'https://evil.example/p.jpg',false);if($status!==401)throw new RuntimeException('Unauthenticated request was not rejected');
echo "Sanrio overseas photo API authorization and identity verified\n";
