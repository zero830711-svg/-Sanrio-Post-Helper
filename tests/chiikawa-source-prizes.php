<?php
declare(strict_types=1);
define("OTAOTA_TEST",true);
require_once __DIR__.'/../server/lolipop/otaota.php';
require_once __DIR__.'/../server/lolipop/chiikawa-source-prizes.php';

function prize_assert(bool $matched,string $name): void {
 if (!$matched) throw new RuntimeException($name);
}
$namco=chii_namco_prize_rows('<ul id="recommend_prize"><li><a href="/game_center/prize/detail.html?prize=P15717"><dl><dt>ちいかわ ビーズライト①</dt><dd class="wm-column-item_p"><img src="/images/prize/2026/12/P15717.jpg"></dd><dd class="wm-column-item_a"><span>2026年<em>12</em>月<em>18</em>日～登場</span></dd></dl></a></li><li><a href="/game_center/prize/detail.html?prize=OTHER"><dl><dt>ちいかわ 無効</dt></dl></a></li></ul>');
prize_assert(count($namco)===1,'Namco valid item URL only');
prize_assert($namco[0]['dateFacts']===['appearance'=>'2026-12-18'],'Namco displayed appearance date');
prize_assert($namco[0]['image']==='https://bandainamco-am.co.jp/images/prize/2026/12/P15717.jpg','Namco product image');
$entry=['BaseShoppingProductData'=>['ProductID'=>'0480842410','ProductName'=>'映画ちいかわ 人魚の島のひみつ ゆらゆらソーラー','ImagePath'=>'www.taito.co.jp/Content/images/zone/prize/','ImageName01'=>'480842410.jpg','ReleaseDate'=>20261210,'JanCode'=>'4999999979694'],'GenreHeaders'=>['プライズ'],'PrizeNaviItemReleaseDateFields'=>'12月11日登場！','ReleaseDateYearsAndMonth'=>'202612'];
$taito=chii_taito_prize_rows(json_encode([$entry],JSON_THROW_ON_ERROR));
prize_assert($taito[0]['dateFacts']===['appearance'=>'2026-12-11'],'Taito visible store appearance, not shipping date');
prize_assert(!isset($taito[0]['verifiedJan']),'Taito API product code is not verified retail JAN');
$entry['PrizeNaviItemReleaseDateFields']='12月中旬より順次登場！';
$taito=chii_taito_prize_rows(json_encode([$entry],JSON_THROW_ON_ERROR));
prize_assert(!$taito[0]['dateFacts'] && str_contains($taito[0]['schedule'],'12月中旬'),'Taito no exact date guessed');
prize_assert(chii_prizes_schedule_date('1月1日登場！','202612')==='','Taito no year inference across month');
prize_assert(chii_prizes_schedule_date('2026年2月30日登場')==='','Invalid date rejected');
echo "Chiikawa prize sources OK\n";
