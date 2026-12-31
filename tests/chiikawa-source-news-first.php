<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';
function news_test(bool $b,string $s):void{if(!$b)throw new RuntimeException($s);echo "$s OK\n";}
$now=new DateTimeImmutable('2026-12-31T10:00:00+09:00');
$movie='<title>『映画ちいかわ 人魚の島のひみつ』入場者特典</title><div id="item13"></div><section class="spitem__Box"><h3>第13弾 コマフィルム<br>［配布期間］1月1日(金)～1月22日(金)</h3><div class="item_photo"><img data-src="assets/img2/spitem/chi_nyupure-13.webp"><img data-src="assets/img2/spitem/chi_nyupure-14.webp"></div></section><div id="item14"></div><section class="spitem__Box"><h3>第14弾 レイヤーアクリルスタンド<br>［配布期間］1月23日(土)～2月5日(金)</h3><div class="item_photo"><img data-src="assets/img2/spitem/chi_nyupure-14.webp"></div></section>';
$rows=chii_movie_rows($movie,$now);
news_test(count($rows)===2,'two distinct verified movie rounds');
news_test($rows[0]['dateFacts']===['event_start'=>'2027-01-01','event_end'=>'2027-01-22'],'year rolls over by exact date and weekday');
news_test($rows[0]['images']===['https://chiikawa.toho-movie.jp/assets/img2/spitem/chi_nyupure-13.webp'],'other round artwork rejected');
$a=chii_row('movie',$rows[0]);$b=chii_row('movie',$rows[1]);news_test($a!==null&&$b!==null&&$a['key']!==$b['key'],'unique anchors survive collection');
news_test(chii_url('movie',CHII_MOVIE_SPECIAL.'#other')===''&&!chii_extra_image('movie','https://evil.test/assets/img2/spitem/chi_nyupure-13.webp'),'strict source and photo host');
news_test(chii_movie_date(1,1,'月',$now)===null,'inconsistent displayed weekday rejected');
$seven='<title>セブンイレブン×ちいかわ LINEスタンプラリー｜セブン‐イレブン</title><dl><dt>実施期間</dt><dd>2026年12月26日（土）～2027年1月4日（月）</dd><dt>おみくじ券開封期間</dt><dd>2027年1月1日（金）～2027年1月6日（水）</dd></dl><img src="/library/contents/cmp/ck2612/stamp/img/img_daikichi.png" alt="ちいかわ 賞品"><img src="https://evil.test/wrong.png" alt="ちいかわ 賞品">';
$r=chii_sej_stamp_row($seven,$now);news_test($r!==null&&$r['dateFacts']['event_start']==='2027-01-01'&&$r['dateFacts']['event_end']==='2027-01-06'&&str_contains($r['schedule'],'2027/01/04'),'separate draw and stamp deadlines');
news_test(count(chii_extra_photo_list('seven',chii_row('seven',$r)['item']))===1,'exact campaign photo registered');
news_test(chii_sej_stamp_row($seven,$now->modify('+8 days'))===null,'completed draw disappears');
$d=new DateTimeImmutable('2026-12-31',new DateTimeZone('Asia/Tokyo'));
news_test(chii_today_rank(['release'=>'2027-01-08','offerAvailable'=>false],$d)['kind']==='release_soon','verified coming soon date beyond 7 days becomes candidate');
news_test(chii_today_rank(['release'=>'2027-01-15'],$d)===null,'14 day horizon capped');
