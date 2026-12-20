<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';

function expectYz(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
$body='<h1 class="cc9090-hero__title">9090 × ちいかわ 第二弾コラボコレクション販売決定</h1>
<section id="cc9090-online"><dl>
<div><dt>発売日時</dt><dd>2027/1/8(金) 午前11:00〜(日本時間)</dd></div>
<div><dt>販売方法</dt><dd>アパレル：通常販売（なくなり次第終了予定）<br>グッズ：全商品受注販売</dd></div>
<div><dt>受注期間</dt><dd>グッズ：2027年1月8日(金)〜2027年2月28日(日)</dd></div>
<div><dt>発送予定</dt><dd>グッズ（受注）：2027年7月下旬</dd></div>
</dl></section>
<section id="cc9090-items"><h3>APPAREL</h3><h3>GOODS</h3></section>
<section id="cc9090-entry">1次抽選　2026年12月15日(火)</section>';
$tz=new DateTimeZone('Asia/Tokyo');
$now=new DateTimeImmutable('2026-12-20',$tz);
$rows=chii_yz_goods_rows($body,$now);
expectYz(count($rows)===1&&chii_row('yz_goods',$rows[0])!==null,'One validated official goods offer.');
expectYz($rows[0]['dateFacts']===['reservation'=>'2027-01-08'],'Do not conflate reservation with release, delivery or venue deadlines.');
expectYz(str_contains($rows[0]['schedule'],'11:00（日本時間）〜2027/02/28'),'Explicit JST launch and end date without invented end time.');
expectYz(!str_contains($rows[0]['title'],'アパレル')&&!isset($rows[0]['offerAvailable']),'No apparel or inferred availability.');
expectYz(chii_storage_source('yz_goods')==='yz_goods'&&chii_url('yz_goods',CHII_YZ_GOODS_URL)===CHII_YZ_GOODS_URL,'Stable DB key and exact official URL.');
expectYz(!chii_url('yz_goods',CHII_YZ_GOODS_URL.'?affiliate=abc'),'URL query not allowed.');
expectYz(chii_yz_goods_rows($body,new DateTimeImmutable('2027-03-01',$tz))===[],'Past window disappears.');
expectYz(!str_contains(chii_yz_goods_rows(str_replace('2027/1/8(金)','2027/1/9(土)',$body),$now)[0]['schedule'],'11:00'),'Time must have same explicit date as the goods order.');
foreach(['2027年2月28日(日)'=>'2027年2月30日(火)','全商品受注販売'=>'通常販売','<h3>GOODS</h3>'=>'','第' =>'延期：第'] as $a=>$b){
 try{$out=chii_yz_goods_rows(str_replace($a,$b,$body),$now);}catch(RuntimeException $e){continue;}
 expectYz($out===[],'Reject unknown/invalid goods dates, method or postponed page.');
}
echo "YZ STORE tests passed.\n";
