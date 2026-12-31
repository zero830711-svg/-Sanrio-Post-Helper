<?php
// Live authenticated check of the reported product, without posting or clicking its affiliate link.
define('SPH_NEWS_TEST',true);require __DIR__.'/../server/lolipop/news.php';
$config=require $argv[1];$key=(string)($config['sync_key']??'');
if(!$key)throw new RuntimeException('Synchronization is not configured.');
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/news.php';
$ch=curl_init($base.'?action=product-copy-status');curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>15]);curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_RESPONSE_CODE);curl_close($ch);
if($status!==401)throw new RuntimeException('Endpoint authentication regression.');
$title='サンリオキャラクターズ ぬいぐるみポーチ ～ふわふわくまバージョン～ ★全4種セット';
$affiliate='https://a.r10.to/h8wRyT';
$input=['mode'=>'product','title'=>$title,'extendedProduct'=>true,'variantCount'=>3,'text'=>"商品情報\n資料：".$title."\n全４種セット",'links'=>[['kind'=>'rakuten','url'=>$affiliate]]];
$ch=curl_init($base.'?action=product-groq-draft');curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_TIMEOUT=>95,CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($input,JSON_UNESCAPED_UNICODE),CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Origin: https://zero830711-svg.github.io','Content-Type: application/json']]);$raw=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_RESPONSE_CODE);curl_close($ch);
$d=json_decode((string)$raw,true);if($status!==200||($d['generation']??null)!=='verified-rewrite'||($d['reliability']??null)!=='evidence-id-v1'||empty($d['drafts']))throw new RuntimeException('Live reported product generation failed: HTTP '.$status.' '.($d['error']??'invalid reply'));
foreach($d['drafts'] as $draft){
 $text=$draft['text']??'';if(substr_count($text,$affiliate)!==1||!str_ends_with($text,'#pr')||preg_match('/限定|新発売|大人気|再入荷|500円|在庫あり/u',$text)||array_diff(news_number_values($draft['body']),news_number_values($input['text'])))throw new RuntimeException('Generated text failed independent smoke assertions.');
 echo 'Verified draft slot '.$draft['slot'].': '.mb_strlen($draft['body'])." characters; original affiliate retained\n";
}
echo 'Live screenshot product: '.count($d['drafts']).'/3 independently approved drafts; retry '.(!empty($d['repaired'])?'yes':'no').'; cache '.(!empty($d['cached'])?'yes':'no')."\n";
