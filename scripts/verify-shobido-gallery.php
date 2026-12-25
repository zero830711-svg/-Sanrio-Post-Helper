<?php
declare(strict_types=1);
$config=require $argv[1];
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/lovely-watch.php';
$url='https://www.sho-bionlinestore.jp/c/character/sanrio/SA03220';
$request=static function(array $params)use($base,$url,$config):string{
    $ch=curl_init($base.'?'.http_build_query($params+['url'=>$url]));
    curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>65,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$config['sync_key'],'Origin: https://zero830711-svg.github.io']]);
    $body=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);
    if($status!==200||!is_string($body))throw new RuntimeException('Gallery request failed: HTTP '.$status);
    return $body;
};
$detail=json_decode($request(['action'=>'detail']),true);
$images=$detail['item']['productInfo']['images']??[];
if(count($images)!==31||count(array_unique($images))!==31)throw new RuntimeException('Expected 31 unique product photos, got '.count($images));
foreach($images as $i=>$image){
    $path=parse_url($image,PHP_URL_PATH);
    if(parse_url($image,PHP_URL_HOST)!=='cocobeaumo.itembox.cloud'||$path!=='/product/069/000000006912/000000006912-'.sprintf('%02d',$i+1).'.jpg')throw new RuntimeException('Unexpected image identity or order');
}
foreach([0,1,15,30] as $index){
    $size=@getimagesizefromstring($request(['action'=>'image','index'=>$index]));
    if(!$size||$size[0]<100||$size[1]<100)throw new RuntimeException('Invalid photo at index '.$index);
    echo 'Photo '.($index+1).': '.$size[0].'x'.$size[1]." verified\n";
}
echo "SHOBIDO live detail: 31 ordered matching photos verified\n";
