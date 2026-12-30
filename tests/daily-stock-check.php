<?php
declare(strict_types=1);
define('SPH_DAILY_STOCK_TEST',true);require __DIR__.'/../server/lolipop/daily-stock-check.php';
function ds_assert($v,$m){if(!$v)throw new RuntimeException($m);}
$raw=['url'=>'https://item.rakuten.co.jp/sanrio/kitty/','code'=>'sanrio:100023'];
$t=ds_target($raw);ds_assert($t!==null,'real URL and matching store code');
foreach(['https://example.com/sanrio/kitty/','https://item.rakuten.co.jp/sanrio/kitty/?variantId=2','https://item.rakuten.co.jp/sanrio/kitty/#a','https://item.rakuten.co.jp/foreign/kitty/'] as $bad)ds_assert(ds_target(['url'=>$bad])===null,'unsafe destination');
ds_assert(ds_target(['url'=>$raw['url'],'code'=>'gourmandise:100023'])===null,'cross shop code');
$row=['itemUrl'=>$raw['url'],'itemCode'=>$raw['code'],'shopCode'=>'sanrio','itemName'=>'キティ ポーチ','availability'=>1,'itemPrice'=>1200];
$check=fn($r)=>ds_result($t,['items'=>$r],42);
ds_assert($check([$row])===['url'=>$raw['url'],'status'=>'in_stock','price'=>1200,'checkedAt'=>42],'exact available');
ds_assert($check([array_replace($row,['availability'=>0])])['status']==='out_of_stock','exact out of stock');
ds_assert($check([array_replace($row,['itemName'=>'予約 キティ ポーチ'])])['status']==='unknown','reservation not ready');
ds_assert($check([array_replace($row,['itemPrice'=>null])])['status']==='unknown','missing price unknown');
ds_assert($check([array_replace($row,['itemCode'=>'sanrio:999'])])['status']==='unknown','other code unknown');
ds_assert($check([array_replace($row,['itemUrl'=>'https://item.rakuten.co.jp/sanrio/other/'])])['status']==='unknown','other product unknown');
ds_assert($check([$row,$row])['status']==='unknown','ambiguous duplicates unknown');
ds_assert($check([])['status']==='unknown','empty search not OOS');
$partner=['url'=>'https://item.rakuten.co.jp/sanrio/other/'];
$result=ds_check([$raw,$partner],[],fn($t,$settings)=>$t['url']===$raw['url']?ds_result($t,['items'=>[$row]],42):throw new RuntimeException('network'));
ds_assert(count($result)===2&&$result[0]['status']==='in_stock'&&$result[1]['status']==='unknown','comparison checks independent, error isolated');
try{ds_check([$raw,$raw],[],fn()=>[]);throw new RuntimeException('duplicate target accepted');}catch(InvalidArgumentException){}
echo "Daily exact stock checks passed.\n";
