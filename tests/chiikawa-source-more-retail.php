<?php
declare(strict_types=1);
define('OTAOTA_TEST',true);
require_once __DIR__.'/../server/lolipop/otaota.php';
require_once __DIR__.'/../server/lolipop/chiikawa-source-more-retail.php';

function retail_test(bool $ok,string $label):void{
 if(!$ok)throw new RuntimeException($label);
}
$now=new DateTimeImmutable('2026-12-19',new DateTimeZone('Asia/Tokyo'));
$urls=chii_retail_index(<<<'HTML'
<h1>今週の新商品</h1>
<a href="/goods/charakuji/4754152"><span class="ly-mod-infoset3-ttl">アニメちいかわ ヤーッ!!グミ</span><img src="/content/dam/family/goods/4754152.jpg"/></a>
<a href="/goods/charakuji/1234567.html">ハローキティ グミ</a>
<a href="/goods/charakuji/1234568.html">ちいかわとサンリオ</a>
<a href="https://www.family.co.jp.evil.invalid/goods/charakuji/1234569.html">ちいかわ 偽ページ</a>
HTML,'family','goods/newgoods.html');
$u='https://www.family.co.jp/goods/charakuji/4754152.html';
retail_test(array_keys($urls)===[$u],'FamilyMart exact URL and campaign filters');
$row=chii_retail_row(<<<'HTML'
<head><meta property="og:image" content="https://www.family.co.jp/content/dam/family/goods/4754152.jpg"></head>
<main><h1>アニメちいかわ ヤーッ!!グミ</h1><ul><li>発売日：2026年12月21日（月）午後から順次発売</li></ul><p>※本商品のご予約、店舗でのお取り置き販売は実施しておりません。</p></main>
HTML,$u,'family',$urls[$u],$now);
retail_test(($row['dateFacts']['release']??'')==='2026-12-21','Only explicit release dates, not stock');
retail_test(str_contains($row['schedule'],'午後から順次発売')&&str_contains($row['schedule'],'予約・取り置きなし'),'Explicit retailer conditions retained');
retail_test(($row['date']??null)==='','Do not invent publication date');
retail_test(($row['thumbnail']??'')==='https://www.family.co.jp/content/dam/family/goods/4754152.jpg','Verified official photo');
$retailInvalid=chii_retail_row('<h1>鬼滅の刃</h1><li>発売日：2026年12月21日</li>',$u,'family',$urls[$u],$now);
retail_test($retailInvalid===null,'Does not trust index when detail title is unrelated');
$l='https://www.lawson.co.jp/lab/entertainment/art/20261218_toychiikawa.html';
$urls=chii_retail_index('<a href="/lab/entertainment/art/20261218_toychiikawa.html"><time>2026.12.18</time><p class="lab_top_title_article">ちいかわ グッズ発売のお知らせ</p></a>','lawson','lab/entertainment/index.html');
$row=chii_retail_row('<h1>ちいかわ グッズ発売のお知らせ</h1><p>12月25日より発売</p>',$l,'lawson',$urls[$l],$now);
retail_test(($row['date']??'')==='2026-12-18'&&($row['dateFacts']['announced']??'')==='2026-12-18'&&!isset($row['dateFacts']['release']),'Lawson publication date is not a release date');
retail_test(chii_retail_row('<h1>ちいかわ 商品</h1>',$l,'lawson',['date'=>'2025-12-18'],$now)===null,'Do not bring back old articles');
retail_test(chii_retail_img('https://www.family.co.jp/etc/designs/family/component/img/og_image.jpg','family')==='','Reject store logo');
try{chii_retail_index('<h1>Access Denied</h1>','family','goods/newgoods.html');throw new LogicException('expected parse failure');}catch(RuntimeException $e){}
echo "Retail source tests passed.\n";
