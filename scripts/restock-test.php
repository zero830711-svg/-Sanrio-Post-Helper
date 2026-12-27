<?php
define('RESTOCK_TEST',true);
require __DIR__.'/../server/lolipop/restock.php';
$asin='B012345678';
$offer=['isBuyBoxWinner'=>true,'condition'=>['value'=>'New'],'availability'=>['type'=>'IN_STOCK']];
$hit=fn($o)=>watchAmazonHit([['asin'=>$asin,'offersV2'=>['listings'=>[$o]]]],$asin);
assert($hit($offer));
assert(!$hit([]));
assert(!$hit(['availability'=>['type'=>'PREORDER']]+$offer));
assert(!$hit(['condition'=>['value'=>'Used']]+$offer));
assert(!$hit(['isBuyBoxWinner'=>false]+$offer));
$i=['availability'=>1,'itemCode'=>'shop:123','itemUrl'=>'https://item.rakuten.co.jp/shop/abc/'];
assert(watchRakutenHit([$i],'shop','abc'));
assert(!watchRakutenHit([$i],'shop','abcd'));
assert(!watchRakutenHit([['availability'=>0]+$i],'shop','abc'));
assert(!watchRakutenHit([['itemName'=>'予約商品']+$i],'shop','abc'));
$targets=fn($ids)=>watchTargets(['identity'=>json_encode([$ids,['https://amzn.to/example']])]);
assert($targets(['asin:'.$asin])===['asin:'.$asin]);
assert(!$targets(['asin:'.$asin,'asin:B123456789']));
assert(!$targets(['rakuten:shop:abc']));

assert(watchRakutenHit([['availability'=>0]+$i],'shop','abc',0));
assert(!watchRakutenHit([],'shop','abc',0));
assert(!watchRakutenHit([$i],'shop','abc',0));
