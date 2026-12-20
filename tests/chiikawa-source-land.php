<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require dirname(__DIR__).'/server/lolipop/chiikawa-collect.php';
function land_check(bool $condition,string $why):void{if(!$condition)throw new RuntimeException($why);}
$zone=new DateTimeZone('Asia/Tokyo');
$now=(new DateTimeImmutable('2026-12-28 12:00:00',$zone))->getTimestamp();
$rows=chii_extra_chiikawaland_list($now)['items'];
land_check(count($rows)===1,'Editorial notice visible inside the approved window.');
$v=chii_row('chiikawaland',$rows[0]);
land_check($v!==null&&$v['facts']['first_sale']==='2027-01-01'&&$v['facts']['admission']===null&&$v['facts']['reservation']===null,'A first-sale date is not a booking date.');
land_check(chii_today_rank($v['facts'],new DateTimeImmutable('2026-12-28',$zone))['kind']==='first_sale_soon','Calendar ranks first sale separately.');
land_check(chii_extra_chiikawaland_list((new DateTimeImmutable('2027-01-04',$zone))->getTimestamp())['items']===[],'Expired at local midnight.');
land_check(chii_url('chiikawaland','https://chiikawa-info.jp/chiikawa_happybag26/index.html')==='','Unreviewed campaigns are not inherited.');
echo "Chiikawa Land editorial fixture: passed\n";
