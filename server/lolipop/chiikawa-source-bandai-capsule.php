<?php
declare(strict_types=1);

function chii_bandai_capsule_index_url():string{
 // The main Bandai catalog is an independent official route. The category-only
 // search can ignore character keywords, so also verify the category and title per row.
 return 'https://www.bandai.co.jp/catalog/search.php?count=48&end_m=&end_y=&freeword='.rawurlencode('ちいかわ').'&page=1&searchbutton=&sort=z&start_m=&start_y=';
}
function chii_bandai_capsule_links(string $html):array{
 $x=news_doc($html);
 $root=$x->query('//*[@id="result"]')->item(0);
 if(!$root instanceof DOMElement||!str_contains($root->getAttribute('data-query'),'ちいかわ'))throw new RuntimeException('Bandai catalog search not recognized');
 $out=[];
 foreach($x->query('.//li[contains(concat(" ",normalize-space(@class)," ")," pg-result__list ")]',$root) as $li){
  $category=news_text($x->query('./p[contains(concat(" ",normalize-space(@class)," ")," pg-item__category ")]',$li)->item(0));
  $a=chii_partner_el($x,'./a[@href]',$li);if($category!=='ガシャポン'||!$a)continue;
  $title=news_text($x->query('.//*[contains(concat(" ",normalize-space(@class)," ")," pg-card__name ")]',$a)->item(0));
  if(!chii_ga_relevant($title))continue;
  $href=$a->getAttribute('href');$url=preg_match('~^item\.php\?jan_cd=\d{16}$~D',$href)?'https://www.bandai.co.jp/catalog/'.$href:$href;
  if(chii_url('bandai_capsule',$url))$out[$url]=['url'=>$url,'kind'=>'html'];
 }
 return array_slice($out,0,16,true);
}
function chii_bandai_capsule_detail(string $html,string $url,DateTimeImmutable $now):?array{
 if(!chii_url('bandai_capsule',$url))return null;
 $x=news_doc($html);
 $h=$x->query('//h1')->item(0);
 $title=news_text($h);
 $category=news_text($x->query('//*[contains(concat(" ",normalize-space(@class)," ")," pg-productInfo__category ")]')->item(0));
 if($category!=='ガシャポン'||!chii_ga_relevant($title))return null;
 $dateNode=$x->query('//dt[normalize-space(.)="発売時期"]/following-sibling::dd[1]')->item(0);
 $timing=news_text($dateNode);
 if(!preg_match('/^20\d{2}年\s*\d{1,2}月\s*(?:\d{1,2}日|上旬|中旬|下旬)?\s*(?:順次)?(?:発売(?:予定)?|再販(?:予定)?)$/uD',$timing))return null;
 $day=chii_partner_date($timing);
 if(!$day||substr($day,0,7)<$now->modify('first day of previous month')->format('Y-m')||substr($day,0,7)>$now->modify('+8 months')->format('Y-m'))return null;
 $priceText=news_text($x->query('//dt[normalize-space(.)="価格"]/following-sibling::dd[1]')->item(0));
 $price=preg_match('/^([0-9,]+)\s*円/u',$priceText,$p)?$p[1].'円':'';
 $og=$x->query('//meta[@property="og:image"]/@content')->item(0);
 $image=$og?trim($og->textContent):'';
 if(!preg_match('~^https://(?:bandai-a\.akamaihd\.net/bc/img/model/|www\.bandai\.co\.jp/catalog/)[^?]+\.(?:jpg|jpeg|png|webp)(?:\?.*)?$~iD',$image))$image='';
 if(!$image)foreach($x->query('//img[starts-with(@src,"https://bandai-a.akamaihd.net/bc/img/model/") or starts-with(@src,"/catalog/")]') as $img){
  $src=$img->getAttribute('src');if(str_starts_with($src,'/'))$src='https://www.bandai.co.jp'.$src;
  if(preg_match('~^https://bandai-a\.akamaihd\.net/bc/img/model/[a-z0-9_/-]+\.(?:jpg|jpeg|png|webp)$~iD',$src)){$image=$src;break;}
 }
 return chii_partner_row('bandai_capsule',$url,$title,['release'=>$day],'メーカー公式の発売時期：'.$timing,$image,$price);
}
function chii_extra_bandai_capsule_list():array{
 $now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));$rows=[];$failed=[];
 try{
  $links=chii_bandai_capsule_links(news_fetch(chii_bandai_capsule_index_url()));
  if($links)foreach(news_fetch_feeds(array_values($links)) as $i=>$body){
   if(!is_string($body)){$failed=['bandai-catalog-detail'];continue;}
   $item=chii_bandai_capsule_detail($body,array_keys($links)[$i],$now);if($item)$rows[]=$item;
  }
 }catch(RuntimeException){$failed=['bandai-catalog'];}
 return ['items'=>$rows,'failed'=>$failed,'fetchedAt'=>gmdate('c')];
}
