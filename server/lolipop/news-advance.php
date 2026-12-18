<?php
declare(strict_types=1);

// Public catalogue pages only. No account, wholesale prices, or ordering APIs.
function news_advance_sources():array{
 $kw=rawurlencode('サンリオ');
 return [
  'advance_nakajima'=>['name'=>'ナカジマ（卸）','type'=>'wholesale','feeds'=>['https://nakajima-btob.com/list.php?c_id=3','https://nakajima-btob.com/list.php?c_id=3&pageID=2']],
  'advance_goodsmart'=>['name'=>'GoodsMart（卸）','type'=>'wholesale','feeds'=>['https://wholesale.goodsmart.jp/shop?q='.$kw,'https://wholesale.goodsmart.jp/shop?page=2&q='.$kw]],
  'advance_amiami'=>['name'=>'あみあみ（予約）','type'=>'reservation','feeds'=>['https://slist.amiami.jp/top/search/list?s_keywords='.$kw.'&s_st_list_preorder_available=1&s_sortkey=regtimed&pagemax=60']],
  'advance_shopnui'=>['name'=>'shopぬい（予約）','type'=>'reservation','feeds'=>['https://www.shopnui.jp/shopbrand/ct730/','https://www.shopnui.jp/shopbrand/ct730/page2/order/']],
  'advance_otakumode'=>['name'=>'Tokyo Otaku Mode（予約）','type'=>'reservation','feeds'=>['https://ja.otakumode.com/collections/sanrio-characters?sort_by=created-descending']],
  'advance_gourmandise'=>['name'=>'グルマンディーズ（予約）','type'=>'reservation','feeds'=>['https://www.gourmandise.jp/view/category/ct705']],
 ];
}
function news_advance_url(string $host,string $path,array $query):string{
 if($host==='nakajima-btob.com'&&$path==='/product.php'&&is_string($query['id']??null)&&preg_match('/^[1-9][0-9]{0,8}$/D',$query['id']))return 'https://'.$host.$path.'?id='.$query['id'];
 if($host==='wholesale.goodsmart.jp'&&preg_match('~^/shop-details/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$~D',$path))return 'https://'.$host.$path;
 if($host==='www.amiami.jp'&&$path==='/top/detail/detail'){
  $code=$query['gcode']??$query['scode']??null;
  if(is_string($code)&&preg_match('/^(?:GOODS|FIGURE|TOY|CARD|BOOK|MED|JIGS)-[A-Z0-9-]{3,20}$/D',$code))return 'https://'.$host.$path.'?gcode='.$code;
 }
 if($host==='www.gourmandise.jp'&&preg_match('~^/view/item/[0-9]{12}$~D',$path))return 'https://'.$host.$path;
 if($host==='www.shopnui.jp'&&preg_match('~^/shopdetail/([0-9]{12})(?:/ct730/page[1-9][0-9]?/order)?/?$~D',$path,$m))return 'https://'.$host.'/shopdetail/'.$m[1].'/';
 if($host==='ja.otakumode.com'&&preg_match('~^/products/[a-z0-9][a-z0-9-]{2,240}$~D',$path))return 'https://'.$host.$path;
 return '';
}
function news_advance_kind(string $url):string{
 return match(parse_url($url,PHP_URL_HOST)){
  'nakajima-btob.com'=>'advance_nakajima','wholesale.goodsmart.jp'=>'advance_goodsmart','www.amiami.jp'=>'advance_amiami','www.gourmandise.jp'=>'advance_gourmandise','www.shopnui.jp'=>'advance_shopnui','ja.otakumode.com'=>'advance_otakumode',default=>''};
}
function news_advance_image(string $url):string{
 $p=parse_url($url);
 if(($p['scheme']??'')!=='https'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||isset($p['query'])||isset($p['fragment']))return '';
 $host=$p['host']??'';$path=$p['path']??'';
 if($host==='img.amiami.jp'&&preg_match('~^/images/product/(?:main|thumb300)/[0-9]+/[A-Z0-9-]+\.(?:jpg|png)$~D',$path))return $url;
 if($host==='makeshop-multi-images.akamaized.net'&&preg_match('~^/(?:gourmandise|sunrise3842)/itemimages/[0-9]+(?:_[a-zA-Z0-9]+)?\.(?:jpg|jpeg|png|webp)$~D',$path))return $url;
 if($host==='ja.otakumode.com'&&preg_match('~^/cdn/shop/files/[0-9]{6,20}(?:_[0-9]{1,3})?\.(?:jpg|jpeg|png|webp)$~D',$path))return $url;
 return '';
}
function news_advance_class(string $name):string{
 return 'contains(concat(" ",normalize-space(@class)," ")," '.$name.' ")';
}
function news_advance_text(DOMXPath $x,string $selector,?DOMNode $node=null):string{
 return news_text($x->query($selector,$node)->item(0));
}
// Accept explicitly labelled dates. For month-only publication use month end
// for expiry, not as a fabricated exact launch date.
function news_advance_month(string $text,int $now,bool $shortYear=false):string{
 $text=mb_convert_kana($text,'n','UTF-8');
 $today=(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'));
 $year=null;$month=null;$suffix='';
 if(preg_match('/(20[0-9]{2})年\s*(\d{1,2})月\s*(上旬|中旬|下旬|未定|\d{1,2}日)?/u',$text,$m)){$year=(int)$m[1];$month=(int)$m[2];$suffix=$m[3]??'';}
 elseif($shortYear&&preg_match('/(\d{2})年\s*(\d{1,2})月\s*(上旬|中旬|下旬|未定|\d{1,2}日)?/u',$text,$m)){$year=2000+(int)$m[1];$month=(int)$m[2];$suffix=$m[3]??'';}
 elseif(preg_match('/^\s*(\d{1,2})月(上旬|中旬|下旬|\d{1,2}日)?発売予定/u',$text,$m)){
  // Do not infer a year for past months; the listing may be old.
  $year=(int)$today->format('Y');$month=(int)$m[1];$suffix=$m[2]??'';
 }
 if(!$year||!checkdate($month,1,$year))return '';
 $start=new DateTimeImmutable(sprintf('%04d-%02d-01',$year,$month),new DateTimeZone('Asia/Tokyo'));
 if($start->modify('last day of this month')->format('Y-m-d')<$today->format('Y-m-d')||$start>$today->modify('+18 months'))return '';
 $end=$start->modify('last day of this month');
 if(preg_match('/^(\d+)日$/u',$suffix,$d)){
  if(!checkdate($month,(int)$d[1],$year))return '';
  $end=$start->setDate($year,$month,(int)$d[1]);
 }elseif($suffix==='上旬')$end=$start->setDate($year,$month,10);
 elseif($suffix==='中旬')$end=$start->setDate($year,$month,20);
 if($end->format('Y-m-d')<$today->format('Y-m-d'))return '';
 return $year.'年'.$month.'月'.$suffix.' 発売予定';
}
function news_advance_iso(string $date,int $now):string{
 if(!preg_match('/^(20\d{2})-(\d{2})-(\d{2})$/D',$date,$m)||!checkdate((int)$m[2],(int)$m[3],(int)$m[1]))return '';
 $today=(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'));
 if($date<$today->format('Y-m-d')||$date>$today->modify('+18 months')->format('Y-m-d'))return '';
 // Shop catalogue dates can be placeholders; present month only until confirmed.
 return (int)$m[1].'年'.(int)$m[2].'月 発売予定（卸掲載）';
}
function news_advance_row(string $kind,string $url,string $title,string $schedule,string $image='',string $jan=''):array{
 $def=news_advance_sources()[$kind];$wholesale=$def['type']==='wholesale';
 $facts=$schedule?[['kind'=>'schedule','text'=>$schedule]]:[];
 return ['url'=>$url,'title'=>mb_substr($title,0,180),'source'=>$def['name'],'date'=>'','schedule'=>$schedule,'advance'=>true,'advanceKind'=>$def['type'],'tipsOnly'=>true,'image'=>$wholesale?'':news_advance_image($image),'jan'=>preg_match('/^\d{13}$/D',$jan)?$jan:'','facts'=>$facts];
}
function news_advance_rows(string $html,string $kind,int $now):array{
 if($kind==='advance_otakumode')return news_advance_otaku_rows($html,$now);
 $x=news_doc($html);$rows=[];$cards=match($kind){
  'advance_nakajima'=>'//li['.news_advance_class('__item').']/a',
  'advance_goodsmart'=>'//a['.news_advance_class('product-name-link').']',
  'advance_amiami'=>'//div['.news_advance_class('product_box').']/a',
  'advance_shopnui'=>'//p['.news_advance_class('name').']/a',
  'advance_gourmandise'=>'//a['.news_advance_class('product-list-item').']',
 };
 $links=$x->query($cards);
 if(!$links->length)throw new RuntimeException('先行商品一覧を確認できませんでした。');
 foreach($links as $a){
  $url=$a->getAttribute('href');
  if(str_starts_with($url,'/')&&!str_starts_with($url,'//'))$url='https://'.($kind==='advance_amiami'?'www.amiami.jp':parse_url(news_advance_sources()[$kind]['feeds'][0],PHP_URL_HOST)).$url;
  $url=news_url($url);if(!$url||news_advance_kind($url)!==$kind)continue;
  $title='';$schedule='';$img='';$jan='';
  if($kind==='advance_nakajima'){
   $title=news_advance_text($x,'.//h2',$a);
   if(preg_match('/20\d{2}年\d{1,2}月(?:上旬|中旬|下旬|\d{1,2}日)?発売/u',$title))$schedule=news_advance_month($title,$now);
   $src=news_advance_text($x,'.//img/@src',$a);if(preg_match('~/([0-9]{13})\.jpg$~D',$src,$m))$jan=$m[1];
  }elseif($kind==='advance_goodsmart'){
   $title=news_text($a);
   $card=$a->parentNode->parentNode;
   foreach($x->query('.//p['.news_advance_class('home-meta-line').']',$card) as $p){
    $schedule=news_advance_iso(news_text($p),$now);if($schedule)break;
   }
  }elseif($kind==='advance_amiami'){
   $title=news_advance_text($x,'.//div['.news_advance_class('product_name_inner').']',$a);
   if(!$x->query('.//div['.news_advance_class('icon_preorder').']',$a)->length)continue;
   // Internal sort-date fragments are not a confirmed release day.
   $schedule='予約受付掲載（発売時期は商品ページで確認）';
   $img=news_advance_text($x,'.//img/@data-src',$a);
  }elseif($kind==='advance_shopnui'){
   $title=news_text($a);
   $schedule=news_advance_shopnui_schedule($title,$now);
   $card=$a->parentNode->parentNode->parentNode;
   $img=news_advance_text($x,'.//div['.news_advance_class('imgWrap').']//img/@src',$card);
  }else{
   $title=news_advance_text($x,'.//div['.news_advance_class('product-name').']',$a);
   if(!str_contains($title,'発売予定'))continue;
   $schedule=news_advance_month($title,$now);
   $img=news_advance_text($x,'.//img/@src',$a);
  }
  if(!$schedule||!news_catalog_character($title))continue;
  $rows[$url]=news_advance_row($kind,$url,$title,$schedule,$img,$jan);
 }
 return array_values($rows);
}
function news_advance_detail(string $html,string $url,string $kind):array{
 $x=news_doc($html);$now=time();$title='';$schedule='';$jan='';$price='';$img='';
 if($kind==='advance_otakumode'){
  $row=news_advance_otaku_detail($html,$url,$now);
  if(!$row)throw new RuntimeException('発売前の予約掲載を確認できませんでした。');
  $row['paragraphs']=['ショップの予約掲載時点の情報です。予約受付・発売予定の変更は商品ページで確認してください。',$row['schedule']];
  if($row['jan'])$row['paragraphs'][]='JAN：'.$row['jan'];
  $row['images']=$row['image']?[$row['image']]:[];
  return $row;
 }elseif($kind==='advance_shopnui'){
  $title=news_advance_text($x,'//h2');
  $schedule=news_advance_shopnui_schedule($title,$now);
  if(!$schedule)throw new RuntimeException('発売前の予約掲載を確認できませんでした。');
  $img=news_advance_text($x,'//meta[@property="og:image"]/@content');
 }elseif($kind==='advance_nakajima'){
  $title=news_advance_text($x,'//h1['.news_advance_class('__title').']');
  $schedule=news_advance_month($title,$now);
  $jan=news_advance_text($x,'//dl['.news_advance_class('__jan').']/dd');
 }elseif($kind==='advance_goodsmart'){
  $title=news_advance_text($x,'//h1');
  $date=news_advance_text($x,'//dt[normalize-space(.)="発売予定日"]/following-sibling::dd[1]');
  $schedule=news_advance_iso($date,$now);
  $jan=news_advance_text($x,'//dt[normalize-space(.)="JAN"]/following-sibling::dd[1]');
 }elseif($kind==='advance_amiami'){
  $title=news_advance_text($x,'//meta[@property="og:title"]/@content');
  $date=news_advance_text($x,'//dd['.news_advance_class('releasedate').']');
  $schedule=news_advance_month($date,$now,true);
  $jan=news_advance_text($x,'//dd['.news_advance_class('jancode').']');
  $img=news_advance_text($x,'//meta[@property="og:image"]/@content');
  $price=news_advance_text($x,'//*[contains(@class,"selling_price") and not(contains(@class,"caption"))]');
  if($price)$price='参考価格：'.$price;
 }else{
  $title=news_advance_text($x,'//meta[@property="og:title"]/@content')?:news_advance_text($x,'//h1');
  $schedule=news_advance_month($title,$now);
  $img=news_advance_text($x,'//meta[@property="og:image"]/@content');
 }
 $title=preg_split('/\s*[|｜]\s*/u',$title,2)[0];
 if(!news_catalog_character($title))throw new RuntimeException('対象の商品情報を確認できませんでした。');
 $item=news_advance_row($kind,$url,$title,$schedule,$img,$jan);
 $wholesale=$item['advanceKind']==='wholesale';
 $notice=$wholesale?'公開卸売情報で確認した発売予定です。一般向け予約の開始・発売日・画像利用条件はメーカーで別途確認してください。':'予約・発売予定は販売元の商品ページで確認してください。発売時期は変更される場合があります。';
 $item['paragraphs']=array_values(array_filter([$notice,$schedule,$price,$item['jan']?'JAN：'.$item['jan']:'']));
 if($price)$item['facts'][]=['kind'=>'price','text'=>$price];
 $item['images']=$item['image']?[$item['image']]:[];
 return $item;
}


// Require the reservation marker and labelled release date, not the product's
// creation or fetch time. Month-only dates in the current month are ambiguous.
function news_advance_shopnui_schedule(string $title,int $now):string{
 if(!preg_match('/予約商品.*?20\d{2}年\s*\d{1,2}月.*?発売予定/u',$title))return '';
 $schedule=news_advance_month($title,$now);
 $today=(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'));
 if(str_starts_with($schedule,$today->format('Y年n月').' '))return '';
 return $schedule;
}
function news_advance_otaku_candidates(string $html):array{
 $x=news_doc($html);$rows=[];$links=$x->query('//a[starts-with(@href,"/products/")]');
 if(!$links->length)throw new RuntimeException('予約商品一覧を確認できませんでした。');
 foreach($links as $link){
  $title=news_text($link);
  if(!str_contains($title,'予約商品')||!news_catalog_character($title))continue;
  $url=news_url('https://ja.otakumode.com'.$link->getAttribute('href'));
  if($url)$rows[$url]=['url'=>$url,'kind'=>'advance_otakumode'];
  if(count($rows)>=12)break;
 }
 return $rows;
}
function news_advance_otaku_detail(string $html,string $url,int $now):?array{
 $x=news_doc($html);$title=news_advance_text($x,'//h1');
 if(!str_contains($title,'予約商品')||!news_catalog_character($title))return null;
 $deadline=news_advance_text($x,'//p[contains(.,"【予約期間】")]');
 $delivery=news_advance_text($x,'//p[contains(.,"【お届け時期】")]');
 if(!preg_match('~(20\d{2})[年/](\d{1,2})[月/](\d{1,2})日?~u',$deadline,$d)||!checkdate((int)$d[2],(int)$d[3],(int)$d[1]))return null;
 $end=sprintf('%04d-%02d-%02d',(int)$d[1],(int)$d[2],(int)$d[3]);
 $today=(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'));
 $schedule=news_advance_month($delivery,$now);
 // Dates with '内発売予定' are explicit release estimates. Require a future
 // month; a current month without a day does not prove it is unreleased.
 if(!$schedule||str_starts_with($schedule,$today->format('Y年n月').' '))return null;
 if(!str_contains($delivery,'発売予定'))$schedule=str_replace('発売予定','発送予定',$schedule);
 $closed=$end<$today->format('Y-m-d');
 $status=$closed?'予約期限経過':'予約期限 '.(int)$d[2].'/'.(int)$d[3];
 $schedule.=' ／ '.$status;
 $janText=news_advance_text($x,'//p[contains(.,"JANコード")]');
 $jan=preg_match('/JANコード[：:\s]*([0-9]{13})(?![0-9])/u',$janText,$j)?$j[1]:'';
 $img=news_advance_text($x,'//meta[@property="og:image"]/@content');
 // Shopify public OG image: retain only the validated HTTPS file path.
 $parts=parse_url($img);$img=(($parts['host']??'')==='ja.otakumode.com'&&!isset($parts['port'])&&!isset($parts['user'])&&!isset($parts['pass']))?'https://ja.otakumode.com'.($parts['path']??''):'';
 $row=news_advance_row('advance_otakumode',$url,$title,$schedule,$img,$jan);
 $row['reservationState']=$closed?'deadline_passed':'deadline_listed';
 $row['facts'][]=['kind'=>'schedule','text'=>'予約期限：'.(int)$d[1].'年'.(int)$d[2].'月'.(int)$d[3].'日'.($closed?'（経過）':'')];
 return $row;
}
function news_advance_otaku_rows(string $html,int $now):array{
 $candidates=news_advance_otaku_candidates($html);
 if(!$candidates)return [];
 // A small, bounded set of newest public product pages; cache verified
 // results per list for two hours (and invalidate at the Tokyo date boundary).
 $day=(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
 $cache=sys_get_temp_dir().'/sph-otaku-reservations-v1-'.hash('sha256',__DIR__.$day.implode('|',array_keys($candidates))).'.json';
 if(is_file($cache)&&filemtime($cache)>time()-7200){$saved=json_decode((string)file_get_contents($cache),true);if(is_array($saved))return $saved;}
 $bodies=news_fetch_feeds(array_values($candidates));$rows=[];$success=0;
 foreach(array_keys($candidates) as $i=>$url){
  if(($bodies[$i]??null)===null)continue;
  $success++;$row=news_advance_otaku_detail($bodies[$i],$url,$now);
  if($row)$rows[]=$row;
 }
 if(!$success)throw new RuntimeException('予約商品詳細に接続できませんでした。');
 if($success===count($candidates)){
  file_put_contents($cache,json_encode($rows,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR),LOCK_EX);@chmod($cache,0600);
 }
 return $rows;
}
