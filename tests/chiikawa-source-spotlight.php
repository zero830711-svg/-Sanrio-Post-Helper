<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';
function spot_expect($pass){if(!$pass)throw new RuntimeException('Spotlight fixture failed');}
$now=new DateTimeImmutable('2026-12-24 23:00:00',new DateTimeZone('Asia/Tokyo'));
$url='https://www.atpress.ne.jp/news/655321';
$links=chii_ccp_press_links('<a href="/news/655321"><h3>ちいかわ ライト</h3><p>株式会社シー・シー・ピー</p></a><a href="/news/123456"><h3>お掃除用品</h3><p>株式会社シー・シー・ピー</p></a>');
spot_expect(array_keys($links)===[$url]);
$c=chii_ccp_press_row('<h1>ちいかわ むちゃでかシリコンライト 3種を新発売</h1><span id="published-at">2026年12月23日 10:00</span><div id="news_body_block">株式会社シー・シー・ピー。各12,800円 税込。2026年12月23日(水)よりCCP公式オンラインストアで予約を開始、2026年12月下旬より順次発売します。<img src="/releases/655321/LL_img_655321_1.jpg?format=webp"/><img src="https://example.com/unrelated.png"/></div>',$url,$now);
spot_expect($c['dateFacts']['announced']==='2026-12-23'&&$c['dateFacts']['reservation']==='2026-12-23'&&$c['dateFacts']['release']==='2026-12/下旬');
spot_expect($c['price']==='12,800円'&&count($c['images'])===1&&chii_row('ccp',$c)!==null);
$atom='<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><title>ちいかわ HAPPY BIRTHDAYうさぎ</title><link rel="alternate" href="https://odm-shop.talking.design/blogs/news/ck-usagi-hbd-2026"/><published>2026-12-22T12:00:00+09:00</published><content type="html">&lt;p&gt;12月23日発売 完全受注生産&lt;/p&gt;&lt;img src="https://cdn.shopify.com/s/files/1/0786/0538/6009/files/usagi.png?v=1"&gt;</content></entry></feed>';
$t=chii_talking_rows($atom,$now);spot_expect(count($t)===1&&$t[0]['dateFacts']['announced']==='2026-12-22'&&$t[0]['dateFacts']['release']==='2026-12-23'&&count($t[0]['images'])===1&&chii_row('talking_odm',$t[0])!==null);
spot_expect(!chii_extra_image('talking_odm','https://cdn.shopify.com/s/files/1/0000/0000/0000/files/fake.png'));
spot_expect(chii_talking_rows($atom,$now->modify('+20 days'))===[]);
echo "Spotlight fixtures passed\n";
