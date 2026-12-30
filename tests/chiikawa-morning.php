<?php
declare(strict_types=1);
define('CM_RUNNER_TEST',true);
require __DIR__.'/../scripts/prepare-chiikawa-morning.php';
function cm_test(bool $ok,string $name):void{if(!$ok)throw new RuntimeException($name);echo "$name OK\n";}
$now=time();$day=cm_day($now);$url='https://item.rakuten.co.jp/casmin/lip/';$affiliate='https://hb.afl.rakuten.co.jp/hgc/test/?pc='.rawurlencode($url);$photo='https://thumbnail.image.rakuten.co.jp/@0_mall/casmin/cabinet/lip.jpg?_ex=128x128';
$raw=['url'=>$url,'title'=>'スケーター ちいかわ リップクリーム うさぎ ワセリン 配合 ギフト プレゼント','image'=>$photo,'affiliate'=>$affiliate,'code'=>'casmin:lip','maker'=>'スケーター','price'=>767,'inStock'=>true];
$rows=cm_stock_rows('rakuten',['checkedAt'=>$now,'items'=>[$raw]],[],$now);
cm_test(count($rows)===1&&$rows[0]['payload']['title']==='ちいかわ うさぎ リップクリーム'&&$rows[0]['payload']['lines']===['ワセリン配合'],'compact exact item name/specs');
cm_test($rows[0]['affiliate']===$affiliate,'affiliate unchanged');
cm_test(!cm_stock_rows('rakuten',['checkedAt'=>$now-7201,'items'=>[$raw]],[],$now),'expired stock excluded');
cm_test(!cm_stock_rows('rakuten',['checkedAt'=>$now,'items'=>[array_replace($raw,['inStock'=>false])]],[],$now),'sold-out excluded');
$state=cm_state([['item'=>['url'=>$url],'state'=>'done','time'=>$now*1000]]);
cm_test(!cm_stock_rows('rakuten',['checkedAt'=>$now,'items'=>[$raw]],$state,$now),'posted item excluded');
cm_test(cm_original('rakuten',$photo)==='https://image.rakuten.co.jp/casmin/cabinet/lip.jpg','only exact image size resolved');
$official=cm_official_rows(['candidates'=>[['item'=>['url'=>'https://chiikawamarket.jp/products/test','title'=>'ちいかわ マスコット','image'=>'https://cdn.shopify.com/s/files/1/0626/7142/1681/files/test.jpg','market'=>true,'dailyKey'=>'market:test','source'=>'ちいかわマーケット'],'facts'=>['release'=>$day]]]],[]);
cm_test(count($official)===1&&$official[0]['payload']['dates']['release']===$day,'official date verified source carried');
cm_test(cm_order($official,$rows)[0]['kind']==='official','official first');
$draft=cm_drafts($rows[0],['drafts'=>[['text'=>'https://bad.example #ちいかわ']]]);
cm_test($draft['generation']==='fallback'&&str_contains($draft['drafts'][0],'ワセリン配合'),'untrusted invalid model result fallback');
$d=['asOf'=>$day,'preparedAt'=>$now,'items'=>[array_intersect_key($rows[0],array_flip(['kind','provider','url','title','image','affiliate','price','checkedAt']))+['width'=>1000,'height'=>1000]+$draft]];
cm_test(cm_validate($d,$now),'valid prepared cache');
$d['items'][0]['width']=100;$d['items'][0]['height']=100;cm_test(!cm_validate($d,$now),'small photos not ready');
echo "Chiikawa morning tests passed\n";
