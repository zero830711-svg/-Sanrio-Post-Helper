<?php
declare(strict_types=1);
try{
 $config=require $argv[1];$key=(string)($config['sync_key']??'');if($key==='')throw new RuntimeException('Sync configuration unavailable');
 $endpoint='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/amazon-creators.php';
 $request=static function(string $action,bool $post=false,array $payload=[])use($endpoint,$key):array{
  $c=curl_init($endpoint.'?action='.$action);curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_TIMEOUT=>65,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Origin: https://zero830711-svg.github.io','Content-Type: application/json']]);
  if($post)curl_setopt_array($c,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>$payload?json_encode($payload,JSON_THROW_ON_ERROR):'{}']);
  $body=curl_exec($c);$status=(int)curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);$d=is_string($body)?json_decode($body,true):null;
  if($status!==200||!is_array($d)||empty($d['ok']))throw new RuntimeException('Amazon discovery HTTP '.$status.'; stage '.(in_array($d['stage']??'',['authentication','product-search'],true)?$d['stage']:'unknown').'; upstream '.(int)($d['upstreamStatus']??0));
  foreach(['secret','credentialId','access_token','sync_key'] as $field)if(isset($d[$field]))throw new RuntimeException('Private field returned');
  return $d;
 };
 $before=$request('candidates');for($attempt=0;empty($before['configured'])&&$attempt<4;$attempt++){usleep(250000);$before=$request('candidates');}if(($before['storageVersion']??'')!=='persistent-3534')throw new RuntimeException('Persistent Amazon storage is not deployed');if(empty($before['configured']))throw new RuntimeException('Saved Amazon credentials are not configured');
 $outputPath='';foreach(array_slice($argv,2) as $arg){if(str_starts_with($arg,'--output='))$outputPath=substr($arg,9);}
 try{$result=$request('discover',true);if(($result['autoState']??'')!=='ok')throw new RuntimeException('Amazon auto-discovery did not succeed');}
 catch(Throwable $e){if($outputPath==='')throw $e;fwrite(STDERR,"Amazon refresh failed; syncing only candidates still inside the 24-hour cache window.\n");}
 $after=$request('candidates');$ids=[];$now=time();
 foreach($after['items']??[] as $item){
  $p=parse_url($item['url']??'');if(($p['scheme']??'')!=='https'||($p['host']??'')!=='www.amazon.co.jp'||!preg_match('~/[A-Z0-9]{10}(?:/|$)~i',$p['path']??'')||empty($item['title'])||($item['fetchedAt']??0)<=$now-86400)throw new RuntimeException('Invalid or stale discovered product');
  if(isset($ids[$item['asin']??'']))throw new RuntimeException('Duplicate ASIN returned');$ids[$item['asin']]=true;
 }
 if(($after['queryCount']??0)!==145||($after['nextAt']??0)<=$now)throw new RuntimeException('Discovery rotation or cooldown is missing');

 if($outputPath!==''){
  $export=[];foreach($after['items']??[] as $item)$export[]=['asin'=>$item['asin'],'title'=>$item['title'],'url'=>$item['url'],'query'=>$item['query'],'fetchedAt'=>(int)$item['fetchedAt']];
  if(file_put_contents($outputPath,json_encode($export,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR),LOCK_EX)===false)throw new RuntimeException('Amazon candidate export failed');
  chmod($outputPath,0600);
  echo 'Current Amazon catalog candidates exported for immediate REST sync; '.count($export).' items; API data is not committed'."\n";
 }
 echo 'Persistent Amazon storage and auto-discovery verified; '.count($ids).' unique current products; query rotation and cooldown active; credentials withheld'."\n";
 if(($argv[2]??'')==='--search-pages'){
  // Only code deployment/manual verification uses extra searches, never scheduled collection.
  foreach([1,2] as $page){
   sleep(5);$search=$request('search',true,['keywords'=>'サンリオ','page'=>$page]);
   if(($search['page']??0)!==$page||($search['pageSize']??0)!==10||!is_bool($search['hasMore']??null)||empty($search['items'])||count($search['items'])>10)throw new RuntimeException('Deployed Amazon search pagination metadata is invalid');
   foreach($search['items'] as $item){if(empty($item['title'])||parse_url($item['url']??'',PHP_URL_HOST)!=='www.amazon.co.jp')throw new RuntimeException('Invalid paginated Amazon product');}
   if($page===1){
    $images=array_values(array_filter(array_column($search['items'],'image')));
    if(!$images)throw new RuntimeException('Amazon search returned no product photo to verify');
    $c=curl_init($endpoint.'?action=image');
    curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>25,CURLOPT_POSTFIELDS=>json_encode(['url'=>$images[0]],JSON_THROW_ON_ERROR),CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Origin: https://zero830711-svg.github.io','Content-Type: application/json']]);
    $body=curl_exec($c);$status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);$mime=curl_getinfo($c,CURLINFO_CONTENT_TYPE);curl_close($c);
    if($status!==200||!is_string($body)||!in_array($mime,['image/jpeg','image/png','image/webp'],true)||!@getimagesizefromstring($body)){
     throw new RuntimeException('Amazon share photo endpoint failed (HTTP '.$status.')');
    }
    echo "Live Amazon product photo retrieved for share preparation\n";
   }
   echo 'Amazon manual search page '.$page.' verified; '.count($search['items']).' products; requested page and ten-item limit active'."\n";
  }
  sleep(5);
  $newest=$request('search',true,['keywords'=>'ナカジマコーポレーション サンリオ','sortBy'=>'NewestArrivals']);
  if(($newest['sortBy']??'')!=='NewestArrivals'||($newest['page']??0)!==1||empty($newest['items']))throw new RuntimeException('Deployed Amazon newest-arrivals search failed');
  echo "Live Amazon newest-arrivals search verified\n";
 }
}catch(Throwable $e){fwrite(STDERR,$e->getMessage()."\n");exit(1);}
