<?php
declare(strict_types=1);
define('OTAOTA_TEST',true);
require_once __DIR__.'/../server/lolipop/otaota.php';
require_once __DIR__.'/../server/lolipop/chiikawa-source-next-prizes.php';
function next_prize_assert(bool $ok,string $name):void {
 if (!$ok) throw new RuntimeException($name);
}
$cards='<section id="contents"><ul class="content-card-grid"><li><a href="/prizes/k0t302644"><img src="https://assets.gigo.co.jp/img/prizes/2612/k0t302644.jpg"><span>2026.12.18(金)〜</span><h3>ちいかわ コレクトブック</h3></a></li><li><a href="/campaigns/abc"><span>2026.12.18(金)〜</span><h3>ちいかわ 合同企画</h3></a></li><li><a href="/prizes/k0w316057"><img src="https://assets.gigo.co.jp/img/prizes/2612/other.jpg"><span>12月中旬</span><h3>ちいかわ ふわふわクッション</h3></a></li></ul></section>';
$rows=chii_gigo_prize_rows($cards,true);
next_prize_assert(count($rows)===2,'GiGO exclude campaign');
next_prize_assert($rows[0]['dateFacts']===['appearance'=>'2026-12-18']&&isset($rows[0]['image']),'GiGO matching exact date/image');
next_prize_assert($rows[1]['dateFacts']===[]&&!isset($rows[1]['image']),'GiGO partial date and mismatched image');
$entry=['D123541','ちいかわ クッション','search',[],null,'chiikawa',''];
$rows=chii_sega_prize_rows(json_encode(['prize'=>[$entry]],JSON_THROW_ON_ERROR),json_encode(['prize'=>['D123541'=>['2099-12-18']]],JSON_THROW_ON_ERROR));
next_prize_assert(count($rows)===1&&$rows[0]['dateFacts']===[],'Sega requires official detail matching');
$detail='<meta property="og:image" content="https://segaplaza.jp/images-v3/prize/D123541_1deffd/large/D123541_01.webp"><script type="application/ld+json">{"@type":"Product","@id":"https://segaplaza.jp/prize/D123541/","name":"ちいかわ クッション"}</script><span class="tagList" data-type="2099-12-18"><span style="display:none">登場時期未定</span><span><span>2099年12月18日</span><span class="dateSuffix">より順次登場</span></span></span>';
$row=chii_sega_prize_detail($detail,$rows[0]);
next_prize_assert(($row['dateFacts']??[])===['appearance'=>'2099-12-18']&&isset($row['image']),'Sega identity/date/image exact matches');
$row=chii_sega_prize_detail(str_replace('2099年12月18日','2099年12月19日',$detail),$rows[0]);
next_prize_assert($row['dateFacts']===[],'Sega detail and catalog disagree requires no exact date');
next_prize_assert(chii_sega_prize_detail(str_replace('D123541/','D987659/',$detail),$rows[0])===null,'Sega unrelated structured product rejected');
echo "Chiikawa new prize sources OK\n";
