<?php
declare(strict_types=1);

// Each URL comes from its OEM's public Chiikawa catalog. Do not follow user-provided URLs.
const CHII_KITAN_CATALOG='https://kitan.jp/products_category/%E3%81%A1%E3%81%84%E3%81%8B%E3%82%8F/';
const CHII_ENSKY_CATALOG='https://www.ensky.co.jp/js/flexibleSearch/search.json'; // feed used by /character/1135.html

function chii_maker_title(string $title):bool {
 return ota_topic($title)==='chiikawa'&&!ota_excluded($title)&&!ota_game_title($title)&&mb_strlen($title)<=180;
}
function chii_maker_period(string $raw):string {
 $raw=mb_convert_kana($raw,'n','UTF-8');
 if(!preg_match('/^(20\d{2})年\s*(\d{1,2})月\s*(?:(\d{1,2})日(?:[（(][月火水木金土日][)）])?|([上下中]旬))?(?:\s*(?:発売予定|予定|順次発売|より順次発売))?$/uD',trim($raw),$m))return '';
 $y=(int)$m[1];$mo=(int)$m[2];$d=(int)($m[3]??0);
 if(!checkdate($mo,$d?:1,$y))return '';
 return sprintf('%04d-%02d',$y,$mo).($d?sprintf('-%02d',$d):(!empty($m[4])?'/'.$m[4]:''));
}
function chii_maker_price(string $raw):string {
 $raw=mb_convert_kana($raw,'n','UTF-8');
 if(!preg_match('/^(?:1回\s*)?([0-9]{1,3}(?:,[0-9]{3})*|[0-9]{1,6})\s*円(?=$|[\s(（])/u',trim($raw),$m))return '';
 return number_format((int)str_replace(',','',$m[1])).'円';
}
function chii_kitan_catalog_urls(string $html):array {
 $x=news_doc($html);$nodes=$x->query('//li[contains(concat(" ",normalize-space(@class)," ")," c-productBox__item ")]/a/@href');
 if(!$nodes||!$nodes->length)throw new RuntimeException('キタンクラブの公式一覧を確認できませんでした。');
 $urls=[];
 foreach($nodes as $node){
  $u=trim($node->nodeValue);
  if(preg_match('~^https://kitan\.jp/products/[a-z0-9_-]+/$~D',$u))$urls[$u]=true;
 }
 if(!$urls)throw new RuntimeException('キタンクラブの商品URLを確認できませんでした。');
 return array_slice(array_keys($urls),0,14);
}
function chii_kitan_detail_row(string $html,string $url):?array {
 $x=news_doc($html);$root=$x->query('//div[contains(concat(" ",normalize-space(@class)," ")," c-productDetail ")]')->item(0);
 if(!$root)throw new RuntimeException('キタンクラブの商品本体を確認できませんでした。');
 $title=news_text($x->query('.//h2[contains(concat(" ",normalize-space(@class)," ")," c-productDetail__title ")]',$root)->item(0));
 if(!chii_maker_title($title))return null;
 $raw=news_text($x->query('.//dt[normalize-space(.)="発売日" or normalize-space(.)="発売時期"]/following-sibling::dd[1]',$root)->item(0));
 $date=chii_maker_period($raw);
 $p=news_text($x->query('.//dt[normalize-space(.)="価格"]/following-sibling::dd[1]',$root)->item(0));
 $image=news_text($x->query('.//div[contains(concat(" ",normalize-space(@class)," ")," c-productDetail__thum ")]/img/@src',$root)->item(0));
 $row=['url'=>$url,'title'=>$title,'source'=>'キタンクラブ','otaTopic'=>'chiikawa','manual'=>true,'date'=>'','schedule'=>$date?'カプセルトイ発売時期：'.$raw:'公式カプセルトイ（発売時期は要確認）','dateFacts'=>$date?['release'=>$date]:[]];
 if($price=chii_maker_price($p))$row['price']=$price;
 if(preg_match('~^https://kitan\.jp/wp-content/uploads/[a-zA-Z0-9_./%\-]+\.(?:jpg|jpeg|png|webp)$~iD',$image))$row['image']=$image;
 // Kit series prices are per play; exact JAN is not inferred from a name or SKU.
 $code=news_text($x->query('.//dt[normalize-space(.)="JAN" or normalize-space(.)="JANコード"]/following-sibling::dd[1]',$root)->item(0));
 if(preg_match('/^\d{13}$/D',$code))$row['verifiedJan']=$code;
 return $row;
}
function chii_extra_kitan_list():array {
 $items=[];$failed=[];
 $urls=chii_kitan_catalog_urls(news_fetch(CHII_KITAN_CATALOG));
 $bodies=news_fetch_feeds(array_map(static fn($url)=>['url'=>$url,'kind'=>'html'],$urls));
 foreach($urls as $i=>$url){
  if(!is_string($bodies[$i]??null)){$failed[]='商品詳細';continue;}
  try{$row=chii_kitan_detail_row($bodies[$i],$url);if($row)$items[]=$row;}
  catch(RuntimeException){$failed[]='商品詳細';}
 }
 // Preserve only dated recent candidates in this news feed; empty is a successful scan.
 $floor=(new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo')))->modify('-65 days')->format('Y-m');
 $items=array_values(array_filter($items,static fn($row)=>substr((string)($row['dateFacts']['release']??''),0,7)>=$floor));
 usort($items,static fn($a,$b)=>strcmp($b['dateFacts']['release'],$a['dateFacts']['release']));
 return ['items'=>$items,'failed'=>array_values(array_unique($failed)),'fetchedAt'=>gmdate('c')];
}
function chii_ensky_catalog_rows(string $json):array {
 $data=json_decode($json,true,512,JSON_THROW_ON_ERROR);
 if(!is_array($data['items']??null)||!array_is_list($data['items']))throw new RuntimeException('エンスカイの公式一覧を確認できませんでした。');
 $rows=[];
 foreach($data['items'] as $entry){
  if(!is_array($entry)||!in_array('ちいかわ',array_map('trim',explode(',',(string)($entry['character']??''))),true))continue;
  $path=(string)($entry['url']??'');
  $title=trim(html_entity_decode(strip_tags((string)($entry['title']??'')),ENT_QUOTES|ENT_HTML5,'UTF-8'));
  if(!preg_match('~^/item/[0-9]{3,8}\.html$~D',$path)||!chii_maker_title($title))continue;
  $url='https://www.ensky.co.jp'.$path;
  $rows[$url]=['url'=>$url,'title'=>$title,'source'=>'エンスカイ','otaTopic'=>'chiikawa','manual'=>true,'date'=>'','schedule'=>'公式商品情報（発売日未掲載）','dateFacts'=>[]];
  $image=(string)($entry['tn']??'');
  if(preg_match('~^https://www\.enskyshop\.com/html/upload/save_image/[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp)$~iD',$image))$rows[$url]['image']=$image;
  $price=(string)($entry['price']??'');
  if($parsed=chii_maker_price($price.'円'))$rows[$url]['price']=$parsed;
 }
 return array_slice(array_values($rows),0,14);
}
function chii_ensky_detail_row(string $html,array $row):?array {
 $x=news_doc($html);
 $body=$x->query('//div[contains(concat(" ",normalize-space(@class)," ")," item_contents ")]')->item(0);
 $title=news_text($x->query('//h2[contains(concat(" ",normalize-space(@class)," ")," itemtit ")]')->item(0));
 if(!$body||!chii_maker_title($title)||$title!==$row['title'])return null;
 // Do not treat a generic 商品コード or an unlabeled search keyword as a JAN.
 $code=news_text($x->query('.//th[normalize-space(.)="JAN" or normalize-space(.)="JANコード"]/following-sibling::td[1]',$body)->item(0));
 if(preg_match('/^\d{13}$/D',$code))$row['verifiedJan']=$code;
 $reserved=(bool)$x->query('.//ul[contains(concat(" ",normalize-space(@class)," ")," item_status ")]/li[normalize-space(.)="予約品"]',$body)->length;
 $again=(bool)$x->query('.//ul[contains(concat(" ",normalize-space(@class)," ")," item_status ")]/li[normalize-space(.)="再販"]',$body)->length;
 $release=news_text($x->query('.//th[normalize-space(.)="発売日" or normalize-space(.)="発売予定日" or normalize-space(.)="発売時期"]/following-sibling::td[1]',$body)->item(0));
 $date=chii_maker_period($release);
 $row['schedule']=($reserved?($again?'再販予約掲載':'予約掲載'):'公式商品情報').($date?' ・ 発売時期：'.$release:'（発売日未掲載）');
 if($date)$row['dateFacts']['release']=$date;
 return $row;
}
function chii_extra_ensky_list():array {
 $json=news_fetch(CHII_ENSKY_CATALOG,18000000);
 $items=chii_ensky_catalog_rows($json);$out=[];$failed=[];
 $bodies=news_fetch_feeds(array_map(static fn($row)=>['url'=>$row['url'],'kind'=>'html'],$items));
 foreach($items as $i=>$row){
  $body=$bodies[$i]??null;
  if(!is_string($body)){$failed[]='商品詳細';continue;}
  $verified=chii_ensky_detail_row($body,$row);
  if($verified)$out[]=$verified;else $failed[]='商品詳細';
 }
 return ['items'=>$out,'failed'=>array_values(array_unique($failed)),'fetchedAt'=>gmdate('c')];
}
