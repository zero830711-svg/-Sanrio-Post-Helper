<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require_once __DIR__.'/../server/lolipop/chiikawa-collect.php';
function bc_assert(bool $match,string $message):void{if(!$match)throw new RuntimeException($message);}
$now=new DateTimeImmutable('2026-12-19T13:00:00+09:00');
$url='https://www.bandai.co.jp/catalog/item.php?jan_cd=4582770055139000';
$catalog='<div id="result" data-query="freeword=ちいかわ"><ul><li class="pg-result__list"><p class="pg-item__category">ガシャポン</p><a href="item.php?jan_cd=4582770055139000"><div class="pg-card__name">ちいかわ マカロンミラーチャーム</div></a></li><li class="pg-result__list"><p class="pg-item__category">食玩</p><a href="item.php?jan_cd=4582770055140000"><div class="pg-card__name">ちいかわ テストグミ</div></a></li></ul></div>';
bc_assert(array_keys(chii_bandai_capsule_links($catalog))===[$url],'Verify category and theme independently from search');
$detail='<h1>ちいかわ マカロンミラーチャーム</h1><div class="pg-productInfo__category --cupsule">ガシャポン</div><dl><dt>価格</dt><dd>400円(税込)</dd><dt>発売時期</dt><dd><span>2026</span>年<span>12</span>月<span>下旬</span><span>発売</span></dd></dl>';
$row=chii_bandai_capsule_detail($detail,$url,$now);
$item=chii_row('bandai_capsule',$row);
bc_assert($item['facts']['release']==='2026-12/下旬'&&$item['facts']['shipping']===null&&$item['facts']['reservation']===null&&$item['item']['price']==='400円','Keep explicit period without invented exact date, shipping or reservation');
bc_assert(chii_bandai_capsule_detail(str_replace('<span>2026</span>年','',$detail),$url,$now)===null,'Year must be explicit');
$release='https://prtimes.jp/main/html/rd/p/000002578.000031382.html';$venue='https://www.sogo-seibu.jp/omiya/topics/chiikawa-2612';
$a=chii_row('list',['url'=>$release,'title'=>'そごう大宮店 ちいかわ POP UP STORE','source'=>'PR TIMES','otaTopic'=>'chiikawa']);
$b=chii_row('sogo_omiya',['url'=>$venue,'title'=>'そごう大宮店 ちいかわ POP UP STORE','source'=>'そごう大宮店','otaTopic'=>'chiikawa']);
bc_assert($a&&$b&&$a['key']===$b['key'],'Exact corroborated venue references share existing identity');
$b=chii_row('sogo_omiya',['url'=>'https://www.sogo-seibu.jp/omiya/topics/chiikawa-2701','title'=>'そごう大宮店 ちいかわ POP UP STORE','source'=>'そごう大宮店','otaTopic'=>'chiikawa']);
bc_assert($b&&$a['key']!==$b['key'],'Similar event title at a different URL is not merged');
echo "Bandai capsule and exact venue alias fixtures passed\n";
