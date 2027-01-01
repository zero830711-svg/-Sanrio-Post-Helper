<?php
declare(strict_types=1);

function chii_catalog_home(string $k):string{
 return match($k){
  'heart'=>'https://heart-ltd.jp/category/product/character/'.rawurlencode('ちいかわ').'/',
  'dreams'=>'https://www.dreams6-shop.com/SHOP/list.php?Search='.rawurlencode('ちいかわ'),
  'marumiya'=>'https://www.marumiya.co.jp/cms/web/itemlineup/1/25081',
  'shobido'=>'https://www.sho-bionlinestore.jp/c/character/charaChiikawa?sort=latest',
  'sunstar'=>'https://www.sun-star-st.jp/items_tag/'.rawurlencode('ちいかわ').'/',
  'agatsuma'=>'https://www.agatsuma.co.jp/product/chiikawa/list',
  'epoch'=>'https://epoch.jp/ty/whip/catalog.php',
  'maxfactory'=>'https://www.goodsmile.com/ja/search/list?'.http_build_query([
   'filter'=>json_encode(['search_keyword'=>'','search_over18'=>false,'search_category'=>[],'search_maker'=>[],'search_title'=>[2687],'search_status'=>'0','release_date_from'=>'','release_date_to'=>'','search_bonus'=>false,'search_exclusive'=>false,'search_sale'=>false,'search_sales_origin'=>false,'tag'=>[]],JSON_THROW_ON_ERROR),'orderBy'=>1,'limit'=>60,'offset'=>0,'couponId'=>'null','searchIndex'=>-1], '', '&', PHP_QUERY_RFC3986)
 };
}
function chii_catalog_class(string $class):string{
 return 'contains(concat(" ",normalize-space(@class)," ")," '.$class.' ")';
}
function chii_catalog_price(string $raw):string{
 $raw=mb_convert_kana($raw,'n','UTF-8');
 return preg_match('/(?:価格\s*[：:]?\s*|税込\s*|[¥￥]\s*|^\s*)([1-9][0-9]*(?:,[0-9]{3})*)(?:\s*円)?/u',$raw,$m)?$m[1].'円':'';
}
function chii_catalog_image(string $k,string $src):string{
 $src=trim($src);
 if($k==='agatsuma'&&str_starts_with($src,'/_next/image?')){
  parse_str((string)parse_url($src,PHP_URL_QUERY),$params);$src=is_string($params['url']??null)?$params['url']:'';
 }
 if($src&&str_starts_with($src,'/')&&!str_starts_with($src,'//')){
  $src=match($k){'maxfactory'=>'https://www.goodsmile.com','epoch'=>'https://epoch.jp',default=>''}.$src;
 }
 return chii_extra_image($k,$src)?$src:'';
}
function chii_catalog_entries(string $k,string $html):array{
 $x=news_doc($html);$out=[];$recognized=false;
 $class=static fn(string $n)=>chii_catalog_class($n);
 [$query,$prefix]=match($k){
  'heart'=>['//section['.$class('p-product').']//li['.$class('p-product-list__item').']','https://heart-ltd.jp'],
  'dreams'=>['//section['.$class('column4').'][.//p['.$class('itemThumb').']]','https://www.dreams6-shop.com'],
  'marumiya'=>['//div['.$class('pdt_lineup_container').']//a['.$class('btn_opac02').']','https://www.marumiya.co.jp'],
  'shobido'=>['//article['.$class('fs-c-productListItem').']','https://www.sho-bionlinestore.jp'],
  'sunstar'=>['//div['.$class('main-wrapper-archive-01-body-box-box').']/ul/li','https://www.sun-star-st.jp'],
  'agatsuma'=>['//main//a[starts-with(@href,"/product/chiikawa/")]','https://www.agatsuma.co.jp'],
  'epoch'=>['//div['.$class('item_box').']','https://epoch.jp/ty/whip/'],
  'maxfactory'=>['//a['.$class('p-product-list__link').']','https://www.goodsmile.com'],
 };
 foreach($x->query($query) as $n){
  [$a,$name,$img,$price]=match($k){
   'heart'=>['./a','.//h3['.$class('c-post-item__ttl').']','.//img['.$class('c-post-item__img').']/@src',null],
   'dreams'=>['./h2/a','./h2/a','.//p['.$class('itemThumb').']//img/@src','.//span['.$class('selling_price').']'],
   'marumiya'=>['self::a','self::a',null,null],
   'shobido'=>['.//h2/a','.//span['.$class('fs-c-productName__name').']','.//div['.$class('fs-c-productListItem__image').']//img/@data-layzr','.//span['.$class('fs-c-price__value').']'],
   'sunstar'=>['.//div['.$class('main-wrapper-archive-01-body-box-box-title').']//a','.//div['.$class('main-wrapper-archive-01-body-box-box-title').']//a','.//img/@src',null],
   'agatsuma'=>['self::a','.//p[normalize-space()][last()]','.//img/@src',null],
   'epoch'=>['.//div['.$class('itemname').']/a','.//div['.$class('itemname').']/a','.//div['.$class('item_img').']//img/@src','.//div['.$class('price').']'],
   'maxfactory'=>['self::a','.//h2','.//figure//img/@src','.//span['.$class('c-price__main').']'],
  };
  $node=chii_partner_el($x,$a,$n);$href=trim($node?->getAttribute('href')??'');
  if($href===''||str_starts_with($href,'//'))continue;
  $url=str_starts_with($href,'https://')?$href:$prefix.$href;
  if(!chii_url($k,$url))continue;
  $recognized=true;
  $title=news_text($x->query($name,$n)->item(0));if(!$title||mb_strlen($title)>180)continue;
  if($k==='maxfactory'){
   $maker=(string)$x->evaluate('string(.//div['.$class('b-product-item__logo').']//img/@alt)',$n);
   if($maker!=='マックスファクトリー')continue;
   if(!str_contains($title,'ちいかわ'))$title='ちいかわ '.$title; // Checked exact title-ID filter, additionally verified per item.
  }
  if(!chii_ga_relevant($title))continue;
  if($k==='shobido')$title=trim(preg_replace('/\s+chiikawa\s+粧美堂\s+shobido\s*$/iu','',$title)??$title);
  $image=$img?news_text($x->query($img,$n)->item(0)):'';
  if($k==='marumiya'){
   $id=explode('/',$href)[4]??'';
   if(ctype_digit($id))$image=news_text($x->query('//a[@href="/cms/web/viewitem/'.$id.'/1"]/img[starts-with(@src,"https://static.marumiya.co.jp/uploads/images/")]/@src')->item(0));
  }
  if($k==='epoch'&&str_starts_with($image,'img/catalog/item/'))$image=$prefix.$image;
  $v=$price?news_text($x->query($price,$n)->item(0)):'';
  $out[$url]=chii_partner_row($k,$url,$title,[],'メーカー公式の商品掲載',chii_catalog_image($k,$image),chii_catalog_price($v));
  if($k==='shobido'){
   $out[$url]['catalogRank']=count($out);
   $id=$n->getAttribute('data-product-id');$photos=[];
   if(ctype_digit($id)){
    $id=sprintf('%012d',(int)$id);
    foreach($x->query('.//figure['.$class('fs-c-productImageModalCarousel__figure').']/img/@data-src',$n) as $im){
     $u=$im->nodeValue;if(chii_extra_image($k,$u)&&str_contains($u,'/'.$id.'/'.$id.'-'))$photos[$u]=true;
    }
   }
   if($photos){$out[$url]['images']=array_keys($photos);$out[$url]['image']=$out[$url]['images'][0];}
  }
  if(in_array($k,['epoch','heart','marumiya','dreams'],true))$out[$url]['catalogOnly']=true;
  if($k==='heart')chii_heart_date($out[$url],news_text($x->query('.//p['.$class('c-post-item__date-txt').']',$n)->item(0)));
 }
 if(!$recognized&&!($k==='maxfactory'&&preg_match('/id="search_result_total_count">0<\/div>/',trim($html))))throw new RuntimeException('Manufacturer catalog unrecognized');
 if($k==='heart')uasort($out,static fn($a,$b)=>strcmp($b['dateFacts']['release']??'',$a['dateFacts']['release']??''));
 return array_slice($out,0,match($k){'shobido'=>18,'sunstar','heart'=>12,default=>10},true);
}
function chii_heart_date(array &$row,string $v):void{
 if(preg_match('/^20\d{2}年\s*\d{1,2}月\s*(?:\d{1,2}日|上旬|中旬|下旬)?\s*発売(?:予定)?$/uD',$v)&&($d=chii_partner_date($v))){
  $row['dateFacts']['release']=$d;$row['schedule']='メーカー掲載の発売時期：'.$v;
 }
}
function chii_maru_enrich(array $rows,string $html):array{
 $x=news_doc($html);$class=static fn(string $n)=>chii_catalog_class($n);
 $key=static fn(string $s)=>preg_replace('/[\s\p{Z}]+/u','',mb_convert_kana($s,'as','UTF-8'));
 $info=[];
 foreach($x->query('//div['.$class('itemUnit').']') as $n){
  $t=news_text($x->query('.//h3',$n)->item(0));if(!$t)continue;
  $p=news_text($x->query('.//p['.$class('itemInfo').']',$n)->item(0));
  $period=news_text($x->query('.//b['.$class('series_imp').']',$n)->item(0));
  $info[$key($t)][]=[$p,$period];
 }
 foreach($rows as &$row){
  $matches=$info[$key($row['title'])]??[];if(count($matches)!==1)continue;
  [$p,$period]=$matches[0];
  if(str_contains($p,'希望小売価格（税込み）')&&preg_match('/([1-9][0-9,]*)円/u',$p,$m))$row['price']=$m[1].'円';
  if(preg_match('/販売期間は、?\s*(20\d{2}年\d{1,2}月\d{1,2}日)[^～〜]*[～〜]\s*(20\d{2}年\d{1,2}月\d{1,2}日)/u',$period,$m))$row['schedule']='メーカー掲載の販売期間（予定）：'.$m[1].'〜'.$m[2];
 }
 unset($row);return array_values($rows);
}
// Scope galleries to the exact displayed product, never related products or logos.
function chii_maker_gallery_supported(string $k):bool{
 return in_array($k,['agatsuma','heart','shobido','lec','maxfactory','sunstar','yamaka','morishita','bushiroad','skater','marumiya'],true)||isset(CHII_MARKET_VENDOR_MAKERS[$k]);
}
function chii_maker_photo_detail(string $k,array $row,string $html):array{
 $x=news_doc($html);$url=$row['url']??'';$title=(string)($row['title']??'');$photos=[];
 if(!chii_url($k,$url)||!$title)return [];
 $add=static function(string $u)use($k,&$photos):void{
  if(chii_extra_image($k,$u))$photos[$u]=true;
 };
 if($k==='agatsuma'){
  if(news_text($x->query('//main//h1')->item(0))!==$title)return [];
  foreach($x->query('//main//button[starts-with(@aria-label,"画像") and contains(@aria-label,"を表示")]//img/@src') as $n){
   $v=$n->nodeValue;if(str_starts_with($v,'/_next/image?'))$v='https://www.agatsuma.co.jp'.$v;$add($v);
  }
 }elseif($k==='heart'){
  if(news_text($x->query('//link[@rel="canonical"]/@href')->item(0))!==$url)return [];
  foreach($x->query('//button[contains(concat(" ",normalize-space(@class)," ")," p-single-data__thumbnails-item-link ")]/@data-src') as $n)$add($n->nodeValue);
  if(!$photos)foreach($x->query('//img[contains(concat(" ",normalize-space(@class)," ")," p-single-figure__link-img ")]/@src') as $n)$add($n->nodeValue);
 }elseif(in_array($k,['shobido','lec'],true)){
  $canon=news_text($x->query('//link[@rel="canonical"]/@href')->item(0));
  $host=$k==='shobido'?'www.sho-bionlinestore.jp':'www.lec-online.com';
  if(parse_url($canon,PHP_URL_HOST)!==$host||basename($canon)!==basename($url))return [];
  $id=news_text($x->query('//*[contains(concat(" ",normalize-space(@class)," ")," fs-system-product ") and @data-product-id]/@data-product-id')->item(0));
  if(!ctype_digit($id))return [];$id=sprintf('%012d',(int)$id);
  // Same product's full-size published carousel, not variant thumbnails from related rows.
  foreach($x->query('//*[@id="fs_productCarouselMainImage"]//figure//img/@src') as $n){
   $u=$n->nodeValue;if(str_contains($u,'/'.$id.'/'.$id.'-'))$add($u);
  }
 }elseif($k==='maxfactory'){
  if(!chii_catalog_detail($k,$row,$html,new DateTimeImmutable('now')))return [];
  foreach($x->query('//figure[contains(concat(" ",normalize-space(@class)," ")," c-photo-variable-grid__photo ")]//img/@src') as $n){
   $u=chii_catalog_image($k,$n->nodeValue);if($u)$add($u);
  }
 }elseif($k==='marumiya'){
  $canonTitle=news_text($x->query('//div[contains(concat(" ",normalize-space(@class)," ")," breadCrum ")]/span[last()]')->item(0));
  $normalize=static fn(string $v)=>preg_replace('/[\s\p{Z}]+/u','',mb_convert_kana($v,'as','UTF-8'));
  if(!$canonTitle||$normalize($canonTitle)!==$normalize($title))return [];
  foreach($x->query('//*[@id="pokemonMain"]//img[contains(concat(" ",normalize-space(@class)," ")," package_image ")]/@data-image') as $n)$add($n->nodeValue);
 }elseif($k==='sunstar'){
  $canon=news_text($x->query('//link[@rel="canonical"]/@href')->item(0));
  if($canon!==$url)return [];
  foreach($x->query('//article[contains(@class,"main-wrapper-single")]//div[contains(@class,"-box-body-box-thumb")]//img/@src') as $n)$add($n->nodeValue);
 }
 return array_slice(array_keys($photos),0,24);
}
function chii_skater_original(string $u):string{
 if(!chii_extra_image('skater',$u))return '';
 $p=parse_url($u);parse_str((string)($p['query']??''),$q);
 if(!preg_match('~^/(?:@0_mall/)?(casmin/cabinet/[A-Za-z0-9_./%-]+\.(?:png|jpe?g|webp))$~iD',$p['path']??'',$m)||preg_match('~(?:\.\.|%2e|%2f|%5c)~i',$m[1])||isset($p['fragment']))return '';
 if($q&&(count($q)!==1||!is_string($q['_ex']??null)||!preg_match('/^\d{1,4}x\d{1,4}$/D',$q['_ex'])))return '';
 return 'https://image.rakuten.co.jp/'.$m[1];
}
function chii_maker_gallery(PDO $db,string $k,string $url):array{
 if(!chii_maker_gallery_supported($k)||!chii_url($k,$url))throw new RuntimeException('invalid item');
 $source=chii_storage_source($k);$q=$db->prepare('SELECT item_key,item_json FROM sph_chii_listings WHERE source=? AND url=? ORDER BY last_seen DESC LIMIT 1');
 $q->execute([$source,$url]);$entry=$q->fetch(PDO::FETCH_ASSOC);
 if(!$entry)throw new RuntimeException('unknown listing');
 $row=json_decode($entry['item_json'],true);
 if(($row['url']??'')!==$url||empty($row['title']))throw new RuntimeException('wrong listing');
 if(($row['makerGalleryAt']??0)>time()-1800&&!empty($row['images']))return $row['images'];
 if($k==='skater'){
  $images=[];foreach(chii_extra_photo_list($k,$row) as $small){
   $u=chii_skater_original($small);if(!$u)continue;
   try{[, $b]=chii_image_bytes($u);$size=getimagesizefromstring($b);if($size&&max($size[0],$size[1])>=640)$images[]=$u;}catch(Throwable){}
  }
 }elseif(isset(CHII_MARKET_VENDOR_MAKERS[$k])||$k==='bushiroad'){
  $r=chii_expand_shopify_detail($k,$url,news_fetch($url.'.js'));$images=$r['images']??[];
 }elseif($k==='morishita'){
  $r=chii_household_morishita_detail($row,news_fetch($url.'.js'));$images=$r['images']??[];
 }elseif($k==='yamaka'){
  $r=chii_household_yamaka_detail($row,news_fetch($url));$images=$r['images']??[];
 }else $images=chii_maker_photo_detail($k,$row,news_fetch($url));
 $images=array_slice(array_values(array_unique(array_filter($images,static fn($im)=>is_string($im)&&chii_extra_image($k,$im)))),0,24);
 if(!$images)throw new RuntimeException('gallery unavailable');
 $row['image']=$images[0];$row['images']=$images;unset($row['thumbnail']);$row['makerGalleryAt']=time();
 $w=$db->prepare('UPDATE sph_chii_listings SET item_json=? WHERE source=? AND item_key=? AND BINARY item_json=?');
 $w->execute([chii_json($row),$source,$entry['item_key'],$entry['item_json']]);
 if(!$w->rowCount())foreach($images as $image)if(!chii_photo_registered($db,$k,$url,$image))throw new RuntimeException('listing refreshed');
 return $images;
}
function chii_catalog_detail(string $k,array $row,string $html,DateTimeImmutable $now):?array{
 $x=news_doc($html);$url=$row['url'];
 if($k==='heart'){
  $class=static fn(string $n)=>chii_catalog_class($n);
  $canonical=news_text($x->query('//link[@rel="canonical"]/@href')->item(0));
  if(!chii_url('heart',$canonical)||basename(trim($canonical,'/'))!==basename(trim($url,'/')))return null;
  $box=$x->query('//table['.$class('p-single-data__detail').']')->item(0);if(!$box)return null;
  $raw=news_text($x->query('//p['.$class('p-single-data__date').']')->item(0));
  chii_heart_date($row,$raw);
  $price=news_text($x->query('.//tr[th[normalize-space(.)="税込み価格"]]/td',$box)->item(0));
  if(preg_match('/^[1-9][0-9,]*円$/uD',$price))$row['price']=$price;
  $jan=news_text($x->query('.//tr[th[normalize-space(.)="JANコード"]]/td',$box)->item(0));
  if(chii_jan($jan))$row['verifiedJan']=$jan;
  return $row;
 }
 if($k==='dreams'){
  foreach($x->query('//script[@type="application/ld+json"]') as $node){
   $blob=json_decode($node->textContent,true);
   foreach((is_array($blob)&&array_is_list($blob)?$blob:[$blob]) as $j){
    if(!is_array($j)||($j['@type']??'')!=='Product'||($j['brand']['name']??'')!=='Dreams Inc.'||($j['name']??'')!==$row['title']||($j['sku']??'')!==pathinfo($url,PATHINFO_FILENAME))continue;
    $jan=$j['gtin13']??'';if(is_array($jan))$jan=count($jan)===1?reset($jan):'';
    // The official assortment reuses the single-item GTIN. A bundle's storefront
    // SKU and URL are distinct; do not carry the single-item identity into it.
    if(!preg_match('/assort(?:ment)?|box|ボックス|アソート|セット/iu',$j['sku'].' '.$row['title'])&&is_string($jan)&&chii_jan($jan))$row['verifiedJan']=$jan;
    return $row;
   }
  }
  return null;
 }
 if($k==='sunstar'){
  $images=[];
  foreach($x->query('//article[contains(@class,"main-wrapper-single")]//div[contains(@class,"-box-body-box-thumb")]//img/@src') as $n){$u=$n->nodeValue;if(chii_extra_image('sunstar',$u))$images[$u]=true;}
  if($images){$row['images']=array_keys($images);$row['image']=$row['images'][0];}
  $raw=news_text($x->query('//meta[@property="article:published_time"]/@content')->item(0));
  $t=strtotime($raw);if($t!==false&&$t<=$now->getTimestamp())$row['dateFacts']['announced']=(new DateTimeImmutable('@'.$t))->setTimezone($now->getTimezone())->format('Y-m-d');
  if(preg_match('/^【((?:20\d{2}年\s*)?\d{1,2}月\s*(?:[0-9]{1,2}日|上旬|中旬|下旬)?\s*(?:順次)?発売(?:予定)?)】/u',$row['title'],$m)){
   $row['schedule']='メーカー掲載の発売時期：'.$m[1];
   if($d=chii_partner_date($m[1]))$row['dateFacts']['release']=$d;
  }
  return $row;
 }
 if($k==='agatsuma'){
  $h=$x->query('//main//h1')->item(0);if(!$h||news_text($h)!==$row['title'])return null;
  $raw=news_text($x->query('./preceding-sibling::p[1]',$h)->item(0));
  if(preg_match('/^20\d{2}年\s*\d{1,2}月\s*(?:(?:\d{1,2}日|上旬|中旬|下旬)\s*)?発売(?:予定)?$/uD',$raw)&&($d=chii_partner_date($raw))){
   $row['dateFacts']['release']=$d;$row['schedule']='メーカー掲載の発売時期：'.$raw;
  }
  foreach($x->query('//main//p') as $p){
   $text=news_text($p);
   if(preg_match('/^メーカー希望小売価格[：:]\s*税込\s*([\d,]+)円/u',$text,$m))$row['price']=$m[1].'円';
   if(preg_match('/^商品番号[：:]\s*(\d{13})$/uD',$text,$m)&&chii_jan($m[1]))$row['verifiedJan']=$m[1];
  }
  $row['catalogOnly']=true;return $row;
 }
 if($k==='maxfactory'){
  $title=news_text($x->query('//*[@id="specification"]//dt[h3[normalize-space(.)="作品名"]]/following-sibling::dd[1]')->item(0));
  if($title!=='ちいかわ')return null;
  $id=basename($url);$valid=false;
  foreach($x->query('//script[@type="application/ld+json"]') as $node){
   $j=json_decode($node->textContent,true);
   if(!is_array($j)||($j['@type']??'')!=='Product'||(string)($j['productID']??'')!==$id||($j['brand']??'')!=='マックスファクトリー')continue;
   $valid=true;
   if(chii_jan((string)($j['gtin']??'')))$row['verifiedJan']=$j['gtin'];
  }
  if(!$valid)return null;
  $v=news_text($x->query('//*[@id="specification"]//dt[h3[normalize-space(.)="発売月" or normalize-space(.)="発売日"]]/following-sibling::dd[1]')->item(0));
  if(preg_match('/^20\d{2}年\s*\d{1,2}月(?:\s*(?:\d{1,2}日|上旬|中旬|下旬))?(?:\s*発売(?:予定)?)?$/uD',$v)&&($d=chii_partner_date($v))){
   $row['dateFacts']['release']=$d;$row['schedule']='メーカー掲載の発売時期：'.$v;
  }
  $related=news_text($x->query('//*[@id="specification"]//dt[h3[normalize-space(.)="関連情報"]]/following-sibling::dd[1]')->item(0));
  $history=chii_maxfactory_sales_history($related);
  if($history&&($row['dateFacts']['release']??'')<$history['date']){
   $row['dateFacts']['release']=$history['date'];
   $parts=array_map('intval',explode('-',$history['date']));
   $row['schedule']='メーカー公式の'.$history['label'].'時期：'.$parts[0].'年'.$parts[1].'月'.(isset($parts[2])?$parts[2].'日':'');
  }
  $row['catalogOnly']=true;
  return $row;
 }
 return $row;
}
// Good Smile lists verified sales runs in deliberately non-chronological order.
// "Latest collected" is not evidence of a newly released product.
function chii_maxfactory_sales_history(string $raw):?array {
 if(mb_strlen($raw)>320)return null;
 preg_match_all('/[【〖]\s*(販売|初回販売|(?:[一二三四五六七八九十0-9]{1,3}次)?再販)\s*[:：]\s*(20\d{2})年\s*(\d{1,2})月(?:\s*(\d{1,2})日)?\s*[】〗]/u',mb_convert_kana($raw,'n','UTF-8'),$m,PREG_SET_ORDER);
 $rows=[];
 foreach($m as $row){
  $date=chii_iso_date((int)$row[2],(int)$row[3],(int)($row[4]??0));
  if(!$date)continue;
  $rows[$date][$row[1]]=true;
 }
 if(!$rows)return null;
 krsort($rows);
 $date=array_key_first($rows);
 if(count($rows[$date])!==1)return null;
 return ['date'=>$date,'label'=>array_key_first($rows[$date])];
}
function chii_catalog_list(string $key):array {
 $now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));$items=[];$failed=[];
 try{
  $rows=chii_catalog_entries($key,news_fetch(chii_catalog_home($key)));
  if($key==='marumiya'){
   try{$items=chii_maru_enrich($rows,news_fetch('https://www.marumiya.co.jp/cms/web/itemcharalist/1/25081'));}
   catch(RuntimeException){$items=array_values($rows);$failed[]='marumiya-detail';}
  }
  elseif(!in_array($key,['sunstar','agatsuma','maxfactory','heart','dreams'],true))$items=array_values($rows);
  else foreach(array_chunk(array_values($rows),6) as $batch){
   $bodies=news_fetch_feeds(array_map(static fn($row)=>['url'=>$row['url'],'kind'=>'html'],$batch));
   foreach($batch as $i=>$r){
    if(!is_string($bodies[$i]??null)){$failed[]=$key.'-detail';if(!in_array($key,['maxfactory','dreams'],true))$items[]=$r;continue;}
    $item=chii_catalog_detail($key,$r,$bodies[$i],$now);
    if($item){if(in_array($key,['agatsuma','heart','maxfactory'],true)&&($photos=chii_maker_photo_detail($key,$item,$bodies[$i]))){$item['images']=$photos;$item['image']=$photos[0];} $items[]=$item;}else {$failed[]=$key.'-detail';if($key==='heart')$items[]=$r;}
   }
  }
 }catch(RuntimeException){$failed[]=$key.'-catalog';}
 return ['items'=>$items,'failed'=>array_values(array_unique($failed)),'fetchedAt'=>gmdate('c')];
}

// Official manufacturer catalog feeds. Morishita does not expose its own product
// catalog; the licensed Chiikawa Market vendor-specific collection is the source.
function chii_household_maker_home(string $k):string {
 return match($k){
 'lec'=>'https://www.lec-online.com/p/search?keyword='.rawurlencode('ちいかわ').'&sort=latest',
 'yamaka'=>'https://yamakashoten.official.ec/categories/6499552',
 'morishita'=>'https://chiikawamarket.jp/collections/vendors?q='.rawurlencode('モリシタ').'&sort_by=created-descending',
 };
}
function chii_household_maker_rows(string $k,string $html):array{
 $x=news_doc($html);$out=[];$recognized=0;$cls=static fn($name)=>chii_catalog_class($name);
 if($k==='lec'){
  foreach($x->query('//article['.$cls('fs-c-productListItem').']') as $n){
   $url='https://www.lec-online.com'.news_text($x->query('.//h2/a/@href',$n)->item(0));
   if(!chii_url($k,$url))continue;$recognized++;
   $title=news_text($x->query('.//span['.$cls('fs-c-productName__name').']',$n)->item(0));
   if(!chii_maker_title($title))continue;
   $prices=news_text($x->query('.//span['.$cls('fs-c-price__value').']',$n)->item(0));
   $row=chii_partner_row($k,$url,$title,[],'メーカー公式の商品掲載','',chii_catalog_price($prices));
   // All images belong to the same product ID within this card: preserve the
   // actual carousel order, not the differently resized list thumbnail.
   $id=sprintf('%012d',(int)$n->getAttribute('data-product-id'));$images=[];
   foreach($x->query('.//figure['.$cls('fs-c-productImageModalCarousel__figure').']/img/@data-src | .//div['.$cls('fs-c-productListItem__image').']//img/@data-layzr',$n) as $img){
    $u=$img->nodeValue;if(!chii_extra_image($k,$u)||!str_contains($u,'/'.$id.'/'.$id.'-'))continue;
    $images[parse_url($u,PHP_URL_PATH)]=$u;
   }
   // List thumbnail precedes the carousel in the DOM; reorder by carousel,
   // omitting the same resized image. The modal order equals the product page.
   $ordered=[];
   foreach($x->query('.//figure['.$cls('fs-c-productImageModalCarousel__figure').']/img/@data-src',$n) as $img){
    $u=$img->nodeValue;$p=parse_url($u,PHP_URL_PATH);if(isset($images[$p]))$ordered[$p]=$u;
   }
   $images=$ordered+$images;
   if($images){$row['images']=array_values($images);$row['image']=$row['images'][0];}
   $row['catalogRank']=count($out)+1;$out[$url]=$row;
  }
 }elseif($k==='yamaka'){
  foreach($x->query('//a[contains(@class,"items-grid_anchor_") and contains(@href,"/items/")]') as $n){
   $url=$n->getAttribute('href');if(!chii_url($k,$url))continue;$recognized++;
   $title=news_text($x->query('.//p[contains(@class,"items-grid_itemTitleText_")]',$n)->item(0));
   if(!chii_maker_title($title))continue;
   $price=news_text($x->query('.//p[contains(@class,"items-grid_price_")]',$n)->item(0));
   $desc=news_text($x->query('.//p[contains(@class,"items-grid_itemDescriptionText_")]',$n)->item(0));
   $image=news_text($x->query('.//img[contains(@class,"items-grid_image_")]/@src',$n)->item(0));
   $image=strtok($image,'?')?:'';
   $row=chii_partner_row($k,$url,$title,[],'メーカー公式の商品掲載',$image,chii_catalog_price($price));
   // Only an explicit full year of release is accepted; a store sale date
   // without a year is not promoted to a confirmed release date.
   if(preg_match('/(20\d{2}年\d{1,2}月\d{1,2}日)発売予定/u',$desc,$m)&&($d=chii_partner_date($m[1]))){$row['dateFacts']['release']=$d;$row['schedule']='メーカー掲載の発売予定：'.$m[1];}
   $row['catalogOnly']=true;$row['catalogRank']=count($out)+1;$out[$url]=$row;
  }
 }else{
  foreach($x->query('//a[starts-with(@id,"CardLink-") and contains(@href,"/products/")]') as $n){
   if(!preg_match('~^/collections/vendors/products/(\d{13})$~D',$n->getAttribute('href'),$m))continue;
   $url='https://chiikawamarket.jp/products/'.$m[1];$recognized++;
   $title=news_text($n);if(!chii_maker_title($title))continue;
   $out[$url]=chii_partner_row($k,$url,$title,[],'ちいかわマーケット掲載（メーカー：モリシタ）');
  }
 }
 if(!$recognized)throw new RuntimeException('Manufacturer listing unrecognized');
 return array_slice($out,0,match($k){'lec'=>24,'yamaka'=>22,default=>20},true);
}
function chii_household_morishita_detail(array $row,string $body):?array{
 $p=json_decode($body,true);if(!is_array($p)||($p['vendor']??'')!=='モリシタ'||($p['handle']??'')!==basename($row['url'])||!chii_maker_title((string)($p['title']??'')))return null;
 $row['title']=$p['title'];$now=time();$ts=strtotime((string)($p['published_at']??''));
 if($ts&&$ts<=$now){$row['dateFacts']['listed']=(new DateTimeImmutable('@'.$ts))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');}
 if(is_int($p['price']??null)&&$p['price']>0&&!($p['price']%100)&&($p['price_min']??$p['price'])===($p['price_max']??$p['price']))$row['price']=number_format($p['price']/100).'円';
 $images=[];foreach($p['images']??[] as $u){
  if(!is_string($u))continue;if(str_starts_with($u,'//'))$u='https:'.$u;
  if(chii_extra_image('morishita',$u))$images[$u]=true;
 }
 if($images){$row['images']=array_keys($images);$row['image']=$row['images'][0];}
 $row['catalogOnly']=true;return $row;
}
function chii_household_yamaka_detail(array $row,string $body):?array{
 $x=news_doc($body);
 $canonical=news_text($x->query('//link[@rel="canonical"]/@href')->item(0));if($canonical!==$row['url'])return null;
 foreach($x->query('//script[@type="application/ld+json"]') as $n){
  $j=json_decode($n->textContent,true);if(!is_array($j)||($j['@type']??'')!=='Product'||($j['name']??'')!==$row['title'])continue;
  $images=[];foreach($j['image']??[] as $u){if(!is_string($u))continue;$u=strtok($u,'?')?:'';if(chii_extra_image('yamaka',$u))$images[$u]=true;}
  if($images){$row['images']=array_keys($images);$row['image']=$row['images'][0];}
  $offer=$j['offers']??[];
  if(($offer['priceCurrency']??'')==='JPY'&&preg_match('/^[1-9][0-9]{0,6}$/D',(string)($offer['price']??'')))$row['price']=number_format((int)$offer['price']).'円';
  return $row;
 }
 return null;
}
function chii_household_maker_list(string $k):array{
 $items=[];$failed=[];
 try{
  $rows=chii_household_maker_rows($k,news_fetch(chii_household_maker_home($k),4000000));
  if($k==='lec')$items=array_values($rows);
  else {
   if($k==='yamaka'){
    // Official sample from the maker's separate reservation catalog; retained
    // only if its current exact detail still verifies, not labelled new.
    $rows=array_slice($rows,0,12,true);
    $sample='https://yamakashoten.official.ec/items/142054148';
    $rows[$sample]??=chii_partner_row($k,$sample,'【ちいかわ】寿司湯呑(日常)【CKW50】CKW51-327',[],'メーカー公式の商品掲載');
    $rows[$sample]['catalogOnly']=true;
   }
   foreach(array_chunk(array_values($rows),5) as $batch){
    $bodies=news_fetch_feeds(array_map(static fn($r)=>['url'=>$r['url'].($k==='morishita'?'.js':''),'kind'=>'html'],$batch));
    foreach($batch as $i=>$r){
     $b=$bodies[$i]??null;
     $verified=is_string($b)?($k==='morishita'?chii_household_morishita_detail($r,$b):chii_household_yamaka_detail($r,$b)):null;
     if($verified)$items[]=$verified;else{$failed[]=$k.'-detail';if($k==='yamaka'&&!empty($r['image']))$items[]=$r;}
    }
   }
  }
 }catch(RuntimeException){$failed[]=$k.'-catalog';}
 return ['items'=>$items,'failed'=>array_values(array_unique($failed)),'fetchedAt'=>gmdate('c')];
}

// Extra manufacturers verified from the official licensed shop's vendor field,
// or the manufacturer's own public catalogue. Store listing date is not launch.
const CHII_MARKET_VENDOR_MAKERS=['marimo'=>'マリモクラフト','kamio'=>'カミオジャパン','smallplanet'=>'スモール・プラネット','marushin'=>'丸眞','osk'=>'オーエスケー','beverly'=>'ビバリー','tamadenco'=>'多摩電子工業'];
function chii_expand_maker_home(string $k):string{
 if(isset(CHII_MARKET_VENDOR_MAKERS[$k]))return 'https://chiikawamarket.jp/collections/vendors?q='.rawurlencode(CHII_MARKET_VENDOR_MAKERS[$k]).'&sort_by=created-descending';
 return match($k){
  'bushiroad'=>'https://bushiroad-store.com/search?q='.rawurlencode('ちいかわ').'&type=product',
  'sunarrow'=>'https://www.sun-arrow.com/?s='.rawurlencode('ちいかわ'),
  'skater'=>'https://search.rakuten.co.jp/search/mall/'.rawurlencode('ちいかわ').'/?sid=206803&s=4'
 };
}
function chii_expand_maker_links(string $k,string $html):array{
 $x=news_doc($html);$out=[];$recognized=false;
 if(isset(CHII_MARKET_VENDOR_MAKERS[$k])){
  $q='//a[starts-with(@id,"CardLink-") and contains(@href,"/products/")]';
 }elseif($k==='bushiroad'){
  $q='//a[contains(concat(" ",normalize-space(@class)," ")," product-item__title ")]';
 }else{
  $q='//article[contains(concat(" ",normalize-space(@class)," ")," type-newcomer ")]//a[@href]';
 }
 foreach($x->query($q) as $n){
  $href=$n->getAttribute('href');
  if(isset(CHII_MARKET_VENDOR_MAKERS[$k])){
   if(!preg_match('~^/collections/vendors/products/(\d{13})$~D',$href,$m))continue;
   $url='https://chiikawamarket.jp/products/'.$m[1];
  }elseif($k==='bushiroad'){
   if(!preg_match('~^/(?:collections/[^/]+/)?products/(\d{13})(?:\?[^#]*)?$~D',$href,$m))continue;
   $url='https://bushiroad-store.com/products/'.$m[1];
  }else $url=$href;
  if(!chii_url($k,$url))continue;$recognized=true;
  if($k!=='sunarrow'&&!chii_maker_title(news_text($n)))continue;
  $out[$url]=true;
 }
 if(!$recognized)throw new RuntimeException('Manufacturer search unavailable or format changed');
 return array_slice(array_keys($out),0,$k==='sunarrow'?8:($k==='bushiroad'?20:16));
}
function chii_expand_shopify_detail(string $k,string $url,string $body):?array{
 $p=json_decode($body,true);
 $vendor=CHII_MARKET_VENDOR_MAKERS[$k]??($k==='bushiroad'?'ブシロード':'');
 if(!$vendor||!chii_url($k,$url)||!is_array($p)||($p['vendor']??'')!==$vendor||($p['handle']??'')!==basename($url)||!chii_maker_title((string)($p['title']??'')))return null;
 $row=chii_partner_row($k,$url,$p['title'],[],($k==='bushiroad'?'メーカー公式の商品掲載':'ちいかわマーケット掲載（メーカー：'.$vendor.'）'));
 $ts=strtotime((string)($p['published_at']??''));if($ts&&$ts<=time())$row['dateFacts']['listed']=(new DateTimeImmutable('@'.$ts))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
 if(is_int($p['price']??null)&&$p['price']>0&&!($p['price']%100)&&($p['price_min']??$p['price'])===($p['price_max']??$p['price']))$row['price']=number_format($p['price']/100).'円';
 $variants=$p['variants']??[];
 if(is_array($variants)&&count($variants)===1&&($jan=chii_jan((string)($variants[0]['barcode']??''))))$row['verifiedJan']=$jan;
 $images=[];
 foreach($p['images']??[] as $u){
  if(!is_string($u))continue;if(str_starts_with($u,'//'))$u='https:'.$u;
  if(chii_extra_image($k,$u))$images[$u]=true;
 }
 if(!$images)return null;
 $row['images']=array_keys($images);$row['image']=$row['images'][0];$row['catalogOnly']=true;
 if($k==='bushiroad'){
  $desc=strip_tags((string)($p['description']??''));
  if(preg_match('/【発売日】\s*(20\d{2}年\d{1,2}月\d{1,2}日)/u',$desc,$m)&&($date=chii_partner_date($m[1]))){$row['dateFacts']['release']=$date;$row['schedule']='メーカー掲載の発売日：'.$m[1];}
 }
 return $row;
}
function chii_expand_sunarrow_detail(string $url,string $html):?array{
 $x=news_doc($html);$box=$x->query('//div[contains(concat(" ",normalize-space(@class)," ")," newcomer-body ")]')->item(0);
 if(!$box||!chii_url('sunarrow',$url))return null;
 $heading=news_text($x->query('.//header[contains(@class,"news-article-header")]/h2',$box)->item(0));
 if(!chii_maker_title($heading))return null;
 $raw=news_text($x->query('.//header[contains(@class,"news-article-header")]/p',$box)->item(0));
 if(!preg_match('/^(20\d{2})\.(\d{2})\.(\d{2})$/D',$raw,$m)||!($date=chii_iso_date((int)$m[1],(int)$m[2],(int)$m[3])))return null;
 $images=[];$names=[];
 foreach($x->query('.//ul[contains(@class,"newcomer-lineup-list")]/li',$box) as $n){
  $name=news_text($x->query('./p[contains(@class,"txt")]',$n)->item(0));
  if(!$name||!preg_match('/ちいかわ|ハチワレ|うさぎ|モモンガ|くりまんじゅう|ラッコ|古本屋|シーサー/u',$name)||ota_excluded($name))continue;
  $im=news_text($x->query('./figure/img/@src',$n)->item(0));
  if(chii_extra_image('sunarrow',$im)){$images[$im]=true;$names[]=$name;}
 }
 if(!$images)return null;
 $title='ちいかわ '.$names[0];$title=preg_replace('/^ちいかわ\s+ちいかわ/u','ちいかわ',$title);
 if(count($names)>1)$title.=' ほか掲載ラインアップ（'.count($names).'商品）';
 $row=chii_partner_row('sunarrow',$url,$title,['announced'=>$date],'メーカー公式の掲載日：'.$raw);
 $row['catalogOnly']=true;$row['images']=array_keys($images);$row['image']=$row['images'][0];return $row;
}
function chii_expand_skater_rows(string $html):array{
 $x=news_doc($html);
 if(!$x->query('//*[@data-shop-id="206803"]')->length)throw new RuntimeException('Skater official shop not recognized');
 $out=[];$listFound=false;
 foreach($x->query('//script[@type="application/ld+json"]') as $n){
  $j=json_decode($n->textContent,true);if(!is_array($j)||($j['@type']??'')!=='ItemList')continue;$listFound=true;
  foreach($j['itemListElement']??[] as $entry){
   $p=$entry['item']??[];if(($p['@type']??'')!=='Product')continue;
   $url=explode('?',(string)($p['url']??''),2)[0];$title=(string)($p['name']??'');
   if(!chii_url('skater',$url)||!chii_maker_title($title)||!str_contains($title,'スケーター'))continue;
   // Use only the exact listing thumbnail. Other detail photos can depict a
   // different variant, and the search page may mix unrelated characters.
   $img=$p['image'][0]??'';if(!is_string($img)||!chii_extra_image('skater',$img))continue;
   $price=$p['offers']['price']??null;
   $amount=($p['offers']['priceCurrency']??'')==='JPY'&&is_int($price)&&$price>0?number_format($price).'円':'';
   $row=chii_partner_row('skater',$url,$title,[],'スケーター公式楽天市場店の商品掲載',$img,$amount);
   $row['catalogOnly']=true;$out[$url]=$row;
  }
 }
 if(!$listFound)throw new RuntimeException('Official shop search changed');
 return array_values($out);
}

// The official vendor collection publishes a per-product brand, price, and
// first image as JSON-LD. Keep this verified list even when individual detail
// requests are temporarily unavailable; do not infer publication or launch.
function chii_expand_vendor_cards(string $k,string $html):array{
 $vendor=CHII_MARKET_VENDOR_MAKERS[$k]??'';if(!$vendor)return [];
 $x=news_doc($html);$out=[];
 foreach($x->query('//script[@type="application/ld+json"]') as $n){
  $j=json_decode($n->textContent,true);
  if(!is_array($j)||($j['@type']??'')!=='ItemList'||($j['name']??'')!==$vendor)continue;
  foreach($j['itemListElement']??[] as $entry){
   $p=$entry['item']??[];$url=(string)($p['url']??'');$title=(string)($p['name']??'');
   if(($p['@type']??'')!=='Product'||($p['brand']['name']??'')!==$vendor||!chii_url($k,$url)||!chii_maker_title($title))continue;
   $images=[];foreach($p['image']??[] as $im)if(is_string($im)&&chii_extra_image($k,$im))$images[$im]=true;
   if(!$images)continue;
   $offer=$p['offers']??[];$price=(string)($offer['price']??'');
   $price=($offer['priceCurrency']??'')==='JPY'&&preg_match('/^[1-9][0-9]{0,6}(?:\.0+)?$/D',$price)?number_format((int)$price).'円':'';
   $row=chii_partner_row($k,$url,$title,[],'ちいかわマーケット掲載（メーカー：'.$vendor.'）','',$price);
   $row['images']=array_keys($images);$row['image']=$row['images'][0];$row['catalogRank']=count($out)+1;$row['catalogOnly']=true;
   $out[$url]=$row;
  }
 }
 return array_slice($out,0,30,true);
}

function chii_expand_maker_list(string $k):array{
 $items=[];$failed=[];
 try{
  $html=news_fetch(chii_expand_maker_home($k),4000000);
  if($k==='skater')$items=chii_expand_skater_rows($html);
  elseif(isset(CHII_MARKET_VENDOR_MAKERS[$k])&&($cards=chii_expand_vendor_cards($k,$html))){
   // Limit simultaneous requests to the same store. The remaining rows are
   // still verified official catalog items; reserve the full gallery for the
   // first few listings or on later collection, not a fabricated new date.
   $urls=array_slice(array_keys($cards),0,3);
   foreach($urls as $u){
    try{$full=chii_expand_shopify_detail($k,$u,news_fetch($u.'.js'));}catch(Throwable){$full=null;}
    if($full){$full['catalogRank']=$cards[$u]['catalogRank'];$cards[$u]=$full;}
    else{$failed[]=$k.'-detail';break;}
    usleep(250000);
   }
   $items=array_values($cards);
  }else{
   $urls=chii_expand_maker_links($k,$html);
   foreach(array_chunk($urls,5) as $batch){
    $bodies=news_fetch_feeds(array_map(static fn($u)=>['url'=>$u.($k==='sunarrow'?'':'.js'),'kind'=>'html'],$batch));
    foreach($batch as $i=>$u){
     $body=$bodies[$i]??null;
     $row=is_string($body)?($k==='sunarrow'?chii_expand_sunarrow_detail($u,$body):chii_expand_shopify_detail($k,$u,$body)):null;
     if($row)$items[]=$row;else $failed[]=$k.'-detail';
    }
   }
  }
 }catch(Throwable){$failed[]=$k.'-catalog';}
 return ['items'=>$items,'failed'=>array_values(array_unique($failed)),'fetchedAt'=>gmdate('c')];
}
