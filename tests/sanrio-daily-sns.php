<?php
declare(strict_types=1);
require __DIR__.'/../scripts/prepare-sanrio-daily-sns.php';
function check_sns($ok,$msg){if(!$ok)throw new RuntimeException($msg);}
$now=time();$day=(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
$blog='https://sanrio-fan.site/sf-daily-product-0123456789abcdef0123/';
$item=['code'=>'sanrio:kitty','title'=>'ハローキティ マスコット','url'=>'https://item.rakuten.co.jp/sanrio/kitty/','image'=>'https://image.rakuten.co.jp/sanrio/cabinet/kitty.jpg','images'=>['https://image.rakuten.co.jp/sanrio/cabinet/kitty.jpg'],'affiliate'=>'https://hb.afl.rakuten.co.jp/hgc/test/?pc=kitty','blogUrl'=>$blog,'price'=>1200,'specs'=>['サイズ'=>'約10cm'],'checkedAt'=>gmdate('c',$now)];
$feed=['mode'=>'apply','day'=>$day,'items'=>[$item,array_replace($item,['blogUrl'=>null,'code'=>'sanrio:unpublished'])]];
$requests=0;
$mock=function($x)use(&$requests,$item,$blog){
 $requests++;check_sns($x['links']===[]&&$x['blogUrl']===$blog&&$x['variantCount']===3,'AI must only use blog');
 check_sns(!str_contains($x['text'],$item['affiliate'])&&!str_contains($x['text'],'1200')&&str_contains($x['text'],'約10cm'),'verified material only');
 return ['ok'=>true,'configured'=>true,'generation'=>'verified-rewrite','copyQuality'=>'fan-v3','drafts'=>array_map(static fn($v)=>['text'=>$v."\n".$blog."\n#pr"],['🎀 ハローキティ マスコット','💖 ハローキティのマスコット','✨ キティ マスコット'])];
};
$out=sd_prepare($feed,[],$mock,$now);check_sns($requests===1&&$out['snsAiCount']===1&&$out['snsPreparedCount']===1,'only published blog');
check_sns(!isset($out['items'][1]['snsPreparation']),'no unpublished draft');
$keep=$out['items'][0];unset($keep['snsPreparation']);check_sns($keep===$item,'all original info unchanged');
$feed['items'][0]['checkedAt']=gmdate('c',$now+300);$feed['items'][0]['price']=1300;
$re=sd_prepare($feed,$out,$mock,$now+300);check_sns($requests===1&&$re['items'][0]['snsPreparation']===$out['items'][0]['snsPreparation'],'same day cached, no fresh price in text');
$bad=function($x)use($blog){return ['ok'=>true,'configured'=>true,'generation'=>'verified-rewrite','copyQuality'=>'fan-v3','drafts'=>array_map(static fn($v)=>['text'=>$v."\n".$blog."\nhttps://a.r10.to/wrong\n#pr"],['新作','🛍️ 在庫あり','1,300円'])];};
$fallback=sd_prepare($feed,[],$bad,$now);check_sns($fallback['snsFallbackCount']===1&&$fallback['items'][0]['snsPreparation']['generation']==='safe-fallback','bad AI replaced with grounded fallback');
$re=sd_prepare($feed,$fallback,function(){throw new RuntimeException('must not retry');},$now);check_sns($re['items'][0]['snsPreparation']===$fallback['items'][0]['snsPreparation'],'fallback idempotence');
$compare=array_replace($item,['displayTitle'=>'サンリオのマスコット2点を比較','comparison'=>[['title'=>'キティのマスコット','price'=>1000],['title'=>'クロミのマスコット','price'=>1500]]]);
$m=sd_material($compare);check_sns(str_contains($m['input']['text'],'比較対象：2商品')&&str_contains($m['input']['text'],'クロミのマスコット')&&!str_contains($m['input']['text'],'10cm')&&!str_contains($m['input']['text'],'1500'),'comparison identities, no lead specs or price');
$wrong=$item;$wrong['blogUrl']='https://sanrio-fan.site/not-daily/';$r=sd_prepare(['mode'=>'apply','day'=>$day,'items'=>[$wrong]],[],$mock,$now);check_sns($r['snsPreparedCount']===0&&$requests===1,'no fake URL');
foreach(['在庫あり','新発売！','1200円','限定','https://a.r10.to/abcd','#pr'] as $unsafe){
 $d=$out['items'][0]['snsPreparation']['drafts'];$d[0]['text']=$unsafe."\n".$d[0]['text'];check_sns(sd_valid_drafts($d,$blog)===null,'unsafe rejected: '.$unsafe);
}
$empty=['mode'=>'apply','day'=>$day,'checkedAt'=>gmdate('c',$now+600),'items'=>[],'publishedCount'=>0];
$prior=$out;$prior['checkedAt']=gmdate('c',$now);$kept=sd_prepare($empty,$prior,$mock,$now+600);
check_sns($kept['snsRetainedCount']===1&&$kept['publishedCount']===1&&$kept['checkedAt']===$prior['checkedAt']&&$kept['items'][0]['retainedPrevious']&&$kept['items'][0]['snsPreparation']===$out['items'][0]['snsPreparation'],'temporary source miss retains published article and old AI');
$enriched=array_replace($item,['snsFacts'=>['デザイン：キティのリボン柄','限定・在庫あり'],'snsStyle'=>'design']);
$enrichedMaterial=sd_material($enriched);
check_sns(($enrichedMaterial['input']['style']??null)==='design'&&str_contains($enrichedMaterial['input']['text'],'キティのリボン柄')&&!str_contains($enrichedMaterial['input']['text'],'在庫あり'),'only exact product description and enum');
check_sns(!array_key_exists('style',sd_material(array_replace($compare,['snsStyle'=>'design']))['input']),'no lead-product style in comparison');
echo "Daily morning draft tests passed\n";
