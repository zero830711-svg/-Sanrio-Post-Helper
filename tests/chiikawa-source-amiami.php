<?php
declare(strict_types=1);
define('OTAOTA_TEST',true);
require __DIR__.'/../server/lolipop/otaota.php';
require __DIR__.'/../server/lolipop/chiikawa-source-amiami.php';
$available='<div class="product_box"><a href="https://www.amiami.jp/top/detail/detail?gcode=GOODS-04863262"><div class="icon_preorder"></div><div class="product_name_inner">ちいかわ ブッククリップ2<!-- 《2026-11-30》 --></div><div class="product_price">3,520</div></a></div>';
$closed=str_replace(['GOODS-04863262','ブッククリップ2'],['GOODS-04863263','販売停止中'],$available);
$cards=chii_amiami_cards($available.$closed);
if(count($cards)!==1||$cards[0]['price']!=='3,520円'||isset($cards[0]['dateFacts'])||str_contains($cards[0]['title'],'2026-11-30'))throw new RuntimeException('Reservation listing fixture failed');
$f=chii_amiami_details('<dl><dt>JANコード</dt><dd>4970381919962</dd><dt>発売日</dt><dd>２７年０４月未定</dd></dl>');
if($f!==['jan'=>'4970381919962','release'=>'2027年4月（日付未定）'])throw new RuntimeException('Retail date and JAN fixture failed');
if(chii_amiami_details('<dl><dt>発売日</dt><dd>２７年０２月３１日</dd></dl>')['release']!=='')throw new RuntimeException('Invalid retail date');
echo "AmiAmi reservation listing, JAN, unknown and invalid date fixtures passed\n";
