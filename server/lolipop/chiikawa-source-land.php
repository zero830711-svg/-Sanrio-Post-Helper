<?php
declare(strict_types=1);

const CHII_LAND_FIRST_SALE_URL='https://chiikawa-info.jp/chiikawa_happybag27/index.html';

// Dates verified from the three store-by-store sale graphics on the official
// campaign page. This is a finite editorial notice, not an automated social feed.
function chii_land_notice_current(int $now):bool{
 $day=(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
 return $day>='2026-12-20'&&$day<='2027-01-03';
}
function chii_extra_chiikawaland_list(?int $now=null):array{
 $now=$now??time();
 $items=chii_land_notice_current($now)?[
  ['url'=>CHII_LAND_FIRST_SALE_URL,'title'=>'ちいかわらんど ハッピーバッグ2027 初売り案内',
   'source'=>'ちいかわらんど','otaTopic'=>'chiikawa','manual'=>true,
   'dateFacts'=>['first_sale'=>'2027-01-01'],
   'schedule'=>'国内16店舗の初売り：1/1・1/2・1/3（店舗別）。入店チケットの申込方法・受付状況は公式案内へ'],
 ]:[];
 return ['items'=>$items,'failed'=>[],'fetchedAt'=>gmdate('c',$now)];
}
