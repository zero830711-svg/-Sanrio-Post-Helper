<?php
define('OTAOTA_TEST',true);
require __DIR__.'/../server/lolipop/otaota.php';
function ota_check($condition){if(!$condition)throw new RuntimeException('otaota test failed');}
foreach(['サンリオ','ハローキティ','クロミ','Sanrio','Hello Kitty','ポチャッコ','ウサハナ'] as $term)ota_check(ota_excluded('新商品 '.$term));
foreach(['ディズニー','ちいかわ','ポケモン','ぬい活'] as $term)ota_check(!ota_excluded($term));
ota_check(news_url('https://prtimes.jp.evil.example/main/html/rd/p/1.2.html')==='');
$source="\n\n出典：PR TIMES\nhttps://prtimes.jp/main/html/rd/p/000000001.000000001.html";
ota_check(post_ai_weight(str_repeat('あ',100).$source)<=280);
ota_check(post_ai_weight(str_repeat('あ',130))<=280);
ota_check(post_ai_weight(str_repeat('あ',130).$source)>280);
ota_check(post_ai_weight(str_repeat('あ',141))>280);
foreach(['ピングー 新商品','PINGU 新商品','shopping 新商品','おぱんちゅうさぎ 新商品','mofusand 新商品','モフサンド 新商品','Pokémonのグッズ','ディズニーの新作','リラックマの新商品','すみっコぐらしの新商品','うさぎのマスコット','他社のお知らせ'] as $term)ota_check(ota_topic($term)==='');
foreach(['ちいかわの新作','CHIIKAWA 新商品'] as $term)ota_check(ota_topic($term)==='chiikawa');
ota_check(ota_article_matches(['title'=>'ちいかわ 新商品','paragraphs'=>['ハチワレのマスコット']]));
ota_check(ota_article_matches(['title'=>'新商品','paragraphs'=>['ちいかわのハチワレをモチーフにした商品']]));
ota_check(!ota_article_matches(['title'=>'ポケモン 新商品','paragraphs'=>['ポケモンの新商品']]));
ota_check(!ota_article_matches(['title'=>'ちいかわ ゲーム配信開始']));
ota_check(!ota_article_matches(['title'=>'ちいかわ グッズ','paragraphs'=>['サンリオとのコラボ']]));
echo "Chiikawa filtering and URL checks passed\n";

$bandai='<ul id="productList"><li><a href="https://www.bandai.co.jp/candy/products/2026/4570117923098000.html"><img src="https://www.bandai.co.jp/candy/published/bnc_files/product/h78/000000486850hk-product-main.jpg"><span class="itemName">ちいかわ 缶バッジ</span></a></li><li><a href="https://www.bandai.co.jp/candy/products/2026/4570117923098001.html"><span class="itemName">サンリオ クロミ</span></a></li></ul>';
$rows=ota_manufacturer_rows($bandai,'bandai');ota_check(count($rows)===1&&$rows[0]['otaTopic']==='chiikawa'&&!isset($rows[0]['image'])&&str_starts_with($rows[0]['thumbnail'],'https://www.bandai.co.jp/'));
$arts='<a href="/items/item.html?n=Y904455"><p class="name">ちいかわ フィギュア</p></a><a href="/items/item.html?n=Y903304"><p class="name">ポケモン マスコット</p></a>';
$rows=ota_manufacturer_rows($arts,'takara');ota_check(count($rows)===1&&$rows[0]['otaTopic']==='chiikawa');

$bandaiHtml=file_get_contents(__DIR__.'/bandai-candy-detail.html');$bandaiHtml=preg_replace('~(<div class="itemDetailWrapper[\\s\\S]*?<h2[^>]*>).*?(</h2>)~u','$1ちいかわ の新商品$2',$bandaiHtml,1);$v=ota_bandai_parse($bandaiHtml,'https://www.bandai.co.jp/candy/products/2026/4570117934759000.html');ota_check(count($v['images'])>0&&str_contains($v['title'],'ちいかわ'));
$artsHtml=file_get_contents(__DIR__.'/arts-news-detail.html');$artsHtml=str_replace('2026年サンリオキャラクター大賞　キラキラツインチャーム','ちいかわ キラキラツインチャーム',$artsHtml);$v=ota_arts_parse($artsHtml,'https://www.takaratomy-arts.co.jp/items/item.html?n=Y111372');ota_check(count($v['images'])>0&&str_contains($v['title'],'ちいかわ'));

// The same manufacturer detail cannot be prepared if its title is unrelated.
try{ota_arts_parse(str_replace('ちいかわ キラキラツインチャーム','ポケモン キラキラツインチャーム',$artsHtml),'https://www.takaratomy-arts.co.jp/items/item.html?n=Y111372');$rejected=false;}catch(RuntimeException $e){$rejected=true;}
ota_check($rejected);

$now=strtotime('2026-12-19T10:00:00+09:00');
$fixture=['handle'=>'4571609413806','title'=>'ちいかわ マスコット','published_at'=>'2026-12-18T11:00:00+09:00','variants'=>[['price'=>'3080.00','available'=>false]],'images'=>[['src'=>'https://cdn.shopify.com/s/files/1/0626/7142/1681/files/sample.jpg?v=123']]];
$pre=array_replace($fixture,['handle'=>'4571609413806-01','title'=>'【予約・数量限定】ちいかわ マスコット【4月下旬より順次発送】','variants'=>[['price'=>'3080','available'=>true]]]);
$out=ota_market_rows([$fixture,$pre,array_replace($fixture,['handle'=>'too-old','published_at'=>'2026-10-18T11:00:00+09:00']),array_replace($fixture,['handle'=>'unrelated','title'=>'サンリオ クロミ']),array_replace($fixture,['handle'=>'../offsite'])],$now);
ota_check(count($out)===1&&$out[0]['url']==='https://chiikawamarket.jp/products/4571609413806-01'&&$out[0]['price']==='3,080円'&&str_contains($out[0]['schedule'],'予約')&&!str_contains($out[0]['title'],'4月'));
$out=ota_market_rows([array_replace($fixture,['images'=>[['src'=>'https://example.org/file.jpg']]])],$now);
ota_check($out[0]['image']===''&&$out[0]['schedule']==='');
echo "Official market freshness, safe links and duplicate listing checks passed\n";
$fixture['images']=[['src'=>'https://cdn.shopify.com/s/files/1/0626/7142/1681/files/first.jpg?v=123'],['src'=>'https://cdn.shopify.com/s/files/1/0626/7142/1681/files/second.webp?v=123'],['src'=>'https://cdn.shopify.com/s/files/1/0626/7142/1681/files/second.webp?v=123'],['src'=>'https://other.example/s/files/1/0626/7142/1681/files/bad.jpg']];
$out=ota_market_rows([$fixture],$now);
ota_check(count($out[0]['images'])===2&&$out[0]['image']===$out[0]['images'][0]);

$bulk=[];
for($i=0;$i<OTA_MARKET_PAGE_LIMIT+1;$i++){
 $bulk[]=array_replace($fixture,['handle'=>'market-fixture-'.$i,'title'=>'ちいかわ テスト商品'.$i]);
}
$expanded=ota_market_rows($bulk,$now);
ota_check(OTA_MARKET_PAGE_LIMIT===80&&count($expanded)===80&&in_array('https://chiikawamarket.jp/products/market-fixture-79',array_column($expanded,'url'),true));
ota_check(!in_array('https://chiikawamarket.jp/products/market-fixture-80',array_column($expanded,'url'),true));
echo "One official page retains up to 80 verified market listings without inferring release dates\n";
