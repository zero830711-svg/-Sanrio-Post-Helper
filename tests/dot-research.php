<?php
define('SPH_DOT_RESEARCH_TEST',true);
require __DIR__.'/../server/lolipop/dot-research.php';
function check($x,string $s):void{if(!$x)throw new RuntimeException($s);}
function rejects(callable $fn):void{try{$fn();}catch(InvalidArgumentException){return;}throw new RuntimeException('expected rejection');}
$base=['ip'=>'chiikawa','title'=>'ちいかわ テスト候補','maker'=>'メーカー','sourceUrls'=>['https://example.com/product'],'jans'=>['4518731026665'],'foundAt'=>'2027-01-01 20:45 JST','state'=>'watch','priority'=>'A'];
$a=dr_item($base);check($a['state']==='watch'&&$a['imageState']==='unverified','default');
rejects(fn()=>dr_item(array_replace($base,['ip'=>'bad'])));
rejects(fn()=>dr_item(array_replace($base,['sourceUrls'=>['http://example.com/']])));
rejects(fn()=>dr_item(array_replace($base,['sourceUrls'=>['https://localhost/secret']])));
rejects(fn()=>dr_item(array_replace($base,['sourceUrls'=>['https://user@example.com/']])));
rejects(fn()=>dr_item(array_replace($base,['sourceUrls'=>['https://example.com/"bad']])));
rejects(fn()=>dr_item(array_replace($base,['jans'=>['4518731026664']])));
rejects(fn()=>dr_item(array_replace($base,['state'=>'ready'])));
$b=dr_item(array_replace($base,['title'=>'異なる表記','sourceUrls'=>['https://shop.example.com/new'],'state'=>'ready','imageState'=>'verified','imageUrls'=>['https://img.example.com/one.jpg'],'price'=>'600円','amazonUrl'=>'https://www.amazon.co.jp/dp/B0TEST1234']));
check(dr_match($a,$b),'JAN dedup');
check(!dr_match($a,dr_item(array_replace($base,['ip'=>'sanrio']))),'separate IP');
$c=dr_merge($a+[],$b);check($c['foundAt']===$a['foundAt']&&count($c['sourceUrls'])===2&&$c['imageState']==='verified'&&$c['state']==='ready','merge');
check(dr_material($a)!==dr_material($c),'material change');
check(dr_material($c)===dr_material(dr_merge($c,$b)),'duplicate');
check(dr_merge($c,dr_item(array_replace($base,['amazonUrl'=>'https://www.amazon.co.jp/dp/OTHER'])))['amazonUrl']===$c['amazonUrl'],'existing URL preserved');
check(dr_auth('bad','sync')===[false,false]&&dr_auth('sync','sync')===[false,true],'auth');
echo "Dot research validation, scope, JAN dedup, ready photo, URL retention and idempotence passed.\n";
