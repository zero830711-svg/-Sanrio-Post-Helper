<?php
declare(strict_types=1);
define('SPH_NEWS_TEST',true);
require_once __DIR__.'/../server/lolipop/news.php';
require_once __DIR__.'/../server/lolipop/chiikawa-source-next-venues.php';
$now=new DateTimeImmutable('2026-12-19',new DateTimeZone('Asia/Tokyo'));
$cfg=chii_next_venue_configs();
function next_venue_check(bool $ok,string $why):void{if(!$ok)throw new RuntimeException($why);}
$ky=<<<HTML
<main><div class="detail_wrap"><h2>ちいかわ POP UP STORE</h2><p>■12月23日(水)～2027年1月6日(水)<br>■7階 催会場</p><p>2026年12月23日(水)～12月27日(日)は整理券が必要です。</p></div></main>
HTML;
$so=<<<HTML
<meta property="og:image" content="https://static.wixstatic.com/media/4fd7f2_37b6fe52aa4d47eda5ac8a2e09cd185f~mv2.jpg/v1/fill/w_1040,h_1040/x.jpg">
<main><h1>ちいかわ POP UP STORE</h1><p>■2026年12月18日（金）～2027年1月12日（火）<br>■7階＝催事場</p></main>
HTML;
$k=chii_next_venue_row('takashimaya_kyoto',$cfg['takashimaya_kyoto']['seed'],$ky,$now);
$s=chii_next_venue_row('sogo_omiya',$cfg['sogo_omiya']['seed'],$so,$now);
next_venue_check($k['dateFacts']===['event_start'=>'2026-12-23','event_end'=>'2027-01-06'],'Kyoto confirmed exact cross-year event, not admission window');
next_venue_check($s['dateFacts']===['event_start'=>'2026-12-18','event_end'=>'2027-01-12'],'Sogo confirmed exact cross-year event');
next_venue_check($s['image']==='https://static.wixstatic.com/media/4fd7f2_37b6fe52aa4d47eda5ac8a2e09cd185f~mv2.jpg','strict OG image');
next_venue_check(chii_next_venue_facts('■12月23日(水)～2027年1月6日(水)','')===[],'never infer missing start year alone');
next_venue_check(chii_next_venue_facts('■2026年12月18日（木）～2027年1月12日（火）','')===[],'reject wrong weekday');
next_venue_check(chii_next_venue_row('sogo_omiya',$cfg['sogo_omiya']['seed'],$so,$now->modify('+2 months'))===null,'expired');
next_venue_check(chii_next_venue_url('sogo_omiya','https://www.sogo-seibu.jp/other/topics/chiikawa-2612')==='','no other venues');
$index='<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://www.sogo-seibu.jp/omiya/dynamic-topics_p_882dd034_53bd_4c14_875c_f2f19d01943a_0_5000-sitemap.xml</loc></sitemap></sitemapindex>';
next_venue_check(str_contains(chii_next_sogo_sitemap($index),'dynamic-topics'),'official store sitemap discovery');
$topics='<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://www.sogo-seibu.jp/omiya/topics/chiikawa-2612</loc><lastmod>2026-12-14</lastmod></url><url><loc>https://www.sogo-seibu.jp/omiya/topics/chiikawa2512</loc><lastmod>2026-07-09</lastmod></url><url><loc>https://www.sogo-seibu.jp/omiya/topics/other-2612</loc><lastmod>2026-12-14</lastmod></url></urlset>';
next_venue_check(chii_next_sogo_topic_urls($topics,$now)===[$cfg['sogo_omiya']['seed']],'restrict sitemap to recent exact Chiikawa notices');
echo "official venue fixtures passed\n";

if(chii_venue_admission_start('入場整理券の受付開始：2026年12月20日 10:00','2027-01-06')!=='2026-12-20')throw new RuntimeException('Verified ticket start not retained');
if(chii_venue_admission_start('2026年12月23日～27日は入場整理券が必要です。','2027-01-06')!=='')throw new RuntimeException('Ticket-required dates are not the opening');
if(chii_venue_admission_start('入場整理券受付開始：12月20日 10:00','2027-01-06')!=='')throw new RuntimeException('Unstated year must not be guessed');
if(chii_venue_admission_start('入場整理券受付開始：2026年12月20日 入店チケット受付開始：2026年12月21日','2027-01-06')!=='')throw new RuntimeException('Different ticket waves cannot be reduced to one date');
