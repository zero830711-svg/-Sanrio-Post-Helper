<?php
declare(strict_types=1);
define('OTAOTA_TEST',true);
require_once __DIR__.'/../server/lolipop/otaota.php';
require_once __DIR__.'/../server/lolipop/chiikawa-source-events.php';
function chii_evt_assert(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}

$today=new DateTimeImmutable('2026-12-19T11:00:00+09:00');
$info=<<<'HTML'
<section>
 <article><h3><a href="p26/pus_ktsc/index.html">ちいかわPOP UP STORE 京都高島屋S.C.</a></h3><p>2026年12月23日(水)～2027年1月6日(水)</p><p>7階 催会場</p></article>
 <article><a href="./p26/pus_kisarazu/"><h3>ちいかわPOP UP STORE イオンモール木更津</h3><p>2026年12月16日(水)～12月27日(日)</p></a></article>
 <article><h3><a href="/p26/old/index.html">【終了】ちいかわPOP UP STORE</a></h3><p>2026年12月19日(土)～12月24日(木)</p></article>
 <article><h3><a href="https://example.com/p26/wrong/index.html">ちいかわPOP UP STORE 公式でない</a></h3><p>2026年12月20日(日)</p></article>
 <article><h3><a href="/p26/not-dated/index.html">ちいかわPOP UP STORE 日付なし</a></h3></article>
 <article><a href="/p26/multi/index.html"><h3>ちいかわクリニック</h3><p>2026年12月18日(金)～第1弾 2026年12月19日(土)～第2弾</p></a></article>
</section>
HTML;
$rows=chii_extra_info_rows($info,$today);
chii_evt_assert(count($rows)===2,'Unrelated, ended, undated and multi-round entries must be omitted');
chii_evt_assert($rows[0]['dateFacts']===['event_start'=>'2026-12-23','event_end'=>'2027-01-06'],'Explicit year boundary');
chii_evt_assert($rows[1]['dateFacts']['event_end']==='2026-12-27','Unambiguous same-calendar-year end');
chii_evt_assert(!isset($rows[0]['date'])&&!isset($rows[0]['dateFacts']['release']),'Held event is not published/released');
chii_evt_assert(chii_event_dates('2026年12月29日(火)～1月4日(月)')===[],'Do not infer a missing next year');
chii_evt_assert(chii_event_dates('2026年2月29日(日)')===[],'Invalid day');
try{chii_extra_info_rows('<title>Just a moment...</title>',$today);throw new LogicException('Challenge incorrectly accepted');}catch(RuntimeException $expected){}
$seven=<<<'HTML'
<ul class="link-img-list col3-01">
 <li><a href="/cmp/cck2609.html"><img alt="対象商品購入でちいかわグッズが当たる！" src="/official.jpg"></a></li>
 <li><a href="/cmp/ck2612.html"><p>セブン‐イレブン×ちいかわ</p></a></li>
 <li><a href="/cmp/ck2612.html">ちいかわ</a></li>
 <li><a href="https://example.com/cmp/nope.html">ちいかわ</a></li>
 <li><a href="/cmp/else.html">別キャラクターの景品</a></li>
</ul>
HTML;
$urls=chii_extra_seven_links($seven);
chii_evt_assert(count($urls)===2,'Campaign URL allowlist and dedup');
$page='<title>冬もちいかわとワクワクしよっ！キャンペーン！｜セブン‐イレブン</title>';
$date='<div><p class="term__ttl">実施期間</p><p class="term__date">2026年12月26日（土）～<span>2027年1月4日（月）</span></p></div>';
$single=chii_extra_seven_row($page.$date,$urls[1],$today);
chii_evt_assert($single['dateFacts']===['event_start'=>'2026-12-26','event_end'=>'2027-01-04'],'A single explicitly labelled campaign period');
$multi=chii_extra_seven_row($page.$date.'<div><p class="term__ttl">実施期間</p><p class="term__date">12月8日（火）〜12月21日（月）</p></div>',$urls[1],$today);
chii_evt_assert(!isset($multi['dateFacts'])&&!isset($multi['date']),'Campaign overview does not inherit a section date');
echo "Chiikawa Info and Seven-Eleven fixture checks passed.\n";
