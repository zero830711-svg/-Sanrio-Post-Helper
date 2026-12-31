<?php
declare(strict_types=1);
// Live check of the same verified product request as the preceding release.
// Cache reuse is expected; never clicks affiliate URLs or publishes content.
$config=require $argv[1];$key=(string)($config['sync_key']??'');
if(!$key)throw new RuntimeException('Synchronization is not configured.');
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/news.php';
function aq_call(string $base,string $action,?string $key=null,?array $payload=null):array{
 $c=curl_init($base.'?action='.$action);$headers=[];
 if($key!==null)$headers[]='Authorization: Bearer '.$key;
 if($payload!==null){$headers[]='Origin: https://zero830711-svg.github.io';$headers[]='Content-Type: application/json';}
 curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_TIMEOUT=>95,CURLOPT_HTTPHEADER=>$headers]);
 if($payload!==null)curl_setopt_array($c,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($payload,JSON_UNESCAPED_UNICODE)]);
 $raw=curl_exec($c);$status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
 return [$status,json_decode((string)$raw,true)];
}
function aq_assert($valid,string $message):void{if(!$valid)throw new RuntimeException($message);}
[$status,$unauth]=aq_call($base,'ai-quality-status');
aq_assert($status===401,'AI monitoring must require authentication.');
[$status,$before]=aq_call($base,'ai-quality-status',$key);
aq_assert($status===200&&!empty($before['ok'])&&!empty($before['available'])&&count($before['days']??[])===7,'AI monitor read failed.');
$title='サンリオキャラクターズ ぬいぐるみポーチ ～ふわふわくまバージョン～ ★全4種セット';
$affiliate='https://a.r10.to/h8wRyT';
[$status,$generated]=aq_call($base,'product-groq-draft',$key,[
 'mode'=>'product','title'=>$title,'extendedProduct'=>true,'variantCount'=>3,
 'text'=>"商品情報\n資料：".$title."\n全４種セット",'links'=>[['kind'=>'rakuten','url'=>$affiliate]]
]);
aq_assert($status===200&&($generated['generation']??null)==='verified-rewrite'&&!empty($generated['drafts']),'Expected same verified product draft.');
foreach($generated['drafts'] as $draft)aq_assert(substr_count($draft['text']??'',$affiliate)===1&&str_ends_with($draft['text'],'#pr'),'Affiliate link or disclosure changed.');
[$status,$after]=aq_call($base,'ai-quality-status',$key);
aq_assert($status===200&&!empty($after['available']),'AI monitor read after product request failed.');
$old=$before['flows']['productVariants']??['counts'=>[]];$new=$after['flows']['productVariants']??['counts'=>[]];
aq_assert(($new['counts']['requests']??0)>=($old['counts']['requests']??0)+1,'AI request was not counted.');
$bucket=count($generated['drafts'])===3?'success':'partial';
aq_assert(($new['counts'][$bucket]??0)>=($old['counts'][$bucket]??0)+1,'Verified product result not categorized.');
if(!empty($generated['cached']))aq_assert(($new['counts']['cached']??0)>=($old['counts']['cached']??0)+1,'Cache reuse was not counted.');
echo 'AI quality endpoint: unauthorized 401; private 7-day status; verified '.count($generated['drafts']).'/3 product drafts recorded; cache '.(!empty($generated['cached'])?'yes':'no').".\n";
