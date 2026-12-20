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
  if($k==='shobido')$out[$url]['catalogRank']=count($out);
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
    if($item)$items[]=$item;else {$failed[]=$key.'-detail';if($key==='heart')$items[]=$r;}
   }
  }
 }catch(RuntimeException){$failed[]=$key.'-catalog';}
 return ['items'=>$items,'failed'=>array_values(array_unique($failed)),'fetchedAt'=>gmdate('c')];
}
