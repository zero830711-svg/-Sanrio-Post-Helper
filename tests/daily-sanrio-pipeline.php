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
echo "Daily stock and exact affiliate validation passed\n";
