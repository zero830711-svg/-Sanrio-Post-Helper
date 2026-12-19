<?php
declare(strict_types=1);
define('OTAOTA_TEST',true);
require __DIR__.'/../server/lolipop/otaota.php';
require_once __DIR__.'/../server/lolipop/chiikawa-source-makers.php';
function expectMaker(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
$kurl='https://kitan.jp/products/fixture/';
$khtml='<ul><li class="c-productBox__item"><a href="'.$kurl.'">a</a></li><li class="c-productBox__item"><a href="https://absent.example/products/fixture/">b</a></li></ul>';
expectMaker(chii_kitan_catalog_urls($khtml)===[$kurl],'official Kitan item URL only');
$khtml='<div class="c-productDetail"><h2 class="c-productDetail__title">ちいかわ ラバーマスコット</h2><dl><dt>発売日</dt><dd>2026年12月下旬</dd></dl><dl><dt>価格</dt><dd>1回400円　全8種</dd></dl></div>';
$k=chii_kitan_detail_row($khtml,$kurl);
expectMaker($k['dateFacts']===['release'=>'2026-12/下旬']&&$k['date']===''&&$k['price']==='400円'&&!isset($k['verifiedJan']),'release window; per-play price; no inferred date or JAN');
expectMaker(chii_maker_period('2026年2月30日')===''&&chii_maker_period('2026年12月25日（金）')==='2026-12-25','strict exact dates');
$e=chii_ensky_catalog_rows(json_encode(['items'=>[
 ['character'=>'ちいかわ','title'=>'ちいかわ フィギュア','url'=>'/item/12345.html','price'=>'770','txt'=>'4970381933296'],
 ['character'=>'ちいかわ','title'=>'サンリオ ちいかわ','url'=>'/item/12346.html'],
 ['character'=>'ちいかわ','title'=>'ちいかわ フィギュア２','url'=>'https://example.com/a'],
 ['character'=>'ちいかわ風','title'=>'ちいかわ フィギュア３','url'=>'/item/12347.html']
]],JSON_THROW_ON_ERROR));
expectMaker(count($e)===1&&$e[0]['price']==='770円'&&$e[0]['dateFacts']===[]&&!isset($e[0]['verifiedJan']),'retain only official indexed Chiikawa product; no inferred date or JAN');
$ehtml='<h2 class="itemtit mb25 corner">ちいかわ フィギュア</h2><div class="item_contents"><ul class="item_status clearfix"><li>予約品</li><li>再販</li></ul><table><tr><th>商品コード</th><td>4970381933296</td></tr></table>※発売日は変更になる場合があります</div>';
$detail=chii_ensky_detail_row($ehtml,$e[0]);
expectMaker($detail&&$detail['schedule']==='再販予約掲載（発売日未掲載）'&&!isset($detail['verifiedJan'])&&$detail['dateFacts']===[],'generic code does not establish JAN; no inferred release or reservation date');
expectMaker(chii_ensky_detail_row(str_replace('ちいかわ フィギュア','ちいかわ 別商品',$ehtml),$e[0])===null,'wrong URL/title mismatch');
$detail=chii_ensky_detail_row(str_replace('商品コード','JANコード',$ehtml),$e[0]);
expectMaker($detail['verifiedJan']==='4970381933296','explicitly labelled JAN');
echo "Chiikawa Kitan/Ensky fixtures passed\n";
