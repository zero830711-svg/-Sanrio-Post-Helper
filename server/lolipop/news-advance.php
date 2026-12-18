<?php
declare(strict_types=1);

// Public catalogue pages only. No account, wholesale prices, or ordering APIs.
function news_advance_sources():array{
 $kw=rawurlencode('サンリオ');
 return [
  'advance_nakajima'=>['name'=>'ナカジマ（卸）','type'=>'wholesale','feeds'=>['https://nakajima-btob.com/list.php?c_id=3','https://nakajima-btob.com/list.php?c_id=3&pageID=2']],
  'advance_goodsmart'=>['name'=>'GoodsMart（卸）','type'=>'wholesale','feeds'=>['https://wholesale.goodsmart.jp/shop?q='.$kw,'https://wholesale.goodsmart.jp/shop?page=2&q='.$kw]],
  'advance_amiami'=>['name'=>'あみあみ（予約）','type'=>'reservation','feeds'=>['https://slist.amiami.jp/top/search/list?s_keywords='.$kw.'&s_st_list_preorder_available=1&s_sortkey=regtimed&pagemax=60']],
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
 return '';
}
function news_advance_kind(string $url):string{
 return match(parse_url($url,PHP_URL_HOST)){
  'nakajima-btob.com'=>'advance_nakajima','wholesale.goodsmart.jp'=>'advance_goodsmart','www.amiami.jp'=>'advance_amiami','www.gourmandise.jp'=>'advance_gourmandise',default=>''};
}
function news_advance_image(string $url):string{
 $p=parse_url($url);
 if(($p['scheme']??'')!=='https'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||isset($p['query'])||isset($p['fragment']))return '';
 $host=$p['host']??'';$path=$p['path']??'';
 if($host==='img.amiami.jp'&&preg_match('~^/images/product/(?:main|thumb300)/[0-9]+/[A-Z0-9-]+\.(?:jpg|png)$~D',$path))return $url;
 if($host==='makeshop-multi-images.akamaized.net'&&preg_match('~^/gourmandise/itemimages/[0-9]+(?:_[a-zA-Z0-9]+)?\.(?:jpg|jpeg|png|webp)$~D',$path))return $url;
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
 if(preg_match('/^(\d+)日$/u',$suffix,$d)&&!checkdate($month,(int)$d[1],$year))return '';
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
 $x=news_doc($html);$rows=[];$cards=match($kind){
  'advance_nakajima'=>'//li['.news_advance_class('__item').']/a',
  'advance_goodsmart'=>'//a['.news_advance_class('product-name-link').']',
  'advance_amiami'=>'//div['.news_advance_class('product_box').']/a',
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
 if($kind==='advance_nakajima'){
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
