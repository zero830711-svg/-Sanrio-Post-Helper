<?php
declare(strict_types=1);

// Public catalogue pages only. No account, wholesale prices, or ordering APIs.
function news_advance_sources():array{
 $kw=rawurlencode('サンリオ');$reserve=rawurlencode('サンリオ 予約');
 return [
  'advance_nakajima'=>['name'=>'ナカジマ（卸）','type'=>'wholesale','feeds'=>['https://nakajima-btob.com/list.php?c_id=3','https://nakajima-btob.com/list.php?c_id=3&pageID=2']],
  'advance_goodsmart'=>['name'=>'GoodsMart（卸）','type'=>'wholesale','feeds'=>['https://wholesale.goodsmart.jp/shop?q='.$kw,'https://wholesale.goodsmart.jp/shop?page=2&q='.$kw]],
  'advance_amiami'=>['name'=>'あみあみ（予約）','type'=>'reservation','feeds'=>['https://slist.amiami.jp/top/search/list?s_keywords='.$kw.'&s_st_list_preorder_available=1&s_sortkey=regtimed&pagemax=60']],
  'advance_shopnui'=>['name'=>'shopぬい（予約）','type'=>'reservation','feeds'=>['https://www.shopnui.jp/shopbrand/ct730/','https://www.shopnui.jp/shopbrand/ct730/page2/order/']],
  'advance_otakumode'=>['name'=>'Tokyo Otaku Mode（予約）','type'=>'reservation','feeds'=>['https://ja.otakumode.com/collections/sanrio-characters?sort_by=created-descending']],
  'advance_chappy'=>['name'=>'チャッピー（ガチャ卸・予約）','type'=>'wholesale','feeds'=>['https://chappy-net.com/shop/search?q%5Bfreeword%5D='.$kw]],
  'advance_fs'=>['name'=>'F&S（ガチャ予約）','type'=>'reservation','feeds'=>['https://store.shopping.yahoo.co.jp/fs4869/search.html?p='.$reserve,'https://store.shopping.yahoo.co.jp/fs4869/search.html?p='.$reserve.'&page=1']],
  'advance_hobbylife'=>['name'=>'ホビーライフ（ガチャ予約）','type'=>'reservation','feeds'=>['https://store.shopping.yahoo.co.jp/hkksg/search.html?p='.$reserve]],
  'advance_yuyou'=>['name'=>'遊you（ガチャ予約）','type'=>'reservation','feeds'=>['https://store.shopping.yahoo.co.jp/yuyou/search.html?p='.$reserve,'https://store.shopping.yahoo.co.jp/yuyou/search.html?p='.$reserve.'&page=1']],
  'advance_smarque'=>['name'=>'SMARQUE（ガチャ予約）','type'=>'reservation','feeds'=>['https://search.rakuten.co.jp/search/mall/'.$reserve.'/?sid=331419','https://item.rakuten.co.jp/auc-isauto/c/0000000297/']],
  'advance_atoys'=>['name'=>'A-TOYS（ガチャ仮予約）','type'=>'reservation','feeds'=>['https://item.rakuten.co.jp/aromacoffee/c/0000000290/','https://search.rakuten.co.jp/search/mall/'.rawurlencode('サンリオ 仮予約').'/?sid=234473']],
  'advance_amuzu'=>['name'=>'あミューズ（ガチャ卸・予約）','type'=>'wholesale','feeds'=>['https://www.a-muzu.com/item_list.html?request=search&category_cd=CAPSULE_TOY&condition=&siborikomi_clear=1&minPrice=&maxPrice=&keyword='.rawurlencode('サンリオ 先行受注'),'https://www.a-muzu.com/item_list.html?request=search&category_cd=CAPSULE_TOY&condition=&siborikomi_clear=1&minPrice=&maxPrice=&keyword='.rawurlencode('サンリオ 予約')]],
  'advance_noris'=>['name'=>'ノリーズコレクション（ガチャ予約）','type'=>'reservation','feeds'=>['https://noris-collection.com/search?q='.$kw,'https://noris-collection.com/search?page=2&q='.$kw]],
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
 if($host==='chappy-net.com'&&preg_match('~^/shop/products/[A-Za-z0-9_-]{3,80}$~D',$path))return 'https://'.$host.$path;
 if($host==='store.shopping.yahoo.co.jp'&&preg_match('~^/(?:fs4869|hkksg|yuyou)/(?!search\.html$)[A-Za-z0-9_-]{3,100}\.html$~D',$path))return 'https://'.$host.$path;
 if($host==='item.rakuten.co.jp'&&preg_match('~^/auc-isauto/gon-[A-Za-z0-9_-]{2,120}/?$~D',$path))return 'https://'.$host.rtrim($path,'/').'/';
 if($host==='item.rakuten.co.jp'&&preg_match('~^/aromacoffee/[a-z0-9]{1,10}-[0-9]{13}/?$~D',$path))return 'https://'.$host.rtrim($path,'/').'/';
 if($host==='www.a-muzu.com'&&preg_match('~^/(?:item|category/CAPSULE_TOY)/(C[0-9]{5,8})\.html$~D',$path,$m))return 'https://'.$host.'/item/'.$m[1].'.html';
 if($host==='noris-collection.com'&&strlen($path)<=2400&&preg_match('~^/products/((?:[a-zA-Z0-9_-]|%[0-9a-fA-F]{2}|[^\x00-\x7f])+)/?$~uD',$path,$m)){
  $slug=rawurldecode($m[1]);if(preg_match('~^[\p{L}\p{N}_-]+$~uD',$slug))return 'https://'.$host.'/products/'.rawurlencode($slug);
 }
 return '';
}
function news_advance_kind(string $url):string{
 $host=parse_url($url,PHP_URL_HOST);$path=parse_url($url,PHP_URL_PATH)??'';
 if($host==='store.shopping.yahoo.co.jp')return str_starts_with($path,'/fs4869/')?'advance_fs':(str_starts_with($path,'/hkksg/')?'advance_hobbylife':(str_starts_with($path,'/yuyou/')?'advance_yuyou':''));
 return match($host){
  'item.rakuten.co.jp'=>str_starts_with($path,'/auc-isauto/gon-')?'advance_smarque':(str_starts_with($path,'/aromacoffee/')?'advance_atoys':''),'www.a-muzu.com'=>'advance_amuzu','chappy-net.com'=>'advance_chappy','noris-collection.com'=>'advance_noris',
  'nakajima-btob.com'=>'advance_nakajima','wholesale.goodsmart.jp'=>'advance_goodsmart','www.amiami.jp'=>'advance_amiami','www.gourmandise.jp'=>'advance_gourmandise','www.shopnui.jp'=>'advance_shopnui','ja.otakumode.com'=>'advance_otakumode',default=>''};
}
function news_advance_image(string $url):string{
 $p=parse_url($url);
 if(($p['scheme']??'')!=='https'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||isset($p['query'])||isset($p['fragment']))return '';
 $host=$p['host']??'';$path=$p['path']??'';
 if($host==='item-shopping.c.yimg.jp'&&preg_match('~^/i/(?:n|j)/(?:fs4869|hkksg|yuyou)_[A-Za-z0-9_-]{3,120}$~D',$path))return $url;
 if(in_array($host,['shop.r10s.jp','tshop.r10s.jp','image.rakuten.co.jp'],true)&&preg_match('~^/(?:auc-isauto|aromacoffee)/cabinet/(?:[A-Za-z0-9_-]{1,80}/){0,6}[A-Za-z0-9_-]{3,120}\.(?:jpg|jpeg|png|webp)$~iD',$path)&&!preg_match('/logo|banner|placeholder|no[-_]?image/i',$path))return $url;
 if($host==='noris-collection.com'&&preg_match('~^/cdn/shop/files/[A-Za-z0-9_-]{6,200}\.(?:png|jpg|jpeg|webp)$~iD',$path)&&!preg_match('/logo|banner|reservation|notice|placeholder|no[-_]?image/i',$path))return $url;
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
// Only expose a display URL on the list. Never include wholesale previews in post media.
function news_nakajima_preview(DOMXPath $x,DOMNode $link):string{
 foreach($x->query('.//img',$link) as $img){
  foreach(['data-src','data-original','src'] as $attr){
   $src=trim($img->getAttribute($attr));
   if(!preg_match('~^(?:(?:https:)?//nakajima-btob\.com/|/?|\./)((?:uploads/|images/)(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp))(?:\?[a-zA-Z0-9=&_-]+)?$~iD',$src,$m))continue;
   if(!preg_match('/no[_-]?image|placeholder|loading|logo/i',$m[1]))return 'https://nakajima-btob.com/'.$m[1];
  }
 }
 return '';
}
function news_advance_rows(string $html,string $kind,int $now):array{
 if(in_array($kind,news_advance_capsule_kinds(),true))return news_advance_capsule_rows($html,$kind,$now);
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
  if($kind==='advance_nakajima')$rows[$url]['listPreview']=news_nakajima_preview($x,$a);
 }
 return array_values($rows);
}
function news_advance_detail(string $html,string $url,string $kind):array{
 if(in_array($kind,news_advance_capsule_kinds(),true)){
  $row=news_advance_capsule_detail($html,$url,$kind,time());
  if(!$row)throw new RuntimeException('発売前のカプセルトイ予約掲載を確認できませんでした。');
  $notice=$kind==='advance_atoys'?'仮予約の掲載情報です。発売時期・仕様・価格・予約受付は未確定です。メーカー公式発表を確認してください。':($kind==='advance_amuzu'?'公開卸売の先行受注・予約掲載情報です。一般向け発売日・予約可否はメーカー公式で別途確認してください。':'店舗の公開予約掲載による予定情報です。メーカー公式の発売日・画像利用条件を別途確認してください。');
  $row['paragraphs']=[$notice,$row['schedule']];
  if($row['jan'])$row['paragraphs'][]='JAN：'.$row['jan'];
  $row['images']=$row['image']?[$row['image']]:[];return $row;
 }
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

// Capsule-toy specialists: public, labelled future reservation schedules only.
function news_advance_capsule_kinds():array{return ['advance_chappy','advance_fs','advance_hobbylife','advance_noris','advance_yuyou','advance_smarque','advance_atoys','advance_amuzu'];}
function news_advance_capsule_schedule(int $year,int $month,int $now,bool $retail=false):string{
 if(!checkdate($month,1,$year))return '';
 $today=(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'));
 $start=new DateTimeImmutable(sprintf('%04d-%02d-01',$year,$month),new DateTimeZone('Asia/Tokyo'));
 if($start->format('Y-m')<=$today->format('Y-m')||$start>$today->modify('+18 months'))return '';
 return $year.'年'.$month.'月 '.($retail?'入荷予定（予約掲載）':'発売予定（予約掲載）');
}
function news_advance_capsule_json(DOMXPath $x,string $type):array{
 foreach($x->query('//script[@type="application/ld+json"]') as $node){
  // Some public catalogue JSON-LD contains literal newlines inside descriptions.
  $data=json_decode((string)$node->textContent,true);
  if(!is_array($data)){
   $safe=preg_replace_callback('/"(?:[^"\\\\]|\\\\.)*"/s',static fn($m)=>str_replace(["\r","\n","\t"],['\\r','\\n','\\t'],$m[0]),(string)$node->textContent);
   $data=json_decode($safe??'',true);
  }
  if(is_array($data)&&($data['@type']??'')===$type)return $data;
 }
 return [];
}
function news_advance_capsule_retail_title(string $title,int $now):string{
 $title=mb_convert_kana($title,'n','UTF-8');
 if(!news_catalog_character($title)||!preg_match('/(?:カプセル|ガチャ|全\s*\d+種セット|コンプリート)/u',$title)||preg_match('/ランダム|重複の場合|バラ売り|食玩|BOX販売|トレーディング/u',$title))return '';
 if(!preg_match('/(20\d{2})年\s*(\d{1,2})月(?:上旬|中旬|下旬)?(?:再販)?予約/u',$title,$m))return '';
 return news_advance_capsule_schedule((int)$m[1],(int)$m[2],$now,true);
}
function news_advance_capsule_row(string $kind,string $url,string $title,string $schedule,string $img='',string $jan=''):array{
 $row=news_advance_row($kind,$url,$title,$schedule,$img,$jan);
 $row['capsule']=true;
 return $row;
}
function news_advance_capsule_yahoo_rows(string $html,string $kind,int $now):array{
 $x=news_doc($html);$data=news_advance_capsule_json($x,'ItemList');$rows=[];
 // Yahoo omits JSON-LD from later search pages. Read the public cards
 // with the explicit reservation badge instead of treating them as an outage.
 if(!isset($data['itemListElement'])||!is_array($data['itemListElement'])){
  $links=$x->query('//a[contains(@class,"SearchResult_SearchResultItem__detailLink__")]');
  if(!$links->length)throw new RuntimeException('予約商品一覧を確認できませんでした。');
  foreach($links as $a){
   $title=news_text($a);$url=news_url($a->getAttribute('href'));
   if(!$url||news_advance_kind($url)!==$kind)continue;
   $schedule=news_advance_capsule_retail_title($title,$now);if(!$schedule)continue;
   $card=$a->parentNode;$labels='.//ul[contains(@class,"ItemLabels_SearchResultItemLabels__")]';
   if(!$x->query($labels.'//span[normalize-space(.)="予約"]',$card)->length)continue;
   $sold=$x->query($labels.'//span[normalize-space(.)="在庫なし"]',$card)->length>0;
   $img=news_advance_text($x,'.//img/@src',$card->parentNode);$parts=parse_url($img);
   $img=($parts['scheme']??'')==='https'&&($parts['host']??'')==='item-shopping.c.yimg.jp'&&!isset($parts['user'])&&!isset($parts['pass'])&&!isset($parts['port'])?'https://item-shopping.c.yimg.jp'.($parts['path']??''):'';
   if($sold)$schedule.=' ／ 店舗在庫なし表示';
   $rows[$url]=news_advance_capsule_row($kind,$url,$title,$schedule,$img);
  }
  return array_values($rows);
 }
 foreach($data['itemListElement'] as $record){
  $p=$record['item']??[];if(!is_array($p)||($p['@type']??'')!=='Product')continue;
  $title=(string)($p['name']??'');$url=news_url((string)($p['url']??''));
  if(!$url||news_advance_kind($url)!==$kind||($p['offers']['availability']??'')!=='https://schema.org/PreOrder')continue;
  $schedule=news_advance_capsule_retail_title($title,$now);if(!$schedule)continue;
  $rows[$url]=news_advance_capsule_row($kind,$url,$title,$schedule,(string)($p['image']??''));
 }
 return array_values($rows);
}
function news_advance_yuyou_title(string $title):array{
 $title=mb_convert_kana($title,'n','UTF-8');
 if(!news_catalog_character($title)||!preg_match('/ガチャ(?:ポン|ガチャ)|カプセルトイ/u',$title)||!preg_match('/全\s*\d+種セット/u',$title)||!preg_match('/(\d{1,2})月(再入荷|再販)?予約/u',$title,$m)||preg_match('/ランダム|バラ売り|食玩|BOX販売|トレーディング/u',$title))return [];
 return [(int)$m[1],!empty($m[2])];
}
function news_advance_yuyou_candidates(string $html):array{
 $x=news_doc($html);$data=news_advance_capsule_json($x,'ItemList');$pending=[];$resale=[];
 $add=static function(string $title,string $href)use(&$pending,&$resale){
  $url=news_url($href);$t=news_advance_yuyou_title($title);
  if(!$t||!$url||news_advance_kind($url)!=='advance_yuyou')return;
  $entry=['url'=>$url,'kind'=>'advance_yuyou'];if($t[1])$resale[$url]=$entry;else $pending[$url]=$entry;
 };
 if(isset($data['itemListElement'])&&is_array($data['itemListElement'])){
  foreach($data['itemListElement'] as $record){
   $p=$record['item']??[];if(!is_array($p)||($p['@type']??'')!=='Product'||($p['offers']['availability']??'')!=='https://schema.org/PreOrder')continue;
   $add((string)($p['name']??''),(string)($p['url']??''));
  }
 }else{
  $links=$x->query('//a[contains(@class,"SearchResult_SearchResultItem__detailLink__")]');
  if(!$links->length)throw new RuntimeException('遊youの予約一覧を確認できませんでした。');
  foreach($links as $a){
   if(!$x->query('.//ul[contains(@class,"ItemLabels_SearchResultItemLabels__")]//span[normalize-space(.)="予約"]',$a->parentNode)->length)continue;
   $add(news_text($a),$a->getAttribute('href'));
  }
 }
 // Fresh titles first, with a small dedicated allocation for re-release news.
 return array_slice($pending,0,$resale?6:8,true)+array_slice($resale,0,2,true)+$pending+$resale;
}
function news_advance_smarque_title(string $title,int $now):string{
 if(!news_catalog_character($title)||!str_contains($title,'【予約】')||!str_contains($title,'カプセルトイ')||!preg_match('/全\s*\d+種セット/u',$title)||preg_match('/ランダム|バラ売り|食玩|BOX販売/u',$title))return '';
 if(!preg_match('/発売時期\s*(20\d{2})年\s*(\d{1,2})月/u',$title,$m))return '';
 return news_advance_capsule_schedule((int)$m[1],(int)$m[2],$now);
}
function news_advance_smarque_image(string $url):string{
 $p=parse_url($url);
 if(($p['scheme']??'')!=='https'||isset($p['user'])||isset($p['pass'])||isset($p['port']))return '';
 return news_advance_image('https://'.($p['host']??'').($p['path']??''));
}
function news_advance_rakuten_utf8(string $html):string{
 if(mb_check_encoding($html,'UTF-8'))return $html;
 $enc=preg_match('/charset\s*=\s*["\x27]?(?:shift[-_]jis|sjis|windows-31j)/i',substr($html,0,8192))?'SJIS-win':'EUC-JP';
 return mb_convert_encoding($html,'UTF-8',$enc);
}
function news_advance_smarque_rows(string $html,int $now):array{
 $html=news_advance_rakuten_utf8($html);
 $x=news_doc($html);$links=$x->query('//a[contains(@class,"title-link--") or '.news_advance_class('category_itemnamelink').']');$rows=[];
 if(!$links->length)throw new RuntimeException('SMARQUEの予約一覧を確認できませんでした。');
 $images=[];foreach($x->query('//a[contains(@href,"item.rakuten.co.jp/auc-isauto/gon-")][.//img]') as $a){
  $u=news_url($a->getAttribute('href'));$im=news_advance_smarque_image(news_advance_text($x,'.//img/@src',$a));if($u&&$im)$images[$u]=$im;
 }
 foreach($links as $a){
  $title=news_text($a);$schedule=news_advance_smarque_title($title,$now);if(!$schedule)continue;
  $url=news_url($a->getAttribute('href'));if(!$url||news_advance_kind($url)!=='advance_smarque')continue;
  $card=$x->query('ancestor::div['.news_advance_class('searchresultitem').'][1]',$a)->item(0);
  $img=$card?news_advance_text($x,'.//a[contains(@class,"image-link-wrapper")]//img/@src',$card):($images[$url]??'');
  $rows[$url]=news_advance_capsule_row('advance_smarque',$url,$title,$schedule,news_advance_smarque_image($img));
 }
 return array_values($rows);
}
// A-TOYS identifies the year via explicitly dated store categories. A title's
// month alone is insufficient. Do not use the provisional shop price.
function news_advance_atoys_title(string $title):array{
 $title=mb_convert_kana($title,'n','UTF-8');
 if(!preg_match('/【(\d{1,2})月発売予定】\s*(.+?全\s*\d+種セット】)\s*※仮予約※$/u',$title,$m)||!news_catalog_character($m[2])||preg_match('/食玩|バラ売り|ランダム|BOX販売/u',$title))return [];
 return [(int)$m[1],'【'.$m[1].'月発売予定】 '.$m[2].' ※仮予約※'];
}
function news_advance_atoys_schedule(int $year,int $month,int $now):string{
 $base=news_advance_capsule_schedule($year,$month,$now);return $base?str_replace('予約掲載','仮予約掲載',$base):'';
}
function news_advance_atoys_month_rows(string $html,int $now):array{
 $html=news_advance_rakuten_utf8($html);
 $x=news_doc($html);$page=news_advance_text($x,'//meta[@property="og:title"]/@content');
 if(!preg_match('/予約商品\s*>\s*(20\d{2})年\s*(\d{1,2})月：A-TOYS/u',$page,$d))throw new RuntimeException('A-TOYSの年月別予約一覧を確認できませんでした。');
 $schedule=news_advance_atoys_schedule((int)$d[1],(int)$d[2],$now);
 if(!$schedule)return [];
 $rows=[];foreach($x->query('//a['.news_advance_class('category_itemnamelink').']') as $a){
  $raw=news_text($a);$t=news_advance_atoys_title($raw);$u=news_url($a->getAttribute('href'));
  if(!$u||news_advance_kind($u)!=='advance_atoys'||!$t||$t[0] !== (int)$d[2]||!str_contains($raw,'カプセルトイ'))continue;
  $rows[$u]=news_advance_capsule_row('advance_atoys',$u,$t[1],$schedule);
 }
 return $rows;
}
function news_advance_atoys_candidates(string $html):array{
 $x=news_doc($html);$links=$x->query('//a[contains(@class,"title-link--")]');$pending=[];
 if(!$links->length)throw new RuntimeException('A-TOYSの検索一覧を確認できませんでした。');
 foreach($links as $a){
  $t=news_advance_atoys_title(news_text($a));$u=news_url($a->getAttribute('href'));
  if($t&&$u&&news_advance_kind($u)==='advance_atoys')$pending[$u]=['url'=>$u,'kind'=>'advance_atoys'];
 }
 return $pending;
}
function news_advance_atoys_categories(string $html,int $now):array{
 $x=news_doc($html);$targets=[];
 foreach($x->query('//a[@href]') as $a){
  $u=$a->getAttribute('href');
  if(!preg_match('~^https://item\.rakuten\.co\.jp/aromacoffee/c/[0-9]{10}/$~D',$u)||!preg_match('/^(20\d{2})年(\d{1,2})月$/u',news_text($a),$d)||!news_advance_atoys_schedule((int)$d[1],(int)$d[2],$now))continue;
  $targets[sprintf('%04d-%02d',(int)$d[1],(int)$d[2])]=['url'=>$u,'kind'=>'advance_atoys'];
 }
 ksort($targets);return array_slice($targets,0,4,true);
}
function news_advance_atoys_rows(string $html,int $now):array{
 $html=news_advance_rakuten_utf8($html);
 $x=news_doc($html);$page=news_advance_text($x,'//meta[@property="og:title"]/@content');
 if(!str_contains($page,'予約商品：A-TOYS')&&!preg_match('/予約商品\s*[:：]/u',$page)){
  if($x->query('//a[contains(@class,"title-link--")]')->length)return array_values(news_advance_capsule_hydrate(news_advance_atoys_candidates($html),'advance_atoys',$now));
 }
 $targets=news_advance_atoys_categories($html,$now);
 if(!$targets)throw new RuntimeException('A-TOYSの年月別予約カテゴリを確認できませんでした。');
 $bodies=news_fetch_feeds(array_values($targets));$rows=[];$success=0;
 foreach($bodies as $body){if($body===null)continue;try{$rows+=news_advance_atoys_month_rows($body,$now);$success++;}catch(RuntimeException $e){}}
 if(!$success)throw new RuntimeException('A-TOYSの予約カテゴリを取得できませんでした。');
 return array_values($rows);
}
function news_advance_amuzu_title(string $title):array{
 $title=mb_convert_kana($title,'n','UTF-8');
 if(!news_catalog_character($title)||!str_contains($title,'カプセルトイ')||!str_contains($title,'予約')||!preg_match('/^【(\d{1,2})月(?:先行受注|発売)】/u',$title,$m)||preg_match('/延期|分納|セール品/u',$title))return [];
 return [(int)$m[1],str_contains($title,'再販')];
}
function news_advance_amuzu_candidates(string $html,int $now):array{
 $x=news_doc($html);$links=$x->query('//a['.news_advance_class('p-list-item__title-link').']');
 if(!$links->length)throw new RuntimeException('あミューズの予約一覧を確認できませんでした。');
 $pending=[];$resale=[];$today=(int)(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('n');
 foreach($links as $a){
  $t=news_advance_amuzu_title(news_text($a));$u=news_url($a->getAttribute('href'));
  if(!$t||$t[0]<1||$t[0]>12||$t[0]===$today||!$u||news_advance_kind($u)!=='advance_amuzu')continue;
  $card=$x->query('ancestor::div['.news_advance_class('p-list-item__inner').'][1]',$a)->item(0);
  if(!$card||!$x->query('.//p[normalize-space(.)="予約商品"]',$card)->length)continue;
  // Prefer farther-out new products, leaving two detail checks for reissues.
  $entry=['url'=>$u,'kind'=>'advance_amuzu','months'=>($t[0]-$today+12)%12];if($t[1])$resale[$u]=$entry;else $pending[$u]=$entry;
 }
 $sort=static fn($a,$b)=>$b['months']<=>$a['months'];uasort($pending,$sort);uasort($resale,$sort);
 return array_slice($pending,0,$resale?6:8,true)+array_slice($resale,0,2,true)+$pending+$resale;
}
function news_advance_capsule_jan(string $text):string{
 return preg_match('/JAN(?:コード)?[：:\s]*([0-9]{13})(?![0-9])/u',$text,$m)?$m[1]:'';
}
function news_advance_capsule_chappy_schedule(string $title,string $description,int $now):string{
 if(!news_catalog_character($title)||!str_contains($title,'予約')||!str_contains($title,'カプセル'))return '';
 if(!preg_match('/【(\d{1,2})月発売】/u',$title,$t))return '';
 if(!preg_match('/(20\d{2})年\s*(\d{1,2})月(?:発売(?:予定)?|\s*\.{3}|…)/u',$description,$d)||(int)$t[1] !== (int)$d[2])return '';
 return news_advance_capsule_schedule((int)$d[1],(int)$d[2],$now);
}
function news_advance_capsule_chappy_list(string $html,int $now):array{
 $x=news_doc($html);$cards=$x->query('//div['.news_advance_class('c-product_item').']');$rows=[];$pending=[];
 if(!$cards->length)throw new RuntimeException('ガチャ卸の予約一覧を確認できませんでした。');
 foreach($cards as $c){
  $title=news_advance_text($x,'.//div['.news_advance_class('c-product_item__inner__title').']',$c);
  if(!news_catalog_character($title)||!str_contains($title,'予約')||!str_contains($title,'カプセル')||!$x->query('.//li[normalize-space(.)="予約商品"]',$c)->length)continue;
  $href=news_advance_text($x,'.//a['.news_advance_class('c-product_item__link').']/@href',$c);
  $url=news_url(str_starts_with($href,'/shop/products/')?'https://chappy-net.com'.$href:$href);
  if(!$url||news_advance_kind($url)!=='advance_chappy')continue;
  $description=news_advance_text($x,'.//div['.news_advance_class('word-break-all').']',$c);
  $schedule=news_advance_capsule_chappy_schedule($title,$description,$now);
  if($schedule)$rows[$url]=news_advance_capsule_row('advance_chappy',$url,$title,$schedule,'',news_advance_capsule_jan($description));
  elseif(!preg_match('/20\d{2}年\s*\d{1,2}月/u',$description))$pending[$url]=['url'=>$url,'kind'=>'advance_chappy'];
 }
 return [$rows,$pending];
}
function news_advance_capsule_noris_candidates(string $html):array{
 $x=news_doc($html);$links=$x->query('//a[starts-with(@href,"/products/")]');$pending=[];
 if(!$links->length)throw new RuntimeException('予約商品一覧を確認できませんでした。');
 foreach($links as $a){
  $title=news_text($a);
  if(!news_catalog_character($title)||!preg_match('/【\d{1,2}月(?:再販)?予約】/u',$title)||!preg_match('/全\s*\d+種/u',$title)||!str_contains($title,'コンプリート'))continue;
  $url=news_url('https://noris-collection.com'.$a->getAttribute('href'));
  if($url)$pending[$url]=['url'=>$url,'kind'=>'advance_noris'];
 }
 return $pending;
}
function news_advance_capsule_detail(string $html,string $url,string $kind,int $now):?array{
 if(in_array($kind,['advance_smarque','advance_atoys'],true))$html=news_advance_rakuten_utf8($html);
 $x=news_doc($html);$title='';$schedule='';$img='';$jan='';
 if($kind==='advance_chappy'){
  $data=news_advance_capsule_json($x,'Product');$title=(string)($data['name']??'');$desc=(string)($data['description']??'');
  $schedule=news_advance_capsule_chappy_schedule($title,$desc,$now);$jan=news_advance_capsule_jan($desc);
 }elseif($kind==='advance_yuyou'){
  $data=news_advance_capsule_json($x,'Product');$title=(string)($data['name']??'');$t=news_advance_yuyou_title($title);
  $desc=(string)($data['description']??'');
  if(!$t||!preg_match('/こちらの商品は【(20\d{2})年\s*(\d{1,2})月(再)?入荷予定の予約商品】/u',$desc,$m)||$t[0] !== (int)$m[2]||$t[1] !== !empty($m[3]))return null;
  if(news_url((string)($data['offers']['url']??''))!==$url)return null;
  $schedule=news_advance_capsule_schedule((int)$m[1],(int)$m[2],$now,true);
  if($schedule&&$t[1])$schedule.=' ／ 再入荷予定';
  $jan=(string)($data['gtin13']??'');$img=news_advance_text($x,'//meta[@property="og:image"]/@content');
 }elseif($kind==='advance_smarque'){
  $title=news_advance_text($x,'//meta[@property="og:title"]/@content');
  $title=trim(preg_replace('/^【楽天市場】|：SMARQUE楽天市場店$/u','',$title)??$title);
  $schedule=news_advance_smarque_title($title,$now);
  $img=news_advance_smarque_image(news_advance_text($x,'//meta[@property="og:image"]/@content'));
 }elseif($kind==='advance_atoys'){
  $title=news_advance_text($x,'//span['.news_advance_class('normal_reserve_item_name').']');
  $t=news_advance_atoys_title($title);
  if(!$t||!str_contains(news_advance_text($x,'//meta[@property="og:description"]/@content'),'カプセルトイ')||news_url(news_advance_text($x,'//meta[@property="og:url"]/@content'))!==$url)return null;
  $crumb=news_advance_text($x,'//td['.news_advance_class('sdtext').'][contains(.,"予約商品")]');
  if(!preg_match('/予約商品\s*>\s*(20\d{2})年\s*(\d{1,2})月/u',$crumb,$d)||$t[0] !== (int)$d[2])return null;
  $title=$t[1];$schedule=news_advance_atoys_schedule((int)$d[1],(int)$d[2],$now);
  $img=news_advance_smarque_image(news_advance_text($x,'//meta[@property="og:image"]/@content'));
 }elseif($kind==='advance_amuzu'){
  $title=news_advance_text($x,'//h2['.news_advance_class('p-item-detail__name').']');$t=news_advance_amuzu_title($title);
  $cat=news_advance_text($x,'//input[@name="ITEM_CATEGORY"]/@value');$id=news_advance_text($x,'//input[@name="ITEM_CD"]/@value');
  if(!$t||!preg_match('/^C[0-9]{5,8}$/D',$id)||$url!=='https://www.a-muzu.com/item/'.$id.'.html'||!str_contains($cat,'CAPSULETOY_C_SANRIO')||!preg_match('/(?:^|:)SCHEDULE_(20\d{2})(\d{2})(?::|$)/D',$cat,$d)||$t[0] !== (int)$d[2])return null;
  if(!$x->query('//p['.news_advance_class('c-badges__badge').'][normalize-space(.)="予約商品"]')->length)return null;
  $schedule=news_advance_capsule_schedule((int)$d[1],(int)$d[2],$now,true);
  if($schedule&&$t[1])$schedule.=' ／ 再販予定';
 }elseif($kind==='advance_noris'){
  $title=news_advance_text($x,'//h1');
  if(!preg_match('/【(\d{1,2})月(?:再販)?予約】/u',$title,$t)||!preg_match('/全\s*\d+種/u',$title)||!str_contains($title,'コンプリート'))return null;
  $desc=news_advance_text($x,'//p[contains(.,"【発売予定】")]');
  if(!preg_match('/【発売予定】\s*(20\d{2})年\s*(\d{1,2})月/u',$desc,$d)||(int)$t[1] !== (int)$d[2])return null;
  $schedule=news_advance_capsule_schedule((int)$d[1],(int)$d[2],$now);
  $og=news_advance_text($x,'//meta[@property="og:image"]/@content');$parts=parse_url($og);
  if(($parts['host']??'')==='noris-collection.com'&&!isset($parts['port'])&&!isset($parts['user'])&&!isset($parts['pass']))$img='https://noris-collection.com'.($parts['path']??'');
 }else{
  $title=news_advance_text($x,'//meta[@property="og:title"]/@content');
  $title=trim(preg_replace('/\s*:\s*[^:]+ - 通販 - Yahoo!ショッピング$/u','',$title)??$title);
  $schedule=news_advance_capsule_retail_title($title,$now);
  $img=news_advance_text($x,'//meta[@property="og:image"]/@content');
 }
 if(!$schedule||!news_catalog_character($title))return null;
 return news_advance_capsule_row($kind,$url,$title,$schedule,$img,$jan);
}
function news_advance_capsule_hydrate(array $pending,string $kind,int $now):array{
 // Limit traffic and keep a daily/2-hour cache of successful detail checks.
 $pending=array_slice($pending,0,8,true);if(!$pending)return [];
 $day=(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
 $cache=sys_get_temp_dir().'/sph-capsule-v1-'.hash('sha256',__DIR__.$day.$kind.implode('|',array_keys($pending))).'.json';
 if(is_file($cache)&&filemtime($cache)>time()-7200){
  $stored=json_decode((string)file_get_contents($cache),true);if(is_array($stored))return $stored;
 }
 $bodies=news_fetch_feeds(array_values($pending));$rows=[];$success=0;
 foreach(array_keys($pending) as $i=>$url){
  if(($bodies[$i]??null)===null)continue;
  $success++;$row=news_advance_capsule_detail($bodies[$i],$url,$kind,$now);if($row)$rows[$url]=$row;
 }
 if(!$success)throw new RuntimeException('予約商品詳細を取得できませんでした。');
 if($success===count($pending)){file_put_contents($cache,json_encode($rows,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR),LOCK_EX);@chmod($cache,0600);}
 return $rows;
}
function news_advance_capsule_rows(string $html,string $kind,int $now):array{
 if($kind==='advance_yuyou')return array_values(news_advance_capsule_hydrate(news_advance_yuyou_candidates($html),$kind,$now));
 if($kind==='advance_smarque')return news_advance_smarque_rows($html,$now);
 if($kind==='advance_atoys')return news_advance_atoys_rows($html,$now);
 if($kind==='advance_amuzu')return array_values(news_advance_capsule_hydrate(news_advance_amuzu_candidates($html,$now),$kind,$now));
 if($kind==='advance_fs'||$kind==='advance_hobbylife')return news_advance_capsule_yahoo_rows($html,$kind,$now);
 if($kind==='advance_noris')return array_values(news_advance_capsule_hydrate(news_advance_capsule_noris_candidates($html),$kind,$now));
 [$rows,$pending]=news_advance_capsule_chappy_list($html,$now);
 try{$rows+=news_advance_capsule_hydrate($pending,$kind,$now);}catch(RuntimeException $e){if(!$rows)throw $e;}
 return array_values($rows);
}

function news_advance_request_options(CurlHandle $curl,string $url):void{
 if(!in_array(parse_url($url,PHP_URL_HOST),['noris-collection.com','item.rakuten.co.jp','search.rakuten.co.jp'],true))return;
 curl_setopt_array($curl,[CURLOPT_ENCODING=>'',CURLOPT_IPRESOLVE=>CURL_IPRESOLVE_V4,CURLOPT_HTTPHEADER=>['Accept: text/html,application/xhtml+xml;q=0.9,*/*;q=0.8','Accept-Language: ja']]);
}
