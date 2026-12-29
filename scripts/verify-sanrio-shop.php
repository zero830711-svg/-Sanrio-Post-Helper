<?php
declare(strict_types=1);
// One cached list and one exact product on deployment; no additional scheduled jobs.
try{
 $config=require $argv[1];$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/lovely-watch.php?';
 $once=static function(array $query,bool $binary=false)use($config,$base){$c=curl_init($base.http_build_query($query));curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_TIMEOUT=>55,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$config['sync_key']]]);$raw=curl_exec($c);$status=(int)curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);if($status!==200){$error=json_decode((string)$raw,true);throw new RuntimeException('Public API HTTP '.$status.' '.($error['error']??''));}if($binary)return $raw;$data=json_decode((string)$raw,true);if(empty($data['ok']))throw new RuntimeException('Invalid public API response');return $data;};
 $request=static function(array $query,bool $binary=false)use($once){
  for($attempt=0;;$attempt++){
   try{return $once($query,$binary);}
   catch(RuntimeException $e){
    if($attempt>=2||!str_contains($e->getMessage(),'HTTP 429'))throw $e;
    $delay=[20,60][$attempt];
    fwrite(STDERR,"Rakuten rate limit; retrying the affected request in ".$delay." seconds.\n");
    sleep($delay);
   }
  }
 };
 $source=$argv[2]??'sanrio';
 $list=$request(['action'=>'list','source'=>$source,'page'=>1]);$rows=$list['items']??[];if(!$rows||count($rows)>30)throw new RuntimeException('Official shop list unavailable');
 $shopCodes=['sanrio'=>'sanrio','thankyou-shop'=>'thank-you-mart'];
 $shopCode=$shopCodes[$source]??null;
 if($shopCode!==null){
  foreach($rows as $row){
   if(!str_starts_with($row['url']??'','https://item.rakuten.co.jp/'.$shopCode.'/')||!str_starts_with($row['productInfo']['itemCode']??'',$shopCode.':'))throw new RuntimeException('List contains a product from another shop');
  }
 }
 $item=null;foreach($rows as $row)if(!empty($row['productInfo']['images'])&&!empty($row['matchedAffiliate']['url'])){$item=$row;break;}if(!$item)throw new RuntimeException('No exact product with affiliate link and photo');
 if($shopCode!==null){
  $photo=$item['productInfo']['images'][0];$proof=$item['productInfo']['imageProofs'][0]??'';
  if($proof==='')throw new RuntimeException('Official shop photo proof unavailable');
  $signed=$request(['action'=>'image','index'=>0,'url'=>$item['url'],'code'=>$item['productInfo']['itemCode'],'photo'=>$photo,'photoProof'=>$proof],true);
  $dimensions=@getimagesizefromstring($signed);if(!$dimensions)throw new RuntimeException('Listed photo could not be downloaded');
  echo $source.' listed photo verified without a new product lookup: '.$dimensions[0].'x'.$dimensions[1]."\n";
 }
 usleep(1100000);$q=['url'=>$item['url'],'code'=>$item['productInfo']['itemCode']];if($source==='fashion')$q['source']=$source;$detail=$request(['action'=>'detail']+$q);$found=$detail['item']??[];
 if(($found['url']??'')!==$item['url']||($found['productInfo']['itemCode']??'')!==$item['productInfo']['itemCode']||empty($found['title'])||!empty($found['date'])||empty($found['catalogUpdate']))throw new RuntimeException('Official shop identity/date mismatch');
 $affiliate=$request(['action'=>'affiliate']+$q);if(($affiliate['affiliate']['itemCode']??'')!==$item['productInfo']['itemCode']||empty($affiliate['affiliate']['url']))throw new RuntimeException('Affiliate identity mismatch');
 $bytes=$request(['action'=>'image','index'=>0]+$q,true);$size=@getimagesizefromstring($bytes);if(!$size)throw new RuntimeException('Real product photo unavailable');
 echo $source.' Rakuten discovery verified: '.count($rows).' products; requested product + API item code + own affiliate link + real photo '.$size[0].'x'.$size[1].'; release date not inferred'."\n";
 if($source==='thankyou-shop'){
  usleep(1100000);
  $name='がおぱわるぅ';
  $filtered=$request(['action'=>'list','source'=>'sanrio','character'=>$name,'page'=>1]);
  $matches=array_filter($filtered['items']??[],static fn(array $item):bool=>str_contains(($item['title']??'').' '.($item['productInfo']['description']??''),$name));
  echo 'Character search verified for '.$name.': '.count($matches).' matching official shop products'."\n";
 }

}catch(Throwable $e){fwrite(STDERR,'Rakuten shop verification failed: '.$e->getMessage()."\n");exit(1);}
