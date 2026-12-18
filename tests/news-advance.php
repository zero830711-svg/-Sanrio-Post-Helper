<?php
declare(strict_types=1);
define('SPH_NEWS_TEST',true);
require __DIR__.'/../server/lolipop/news.php';
function advance_check(bool $ok,string $why):void{if(!$ok)throw new RuntimeException($why);}
$now=strtotime('2026-12-18T20:00:00+09:00');
$nak='<li class="__item"><a href="https://nakajima-btob.com/product.php?id=123"><h2 class="__title">サンリオ マスコット 2027年5月発売</h2><img src="https://nakajima-btob.com/uploads/images/4548643238382.jpg"><div>卸価格はログイン後</div></a></li><li class="__item"><a href="https://nakajima-btob.com/product.php?id=124"><h2>サンリオ 2026年9月発売</h2></a></li>';
$n=news_advance_rows($nak,'advance_nakajima',$now);
advance_check(count($n)===1&&$n[0]['schedule']==='2027年5月 発売予定'&&$n[0]['date']===''&&$n[0]['image']===''&&$n[0]['jan']==='4548643238382','Wholesale release date, JAN and exclusion of private prices/photos');
$good='<div class="home-card-content"><h3><a class="product-name-link" href="/shop-details/2d594c7a-4ba2-481e-baf8-b14c514d5921">ふんばるず マイメロディ</a></h3><div><p class="home-meta-line">メーカー</p><p class="home-meta-line">2027-05-30</p><time>2027-01-04</time></div></div>';
$g=news_advance_rows($good,'advance_goodsmart',$now);
advance_check(count($g)===1&&$g[0]['schedule']==='2027年5月 発売予定（卸掲載）','Wholesale listing date must not be confused with order deadline');
$ami='<div class="product_box"><a href="https://www.amiami.jp/top/detail/detail?gcode=GOODS-04924410"><img data-src="https://img.amiami.jp/images/product/thumb300/264/GOODS-04924410.jpg"><div class="icon_preorder"></div><div class="product_name_inner">サンリオ 食玩<!-- 《2027-06-30》 --></div></a></div><div class="product_box"><a href="https://www.amiami.jp/top/detail/detail?gcode=GOODS-04924411"><div class="product_name_inner">サンリオ 販売済み商品</div></a></div>';
$a=news_advance_rows($ami,'advance_amiami',$now);
advance_check(count($a)===1&&$a[0]['date']===''&&$a[0]['image']!==''&&!str_contains($a[0]['schedule'],'06-30'),'Reserve only; do not use internal sort dates');
$future=(new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo')))->modify('+2 months');
$detail='<meta property="og:title" content="サンリオ 食玩"><meta property="og:image" content="https://img.amiami.jp/images/product/main/264/GOODS-04924410.jpg"><dd class="releasedate">'. $future->format("y年m月").'未定</dd><dd class="jancode">4570117933042</dd>';
$d=news_advance_detail($detail,$a[0]['url'],'advance_amiami');
advance_check($d['jan']==='4570117933042'&&$d['schedule']===$future->format('Y年n月').'未定 発売予定'&&$d['date']===''&&count($d['images'])===1,'Reservation detail confirms actual month and JAN');
$c='<a href="/view/item/000000011192?category_page_id=ct705" class="product-list-item"><img src="https://makeshop-multi-images.akamaized.net/gourmandise/itemimages/0000000111922_x.jpg"><div class="product-name">2027年1月下旬発売予定 サンリオ ケース</div></a><a class="product-list-item" href="/view/item/000000011100"><div class="product-name">2027年2月発売予定 ミッフィー</div></a>';
$r=news_advance_rows($c,'advance_gourmandise',$now);
advance_check(count($r)===1&&$r[0]['schedule']==='2027年1月下旬 発売予定'&&$r[0]['image']!==''&&$r[0]['url']==='https://www.gourmandise.jp/view/item/000000011192','Maker catalogue: no non-Sanrio products');
advance_check(count(news_merge_feeds([$n,$g,$a,$r],$now))===4,'All four source names accepted; future schedules retained');
foreach(news_advance_sources() as $kind=>$def)advance_check(count(news_select_source_feeds(news_feeds(),$def['name']))===count($def['feeds']),'Individual source refresh');
advance_check(news_url('https://www.amiami.jp/top/detail/detail?gcode[]=123')===''&&news_url('https://wholesale.goodsmart.jp/login')===''&&news_advance_image('https://img.amiami.jp/images/product/blank.gif')==='','Allowlist only');
echo "Advance wholesale and reservation parser tests passed.\n";
