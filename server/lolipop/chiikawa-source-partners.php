<?php
declare(strict_types=1);

// Public publisher/store pages only. Date precision is never inferred from feed position.
function chii_partner_home(string $source):string {
 return match($source){
  'bakery'=>'https://chiikawabakery.jp/topics/feed/',
  'anymy'=>'https://anymy.jp/kuji',
  'furyu'=>'https://furyuprize.com/special/Chiikawa',
  'gourmandise'=>'https://www.gourmandise.jp/view/category/ct4773?sort=order',
 };
}
function chii_partner_row(string $source,string $url,string $title,array $facts,string $schedule,string $image='',string $price=''):array {
 $row=['source'=>CHII_EXTRA_FEEDS[$source],'otaTopic'=>'chiikawa','url'=>$url,'title'=>$title,
  'manual'=>true,'dateFacts'=>$facts,'schedule'=>$schedule];
 if($image&&chii_extra_image($source,$image))$row['image']=$image;
 if($price!=='')$row['price']=$price;
 return $row;
}
function chii_partner_date(string $value):?string{
 $value=mb_convert_kana($value,'n','UTF-8');
 if(!preg_match('/(20\d{2})年\s*(\d{1,2})月\s*(?:(\d{1,2})日|(上旬|中旬|下旬))?/u',$value,$m))return null;
 return chii_iso_date((int)$m[1],(int)$m[2],(int)($m[3]??0),$m[4]??'');
}
function chii_partner_el(DOMXPath $x,string $query,DOMNode $n):?DOMElement {
 $e=$x->query($query,$n)->item(0);return $e instanceof DOMElement?$e:null;
}
function chii_partner_bakery(string $xml,DateTimeImmutable $now):array{
 $doc=new DOMDocument();
 if(!$doc->loadXML($xml,LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING)||$doc->doctype)throw new RuntimeException('Invalid bakery RSS');
 $x=new DOMXPath($doc);$seen=0;$rows=[];
 foreach($x->query('/rss/channel/item') as $n){
  $url=chii_url('bakery',news_text($x->query('./link',$n)->item(0)));
  $ts=strtotime(news_text($x->query('./pubDate',$n)->item(0)));
  if(!$url||$ts===false)continue;
  $seen++;$published=(new DateTimeImmutable('@'.$ts))->setTimezone($now->getTimezone())->format('Y-m-d');
  $title=news_text($x->query('./title',$n)->item(0));
  if(!chii_more_event_relevant($title)||$published<$now->modify('-62 days')->format('Y-m-d')||$published>$now->format('Y-m-d'))continue;
  $raw=$x->query('./*[local-name()="encoded"]',$n)->item(0)?->textContent??'';
  $body=news_text(news_doc($raw)->query('//body')->item(0));
  preg_match('~<img\b[^>]*\bsrc=["\'](https://chiikawabakery\.jp/wp-content/uploads/[^"\']+)["\']~i',$raw,$im);
  $fact=['announced'=>$published];$schedule='日程・対象店舗は公式ページで確認';
  $base=['dateFacts'=>$fact,'schedule'=>$schedule,'title'=>$title];
  if(preg_match('/【(\d{1,2})月(\d{1,2})日(?:\([^)]*\)|（[^）]*）)?発売】/u',$title,$m)
    && preg_match('/20\d{2}年\s*'.(int)$m[1].'月\s*'.(int)$m[2].'日/u',$body,$d)){
   $dt=chii_partner_date($d[0]);if($dt&&$dt>=$published){$fact['release']=$dt;$schedule='発売日：'.$dt;}
  }else{
   $context=chii_more_event_context($base,$body);
   $fact=$context['dateFacts'];$schedule=$context['schedule'];
  }
  $rows[$url]=chii_partner_row('bakery',$url,$title,$fact,$schedule,$im[1]??'');
 }
 if(!$seen)throw new RuntimeException('Bakery topics missing');
 return array_slice(array_values($rows),0,10);
}
function chii_partner_anymy(string $html,DateTimeImmutable $now):array {
 $x=news_doc($html);$seen=0;$rows=[];
 foreach($x->query('//div[contains(concat(" ",normalize-space(@class)," ")," c-card ")]') as $n){
  $a=chii_partner_el($x,'.//a[h2]',$n);if(!$a)continue;
  $url=$a->getAttribute('href');if(str_starts_with($url,'/'))$url='https://anymy.jp'.$url;
  $url=chii_url('anymy',$url);if(!$url)continue;
  $seen++;$title=news_text($x->query('./h2',$a)->item(0));
  if(!preg_match('/(?:ちいかわ|chiikawa)/iu',$title))continue;
  $schedule=news_text($x->query('./p',$a)->item(0));
  if(!preg_match('/発売|販売開始/u',$schedule)||preg_match('/終了|中止|延期/u',$schedule))continue;
  $date=chii_partner_date($schedule);
  // A current index can include older campaigns. Do not resurface them as fresh.
  if(!$date||$date<$now->modify('-45 days')->format('Y-m-d'))continue;
  $image=chii_partner_el($x,'.//img',$n)?->getAttribute('src')??'';
  $rows[$url]=chii_partner_row('anymy',$url,$title,['release'=>$date],$schedule,$image);
 }
 if(!$seen)throw new RuntimeException('AnyMy listing not recognized');
 return array_slice(array_values($rows),0,8);
}
function chii_partner_furyu(string $html,DateTimeImmutable $now):array {
 $x=news_doc($html);$root=$x->query('//ul[@id="special-items-feed"]')->item(0);
 if(!$root)throw new RuntimeException('FuRyu feature not recognized');
 $rows=[];
 foreach($x->query('./li',$root) as $n){
  $a=chii_partner_el($x,'.//a[contains(@href,"/item/")]',$n);
  $uri=$a?->getAttribute('href')??'';
  $url=chii_url('furyu',str_starts_with($uri,'/')?'https://furyuprize.com'.$uri:$uri);
  $character=news_text($x->query('.//p[@class="character-name"]',$n)->item(0));
  $product=news_text($x->query('.//h3[@class="product-name"]',$n)->item(0));
  if(!$url||!$product||!preg_match('/^(?:ちいかわ|chiikawa)$/iu',$character))continue;
  $raw=news_text($x->query('.//p[@class="s-date"]',$n)->item(0));$date=chii_partner_date($raw);
  if(!$date||substr($date,0,7)<$now->modify('first day of previous month')->format('Y-m'))continue;
  $src=chii_partner_el($x,'.//img',$n)?->getAttribute('src')??'';
  if(str_starts_with($src,'/'))$src='https://furyuprize.com'.$src;
  $rows[$url]=chii_partner_row('furyu',$url,$character.' '.$product,['appearance'=>$date],'登場時期：'.$raw,$src);
 }
 return array_slice(array_values($rows),0,10);
}
function chii_partner_gourmandise(string $html,DateTimeImmutable $now):array {
 $x=news_doc($html);$rows=[];$seen=0;
 foreach($x->query('//a[contains(concat(" ",normalize-space(@class)," ")," product-list-item ")]') as $n){
  $href=$n->getAttribute('href');if(!preg_match('~^(?:https://www\.gourmandise\.jp)?(/view/item/\d{12})(?:\?category_page_id=ct4773)?$~D',$href,$m))continue;
  $seen++;$url='https://www.gourmandise.jp'.$m[1];
  $title=news_text($x->query('.//div[contains(concat(" ",normalize-space(@class)," ")," product-name ")]',$n)->item(0));
  if(!preg_match('/ちいかわ|chiikawa/iu',$title))continue;
  $date=preg_match('/^20\d{2}年\s*\d{1,2}月\s*(?:(?:\d{1,2}日|上旬|中旬|下旬)\s*)?発売/u',$title,$d)?chii_partner_date($d[0]):null;
  $image=chii_partner_el($x,'.//img',$n)?->getAttribute('src')??'';
  $p=news_text($x->query('.//div[contains(concat(" ",normalize-space(@class)," ")," product-price ")]',$n)->item(0));
  $price=preg_match('/^[￥¥]\s*([\d,]+)$/uD',$p,$pM)?$pM[1].'円':'';
  $rows[$url]=chii_partner_row('gourmandise',$url,$title,$date?['release'=>$date]:[],
    $date?'発売予定：'.$date:'メーカー公式 新着順掲載／予約・発売日は商品ページで確認',$image,$price);
 }
 if(!$seen)throw new RuntimeException('Gourmandise listing not recognized');
 return array_slice(array_values($rows),0,10);
}
function chii_partner_list(string $source):array {
 $url=chii_partner_home($source);$now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 try{
  $body=news_fetch($url);
  $items=match($source){
   'bakery'=>chii_partner_bakery($body,$now),'anymy'=>chii_partner_anymy($body,$now),
   'furyu'=>chii_partner_furyu($body,$now),'gourmandise'=>chii_partner_gourmandise($body,$now),
  };
  return ['items'=>$items,'failed'=>[],'fetchedAt'=>gmdate('c')];
 }catch(RuntimeException){return ['items'=>[],'failed'=>[parse_url($url,PHP_URL_HOST)],'fetchedAt'=>gmdate('c')];}
}

// Official storefront: its online delivery is distinct from capsule-machine release.
function chii_gashaonline_index(string $html):array {
 $x=news_doc($html);
 $root=$x->query('//ul[contains(concat(" ",normalize-space(@class)," ")," item-list ")]')->item(0);
 if(!$root)throw new RuntimeException('Gashapon Online search results missing');
 $found=[];
 foreach($x->query('./li',$root) as $item){
  $name=chii_partner_el($x,'.//div[contains(concat(" ",normalize-space(@class)," ")," item-list-item-name ")]/a',$item);
  $capsule=$x->query('.//span[contains(concat(" ",normalize-space(@class)," ")," item-icon-gashapon ")]',$item)->length;
  $booking=$x->query('.//span[contains(concat(" ",normalize-space(@class)," ")," item-icon-reservation ")]',$item)->length;
  $url=chii_url('gashaonline',$name?->getAttribute('href')??'');
  if(!$capsule||!$booking||!$url||!preg_match('/ちいかわ|chiikawa/iu',news_text($name)))continue;
  // The list uses placeholders (e.g. 3026) and hidden status flags. Do not use those as facts.
  // Deprioritize clearly past real year/month listings when selecting detail requests.
  $hint=news_text($x->query('.//span[contains(concat(" ",normalize-space(@class)," ")," js_delivery-date ")]',$item)->item(0));
  if(preg_match('~^(20\d{2})/(\d{2})/\d{2}$~D',$hint,$m)&&$m[1].'-'.$m[2]<gmdate('Y-m',time()-40*86400))continue;
  $found[$url]=['url'=>$url,'kind'=>'html'];
 }
 return array_slice($found,0,10,true);
}
function chii_gashaonline_detail(string $html,string $url,DateTimeImmutable $now):?array {
 $x=news_doc($html);
 $title=news_text($x->query('//h1[contains(concat(" ",normalize-space(@class)," ")," block-item-detail-name ")]')->item(0));
 if(!$title){$title=news_text($x->query('//title')->item(0));$title=trim(explode(' | ',$title,2)[0]);}
 if(!preg_match('/ちいかわ|chiikawa/iu',$title))return null;
 $delivery=news_text($x->query('//th[normalize-space(.)="お届け時期"]/following-sibling::td[1]')->item(0));
 $deliveryDate=chii_partner_date($delivery);
 if(!$deliveryDate||!str_starts_with($deliveryDate,'20')||substr($deliveryDate,0,7)<$now->format('Y-m'))return null;
 $start=news_text($x->query('//th[normalize-space(.)="販売開始"]/following-sibling::td[1]')->item(0));
 $finish=news_text($x->query('//th[normalize-space(.)="販売終了"]/following-sibling::td[1]')->item(0));
 $zone=$now->getTimezone();$moment=static function(string $s)use($zone):?DateTimeImmutable{
  if(!preg_match('/(20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日\s*(?:\([^)]*\)|（[^）]*）)?\s*(\d{1,2}):(\d{2})/u',$s,$m)
    ||!checkdate((int)$m[2],(int)$m[3],(int)$m[1])||(int)$m[4]>23||(int)$m[5]>59)return null;
  return new DateTimeImmutable(sprintf('%04d-%02d-%02d %02d:%02d:00',$m[1],$m[2],$m[3],$m[4],$m[5]),$zone);
 };
 $opens=$moment($start);$ends=$moment($finish);
 // Do not claim "open": window timestamps do not prove stock or order availability.
 $status=$ends&&$ends<$now?'closed':($opens&&$opens>$now?'upcoming':'unknown');
 $dates=$opens?['reservation'=>$opens->format('Y-m-d')]:[];
 $schedule='公式通販のお届け：'.$delivery.($start?'／販売開始：'.$start:'').($finish?'／販売終了：'.$finish:'');
 $im=$x->query('//img[contains(concat(" ",normalize-space(@class)," ")," js_main-img ")]')->item(0);
 $image=$im instanceof DOMElement?$im->getAttribute('src'):'';
 if(str_starts_with($image,'/'))$image='https://parks2.bandainamco-am.co.jp'.$image;
 return chii_partner_row('gashaonline',$url,$title,$dates,$schedule,$image)+[
  'expectedArrival'=>substr($deliveryDate,0,7),'preorderStatus'=>$status,
 ];
}
function chii_gashaonline_list():array{
 $url='https://parks2.bandainamco-am.co.jp/item_list.html?keyword='.rawurlencode('ちいかわ');
 $now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 try{
  $links=chii_gashaonline_index(news_fetch($url));$rows=[];$miss=0;
  if($links)foreach(news_fetch_feeds(array_values($links)) as $i=>$body){
   if(!is_string($body)){$miss++;continue;}
   $entry=chii_gashaonline_detail($body,array_keys($links)[$i],$now);if($entry)$rows[]=$entry;
  }
  return ['items'=>$rows,'failed'=>$miss?['parks2.bandainamco-am.co.jp']:[],'fetchedAt'=>gmdate('c')];
 }catch(RuntimeException){return ['items'=>[],'failed'=>['parks2.bandainamco-am.co.jp'],'fetchedAt'=>gmdate('c')];}
}
