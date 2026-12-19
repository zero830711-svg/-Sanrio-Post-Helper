<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require_once __DIR__.'/../server/lolipop/chiikawa-collect.php';
function ga_assert(bool $ok,string $test):void{if(!$ok)throw new RuntimeException($test);}
$now=strtotime('2026-12-19T12:00:00+09:00');
$url='https://shindaikin.jp/b2b-products/?product_id=22867';
$fixture='<link rel="canonical" href="'.$url.'"><article id="product-22867"><div class="sdcp-status-pill">予約受付終了</div><h1>ちいかわ ペタぬい2【1袋（20個）】</h1><p><b>出荷予定</b><span>2027年4月</span></p><div class="sdcp-description">状態: 予約受付中<br>JAN: 4570231652089<br>メーカー: パレード<br>国際送料は別途</div></article>';
$row=chii_ga_shin_detail($fixture,$url,$now);
$clean=chii_row('shindaikin',$row);
ga_assert($row['preorderStatus']==='closed'&&$row['expectedArrival']==='2027-04'&&$clean['jan']==='4570231652089','Visible retailer status takes priority and exact JAN kept');
ga_assert($clean['facts']['release']===null&&$clean['facts']['shipping']===null&&!isset($clean['item']['price']),'Wholesale shipment is not retail launch or customer delivery');
ga_assert(chii_ga_shin_detail(str_replace('2027年4月','4月',$fixture),$url,$now)===null,'Never infer the year');
ga_assert(chii_ga_stale_links('<div id="pagemain"><span class="search_result_value">"ちいかわ"</span></div>')===[],'Healthy 0 STALE results');
$url='https://www.stale.jp/product/123';
$stale='<meta property="og:url" content="'.$url.'"><meta property="og:type" content="product"><meta property="og:title" content="ちいかわ（４月）400円カプセル"><div class="detail_desc_box">予約受付中 予約受付締切 2026年12月22日／入荷予定：2027年4月上旬</div><input id="submit_cart_input_btn" value="カートに入れる">';
$row=chii_ga_stale_detail($stale,$url,$now);
ga_assert($row['expectedArrival']==='2027-04/上旬'&&$row['preorderStatus']==='open','A future cutoff label does not indicate closed');
ga_assert(chii_ga_stale_detail(str_replace('12月22日','12月15日',$stale),$url,$now)['preorderStatus']==='closed','A past cutoff overrides open wording');
echo "Early gacha source fixtures passed\n";
