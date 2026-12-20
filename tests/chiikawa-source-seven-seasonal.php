<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require_once __DIR__.'/../server/lolipop/chiikawa-collect.php';
function verify(bool $condition,string $message):void{if(!$condition)throw new RuntimeException($message);}
$at=new DateTimeImmutable('2026-12-20T15:00:00+09:00');
$period='<section class="yoyaku-kikan"><dl><dt>7NOWご予約期間</dt><dd>2026年12月21日（月）10:01～<br>2027年1月30日（土）10:29</dd></dl><dl><dt>店頭ご予約期間</dt><dd>2026年12月21日（月）10:01～<br>2027年1月29日（金）</dd></dl><p>惣菜は1月27日まで</p></section>';
$card=static function(string $title,string $amount,string $slug):string{
 return '<li class="item item--pink"><h3>'.$title.'</h3><div class="item_price"><dd>（税込'.$amount.'円）</dd></div><img src="/library/contents/products/ehomaki2027/img/items/'.$slug.'-no-text.jpg"><img src="https://example.test/fake.jpg"><table><thead><tr><th>受取期間</th></tr></thead><tbody><tr><td>2027年2月1日（月）～2月3日（水）</td></tr></tbody></table></li>';
};
$real='<title>2027年の恵方は北北西 まるっと開運！恵方巻｜セブン‐イレブン</title>'.$period.'<div id="ehomaki"><ul>'.$card('限定海鮮恵方巻','1549.30','other').$card('ちいかわ海老カツ<span>タルタル恵方巻</span>','462.24','seafood-cutlet').$card('ちいかわサラダ<span>恵方巻</span>','429.84','salad').'</ul></div>';
$row=chii_sej_ehomaki_row($real,$at);
verify($row!==null&&$row['dateFacts']===['reservation'=>'2026-12-21'],'Order start only, not store launch, event or delivery date');
verify(str_contains($row['schedule'],'10:01／受取：2/1〜2/3／サラダ429.84円・海老カツ462.24円（税込）'),'Scoped channel time and exact product values');
verify(!str_contains($row['schedule'],'1549.30'),'Do not use other products’ prices');
$item=chii_row('seven',$row);
verify(count(chii_extra_photo_list('seven',$item['item']))===2,'Only exact verified product photos');
verify(chii_url('seven','https://www.sej.co.jp/products/ehomaki.html?outside=1')==='','Exact seasonal URL only');
verify(chii_sej_ehomaki_row($real,$at->modify('+44 days'))===null,'No stale suggestions after store and 7NOW ordering have ended');
verify(chii_sej_ehomaki_row(str_replace('2027年の恵方','2028年の恵方',$real),$at)===null,'Never reintroduce another season as 2027');
foreach([str_replace('10:01～<br>2027年1月29日','11:01～<br>2027年1月29日',$real),str_replace('税込429.84円','429円',$real),'<title>Just a moment...</title>'] as $broken){
 try{chii_sej_ehomaki_row($broken,$at);throw new LogicException('Ambiguous, blocked or missing fields were accepted');}
 catch(RuntimeException $expected){}
}
echo "Seven-Eleven seasonal reservation and photo checks passed.\n";
