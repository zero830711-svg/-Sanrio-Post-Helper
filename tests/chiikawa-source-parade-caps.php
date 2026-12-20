<?php
declare(strict_types=1);

require_once __DIR__.'/../server/lolipop/chiikawa-source-parade-caps.php';
require_once __DIR__.'/../server/lolipop/chiikawa-source-partners.php';

const CHII_EXTRA_FEEDS=['parade_caps'=>'パレード公式ガチャ'];
function news_doc(string $html):DOMXPath {
 $doc=new DOMDocument();$doc->loadHTML('<?xml encoding="UTF-8">'.$html,LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING);
 return new DOMXPath($doc);
}
function news_text(?DOMNode $n):string{return trim(preg_replace('/\s+/u',' ',$n?$n->textContent:'')??'');}
function news_fetch(string $url):string {throw new RuntimeException('Simulated upstream failure');}
function chii_url(string $source,string $url):?string{return preg_match('~^https://www\.parade-inc\.net/products/c[0-9]{6}$~D',$url)?$url:null;}
function chii_extra_image(string $source,string $url):bool{return true;}
function chii_iso_date(int $y,int $m,int $d,string $part=''):?string{
 if(!checkdate($m,$d?:1,$y))return null;
 return sprintf('%04d-%02d',$y,$m).($d?sprintf('-%02d',$d):($part!==''?'/'.$part:''));
}
function check(bool $condition,string $why):void {if(!$condition)throw new RuntimeException($why);}
function card(string $path,string $title,string $time,string $image='',?string $alt=null):string {
 $alt??=$title;
 return '<article><a class="item" href="'.$path.'"><figure class="thumb"><img src="'.$image.'" alt="'.$alt.'"></figure><div class="detail"><div class="sale-date">'.$time.'</div><div class="item-title">'.$title.'</div></div></a></article>';
}
$now=new DateTimeImmutable('2026-12-20 12:00:00',new DateTimeZone('Asia/Tokyo'));
$base='https://www.parade-inc.net/products/';
$image='https://www.parade-inc.net/wp-parade/wp-content/uploads/2026/12/261126_chiikawacl_kinchaku_1-900x900.jpg';
$good=card($base.'c261205','ちいかわクリニック 巾着ポーチ','2026年12月18日より順次発売予定',$image,'ちいかわクリニック　巾着ポーチ');
$html='<h1>カプセルトイ</h1>'.$good.$good
 .card($base.'c261101','ちいかわ おちょこ3','2026年11月下旬より順次発売予定')
 .card($base.'c270101','映画ちいかわ 巾着ポーチ','2027年1月中旬より順次展開予定','https://evil.example/photo.png')
 .card($base.'c270102','ちいかわ キーチャーム','2027年1月に出荷予定')
 .card($base.'c270103','ちいかわ キーチャーム','2027年1月32日より順次発売予定')
 .card($base.'c270104','ナガノキャラクターズ カラフルトート','2027年1月上旬より順次発売予定')
 .card($base.'p270103','ちいかわ キーチャーム','2027年1月上旬より順次発売予定')
 .card($base.'c260703','ちいかわ 旧作ポーチ','2026年7月上旬より順次発売予定')
 .card('https://evil.example/products/c270106','ちいかわ ポーチ','2027年1月上旬より順次発売予定');
$rows=chii_parade_caps_rows($html,$now);
check(count($rows)===3,'exactly 3 relevant, current, unique candidates required');
check($rows[0]['dateFacts']===['release'=>'2026-12-18']&&$rows[0]['image']===$image,'exact release date and official catalog image');
check($rows[1]['dateFacts']===['release'=>'2026-11/下旬'],'month fragment must not become a fabricated day');
check($rows[2]['dateFacts']===['appearance'=>'2027-01/中旬']&&!isset($rows[2]['image']),'distribution separate; off-site image denied');
$threw=false;try{chii_parade_caps_rows('<h1>Access denied</h1>',$now);}catch(RuntimeException){$threw=true;}
check($threw,'unrecognized catalog is a fetch failure, not valid zero');
$empty='<h1>カプセルトイ</h1>'.card($base.'c270104','ギャルネコ テスト','2027年1月上旬より順次発売予定');
check(chii_parade_caps_rows($empty,$now)===[],'recognized no-match catalog is valid zero');
$failure=chii_extra_parade_caps_list();
check($failure['items']===[]&&$failure['failed']===['parade-caps-catalog'],'collector preserves explicit upstream failure');
echo "Parade capsule fixture: passed\n";
