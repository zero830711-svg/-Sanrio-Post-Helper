<?php
declare(strict_types=1);

require_once __DIR__.'/../server/lolipop/chiikawa-source-parade-prize.php';
require_once __DIR__.'/../server/lolipop/chiikawa-source-partners.php';

const CHII_EXTRA_FEEDS=['parade_prize'=>'パレード公式プライズ'];
function news_doc(string $html):DOMXPath {
 $doc=new DOMDocument();$doc->loadHTML('<?xml encoding="UTF-8">'.$html,LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING);
 return new DOMXPath($doc);
}
function news_text(?DOMNode $n):string{return trim(preg_replace('/\s+/u',' ',$n?$n->textContent:'')??'');}
function news_fetch(string $url):string {throw new RuntimeException('Simulated upstream failure');}
function chii_url(string $source,string $url):?string{return preg_match('~^https://www\.parade-inc\.net/products/p[0-9]{6}$~D',$url)?$url:null;}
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
$head='<html><head><link rel="canonical" href="'.chii_parade_prize_index_url().'"></head><body>';
$image='https://www.parade-inc.net/wp-parade/wp-content/uploads/2026/12/prize-900x900.jpg';
$good=card($base.'p261207','ちいかわ おかおBIGシリコンポーチ','2026年12月下旬より 順次展開予定',$image);
$html=$head.$good.$good
 .card($base.'p270101','映画ちいかわ 景品','2027年1月13日より順次展開予定','https://evil.example/photo.png')
 .card($base.'p270102','ちいかわ 景品','2027年1月順次展開予定',$image,'別の商品')
 .card($base.'p270103','ちいかわ 景品','2027年1月32日より順次展開予定')
 .card($base.'p270104','無関係 ちいかわ','2027年1月上旬より順次展開予定')
 .card($base.'p270105','ちいかわ 出荷','2027年1月上旬より順次出荷予定')
 .card($base.'c270106','ちいかわ カプセル景品','2027年1月上旬より順次展開予定')
 .card($base.'p260703','ちいかわ 旧作ポーチ','2026年7月上旬より順次展開予定')
 .card('https://evil.example/products/p270106','ちいかわ ポーチ','2027年1月上旬より順次展開予定').'</body></html>';
$rows=chii_parade_prize_rows($html,$now);
check(count($rows)===3,'only current, relevant unique official p-prefixed prize candidates');
check($rows[0]['dateFacts']===['appearance'=>'2026-12/下旬']&&$rows[0]['image']===$image,'period and matching catalog image only');
check(str_contains($rows[0]['schedule'],'順次展開予定'),'sequential rollout must remain visible');
check($rows[1]['dateFacts']===['appearance'=>'2027-01-13']&&!isset($rows[1]['image']),'precise day and off-origin image denied');
check($rows[2]['dateFacts']===['appearance'=>'2027-01']&&!isset($rows[2]['image']),'month-only precision and wrong product image denied');
$threw=false;try{chii_parade_prize_rows(str_replace(chii_parade_prize_index_url(),$base,$html),$now);}catch(RuntimeException){$threw=true;}
check($threw,'recognizes canonical selection only');
$empty=$head.card($base.'c270106','ちいかわ ガチャ','2027年1月上旬より順次展開予定').'</body></html>';
check(chii_parade_prize_rows($empty,$now)===[],'recognized zero prize candidates is valid zero');
$failure=chii_extra_parade_prize_list();
check($failure['items']===[]&&$failure['failed']===['parade-prize-catalog'],'explicit upstream failure');
if(isset($argv[1])){
 $real=chii_parade_prize_rows(file_get_contents($argv[1]),$now);
 $byId=[];foreach($real as $row)$byId[basename($row['url'])]=$row;
 check(count($real)===9,'current canonical December snapshot exact count');
 foreach(['p261207'=>'2026-12/下旬','p261205'=>'2026-12/中旬','p261204'=>'2026-12/中旬'] as $id=>$date){
  check($byId[$id]['dateFacts']===['appearance'=>$date]&&isset($byId[$id]['image']),'verified current official listing '.$id);
 }
}
echo "Parade prize fixtures: passed\n";
