<?php
declare(strict_types=1);
define("SPH_NEWS_TEST",true);
require_once __DIR__.'/../server/lolipop/news.php';
require_once __DIR__.'/../server/lolipop/chiikawa-source-more-events.php';
$now=new DateTimeImmutable('2026-12-19',new DateTimeZone('Asia/Tokyo'));
function more_check(bool $ok,string $reason):void{if(!$ok)throw new RuntimeException($reason);}
$park=<<<HTML
<div class="news_newsItem__a"><div class="news_newsItemDate__b">2026.12.08</div><a class="news_newsItemLink__c" href="/news/3d0vlu8v1egb/">12月26日(土)より開催✨ グリーティングエリアに新キャラクターが登場！</a></div>
<div class="news_newsItem__a"><div class="news_newsItemDate__b">2026.12.03</div><a class="news_newsItemLink__c" href="/news/62d_8modez/">販売終了商品のお知らせ</a></div>
HTML;
$p=chii_more_park_rows($park,$now);
more_check(count($p)===1&&$p[0]['dateFacts']===['announced'=>'2026-12-08'],'only publication date without corroboration');
$p=chii_more_event_context($p[0],'2026年12月26日(土)より開催。前半 2026年12月26日〜2027年3月31日');
more_check($p['dateFacts']===['announced'=>'2026-12-08','event_start'=>'2026-12-26'],'not a first-wave end');
$rss=<<<XML
<rss xmlns:content="http://purl.org/rss/1.0/modules/content/" version="2.0"><channel><item>
<title>京都伏見店 12月25日(金)～2027年1月11日(月)入店予約実施のお知らせ</title>
<link>https://www.chiikawamogumogu.jp/2026/12/04/post-2857/</link><pubDate>Fri, 04 Dec 2026 03:00:45 +0000</pubDate>
<content:encoded><![CDATA[<p>2026年12月25日(金)〜2027年1月11日(月)の入店を対象とします。</p>]]></content:encoded>
</item><item><title>限定グッズ</title><link>https://example.com/2026/12/04/post-9999/</link><pubDate>Fri, 04 Dec 2026 03:00:45 +0000</pubDate></item></channel></rss>
XML;
$m=chii_more_mogu_rows($rss,$now);
more_check(count($m)===1&&$m[0]['dateFacts']===['announced'=>'2026-12-04','event_start'=>'2026-12-25','event_end'=>'2027-01-11'],'official admission and host whitelist');
more_check(str_starts_with($m[0]['schedule'],'入店予約対象日'),'admission dates are not booking-open dates');
more_check(chii_more_event_iso('2026.02.31')==='','calendar validation');
echo "more official event fixtures passed\n";
$notice=['title'=>'鎌倉店 事前入店予約のスケジュールについて','url'=>'https://www.chiikawamogumogu.jp/2026/12/10/post-2908/','dateFacts'=>['announced'=>'2026-12-10']];
$periods='○2026年12月28日（月）～2027年1月3日（日）のご入店 抽選申込み受付期間：12月14日（月）18：00～12月17日（木）18：00
○2027年1月4日（月）～1月11日（月）のご入店 抽選申込み受付期間：12月21日（月）18：00～12月24日（木）18：00';
$booking=chii_mogu_booking_context($notice,$periods,$now);
more_check($booking['dateFacts']===['announced'=>'2026-12-10','admission'=>'2026-12-21','booking_deadline'=>'2026-12-24'],'active or next window, with admission dates separate');
more_check($booking['bookingDeadlineAt']==='2026-12-24T18:00:00+09:00'&&str_contains($booking['schedule'],'入店対象：2027/1/4〜2027/1/11'),'includes the official time and target dates');
more_check(chii_mogu_booking_context($notice,$periods,new DateTimeImmutable('2026-12-24 18:00:00',$now->getTimezone()))['offerAvailable']===false,'closed at official cutoff');
more_check(chii_mogu_booking_context($notice,'12月24日 18:00頃に抽選の結果を発表',$now)===$notice,'no unlabelled booking deadlines');
more_check(chii_mogu_booking_context($notice,$periods.' 入店予約を中止',$now)===$notice,'no actionable windows after a cancellation notice');
echo "Timed reservation window fixtures passed\n";
