<?php
declare(strict_types=1);
define('SPH_DAILY_TEST',true);
require __DIR__.'/../scripts/fetch-daily-sanrio.php';
$shop=LW_MARKET_SHOPS['sanrio'];
$url='https://item.rakuten.co.jp/sanrio/kitty/';
$row=['itemCode'=>'sanrio:kitty','itemName'=>'ハローキティ マスコット','availability'=>1,'itemUrl'=>$url,'itemPrice'=>1200,'itemCaption'=>'素材：ポリエステル','affiliateUrl'=>'https://hb.afl.rakuten.co.jp/hgc/12345678.12345678.12345678.12345678/?pc='.rawurlencode($url),'mediumImageUrls'=>[['imageUrl'=>'https://image.rakuten.co.jp/sanrio/cabinet/kitty.jpg?_ex=128x128']]];
function check_daily($test,$why){if(!$test)throw new RuntimeException($why);}
$x=daily_candidate($row,$shop,['ハローキティ']);check_daily($x&&$x['available']&&$x['affiliate']===$row['affiliateUrl']&&$x['shop']===$shop['name'],'available verified exact product');
foreach(['availability'=>0,'itemCode'=>'different:wrong','itemName'=>'中古 ハローキティ マスコット','affiliateUrl'=>str_replace('kitty','other',$row['affiliateUrl']),'mediumImageUrls'=>[['imageUrl'=>'https://image.rakuten.co.jp/another/cabinet/kitty.jpg']]] as $field=>$value){
 $bad=array_replace($row,[$field=>$value]);check_daily(daily_candidate($bad,$shop,['ハローキティ'])===null,'Rejected: '.$field);
}
$internal=$row;$internal['itemCode']='sanrio:10012345';check_daily(daily_candidate($internal,$shop,['ハローキティ'])!==null,'API item code can differ from public URL slug');
$missing=$row;unset($missing['availability']);check_daily(daily_candidate($missing,$shop,['ハローキティ'])===null,'Missing availability without filter rejected');
$reject=[];check_daily(daily_candidate($missing,$shop,['ハローキティ'],true,$reject)!==null,'API availability=1 filter accepted');
$description="デザイン：キティのリボン柄\nバッグに取り付けられます。\n他の商品を収納できます。\n限定・在庫あり\n素材：ポリエステル\nhttps://example.org デザイン：赤色\n注意：撮影小物は別売です。";
$described=array_replace($row,['itemCaption'=>$description]);$good=daily_candidate($described,$shop,['ハローキティ']);
check_daily($good['snsFacts']===['デザイン：キティのリボン柄','バッグに取り付けられます'],'factual same-item snippets only');
check_daily(sp_copy_exact_facts(['items'=>[$described]],$row['itemCode'],$url)===$good['snsFacts'],'exact product description');
check_daily(sp_copy_exact_facts(['items'=>[$described]],'sanrio:other',$url)===[],'wrong-code description rejected');
check_daily(sp_copy_exact_facts(['items'=>[$described]],$row['itemCode'],'https://item.rakuten.co.jp/sanrio/other/')===[],'wrong-URL description rejected');
check_daily(count(daily_shops())===7,'Seven verified official shops');
foreach(['casmin','cocobeaumo','sun-star','marushin-onlineshop'] as $code){
 $new=json_decode(str_replace('sanrio',$code,json_encode($row,JSON_UNESCAPED_UNICODE)),true);
 check_daily(daily_candidate($new,daily_shops()[$code],['ハローキティ'])!==null,'Official shop exact item: '.$code);
 check_daily(daily_candidate($new,$shop,['ハローキティ'])===null,'Cross-shop item rejected');
}
echo "Daily stock and exact affiliate validation passed\n";
