<?php
declare(strict_types=1);

function chii_catalog_home(string $k):string{
 return match($k){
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
  'shobido'=>['//article['.$class('fs-c-productListItem').']','https://www.sho-bionlinestore.jp'],
  'sunstar'=>['//div['.$class('main-wrapper-archive-01-body-box-box').']/ul/li','https://www.sun-star-st.jp'],
  'agatsuma'=>['//main//a[starts-with(@href,"/product/chiikawa/")]','https://www.agatsuma.co.jp'],
  'epoch'=>['//div['.$class('item_box').']','https://epoch.jp/ty/whip/'],
  'maxfactory'=>['//a['.$class('p-product-list__link').']','https://www.goodsmile.com'],
 };
 foreach($x->query($query) as $n){
  [$a,$name,$img,$price]=match($k){
   'shobido'=>['.//h2/a','.//span['.$class('fs-c-productName__name').']','.//div['.$class('fs-c-productListItem__image').']//img/@data-layzr','.//span['.$class('fs-c-price__value').']'],
   'sunstar'=>['.//div['.$class('main-wrapper-archive-01-body-box-box-title').']//a','.//div['.$class('main-wrapper-archive-01-body-box-box-title').']//a','.//img/@src',null],
   'agatsuma'=>['self::a','.//p[normalize-space()][last()]','.//img/@src',null],
   'epoch'=>['.//div['.$class('itemname').']/a','.//div['.$class('itemname').']/a','.//div['.$class('item_img').']//img/@src','.//div['.$class('price').']'],
   'maxfactory'=>['self::a','.//h2','.//figure//img/@src','.//span['.$class('c-price__main').']'],
  };
  $node=chii_partner_el($x,$a,$n);$href=$node?->getAttribute('href')??'';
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
  $image=news_text($x->query($img,$n)->item(0));
  if($k==='epoch'&&str_starts_with($image,'img/catalog/item/'))$image=$prefix.$image;
  $v=$price?news_text($x->query($price,$n)->item(0)):'';
  $out[$url]=chii_partner_row($k,$url,$title,[],'メーカー公式の商品掲載',chii_catalog_image($k,$image),chii_catalog_price($v));
  if($k==='shobido')$out[$url]['catalogRank']=count($out);
  if($k==='epoch')$out[$url]['catalogOnly']=true;
 }
 if(!$recognized&&!($k==='maxfactory'&&preg_match('/id="search_result_total_count">0<\/div>/',trim($html))))throw new RuntimeException('Manufacturer catalog unrecognized');
 return array_slice($out,0,match($k){'shobido'=>18,'sunstar'=>12,default=>10},true);
}
function chii_catalog_detail(string $k,array $row,string $html,DateTimeImmutable $now):?array{
 $x=news_doc($html);$url=$row['url'];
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
  return $row;
 }
 return $row;
}
function chii_catalog_list(string $key):array {
 $now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));$items=[];$failed=[];
 try{
  $rows=chii_catalog_entries($key,news_fetch(chii_catalog_home($key)));
  if(!in_array($key,['sunstar','agatsuma','maxfactory'],true))$items=array_values($rows);
  else foreach(array_chunk(array_values($rows),6) as $batch){
   $bodies=news_fetch_feeds(array_map(static fn($row)=>['url'=>$row['url'],'kind'=>'html'],$batch));
   foreach($batch as $i=>$r){
    if(!is_string($bodies[$i]??null)){$failed[]=$key.'-detail';if($key!=='maxfactory')$items[]=$r;continue;}
    $item=chii_catalog_detail($key,$r,$bodies[$i],$now);
    if($item)$items[]=$item;else $failed[]=$key.'-detail';
   }
  }
 }catch(RuntimeException){$failed[]=$key.'-catalog';}
 return ['items'=>$items,'failed'=>array_values(array_unique($failed)),'fetchedAt'=>gmdate('c')];
}
