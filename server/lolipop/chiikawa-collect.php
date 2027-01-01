<?php
declare(strict_types=1);
if(!defined('OTAOTA_TEST'))define('OTAOTA_TEST',true);
require_once __DIR__.'/otaota.php';

require_once __DIR__.'/chiikawa-source-events.php';
require_once __DIR__.'/chiikawa-source-photos.php';
require_once __DIR__.'/chiikawa-source-makers.php';
require_once __DIR__.'/chiikawa-source-amiami.php';
require_once __DIR__.'/chiikawa-source-more-events.php';
require_once __DIR__.'/chiikawa-source-prizes.php';
require_once __DIR__.'/chiikawa-source-more-retail.php';
require_once __DIR__.'/chiikawa-source-partners.php';
require_once __DIR__.'/chiikawa-source-gacha-advance.php';
require_once __DIR__.'/chiikawa-source-next-venues.php';
require_once __DIR__.'/chiikawa-source-next-prizes.php';
require_once __DIR__.'/chiikawa-source-bandai-capsule.php';
require_once __DIR__.'/chiikawa-source-maker-catalogs.php';

require_once __DIR__.'/chiikawa-source-parade-caps.php';
require_once __DIR__.'/chiikawa-source-parade-prize.php';
require_once __DIR__.'/chiikawa-source-land.php';
require_once __DIR__.'/chiikawa-source-marui.php';
require_once __DIR__.'/chiikawa-source-tokyo_bangai.php';
require_once __DIR__.'/chiikawa-source-yz-goods.php';
require_once __DIR__.'/chiikawa-source-abema.php';
require_once __DIR__.'/chiikawa-source-spotlight.php';

const CHII_EXTRA_FEEDS=['info'=>'ちいかわインフォ','kitan'=>'キタンクラブ','amiami'=>'あみあみ','ensky'=>'エンスカイ','seven'=>'セブン‐イレブン','movie'=>'映画ちいかわ公式','chiikawapark'=>'ちいかわパーク','mogumogu'=>'ちいかわもぐもぐ本舗','namco'=>'ナムコ','taito'=>'タイトー','lawson'=>'ローソン','family'=>'ファミリーマート','bakery'=>'ちいかわベーカリー','ccp'=>'シー・シー・ピー','talking_odm'=>'Talking ODM','anymy'=>'エニマイくじ','furyu'=>'フリュープライズ','gourmandise'=>'グルマンディーズ','gashaonline'=>'ガシャポンオンライン','stale'=>'STALE（ガチャ予約）','shindaikin'=>'シンダイキン（ガチャ卸）','bandai_capsule'=>'バンダイ公式ガチャ','parade_caps'=>'パレード公式ガチャ','parade_prize'=>'パレード公式プライズ','chiikawaland'=>'ちいかわらんど','marui_events'=>'マルイ催事','tokyo_bangai'=>'東京駅一番街','abema_market'=>'ちいかわクリスマスマーケット','yz_goods'=>'YZ STORE（9090）','gigo'=>'GiGO','sega'=>'セガプラザ','takashimaya_kyoto'=>'京都高島屋','sogo_omiya'=>'そごう大宮店','shobido'=>'粧美堂','sunstar'=>'サンスター文具','lec'=>'レック','yamaka'=>'山加商店','morishita'=>'モリシタ','ckrestaurant'=>'ちいかわレストラン','ramenbuta'=>'ちいかわラーメン豚','suizokukan'=>'ちいかわ水族館','marimo'=>'マリモクラフト','kamio'=>'カミオジャパン','smallplanet'=>'スモール・プラネット','marushin'=>'丸眞','osk'=>'オーエスケー','beverly'=>'ビバリー','tamadenco'=>'多摩電子工業','sunarrow'=>'サン・アロー','skater'=>'スケーター','bushiroad'=>'ブシロード','agatsuma'=>'アガツマ','epoch'=>'エポック社','maxfactory'=>'マックスファクトリー','heart'=>'ハート','marumiya'=>'丸美屋','dreams'=>'ドリームズ'];
const CHII_FEEDS=['market'=>'ちいかわマーケット','list'=>'PR TIMES','bandai'=>'バンダイ','takara'=>'タカラトミーアーツ']+CHII_EXTRA_FEEDS;
// The deployed source columns are VARCHAR(12). Retain external feed IDs and read
// rows already collected under the database's legacy 12-character aliases.
const CHII_DB_SOURCE_ALIASES=['bandai_capsule'=>'bandai_capsu','takashimaya_kyoto'=>'takashimaya_'];
function chii_storage_source(string $source):string{
 $column=CHII_DB_SOURCE_ALIASES[$source]??$source;
 if(!preg_match('/^[a-z_]{1,12}$/D',$column))throw new InvalidArgumentException('Invalid database source key');
 return $column;
}
function chii_public_source(string $column):string{
 $source=array_search($column,CHII_DB_SOURCE_ALIASES,true);
 return $source===false?$column:$source;
}
const CHII_DATE_FIELDS=['announced','listed','reservation','admission','booking_deadline','first_sale','release','shipping','appearance','event_start','event_end'];
function chii_json(array $x): string {
 return json_encode($x,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
}
function chii_jan(string $s): string {
 if(!preg_match('/^\d{13}$/D',$s)||$s==='0000000000000')return '';
 $sum=0;for($i=0;$i<12;$i++)$sum+=(int)$s[$i]*($i%2?3:1);
 return (10-$sum%10)%10===(int)$s[12]?$s:'';
}

function chii_series_catalog(string $k):array {
 $root='https://chiikawamarket.jp/collections/'.($k==='ckrestaurant'?'chiikawarestaurant':$k);
 $out=[];
 try {
  $pages=news_fetch_feeds([['url'=>$root.'/products.json?limit=30','kind'=>'html'],['url'=>$root,'kind'=>'html']]);
  $data=json_decode((string)($pages[0]??''),true);
  $add=static function(string $handle,string $title,array $images,array $variants=[])use(&$out,$k){
   $url='https://chiikawamarket.jp/products/'.$handle;
   if(!chii_url($k,$url)||!chii_maker_title($title)||isset($out[$url]))return;
   $pics=[];
   foreach($images as $raw){
    $im=is_array($raw)?($raw['src']??''):$raw;
    if(!is_string($im))continue;
    if(str_starts_with($im,'//'))$im='https:'.$im;
    if(chii_extra_image($k,$im))$pics[$im]=true;
   }
   if(!$pics)return;
   $row=chii_partner_row($k,$url,$title,[],'ちいかわマーケットの特集掲載商品。発売日・在庫は公式ページで確認');
   $row['images']=array_slice(array_keys($pics),0,12);$row['image']=$row['images'][0];
   $row['catalogRank']=count($out)+1;$row['catalogOnly']=true;
   $codes=[];
   foreach($variants as $v){
    $jan=chii_jan((string)($v['barcode']??''));
    if($jan)$codes[]=$jan;
   }
   if(count(array_unique($codes))===1&&$codes[0]===$handle)$row['verifiedJan']=$handle;
   $out[$url]=$row;
  };
  foreach(($data['products']??[]) as $p){
   if(is_array($p))$add((string)($p['handle']??''),(string)($p['title']??''),(array)($p['images']??[]),(array)($p['variants']??[]));
  }
  if(!$out&&!empty($pages[1])){
   $x=news_doc($pages[1]);
   foreach($x->query('//script[@type="application/ld+json"]') as $node){
    $list=json_decode($node->textContent,true);
    if(($list['@type']??'')!=='ItemList')continue;
    foreach($list['itemListElement']??[] as $entry){
     $p=$entry['item']??[];
     if(($p['@type']??'')!=='Product')continue;
     $url=(string)($p['url']??'');
     if(chii_url($k,$url))$add(basename($url),(string)($p['name']??''),(array)($p['image']??[]));
    }
   }
  }
 }catch(Throwable $e){return ['items'=>[],'failed'=>[$k.'-catalog'],'fetchedAt'=>gmdate('c')];}
 return ['items'=>array_slice(array_values($out),0,30),'failed'=>$out?[]:[$k.'-catalog'],'fetchedAt'=>gmdate('c')];
}

function chii_url(string $source,string $url): string {
 if(strlen($url)>300)return '';
 $patterns=[
  'market'=>'~^https://chiikawamarket\.jp/products/[a-z0-9]+(?:-[a-z0-9]+)*$~D',
  'list'=>'~^https://prtimes\.jp/main/html/rd/p/\d{9}\.\d{9}\.html$~D',
  'bandai'=>'~^https://(?:www\.bandai\.co\.jp/candy/products/20\d\d/[a-zA-Z0-9_-]+\.html|toy\.bandai\.co\.jp/ja/item/[a-zA-Z0-9_-]+/?)$~D',
  'takara'=>'~^https://www\.takaratomy-arts\.co\.jp/items/item\.html\?n=Y\d{6}$~D',
  'info'=>'~^https://chiikawa-info\.jp/(?:p[0-9]{2}/[A-Za-z0-9_-]+/index\.html|pus/[A-Za-z0-9_-]+(?:/index)?\.html)$~D',
  'kitan'=>'~^https://kitan\.jp/(?:products|oem)/[A-Za-z0-9_-]+/$~D',
  'ensky'=>'~^https://(?:www\.enskyshop\.com/products/detail/[0-9]+|www\.ensky\.co\.jp/(?:item|products)/[A-Za-z0-9_/-]+(?:\.html)?)/?$~D',
  'amiami'=>'~^https://www\.amiami\.jp/top/detail/detail\?gcode=(?:GOODS-\d{8}|FIGURE-\d{6})(?:-S\d{3})?$~D',
  'seven'=>'~^https://www\.sej\.co\.jp/(?:products/ehomaki\.html|cmp/ck2612/stamp/|cmp/[a-z0-9][a-z0-9_-]{1,48}\.html|company/news_release/news/20\d{2}/20\d{6}\.html)$~D',
  'movie'=>'~^https://chiikawa\.toho-movie\.jp/specialitem\.html#item(?:0[1-9]|[1-9][0-9])$~D',
  'chiikawapark'=>'~^https://chiikawapark-tokyo\.jp/news/[a-z0-9_-]{6,24}/$~D',
  'mogumogu'=>'~^https://www\.chiikawamogumogu\.jp/20\d{2}/\d{2}/\d{2}/(?:post-)?[0-9]+/$~D',
  'namco'=>'~^https://bandainamco-am\.co\.jp/game_center/prize/detail\.html\?prize=P[0-9]{4,8}$~D',
  'taito'=>'~^https://www\.taito\.co\.jp/prize/[0-9]{10}$~D',
  'lawson'=>'~^https://www\.lawson\.co\.jp/lab/entertainment/art/[A-Za-z0-9_-]+\.html$~D',
  'family'=>'~^https://www\.family\.co\.jp/(?:goods/[a-z0-9]+/[0-9]+\.html|company/news_releases/[0-9]{4}/[0-9]{8}_[0-9]+\.html|campaign/spot/[a-zA-Z0-9_-]+\.html)$~D',
  'ccp'=>'~^https://www\.atpress\.ne\.jp/news/[0-9]{5,8}$~D',
  'talking_odm'=>'~^https://odm-shop\.talking\.design/blogs/news/[a-zA-Z0-9_-]{1,100}$~D',
  'bakery'=>'~^https://chiikawabakery\.jp/topics/20\d{6}(?:_\d{2})?/?$~D',
  'anymy'=>'~^https://anymy\.jp/kuji/projects/\d{1,8}$~D',
  'furyu'=>'~^https://furyuprize\.com/item/\d{1,8}$~D',
  'gourmandise'=>'~^https://www\.gourmandise\.jp/view/item/\d{12}$~D',
  'gashaonline'=>'~^https://parks2\.bandainamco-am\.co\.jp/item/PRE_[A-Z0-9]{13,18}\.html$~D',
  'stale'=>'~^https://www\.stale\.jp/product/[1-9][0-9]{0,8}$~D',
  'shindaikin'=>'~^https://shindaikin\.jp/b2b-products/\?product_id=[1-9][0-9]{0,8}$~D',
  'bandai_capsule'=>'~^https://www\.bandai\.co\.jp/catalog/item\.php\?jan_cd=\d{16}$~D',
  'marui_events'=>'~^https://www\.0101\.co\.jp/078/event/detail\.html\?article_seq=[1-9][0-9]{0,8}&article_type=sto$~D',
  'chiikawaland'=>'~^https://chiikawa-info\.jp/chiikawa_happybag27/index\.html$~D',
  'parade_prize'=>'~^https://www\.parade-inc\.net/products/p[0-9]{6}$~D',
  'parade_caps'=>'~^https://www\.parade-inc\.net/products/c[0-9]{6}/?$~D',
  'gigo'=>'~^https://www\.gigo\.co\.jp/prizes/[a-z0-9-]+$~D',
  'sega'=>'~^https://segaplaza\.jp/prize/[A-Z][0-9]{5,8}/$~D',
  'takashimaya_kyoto'=>'~^https://www\.takashimaya\.co\.jp/kyoto/departmentstore/topics/13_1_\d{14}/\?category=event-campaign$~D',
  'abema_market'=>'~^'.preg_quote(CHII_ABEMA_ORDERS,'~').'$~D',
  'yz_goods'=>'~^https://yz-store\.com/pages/9090-chiikawa$~D',
  'tokyo_bangai'=>'~^https://www\.tokyoeki-1bangai\.co\.jp/event/detail/index_cd-[0-9]{6}\.html$~D',
  'sogo_omiya'=>'~^https://www\.sogo-seibu\.jp/omiya/topics/chiikawa-?\d{4,8}$~D',
  'shobido'=>'~^https://www\.sho-bionlinestore\.jp/c/character/charaChiikawa/[A-Za-z0-9_-]{3,40}$~D',
  'lec'=>'~^https://www\.lec-online\.com/c/(?:[a-zA-Z0-9_-]+/){1,3}[A-Za-z0-9_-]{3,40}$~D',
  'yamaka'=>'~^https://yamakashoten\.official\.ec/items/[0-9]{7,10}$~D',
  'morishita'=>'~^https://chiikawamarket\.jp/products/\d{13}$~D',
  'ckrestaurant'=>'~^https://chiikawamarket\.jp/products/\d{13}$~D',
  'ramenbuta'=>'~^https://chiikawamarket\.jp/products/\d{13}$~D',
  'suizokukan'=>'~^https://chiikawamarket\.jp/products/\d{13}$~D',
  'marimo'=>'~^https://chiikawamarket\.jp/products/\d{13}$~D',
  'kamio'=>'~^https://chiikawamarket\.jp/products/\d{13}$~D',
  'smallplanet'=>'~^https://chiikawamarket\.jp/products/\d{13}$~D',
  'marushin'=>'~^https://chiikawamarket\.jp/products/\d{13}$~D',
  'osk'=>'~^https://chiikawamarket\.jp/products/\d{13}$~D',
  'beverly'=>'~^https://chiikawamarket\.jp/products/\d{13}$~D',
  'tamadenco'=>'~^https://chiikawamarket\.jp/products/\d{13}$~D',
  'bushiroad'=>'~^https://bushiroad-store\.com/products/\d{13}$~D',
  'sunarrow'=>'~^https://www\.sun-arrow\.com/information/newcomer/[0-9]{3,8}/$~D',
  'skater'=>'~^https://item\.rakuten\.co\.jp/casmin/[a-zA-Z0-9_-]{2,100}/$~D',
  'sunstar'=>'~^https://www\.sun-star-st\.jp/items/(?:[0-9]{12}|bonbon_chiikawa)/$~D',
  'agatsuma'=>'~^https://www\.agatsuma\.co\.jp/product/chiikawa/[0-9]{3,8}$~D',
  'epoch'=>'~^https://epoch\.jp/ty/whip/item/w[0-9]{2,4}\.php$~D',
  'heart'=>'~^https://heart-ltd\.jp/product/(?:popular/)?[0-9]{5,8}/$~D',
  'marumiya'=>'~^https://www\.marumiya\.co\.jp/cms/web/viewitem/[0-9]{4,8}/1$~D',
  'dreams'=>'~^https://www\.dreams6-shop\.com/SHOP/[A-Z0-9]{4,18}(?:[a-z0-9]{1,10})?\.html$~D',
  'maxfactory'=>'~^https://www\.goodsmile\.com/ja/product/[0-9]{3,9}$~D',
 ];
 return isset($patterns[$source])&&preg_match($patterns[$source],$url)?$url:'';
}
function chii_dates(array $row,string $source): array {
 $out=array_fill_keys(CHII_DATE_FIELDS,null);
 $when=strtotime((string)($row['date']??''));
 if($when&&in_array($source,['market','list'],true)){
  $out[$source==='market'?'listed':'announced']=(new DateTimeImmutable('@'.$when))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
 }
 if(isset(CHII_EXTRA_FEEDS[$source])){
  foreach(CHII_DATE_FIELDS as $kind){
   $value=$row['dateFacts'][$kind]??'';
   if($kind==='booking_deadline'&&$source!=='mogumogu')continue;
   if($source==='amiami'&&in_array($kind,['release','reservation','event_start','event_end'],true))continue;
   if(!is_string($value)||!preg_match('~^(20[0-9]{2})-([0-9]{2})(?:-([0-9]{2})|/(上旬|中旬|下旬))?$~uD',$value,$m))continue;
   if(isset($m[3])&&$m[3]==='00')continue;
   $out[$kind]=chii_iso_date((int)$m[1],(int)$m[2],(int)($m[3]??0),$m[4]??'');
  }
  return $out;
 }
 // Trust only the collector's verified dated market collection, not a guessed slug or publication timestamp.
 if($source==='market'){
  $date=$row['dateFacts']['release']??'';$collection=$row['releaseCollection']??'';
  if(is_string($date)&&preg_match('/^(20\d{2})-(\d{2})-(\d{2})$/D',$date,$m)&&checkdate((int)$m[2],(int)$m[3],(int)$m[1])&&$collection==='https://chiikawamarket.jp/collections/'.$m[1].$m[2].$m[3])$out['release']=$date;
 }
 // Only explicit labelled dates. A store posting date is not a launch date.
 $title=(string)($row['officialTitle']??$row['title']??'');
 $text=$source==='market'||$source==='list'?$title:(string)($row['schedule']??'');
 $text=mb_convert_kana($text,'n','UTF-8');
 preg_match_all('/(20\d{2})年(\d{1,2})月(?:(\d{1,2})日|(上旬|中旬|下旬))?\s*(?:以降|より|から)?\s*(先行予約|予約開始|予約受付開始|発売予定|発売|順次発送|順次お届け|入荷次第の順次発送)/u',$text,$dates,PREG_SET_ORDER);
 foreach($dates as $m){
  $kind=mb_strpos($m[5],'予約')!==false?'reservation':(mb_strpos($m[5],'発売')!==false?'release':'shipping');
  $ym=chii_iso_date((int)$m[1],(int)$m[2],(int)$m[3],$m[4]);
  if($ym!==null&&$out[$kind]===null)$out[$kind]=$ym;
 }
 if($out['release']===null&&($source==='bandai'||$source==='takara')&&preg_match('/^発売時期：\s*(20\d{2})年(\d{1,2})月(?:(\d{1,2})日|(上旬|中旬|下旬))?(?:予定)?$/u',$text,$m)){
  $out['release']=chii_iso_date((int)$m[1],(int)$m[2],(int)($m[3]??0),$m[4]??'');
 }
 return $out;
}
function chii_iso_date(int $y,int $m,int $d,string $part=''): ?string {
 if(!checkdate($m,$d?:1,$y))return null;
 return sprintf('%04d-%02d',$y,$m).($d?sprintf('-%02d',$d):($part!==''?'/'.$part:''));
}
function chii_row(string $source,array $row): ?array {
 $url=chii_url($source,(string)($row['url']??''));$title=trim((string)($row['title']??''));
 if(!$url||!$title||($row['source']??'')!==(CHII_FEEDS[$source]??'')||($row['otaTopic']??'')!=='chiikawa'||ota_excluded($title)||ota_game_title(in_array($source,['namco','taito','gigo','sega'],true)?str_replace('ゲームセンター','',$title):$title))return null;
 // Exact product-level codes only: no title similarity or variant inference.
 $productCode=$source==='market'?chii_jan((string)($row['officialProductCode']??'')):(in_array($source,['kitan','ensky','amiami','stale','shindaikin','agatsuma','maxfactory','heart','dreams','ckrestaurant','ramenbuta','suizokukan','marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco','bushiroad'],true)?chii_jan((string)($row['verifiedJan']??'')):'');
 // This pair was compared on the two official pages: exact title, retail price,
 // pack and launch date. Keep the existing manufacturer URL key for posted-state continuity.
 $gummyBrand='https://www.bandai.co.jp/candy/products/2026/4570117933547000.html';
 $identityUrl=$source==='family'&&$url==='https://www.family.co.jp/goods/charakuji/4754152.html'&&$title==='アニメちいかわ ヤーッ!!グミ'?$gummyBrand:$url;
 // Compare the exact venue notices and official event pages, not similar event titles.
 if(in_array($url,['https://www.sogo-seibu.jp/omiya/topics/chiikawa-2612', 'https://prtimes.jp/main/html/rd/p/000002578.000031382.html', 'https://chiikawa-info.jp/p26/pus_sgom/index.html'],true))$identityUrl='https://prtimes.jp/main/html/rd/p/000002578.000031382.html';
 if(in_array($url,['https://www.takashimaya.co.jp/kyoto/departmentstore/topics/13_1_20261210113307/?category=event-campaign', 'https://chiikawa-info.jp/p26/pus_ktsc/index.html'],true))$identityUrl='https://chiikawa-info.jp/p26/pus_ktsc/index.html';
 if(in_array($url,['https://www.0101.co.jp/078/event/detail.html?article_seq=146259&article_type=sto','https://chiikawa-info.jp/p26/pus_mfmg/index.html'],true))$identityUrl='https://chiikawa-info.jp/p26/pus_mfmg/index.html';
 $key=hash('sha256',$productCode?'jan:'.$productCode:'url:'.$identityUrl);
 $price=(string)($row['price']??'');$dates=chii_dates($row,$source);
 $facts=['title'=>mb_substr($title,0,500),'price'=>preg_match('/^[\d,]{1,15}円$/uD',$price)?$price:null,'offerAvailable'=>is_bool($row['offerAvailable']??null)?$row['offerAvailable']:null,'resaleMention'=>(bool)preg_match('/再販|再販売|再発売|再入荷/u',$title)]+$dates;
 $item=array_intersect_key($row,array_flip(['url','title','date','source','schedule','price','image','thumbnail','images','otaTopic','market','manufacturer','manual']));
 if($source==='mogumogu'&&$dates['booking_deadline']){
  $cutoff=$row['bookingDeadlineAt']??'';
  if(is_string($cutoff)&&preg_match('~^'.preg_quote($dates['booking_deadline'],'~').'T(?:[01][0-9]|2[0-3]):[0-5][0-9]:00\+09:00$~D',$cutoff)){
   $facts['bookingDeadlineAt']=$cutoff;$item['bookingDeadlineAt']=$cutoff;
  }else {$facts['booking_deadline']=$dates['booking_deadline']=null;}
 }

 if($source==='abema_market'){
  $zone=new DateTimeZone('Asia/Tokyo');
  $end=$row['publicOrderEnd']??null;
  if(!is_string($end)||!chii_exact($end,$zone)||!$dates['reservation']||$end<$dates['reservation'])return null;
  $item['publicOrderEnd']=$end;
 }
 if($source==='market'){
  $item['dateFacts']=array_filter($dates);
  if($dates['release']&&($row['releaseCollection']??'')==='https://chiikawamarket.jp/collections/'.str_replace('-','',$dates['release']))$item['releaseCollection']=$row['releaseCollection'];
  $item['offerAvailable']=$facts['offerAvailable'];
 }
 if($productCode)$item['verifiedJan']=$productCode;
 if(isset(CHII_EXTRA_FEEDS[$source])){
  $item['extraSource']=$source;$item['dateFacts']=array_filter($dates);
  if(in_array($source,['gashaonline','stale','shindaikin'],true)){
   $arrival=$row['expectedArrival']??null;
   if(is_string($arrival)&&preg_match('~^(20\d{2})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12][0-9]|3[01])|/(上旬|中旬|下旬))?$~uD',$arrival,$d)&&checkdate((int)$d[2],(int)(($d[3]??'')?:1),(int)$d[1]))$item['expectedArrival']=$arrival;
   $status=$row['preorderStatus']??'unknown';$item['preorderStatus']=in_array($status,['open','closed','upcoming','unknown'],true)?$status:'unknown';
  }
  if(in_array($source,['agatsuma','epoch','heart','marumiya','dreams','maxfactory','morishita','yamaka','ckrestaurant','ramenbuta','suizokukan','marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco','sunarrow','skater','bushiroad'],true)&&($row['catalogOnly']??false)===true)$item['catalogOnly']=true;
  if(in_array($source,['shobido','lec','yamaka','ckrestaurant','ramenbuta','suizokukan','marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco'],true)&&is_int($row['catalogRank']??null)&&$row['catalogRank']>0&&$row['catalogRank']<=30)$item['catalogRank']=$row['catalogRank'];
  $images=chii_extra_photo_list($source,$row);
  $item['manual']=true;unset($item['manufacturer'],$item['market'],$item['images']);
  if($images){$item['images']=$images;$item['image']=$images[0];}
  foreach(['image','thumbnail'] as $field)if(!chii_extra_image($source,(string)($item[$field]??'')))unset($item[$field]);
 }
 return ['key'=>$key,'url'=>$url,'jan'=>$productCode?:null,'facts'=>$facts,'item'=>$item];
}
function chii_extra_image(string $source,string $url):bool {
 if(strlen($url)>500||preg_match('/[\s<>"]/u',$url)||str_contains($url,chr(92)))return false;
 $parts=parse_url($url);if(!$parts||($parts['scheme']??'')!=='https'||isset($parts['user'])||isset($parts['pass'])||isset($parts['port'])||empty($parts['path']))return false;
 $hosts=['info'=>['chiikawa-info.jp'],'kitan'=>['kitan.jp'],'amiami'=>['img.amiami.jp','www.amiami.jp','img.amiami.com'],'ensky'=>['www.enskyshop.com','www.ensky.co.jp'],'seven'=>['www.sej.co.jp'],'movie'=>['chiikawa.toho-movie.jp'],'chiikawapark'=>['chiikawapark-tokyo.jp'],'mogumogu'=>['www.chiikawamogumogu.jp'],'namco'=>['bandainamco-am.co.jp'],'taito'=>['www.taito.co.jp'],'lawson'=>['www.lawson.co.jp'],'family'=>['www.family.co.jp'],'bakery'=>['chiikawabakery.jp'],'ccp'=>['www.atpress.ne.jp'],'talking_odm'=>['cdn.shopify.com'],'anymy'=>['anymy.jp','s3.ap-northeast-1.amazonaws.com'],'furyu'=>['furyuprize.com'],'gourmandise'=>['www.gourmandise.jp','makeshop-multi-images.akamaized.net'],'gashaonline'=>['parks2.bandainamco-am.co.jp'],'stale'=>['www.stale.jp'],'shindaikin'=>['shindaikin.jp'],'bandai_capsule'=>['www.bandai.co.jp','bandai-a.akamaihd.net'],'parade_caps'=>['www.parade-inc.net'],'parade_prize'=>['www.parade-inc.net'],'marui_events'=>['www.0101.co.jp'],'gigo'=>['assets.gigo.co.jp'],'sega'=>['segaplaza.jp'],'takashimaya_kyoto'=>['www.takashimaya.co.jp'],'sogo_omiya'=>['static.wixstatic.com'],'shobido'=>['cocobeaumo.itembox.cloud'],'sunstar'=>['www.sun-star-st.jp'],'lec'=>['lecinc.itembox.cloud'],'yamaka'=>['baseec-img-mng.akamaized.net'],'morishita'=>['cdn.shopify.com'],'ckrestaurant'=>['cdn.shopify.com','chiikawamarket.jp'],'ramenbuta'=>['cdn.shopify.com','chiikawamarket.jp'],'suizokukan'=>['cdn.shopify.com','chiikawamarket.jp'],'marimo'=>['cdn.shopify.com','chiikawamarket.jp'],'kamio'=>['cdn.shopify.com','chiikawamarket.jp'],'smallplanet'=>['cdn.shopify.com','chiikawamarket.jp'],'marushin'=>['cdn.shopify.com','chiikawamarket.jp'],'osk'=>['cdn.shopify.com','chiikawamarket.jp'],'beverly'=>['cdn.shopify.com','chiikawamarket.jp'],'tamadenco'=>['cdn.shopify.com','chiikawamarket.jp'],'bushiroad'=>['cdn.shopify.com'],'sunarrow'=>['www.sun-arrow.com'],'skater'=>['thumbnail.image.rakuten.co.jp','tshop.r10s.jp','shop.r10s.jp','image.rakuten.co.jp'],'agatsuma'=>['agatsuma.co.jp', 'www.agatsuma.co.jp'],'epoch'=>['epoch.jp'],'maxfactory'=>['www.goodsmile.com'],'heart'=>['heart-ltd.jp'],'marumiya'=>['static.marumiya.co.jp'],'dreams'=>['image1.shopserve.jp']];
 if($source==='ccp'&&!preg_match('~^/releases/[0-9]{5,8}/(?:LL_)?img_[0-9]+_[0-9]+\.(?:jpe?g|png|webp)$~iD',$parts['path']))return false;
 if($source==='talking_odm'&&!preg_match('~^/s/files/1/0786/0538/6009/files/[A-Za-z0-9_.%-]+\.(?:jpe?g|png|webp)$~iD',$parts['path']))return false;
 if($source==='marui_events'&&(!preg_match('~^/contents2/storenews/078/[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp)$~iD',$parts['path'])||isset($parts['query'])||isset($parts['fragment'])))return false;
 if(in_array($source,['parade_caps','parade_prize'],true)&&(!preg_match('~^/wp-parade/wp-content/uploads/20[0-9]{2}/(?:0[1-9]|1[0-2])/[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp)$~iD',$parts['path'])||isset($parts['query'])||isset($parts['fragment'])))return false;
 if($source==='anymy'&&($parts['host']??'')==='s3.ap-northeast-1.amazonaws.com'&&!str_starts_with($parts['path'],'/img.fancommerce.jp/prod-anymy_/'))return false;
 if($source==='gourmandise'&&($parts['host']??'')==='makeshop-multi-images.akamaized.net'&&!str_starts_with($parts['path'],'/gourmandise/itemimages/')&&!preg_match('~^/gourmandise/shopimages/\d{2}/\d{2}/\d+_\d{12}\.(?:jpg|jpeg|webp|png)$~iD',$parts['path']))return false;
 if($source==='sogo_omiya'&&!preg_match('~^/media/4fd7f2_[a-f0-9]{32}\~mv2\.(?:jpe?g|png|webp)$~iD',$parts['path']))return false;
 if($source==='shobido'&&!preg_match('~^/product/[0-9]{3}/[0-9]{12}/[0-9]{12}-[0-9]{2}\.(?:png|jpe?g|webp)$~iD',$parts['path']))return false;
 if($source==='lec'&&!preg_match('~^/product/[0-9]{3}/([0-9]{12})/\1-[0-9]{2,3}\.(?:jpe?g|png|webp)$~iD',$parts['path']))return false;
 if($source==='yamaka'&&(!preg_match('~^/images/item/origin/[a-f0-9]{32}\.(?:jpe?g|png|webp)$~iD',$parts['path'])||isset($parts['query'])||isset($parts['fragment'])))return false;
 if(in_array($source,['morishita','ckrestaurant','ramenbuta','suizokukan','marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco'],true)){
  $pattern=($parts['host']??'')==='chiikawamarket.jp'&&$source!=='morishita'?'~^/cdn/shop/(?:files|products)/[A-Za-z0-9_.%-]+\.(?:png|jpe?g|webp)$~iD':'~^/s/files/1/0626/7142/1681/(?:files|products)/[A-Za-z0-9_.%-]+\.(?:png|jpe?g|webp)$~iD';
  if(!preg_match($pattern,$parts['path']))return false;
 }
 if($source==='bushiroad'&&!preg_match('~^/s/files/1/0557/9761/2751/(?:files|products)/[A-Za-z0-9_.%-]+\.(?:png|jpe?g|webp)$~iD',$parts['path']))return false;
 if($source==='sunarrow'&&!preg_match('~^/wp_control/wp-content/uploads/20[0-9]{2}/[0-9]{2}/[A-Za-z0-9_.%-]+\.(?:png|jpe?g|webp)$~iD',$parts['path']))return false;
 if($source==='skater'&&!preg_match('~^/(?:@0_mall/)?casmin/cabinet/[A-Za-z0-9_./%-]+\.(?:png|jpe?g|webp)$~iD',$parts['path']))return false;
 if($source==='sunstar'&&!preg_match('~^/_GgN4t0LN/wp-content/uploads/20[0-9]{2}/[0-9]{2}/[^/?#<>]{1,200}\.(?:jpe?g|png|webp)$~iD',$parts['path']))return false;
 if($source==='agatsuma'){
  if($parts['path']==='/_next/image'){
   // Only the exact manufacturer-hosted photo variants linked by the product carousel.
   if(($parts['host']??'')!=='www.agatsuma.co.jp'||isset($parts['fragment']))return false;
   parse_str((string)($parts['query']??''),$q);
   $inner=is_string($q['url']??null)?parse_url($q['url']):false;
   if(count($q)!==3||($q['w']??null)!=='1920'||($q['q']??null)!=='90'||!$inner||($inner['scheme']??'')!=='https'||!in_array($inner['host']??'',['agatsuma.co.jp','www.agatsuma.co.jp'],true)||isset($inner['query'])||isset($inner['fragment'])||isset($inner['user'])||isset($inner['pass'])||isset($inner['port']))return false;
   return (bool)preg_match('~^/product/(?:new_goods/image/chiikawa/[a-z0-9_-]+|[a-f0-9]{40})\.(?:png|jpe?g|webp)$~iD',$inner['path']??'');
  }
  if(!preg_match('~^/product/new_goods/image/chiikawa/[a-z0-9_-]+\.(?:png|jpe?g|webp)$~iD',$parts['path']))return false;
 }
 if($source==='epoch'&&!preg_match('~^/ty/whip/img/catalog/item/w[0-9]{2,4}\.(?:png|jpe?g|webp)$~iD',$parts['path']))return false;
 if($source==='maxfactory'&&!preg_match('~^/gsc-webrevo-sdk-storage-prd/product/image/[a-z0-9_/-]+\.(?:png|jpe?g|webp)$~iD',$parts['path']))return false;
 if($source==='heart'&&!preg_match('~^/wp-content/uploads/20[0-9]{2}/[0-9]{2}/[a-z0-9_-]+\.(?:jpg|jpeg|png|webp)$~iD',$parts['path']))return false;
 if($source==='marumiya'&&!preg_match('~^/uploads/images/[0-9a-f.]+\.(?:jpg|jpeg|png|webp)$~iD',$parts['path']))return false;
 if($source==='movie')return ($parts['host']??'')==='chiikawa.toho-movie.jp'&&!isset($parts['query'])&&!isset($parts['fragment'])&&preg_match('~^/assets/img2/spitem/chi_nyupure-[0-9]{1,2}\.(?:png|jpe?g|webp)$~iD',$parts['path']);
 if($source==='seven')return ($parts['host']??'')==='www.sej.co.jp'&&!isset($parts['query'])&&!isset($parts['fragment'])&&chii_seven_photo_path($parts['path']);
 if($source==='mogumogu'&&$url===CHII_KAMAKURA_PRESS_IMAGE)return true;
 if(in_array($source,['mogumogu','chiikawapark','info'],true)){
  if(isset($parts['fragment']))return false;
  if($source==='info'&&preg_match('~^(/p[0-9]{2}/[a-zA-Z0-9_-]+)/~D',$parts['path'],$m))return chii_event_photo($source,$url,'https://chiikawa-info.jp'.$m[1].'/index.html')===$url;
  return chii_event_photo($source,$url,'')===$url;
 }
 if($source==='dreams'&&!preg_match('~^/dreams6-shop\.com/pic-labo/(?:llimg/)?[a-z0-9_-]+\.(?:jpg|jpeg|png|webp)$~iD',$parts['path']))return false;
 return in_array($parts['host']??'',$hosts[$source]??[],true);
}
function chii_event_plan(?array $before,array $after):array {
 if($before===null)return ['new'=>true,'changes'=>[],'dates'=>array_filter(array_intersect_key($after,array_flip(CHII_DATE_FIELDS)),static fn($v)=>$v!==null)];
 $changes=[];$dates=[];
 foreach($after as $k=>$v)if($v!==($before[$k]??null)){
  // A source omitting a field does not establish a cancellation or a new date.
  if($v===null)continue;
  $changes[$k]=['from'=>$before[$k]??null,'to'=>$v];
  if(in_array($k,CHII_DATE_FIELDS,true))$dates[$k]=$v;
 }
 return ['new'=>false,'changes'=>$changes,'dates'=>$dates];
}
function chii_db(array $config):PDO {
 $pdo=new PDO($config['db_dsn'],$config['db_user'],$config['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
 return $pdo;
}
function chii_init(PDO $db):void {
 $db->exec("CREATE TABLE IF NOT EXISTS sph_chii_items (item_key CHAR(64) CHARACTER SET ascii PRIMARY KEY, jan CHAR(13) CHARACTER SET ascii NULL, first_seen BIGINT NOT NULL, INDEX (jan)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS sph_chii_listings (source VARCHAR(12) CHARACTER SET ascii NOT NULL, item_key CHAR(64) CHARACTER SET ascii NOT NULL, url VARCHAR(300) NOT NULL, item_json MEDIUMTEXT NOT NULL, facts_json TEXT NOT NULL, revision INT UNSIGNED NOT NULL DEFAULT 1, first_seen BIGINT NOT NULL, last_seen BIGINT NOT NULL, PRIMARY KEY(source,item_key), INDEX(item_key), INDEX(last_seen)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS sph_chii_events (event_key CHAR(64) CHARACTER SET ascii PRIMARY KEY, item_key CHAR(64) CHARACTER SET ascii NOT NULL, source VARCHAR(12) CHARACTER SET ascii NOT NULL, kind VARCHAR(20) CHARACTER SET ascii NOT NULL, event_json TEXT NOT NULL, detected_at BIGINT NOT NULL, INDEX(item_key,detected_at), INDEX(detected_at,kind)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS sph_chii_runs (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, source VARCHAR(12) CHARACTER SET ascii NOT NULL, result VARCHAR(12) CHARACTER SET ascii NOT NULL, fetched_at BIGINT NULL, finished_at BIGINT NOT NULL, items INT UNSIGNED NOT NULL, added INT UNSIGNED NOT NULL, changed INT UNSIGNED NOT NULL, INDEX(source,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}
function chii_run_record(PDO $db,string $source,string $status,?int $fetched,int $items,int $new,int $changed):void {
 $db->prepare('INSERT INTO sph_chii_runs(source,result,fetched_at,finished_at,items,added,changed) VALUES(?,?,?,?,?,?,?)')->execute([chii_storage_source($source),$status,$fetched,time(),$items,$new,$changed]);
}
function chii_event(PDO $db,array $v,string $source,string $kind,string $identity,array $facts,int $now):void {
 $hash=hash('sha256',$v['key'].':'.$kind.':'.$identity);
 $db->prepare('INSERT INTO sph_chii_events(event_key,item_key,source,kind,event_json,detected_at) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE event_key=VALUES(event_key)')->execute([$hash,$v['key'],chii_storage_source($source),$kind,chii_json($facts),$now]);
}
function chii_store(PDO $db,string $source,array $result,int $now):array {
 $fetched=strtotime((string)($result['fetchedAt']??''));
 if(!$fetched||!isset($result['items'])||!is_array($result['items']))throw new RuntimeException('Missing source result');
 $quality=!empty($result['snapshot'])?'snapshot':(!empty($result['failed'])||!empty($result['detailFailures'])?'partial':'live');
 // Do not lose previously verified full galleries/JAN/date just because
 // the official vendor list supplied only its first image in this refresh.
 if(isset(CHII_MARKET_VENDOR_MAKERS[$source])){
  $oldByUrl=$db->prepare('SELECT item_json FROM sph_chii_listings WHERE source=? AND url=? ORDER BY last_seen DESC LIMIT 1');
  foreach($result['items'] as &$row){
   if(!is_array($row)||!chii_url($source,(string)($row['url']??'')))continue;
   $oldByUrl->execute([chii_storage_source($source),$row['url']]);$raw=$oldByUrl->fetchColumn();$oldByUrl->closeCursor();
   $previous=is_string($raw)?json_decode($raw,true):null;
   if(!is_array($previous)||($previous['title']??'')!==($row['title']??''))continue;
   $currentImage=(string)($row['image']??'');$oldImage=(string)($previous['image']??'');
   if(!$currentImage||!$oldImage||basename((string)parse_url($currentImage,PHP_URL_PATH))!==basename((string)parse_url($oldImage,PHP_URL_PATH)))continue;
   if(count($row['images']??[])===1&&count($previous['images']??[])>1){$row['images']=$previous['images'];$row['image']=$previous['image'];}
   if(!isset($row['verifiedJan'])&&!empty($previous['verifiedJan']))$row['verifiedJan']=$previous['verifiedJan'];
   if(!isset($row['dateFacts']['listed'])&&!empty($previous['dateFacts']['listed']))$row['dateFacts']['listed']=$previous['dateFacts']['listed'];
  }unset($row);
 }
 $rows=[];foreach(array_slice($result['items'],0,100) as $r)if(is_array($r)&&($v=chii_row($source,$r)))$rows[$v['key']]=$v;
 if($result['items']&&!$rows)$quality='partial';
 $storageSource=chii_storage_source($source);
 $db->beginTransaction();
 try{
  $seen=$db->prepare('SELECT facts_json,revision,last_seen FROM sph_chii_listings WHERE source=? AND item_key=? FOR UPDATE');
  $keep=$db->prepare('INSERT INTO sph_chii_items(item_key,jan,first_seen) VALUES(?,?,?) ON DUPLICATE KEY UPDATE item_key=VALUES(item_key)');
  $write=$db->prepare('INSERT INTO sph_chii_listings(source,item_key,url,item_json,facts_json,revision,first_seen,last_seen) VALUES(?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE url=VALUES(url),item_json=VALUES(item_json),facts_json=VALUES(facts_json),revision=VALUES(revision),last_seen=VALUES(last_seen)');
  $new=0;$changed=0;
  foreach($rows as $v){
   $seen->execute([$storageSource,$v['key']]);$old=$seen->fetch(PDO::FETCH_ASSOC);$seen->closeCursor();
   if($old&&(int)$old['last_seen']>$fetched)continue;
   $before=$old?json_decode($old['facts_json'],true,16,JSON_THROW_ON_ERROR):null;
   $plan=chii_event_plan($before,$v['facts']);$revision=$old?(int)$old['revision']+($plan['changes']?1:0):1;
   $merged=array_replace($before??[],array_filter($v['facts'],static fn($x)=>$x!==null));
   $keep->execute([$v['key'],$v['jan'],$now]);
   $write->execute([$storageSource,$v['key'],$v['url'],chii_json($v['item']),chii_json($merged),$revision,$now,$fetched]);
   if($plan['new']){$new++;chii_event($db,$v,$source,'first_seen','first',[],$now);}
   if($plan['changes']){$changed++;chii_event($db,$v,$source,'changed',$source.':'.$revision,$plan['changes'],$now);}
   foreach($plan['dates'] as $kind=>$value)chii_event($db,$v,$source,$kind,$value,['date'=>$value],$now);
  }
  chii_run_record($db,$source,$quality,$fetched,count($rows),$new,$changed);
  $db->commit();
  return ['source'=>$source,'quality'=>$quality,'items'=>count($rows),'new'=>$new,'changed'=>$changed];
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
const CHII_PUBLIC_BACKUP_KEYS=['ckrestaurant','ramenbuta','suizokukan','info','amiami','bandai_capsule','gigo','sega','epoch','parade_caps','parade_prize','dreams','marui_events','tokyo_bangai','abema_market'];
function chii_public_backup(string $source,string $body,int $now):?array {
 if(!in_array($source,CHII_PUBLIC_BACKUP_KEYS,true)||strlen($body)>500000)return null;
 $saved=json_decode($body,true,24);
 if(!is_array($saved)||($saved['source']??'')!==$source||!is_array($saved['items']??null))return null;
 $fetched=strtotime((string)($saved['fetchedAt']??''));
 if(!$fetched||$fetched>$now||$fetched<$now-36*3600)return null;
 $items=array_values(array_filter(array_slice($saved['items'],0,40),static fn($v)=>is_array($v)&&chii_row($source,$v)!==null));
 return $items?['items'=>$items,'fetchedAt'=>gmdate('c',$fetched),'failed'=>['live-unavailable'],'snapshot'=>true]:null;
}
function chii_read_public_backup(string $source,int $now):?array {
 if(!in_array($source,CHII_PUBLIC_BACKUP_KEYS,true))return null;
 $body=@file_get_contents(__DIR__.'/chiikawa-public-'.$source.'.json',false,null,0,500001);
 return is_string($body)?chii_public_backup($source,$body,$now):null;
}
function chii_collect(PDO $db,string $source):array {
 $lock=$db->prepare('SELECT GET_LOCK(?,0)');$lock->execute(['sph_chii_'.$source]);
 if((int)$lock->fetchColumn()!==1)throw new RuntimeException('Collector already running');
 $lock->closeCursor();
 try{
  chii_init($db);
  try{$result=match($source){
   'market'=>ota_market_list(),'list'=>ota_list(),'bandai','takara'=>ota_manufacturer_list($source),
   'info'=>chii_extra_info_list(),'kitan'=>chii_extra_kitan_list(),'amiami'=>chii_extra_amiami_list(),'ensky'=>chii_extra_ensky_list(),'seven'=>chii_extra_seven_list(),'movie'=>chii_extra_movie_list(),
   'chiikawapark'=>chii_extra_chiikawapark_list(),'mogumogu'=>chii_extra_mogumogu_list(),
   'namco'=>chii_extra_namco_list(),'taito'=>chii_extra_taito_list(),'lawson'=>chii_extra_lawson_list(),'family'=>chii_extra_family_list(),
   'bakery','anymy','furyu','gourmandise'=>chii_partner_list($source),
   'ccp','talking_odm'=>chii_spotlight_list($source),
   'gashaonline'=>chii_gashaonline_list(),'stale'=>chii_extra_stale_list(),'shindaikin'=>chii_extra_shindaikin_list(),
   'bandai_capsule'=>chii_extra_bandai_capsule_list(),
   'parade_caps'=>chii_extra_parade_caps_list(),
   'parade_prize'=>chii_extra_parade_prize_list(),
   'chiikawaland'=>chii_extra_chiikawaland_list(),
   'marui_events'=>chii_extra_marui_events_list(),
   'gigo'=>chii_extra_gigo_list(),
   'sega'=>chii_extra_sega_list(),
   'takashimaya_kyoto'=>chii_extra_takashimaya_kyoto_list(),
   'tokyo_bangai'=>chii_extra_tokyo_bangai_list(),
   'yz_goods'=>chii_extra_yz_goods_list(),
   'abema_market'=>chii_extra_abema_market_list(),
   'sogo_omiya'=>chii_extra_sogo_omiya_list(),
   'lec','yamaka','morishita'=>chii_household_maker_list($source),
   'ckrestaurant','ramenbuta','suizokukan'=>chii_series_catalog($source),
   'marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco','sunarrow','skater','bushiroad'=>chii_expand_maker_list($source),
   'shobido','sunstar','agatsuma','epoch','maxfactory','heart','marumiya','dreams'=>chii_catalog_list($source)
  };}
  catch(Throwable){$result=null;}
  if($result===null||(empty($result['items'])&&!empty($result['failed'])))$result=chii_read_public_backup($source,time())??$result;
  if($result===null){chii_run_record($db,$source,'failed',null,0,0,0);return ['source'=>$source,'quality'=>'failed','items'=>0,'new'=>0,'changed'=>0];}
  return chii_store($db,$source,$result,time());
 }finally{$release=$db->prepare('SELECT RELEASE_LOCK(?)');$release->execute(['sph_chii_'.$source]);$release->closeCursor();}
}
function chii_report(PDO $db):array {
 $counts=[];foreach(['items','listings','events','runs'] as $table)$counts[$table]=(int)$db->query('SELECT COUNT(*) FROM sph_chii_'.$table)->fetchColumn();
 $q=$db->prepare('SELECT result,fetched_at,finished_at,items,added,changed FROM sph_chii_runs WHERE source=? ORDER BY id DESC LIMIT 1');
 $sources=[];foreach(array_keys(CHII_FEEDS) as $key){$q->execute([chii_storage_source($key)]);$sources[$key]=$q->fetch(PDO::FETCH_ASSOC)?:null;$q->closeCursor();}
 return ['counts'=>$counts,'sources'=>$sources];
}

// Read the last eligible collection only; an item disappearing from a live feed is not a cancellation.
function chii_latest_feed_runs(PDO $db,string $source,int $now):array {
 $q=$db->prepare('SELECT result,fetched_at,items FROM sph_chii_runs WHERE source=? ORDER BY id DESC LIMIT 1');
 $storageSource=chii_storage_source($source);
 $q->execute([$storageSource]);$latest=$q->fetch(PDO::FETCH_ASSOC)?:[];$q->closeCursor();
 if(($latest['result']??'')==='live'&&(int)($latest['fetched_at']??0)>=$now-36*3600)return [$latest,$latest];
 $q=$db->prepare("SELECT result,fetched_at,items FROM sph_chii_runs WHERE source=? AND fetched_at BETWEEN ? AND ? AND (result='live' OR items>0) ORDER BY fetched_at DESC,id DESC LIMIT 1");
 $q->execute([$storageSource,$now-36*3600,$now]);$cached=$q->fetch(PDO::FETCH_ASSOC)?:[];$q->closeCursor();
 return [$latest,$cached];
}
function chii_extra_views(PDO $db,int $now):array {
 $feeds=[];
 $q=$db->prepare('SELECT item_key,item_json,first_seen FROM sph_chii_listings WHERE source=? AND last_seen=? ORDER BY first_seen DESC,item_key ASC LIMIT 40');
 foreach(CHII_EXTRA_FEEDS as $source=>$label){
  [$latest,$usable]=chii_latest_feed_runs($db,$source,$now);
  $fetched=(int)($usable['fetched_at']??0);$items=[];
  if($fetched&&($source!=='chiikawaland'||chii_land_notice_current($now))){
   $q->execute([chii_storage_source($source),$fetched]);while($r=$q->fetch(PDO::FETCH_ASSOC)){
    $item=json_decode($r['item_json'],true,32,JSON_THROW_ON_ERROR);
    if(!chii_url($source,(string)($item['url']??'')))continue;
    if($source==='abema_market'&&!chii_abema_current($item,$now))continue;
    $item['dailyKey']=$r['item_key'];
    $first=(int)($r['first_seen']??0);if($first>0&&$first<=$now)$item['firstCollectedAt']=gmdate('c',$first);
    $items[]=$item;
   }$q->closeCursor();
  }
  $live=($latest['result']??'')==='live'&&$fetched===(int)($latest['fetched_at']??0)&&$fetched>0;
  $partial=($latest['result']??'')==='partial'&&$fetched===(int)($latest['fetched_at']??0)&&!!$items;
  $feeds[$source]=['items'=>$items,'failed'=>$live?[]:[$source],'partial'=>$partial,'snapshot'=>!$live&&!$partial&&!!$items,'fetchedAt'=>$fetched?gmdate('c',$fetched):null];
 }
 return $feeds;
}
function chii_exact(string $value,DateTimeZone $zone):?DateTimeImmutable {
 if(!preg_match('/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/D',$value))return null;
 $dt=DateTimeImmutable::createFromFormat('!Y-m-d',$value,$zone);
 return $dt&&$dt->format('Y-m-d')===$value?$dt:null;
}
function chii_today_rank(array $f,DateTimeImmutable $today,?int $now=null):?array {
 $zone=$today->getTimezone();$choices=[];
 $cutoff=strtotime((string)($f['bookingDeadlineAt']??''));
 if($cutoff&&$cutoff<=($now??$today->getTimestamp()))return null;

 if(preg_match('/(?:発売|販売|予約|開催)(?:日|開始|受付)?(?:の|を)?(?:延期|中止|停止|見合わせ)/u',(string)($f['title']??'')))return null;
 $end=chii_exact((string)($f['event_end']??''),$zone);
 if($end&&$end<$today)return null;
 $labels=['admission'=>'admission','booking_deadline'=>'booking_deadline','first_sale'=>'first_sale','release'=>'release','reservation'=>'reservation','appearance'=>'appearance','event_start'=>'event_start','event_end'=>'event_end'];
 foreach($labels as $kind=>$label){
  $dt=chii_exact((string)($f[$kind]??''),$zone);if(!$dt)continue;
  $gap=(int)$today->diff($dt)->format('%r%a');$date=$dt->format('Y-m-d');
  if($kind==='booking_deadline'&&$gap>=0&&$gap<=1)$choices[]=['rank'=>$gap===0?-2:-1,'gap'=>$gap,'kind'=>$label.($gap===0?'_today':'_soon'),'date'=>$date];
  elseif(in_array($kind,['reservation','admission'],true)&&($gap===0||$gap===1))$choices[]=['rank'=>-1,'gap'=>$gap,'kind'=>$label.($gap===0?'_today':'_soon'),'date'=>$date];
  elseif($gap===0)$choices[]=['rank'=>0,'gap'=>0,'kind'=>$label.'_today','date'=>$date];
  elseif($gap>0&&$gap<=14&&($kind!=='event_end'||$gap<=2))$choices[]=['rank'=>$gap<=7?2:4,'gap'=>$gap,'kind'=>$label.'_soon','date'=>$date];
 }
 $field=isset($f['announced'])?'announced':'listed';$recent=chii_exact((string)($f[$field]??''),$zone);
 $future=chii_exact((string)($f['release']??''),$zone);
 $announcedFuture=$future&&$future>$today&&$future<=$today->modify('+21 days');
 if($recent&&(($f['offerAvailable']??null)!==false||$announcedFuture)){
  $gap=(int)$today->diff($recent)->format('%r%a');
  if($gap===0||$gap===-1||($announcedFuture&&$gap>=-3&&$gap<0))$choices[]=['rank'=>$gap===0?1:3,'gap'=>abs($gap),'kind'=>$field,'date'=>$recent->format('Y-m-d')];
 }
 if(!$choices)return null;
 usort($choices,static fn($a,$b)=>[$a['rank'],$a['gap']]<=>[$b['rank'],$b['gap']]);
 return $choices[0];
}
function chii_today(PDO $db,int $now):array {
 $zone=new DateTimeZone('Asia/Tokyo');$today=(new DateTimeImmutable('@'.$now))->setTimezone($zone)->setTime(0,0);
 $amiBaseline=(int)$db->query("SELECT MIN(finished_at) FROM sph_chii_runs WHERE source='amiami' AND result IN ('live','partial')")->fetchColumn();
 $q=$db->prepare('SELECT item_key,source,item_json,facts_json,last_seen,first_seen FROM sph_chii_listings WHERE last_seen BETWEEN ? AND ? ORDER BY last_seen DESC,item_key ASC,source ASC LIMIT 1800');
 $q->execute([$now-36*3600,$now]);$items=[];$links=[];$extraTimes=[];
 foreach(CHII_EXTRA_FEEDS as $source=>$label){[, $usable]=chii_latest_feed_runs($db,$source,$now);$extraTimes[$source]=(int)($usable['fetched_at']??0);}
 foreach($q as $row){
  $row['source']=chii_public_source($row['source']);
  if($row['source']==='chiikawaland'&&!chii_land_notice_current($now))continue;
  $f=json_decode($row['facts_json'],true,16,JSON_THROW_ON_ERROR);$item=json_decode($row['item_json'],true,32,JSON_THROW_ON_ERROR);
  if(!is_array($item)||!is_array($f)||!chii_url($row['source'],(string)($item['url']??'')))continue;
  if($row['source']==='abema_market'&&!chii_abema_current($item,$now))continue;
  if($row['source']==='market'&&empty($item['dateFacts']['release']))$f['release']=null;
  if(isset($extraTimes[$row['source']])&&(int)$row['last_seen']!==$extraTimes[$row['source']])continue;
  $key=$row['item_key'];
  $links[$key][$item['url']]=['source'=>$item['source'],'url'=>$item['url'],'schedule'=>mb_substr((string)($item['schedule']??''),0,110)];
  $rank=chii_today_rank($f,$today,$now);
  if(!$rank&&$row['source']==='amiami'&&$amiBaseline&&(int)$row['first_seen']>$amiBaseline){
   // Observation in our collector, never a claimed reservation opening or launch date.
   $seen=(new DateTimeImmutable('@'.$row['first_seen']))->setTimezone($zone)->setTime(0,0);
   $gap=(int)$seen->diff($today)->format('%r%a');
   if($gap===0||$gap===1)$rank=['rank'=>3,'gap'=>$gap,'kind'=>'listing_found','date'=>$seen->format('Y-m-d')];
  }
  if(!$rank)continue;
  $priority=[$rank['rank'],$rank['gap'],($row['source']==='market'?0:(in_array($row['source'],['bandai','takara'],true)?1:2)),-(int)$row['last_seen'],$key];
  if(isset($items[$key])&&$items[$key]['sort']<=$priority)continue;
  $item['dailyKey']=$key;
  $items[$key]=['sort'=>$priority,'item'=>$item,'reason'=>$rank['kind'],'date'=>$rank['date'],'facts'=>array_intersect_key($f,array_flip(['title','reservation','admission','booking_deadline','bookingDeadlineAt','first_sale','release','appearance','event_start','event_end','price','offerAvailable']))];
 }
 $items=array_values($items);usort($items,static fn($a,$b)=>$a['sort']<=>$b['sort']);
 foreach($items as &$v){
  unset($v['sort']);$related=$links[$v['item']['dailyKey']]??[];unset($related[$v['item']['url']]);
  if($related)$v['item']['relatedSources']=array_slice(array_values($related),0,5);
 }unset($v);
 // Keep a separate dated pool so high-volume announcements cannot crowd out the calendar.
 $end=$today->modify('+6 days');$weekly=array_filter($items,static function(array $entry)use($today,$end,$zone):bool{
  foreach(['release','reservation','admission','booking_deadline','first_sale','appearance','event_start','event_end'] as $field){
   $date=chii_exact((string)($entry['facts'][$field]??''),$zone);
   if($date&&$date>=$today&&$date<=$end)return true;
  }
  return false;
 });
 // The client hides posted and skipped drafts held on the device before showing the first three.
 return ['asOf'=>$today->format('Y-m-d'),'candidates'=>array_slice($items,0,48),'weekly'=>array_slice(array_values($weekly),0,48)];
}

// Separate, private Chiikawa journal (never mixed with Sanrio posting records).
function chii_history_entry(array $e,int $now):bool {
 if(!is_string($e['id']??null)||strlen($e['id'])>2500||!str_starts_with($e['id'],'https://')||!is_int($e['time']??null)||$e['time']<1||$e['time']>$now*1000+600000||!in_array($e['state']??null,['done','skip','clear'],true))return false;
 if(!is_array($e['keys']??null)||!array_is_list($e['keys'])||count($e['keys'])>100)return false;
 foreach($e['keys'] as $key)if(!is_string($key)||strlen($key)>2500)return false;
 return is_array($e['item']??null)&&is_string($e['item']['url']??null)&&is_string($e['item']['title']??null)&&strlen(chii_json($e))<=16000;
}
function chii_history(PDO $db,?array $entries,int $now):array {
 $db->exec("CREATE TABLE IF NOT EXISTS sph_chii_user_history_v1 (uid CHAR(64) PRIMARY KEY, stamp BIGINT NOT NULL, body TEXT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 if($entries!==null){
  if(!array_is_list($entries)||count($entries)>80)throw new InvalidArgumentException();
  foreach($entries as $e)if(!is_array($e)||!chii_history_entry($e,$now))throw new InvalidArgumentException();
  $q=$db->prepare("INSERT INTO sph_chii_user_history_v1(uid,stamp,body) VALUES(?,?,?) ON DUPLICATE KEY UPDATE body=IF(VALUES(stamp)>stamp,VALUES(body),body),stamp=GREATEST(stamp,VALUES(stamp))");
  $db->beginTransaction();
  try{foreach($entries as $e)$q->execute([hash('sha256',$e['id']),$e['time'],chii_json($e)]);$db->commit();}
  catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
  return ['ok'=>true,'stored'=>count($entries)];
 }
 $q=$db->query('SELECT body FROM sph_chii_user_history_v1 ORDER BY stamp DESC LIMIT 5000');
 $rows=[];while(($body=$q->fetchColumn())!==false){$e=json_decode($body,true);if(is_array($e))$rows[]=$e;}
 return ['ok'=>true,'entries'=>$rows];
}
if(defined('CHII_COLLECT_TEST'))return;
header('Content-Type: application/json; charset=utf-8');header('Cache-Control: no-store');
function chii_out(array $a,int $status=200):void {http_response_code($status);echo chii_json($a);exit;}
$config=require __DIR__.'/config.php';
$source=(string)($_GET['source']??'');$method=$_SERVER['REQUEST_METHOD']??'';$origin=(string)($_SERVER['HTTP_ORIGIN']??'');
if(in_array($source,['today','feeds','photo','gallery','history'],true)&&$origin!==''){
 if(!in_array($origin,$config['allowed_origins']??[],true))chii_out(['ok'=>false],403);
 header('Access-Control-Allow-Origin: '.$origin);header('Vary: Origin');
 header('Access-Control-Allow-Headers: Authorization, Content-Type');header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
 if($method==='OPTIONS'){http_response_code(204);exit;}
}
$token='';if(preg_match('/^Bearer\s+(.+)$/i',$_SERVER['HTTP_AUTHORIZATION']??'',$m))$token=trim($m[1]);
$key=(string)($config['sync_key']??'');if(!$key||!hash_equals($key,$token))chii_out(['ok'=>false],401);
// Only the read-only shortlist is available to the browser; collection and counters stay server-only.
if($origin!==''&&(!in_array($source,['today','feeds','photo','gallery','history'],true)||($method!=='GET'&&!($source==='history'&&$method==='POST'))))chii_out(['ok'=>false],403);
try{
 if($source==='history'&&in_array($method,['GET','POST'],true)){
  $entries=null;
  if($method==='POST'){
   if(!in_array($origin,$config['allowed_origins']??[],true))chii_out(['ok'=>false],403);
   $raw=(string)file_get_contents('php://input',false,null,0,1280001);$entries=json_decode($raw,true);
   if(strlen($raw)>1280000||!is_array($entries))chii_out(['ok'=>false],400);
  }
  try{chii_out(chii_history(chii_db($config),$entries,time()));}catch(InvalidArgumentException){chii_out(['ok'=>false],400);}
 }
 if($method==='GET'&&$source==='gallery'){
  $feed=(string)($_GET['feed']??'gourmandise');$url=(string)($_GET['url']??'');
  $db=chii_db($config);
  $images=$feed==='gourmandise'?chii_gour_gallery($db,$url):(chii_maker_gallery_supported($feed)?chii_maker_gallery($db,$feed,$url):chii_parade_gallery($db,$feed,$url));
  chii_out(['ok'=>true,'images'=>$images]);
 }
 if($method==='GET'&&$source==='photo'){
  $feed=(string)($_GET['feed']??'');$url=(string)($_GET['url']??'');$image=(string)($_GET['image']??'');
  if(!($feed==='overseas'?chii_overseas_photo_registered($url,$image):chii_photo_registered(chii_db($config),$feed,$url,$image)))chii_out(['ok'=>false],404);
  [$mime,$bytes]=chii_image_bytes($image);
  header('Content-Type: '.$mime);header('X-Content-Type-Options: nosniff');echo $bytes;exit;
 }
 if($method==='GET'&&$source==='today')chii_out(['ok'=>true]+chii_today(chii_db($config),time()));
 if($method==='GET'&&$source==='feeds')chii_out(['ok'=>true,'feeds'=>chii_extra_views(chii_db($config),time())]);
 if($method==='POST'&&isset(CHII_FEEDS[$source]))chii_out(['ok'=>true]+chii_collect(chii_db($config),$source));
 if($method==='GET'&&$source==='report')chii_out(['ok'=>true]+chii_report(chii_db($config)));
 chii_out(['ok'=>false],400);
}catch(Throwable $e){chii_out(['ok'=>false,'error'=>'collection unavailable'],502);}
