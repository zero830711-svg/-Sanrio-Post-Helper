<?php
declare(strict_types=1);

function news_partner_sources():array{
 $press=array_map(static fn($source)=>['name'=>$source['name'],'feed'=>'https://prtimes.jp/companyrdf.php?company_id='.$source['company']],news_brand_press_sources());
 return $press+[
  'skytree'=>['name'=>'東京スカイツリー','feed'=>'https://www.tokyo-skytree.jp/press/'],
  'uniqlo'=>['name'=>'ユニクロUT'],
  'fleur'=>['name'=>'Maison de FLEUR','feed'=>'https://prtimes.jp/companyrdf.php?company_id=36659'],
  'taisho'=>['name'=>'大正製薬','feed'=>'https://www.taisho.co.jp/company/news/'.date('Y').'/'],
  'kthings'=>['name'=>'むにゅぐるみパティオ','feed'=>'https://kthings.jp/news-cat/new-product/'],
  'cando'=>['name'=>'キャンドゥ','feed'=>'https://www.cando-web.co.jp/'],
  'qbb'=>['name'=>'QBB','feed'=>'https://prtimes.jp/companyrdf.php?company_id=97662'],
  'heart'=>['name'=>'ハート','feed'=>'https://heart-ltd.jp/category/product/season/collection/'],
  'furuta'=>['name'=>'フルタ製菓','feed'=>'https://furuta.co.jp/api/topics.php'],
  'pal_press'=>['name'=>'PAL CLOSET','feed'=>'https://prtimes.jp/companyrdf.php?company_id=11430'],
  'pal'=>['name'=>'PAL CLOSET','feed'=>'https://www.palcloset.jp/display/article/list/?b=ciaopanic%2Ctypy'],
  'animate'=>['name'=>'アニメイト','feed'=>'https://www.animate.co.jp/onlyshop/'],
  'movic'=>['name'=>'ムービック','feed'=>'https://www.movic.jp/shop/r/r301003/'],
  'movic_campaign'=>['name'=>'ムービック','feed'=>'https://www.movic.jp/shop/special/gokinjomonogatarixsanriocharacters.aspx'],
  'parco'=>['name'=>'心斎橋PARCO','feed'=>'https://shinsaibashi.parco.jp/event/'],
 ];
}

function news_partner_request_options(CurlHandle $curl,string $url):void{
 $host=parse_url($url,PHP_URL_HOST);
 $companies=array_column(news_brand_press_sources(),'company');
 $companyFeed=$host==='prtimes.jp'&&parse_url($url,PHP_URL_PATH)==='/companyrdf.php'
  &&preg_match('~^company_id=([0-9]+)$~D',(string)parse_url($url,PHP_URL_QUERY),$feedId)&&in_array((int)$feedId[1],$companies,true);
 $companyPress=$host==='prtimes.jp'&&preg_match('~\.([0-9]+)\.html$~D',$url,$pressId)&&in_array((int)$pressId[1],$companies,true);
 $companyImage=$host==='prcdn.freetls.fastly.net'&&preg_match('~^/release_image/([0-9]+)/~',(string)parse_url($url,PHP_URL_PATH),$imageId)&&in_array((int)$imageId[1],$companies,true);
 if($companyFeed||$companyPress||$companyImage||isset(news_partner_sources()[news_retail_kind($url)])||in_array($host,['image.parco.jp','contents.palcloset.jp','image.uniqlo.com','im.uniqlo.com','taisho.scene7.com'],true)
  ||in_array($url,[news_partner_sources()['pal_press']['feed'],news_partner_sources()['pal']['feed'],news_partner_sources()['qbb']['feed'],news_partner_sources()['fleur']['feed']],true)||preg_match('~\.(?:000011430|000097662|000036659)\.html$~D',$url)
  ||($host==='prcdn.freetls.fastly.net'&&preg_match('~^/release_image/(?:97662|36659)/~',(string)parse_url($url,PHP_URL_PATH)))){
  curl_setopt_array($curl,[CURLOPT_CONNECTTIMEOUT=>12,CURLOPT_TIMEOUT=>15,CURLOPT_ENCODING=>'']);
 }
}

function news_partner_url(string $host,string $path,array $query):string{
 if($host==='furuta.co.jp'&&$path==='/api/download.php'&&($query['type']??null)==='topic'&&is_string($query['id']??null)&&ctype_digit($query['id'])){
  return 'https://furuta.co.jp/api/download.php?type=topic&id='.$query['id'];
 }
 $pattern=match($host){
  'shop.kumonshuppan.com'=>'~^/view/item/[0-9]{12}/?$~D',
  'www.tokyo-skytree.jp'=>'~^/press/post/[0-9]+/?$~D',
  'www.uniqlo.com'=>'~^/jp/ja/spl/ut-graphic-tees/[a-z0-9_-]+/?$~iD',
  'www.taisho.co.jp'=>'~^/company/news/(20[0-9]{2})/\1[0-9]{10}/?$~D',
  'kthings.jp'=>'~^/news/[a-z0-9_-]+/?$~iD',
  'www.cando-web.co.jp'=>'~^/special/[a-z0-9_-]+\.html$~iD',
  'heart-ltd.jp'=>'~^/product/[0-9]+/?$~D',
  'www.animate.co.jp'=>'~^/(?:onlyshop|fair)/[0-9]+/?$~D',
  'www.movic.jp'=>'~^/shop/special/[a-z0-9_-]+\.aspx$~iD',
  default=>'',
 };
 if(!$pattern||!preg_match($pattern,$path))return '';
 return 'https://'.$host.rtrim($path,'/').(str_ends_with($path,'.html')||in_array($host,['www.movic.jp','www.uniqlo.com','shop.kumonshuppan.com'],true)?'':'/');
}

function news_partner_date(string $text):string{
 if(!preg_match('~^(20[0-9]{2})[.年/-]([0-9]{1,2})[.月/-]([0-9]{1,2})(?:日|$|[T ])~u',$text,$match))return '';
 if(!checkdate((int)$match[2],(int)$match[3],(int)$match[1]))return '';
 return sprintf('%04d-%02d-%02d',$match[1],$match[2],$match[3]);
}

function news_partner_field(DOMXPath $x,string $label):string{
 return news_text($x->query('//dt[normalize-space(.)="'.$label.'"]/following-sibling::dd[1]')->item(0));
}

function news_kumon_candidates(string $html):array{
 $x=news_doc($html);
 $rows=[];
 foreach($x->query('//a[contains(@href,"/view/item/") and img]') as $link){
  $url=news_url('https://shop.kumonshuppan.com'.$link->getAttribute('href'));
  if(!$url||isset($rows[$url]))continue;
  $thumbnail=news_catalog_thumbnail($x,$link,$url);
  if($thumbnail)$rows[$url]=$thumbnail;
  if(count($rows)>=6)break;
 }
 return $rows;
}

function news_kumon_detail(string $html,string $url):array{
 $x=news_doc($html);
 $title=news_text($x->query('//meta[@property="og:title"]/@content')->item(0));
 if(!str_contains($title,'サンリオキャラクターズ×くもんドリル'))throw new RuntimeException('サンリオのくもんドリルを確認できませんでした。');
 $title=trim(explode('|',$title,2)[0]);
 $images=[];
 foreach($x->query('//meta[@property="og:image"]/@content | //img[@class="item-image"]/@src') as $attribute){
  $image=news_image_url($attribute->nodeValue);
  if($image&&str_contains($image,'/'.basename($url).'_'))$images[]=$image;
  elseif($image&&str_ends_with($image,'_'.basename($url).'.jpg'))$images[]=$image;
 }
 $images=array_values(array_unique($images));
 $price=news_text($x->query('//*[@class="item-price"]')->item(0));
 $description=news_partner_field($x,'アイテム説明');
 $facts=$price?[['kind'=>'price','text'=>$price]]:[];
 return ['url'=>$url,'source'=>'くもん出版','title'=>$title,'date'=>'','schedule'=>'',
  'facts'=>$facts,'paragraphs'=>array_values(array_filter([$price,$description])),'images'=>$images,'image'=>$images[0]??''];
}

function news_skytree_detail(string $html,string $url):array{
 $x=news_doc($html);
 $root='//main//*[@class="main_news_det"]';
 $title=html_entity_decode(preg_replace('/&reg(?!;)/','&reg;',news_text($x->query($root.'//h1')->item(0))),ENT_QUOTES|ENT_HTML5,'UTF-8');
 if(!news_catalog_character($title))throw new RuntimeException('サンリオの公式発表を確認できませんでした。');
 $date=news_partner_date(news_text($x->query($root.'//time')->item(0)));
 $lines=news_partner_paragraphs($x,$root.'//*[self::p or self::h2 or self::h3 or self::h4]');
 $images=[];
 foreach($x->query($root.'//img/@src') as $attribute){
  if($image=news_catalog_image($attribute->nodeValue,$url))$images[]=$image;
 }
 $schedule='';
 $body=mb_convert_kana(news_text($x->query($root)->item(0)),'n','UTF-8');
 $day='(?:20[0-9]{2}年)?[0-9]{1,2}月[0-9]{1,2}日(?:[（(][月火水木金土日][）)])?';
 if(preg_match('/('.$day.')\s*[～〜]\s*('.$day.')/u',$body,$range))$schedule='開催期間：'.$range[1].'～'.$range[2];
 $facts=$schedule?[['kind'=>'schedule','text'=>$schedule]]:[];
 return ['url'=>$url,'source'=>'東京スカイツリー','title'=>$title,'date'=>$date,'schedule'=>$schedule,
  'timingKind'=>'event','facts'=>$facts,'paragraphs'=>array_merge(array_column($facts,'text'),$lines),
  'images'=>$images,'image'=>$images[0]??''];
}

function news_partner_detail(string $html,string $url,string $kind):array{
 $x=news_doc($html);
 $titlePath=match($kind){
  'uniqlo'=>'//h1',
  'taisho'=>'//meta[@property="og:title"]/@content',
  'kthings'=>'//*[@class="news_detail"]/h1',
  'cando'=>'//article[@class="c-special-article"]/h1',
  'heart'=>'//h1[@class="c-section-title__ja"]',
  'animate'=>'//*[contains(@class,"DetailHero")]//h1',
  'movic'=>'//meta[@property="og:title"]/@content',
  'pal'=>'//*[@id="news_detail_l"]//*[contains(@class,"detail_title")]/h2',
  'parco'=>'//main//h1 | //meta[@property="og:title"]/@content',
 };
 $title=news_text($x->query($titlePath)->item(0));
 $title=preg_replace('~\s*\| Event & Pop Up.*$~u','',$title);
 $images=[];$facts=[];$date='';$lines=[];$timingKind='';
 $value=static fn(string $path)=>news_text($x->query($path)->item(0));
 switch($kind){
  case 'uniqlo':
   $identity=news_url($value('//link[@rel="canonical"]/@href'));
   if($identity!==$url)throw new RuntimeException('UTコレクションを確認できませんでした。');
   $section='//h2[normalize-space(.)="販売開始日"]/../following-sibling::p';
   $releases=news_uniqlo_releases(news_partner_paragraphs($x,$section),time());
   $schedule=implode("\n",array_column($releases,'label'));
   $lines=array_column($releases,'label');
   if(count($releases)===1&&$releases[0]['product']!=='')$title.='｜'.$releases[0]['product'];
   // The collection hero appears before the release section and shares the title’s alt text.
   $photoPath='//h2[normalize-space(.)="販売開始日"]/preceding::img[@alt=normalize-space((//h1)[1]) and contains(@src,"/imagesother/UT/")][1]/@src';
   break;
  case 'taisho':
   $date=news_partner_date($value('(//div[@class="starter-kit_text" or @class="starter-kit_pctext"]//p[contains(., "年") and contains(., "日")])[1]'));
   if(!$date&&preg_match('~/news/[0-9]{4}/([0-9]{4})([0-9]{2})([0-9]{2})[0-9]{6}/$~D',$url,$published)){
    $date=news_partner_date($published[1].'-'.$published[2].'-'.$published[3]);
   }
   $lines=news_partner_paragraphs($x,'//div[contains(concat(" ",normalize-space(@class)," ")," starter-kit_pctext ")]//p');
   $lines=array_values(array_filter($lines,static fn($line)=>preg_match('/サンリオ|マルチケース|コラボ/u',$line)&&!preg_match('/効能・効果|服用|使用上の注意/u',$line)));
   $schedule='';
   foreach($lines as $line){
    if(!preg_match('/((?:20[0-9]{2}年)?[0-9]{1,2}月[0-9]{1,2}日(?:[（(][月火水木金土日][）)])?)\s*(?:より|から)?\s*(数量限定)?(?:で)?(?:発売|販売開始)/u',$line,$release))continue;
    $schedule=$release[1].(!empty($release[2])?' 数量限定':'').'発売';
    break;
   }
   if(!$schedule){
    foreach($x->query('//div[@class="cmp-title__text"]/h2') as $h2){
     $headline=news_text($h2);
     if(preg_match('/^[0-9]{1,2}月[0-9]{1,2}日[^0-9]{0,24}発売$/u',$headline)){$schedule=$headline;break;}
    }
   }
   if(preg_match('~/(20[0-9]{6})[0-9]{6}/$~D',$url,$identity)){
    $photoPath='//img[starts-with(@src,"https://taisho.scene7.com/is/image/taisho/R'.$identity[1].'")]/@src';
   }else $photoPath='//img[starts-with(@src,"https://taisho.scene7.com/is/image/taisho/R")]/@src';
   break;
  case 'kthings':
   $root='//*[@class="news_detail"]';
   $date=news_partner_date($value($root.'//span[@class="postdate"]'));
   $content=$root.'/div[not(preceding-sibling::h2[contains(.,"とは")])]';
   $lines=news_partner_paragraphs($x,$content.'//p');
   $schedule=news_kthings_schedule(array_merge($lines,[$title]));
   foreach($lines as $line){
    if(preg_match('/価格[：:]\s*([0-9,]+円(?:[（(]税込[）)])?)/u',$line,$price)){
     $facts[]=['kind'=>'price','text'=>$line];
    }
   }
   $photoPath=$content.'//img/@src';
   break;
  case 'cando':
   $root='//article[@class="c-special-article"]';
   $date=news_partner_date($value('//meta[@property="article:published_time"]/@content'));
   $lines=news_partner_paragraphs($x,$root.'//p');
   $schedule='';
   foreach($lines as $line){
    if(preg_match('/(?:発売日[】：:]?\s*)((?:20[0-9]{2}年)?[0-9]{1,2}月[0-9]{1,2}日(?:[（(][月火水木金土日][）)])?)(?:[～〜]\s*(順次))?/u',$line,$release)){
     $schedule=$release[1].(!empty($release[2])?'から順次':'').'発売';
    }
    if(preg_match('/円\s*[（(]税込[）)]/u',$line))$facts[]=['kind'=>'price','text'=>$line];
   }
   $photoPath=$root.'//*[contains(concat(" ",normalize-space(@class)," ")," img-box ")]//img/@src';
   if(!$x->query($photoPath)->length)$photoPath=$root.'//img/@src';
   break;
  case 'heart':
   $schedule=$value('//p[@class="p-single-data__date"]');
   foreach(['税込み価格'=>'price','JANコード'=>'detail','ボール箱入り数'=>'detail'] as $label=>$type){
    $field=$value('//table[@class="p-single-data__detail"]//th[normalize-space(.)="'.$label.'"]/following-sibling::td[1]');
    if($field!=='')$facts[]=['kind'=>$type,'text'=>$label.'：'.$field];
   }
   $photoPath='//div[@class="p-single-figure"]//a/@href | //ul[@class="p-single-data__thumbnails"]//button/@data-src';
   break;
  case 'animate':
   $date=news_partner_date($value('//*[contains(@class,"DetailHeroDate")]'));
   $period=news_partner_field($x,'開催期間');
   $schedule=$period?'開催期間：'.$period:'';
   $store=news_partner_field($x,'対象店舗')?:news_partner_field($x,'開催店舗');
   if($store)$lines[]='開催店舗：'.$store;
   $timingKind='event';
   $photoPath='//*[contains(@class,"DetailHeroImage")]//img/@src | //a[@data-fancybox]/@href';
   break;
  case 'movic':
   $period=news_partner_field($x,'ご注文受付期間');
   $schedule=$period?'事後通販受付期間：'.$period:'';
   if($period)$title=preg_replace('/\s*特設サイト$/u','',$title).' 事後通販';
   $shipping=news_partner_field($x,'発送予定時期');
   if(preg_match('/^(.*?発送予定)/u',$shipping,$match))$lines[]='発送予定時期：'.$match[1];
   $timingKind='order';
   $photoPath='//*[contains(concat(" ",normalize-space(@class)," ")," kv ")]//img/@src | //meta[@property="og:image"]/@content';
   break;
  case 'parco':
   $period=news_partner_field($x,'イベント期間');
   $period=preg_replace('~(20[0-9]{2})\.([0-9]{1,2})\.([0-9]{1,2})~','$1年$2月$3日',$period);
   $schedule=$period?'開催期間：'.str_replace(' - ','～',$period):'';
   $venue=news_partner_field($x,'会場');
   if($venue)$lines[]='会場：心斎橋PARCO '.$venue;
   $timingKind='event';
   $photoPath='//meta[@property="og:image"]/@content';
   break;
  case 'pal':
   $root='//*[@id="news_detail_l"]';
   $body=$value($root);
   if(!news_catalog_character($title)&&news_catalog_character($body))$title='サンリオ関連 '.$title;
   $date=news_partner_date($value($root.'//*[contains(@class,"title_days")]/text()[normalize-space()][1]'));
   $schedule=news_retail_schedule($body);
   preg_match_all('~(?:■\s*)?(先行予約期間|本販売|一般販売|発売日)\s*[：:]?\s*((?:20[0-9]{2}年)?[0-9]{1,2}月[0-9]{1,2}日[^■]{0,75}?)(?=\s*(?:■|$))~u',$body,$periods,PREG_SET_ORDER);
   if($periods)$schedule=implode("\n",array_map(static fn($p)=>$p[1].'：'.trim($p[2]),$periods));
   $photoPath=$root.'//img/@data-src | '.$root.'//img/@src | //meta[@property="og:image"]/@content';
   break;
 }
 if(!$title||!news_catalog_character($title)||!$schedule)throw new RuntimeException('公式告知のタイトルと日程を確認できませんでした。');
 foreach($x->query($photoPath) as $node){
  $photo=news_catalog_image($node->nodeValue,$url);
  if($photo)$images[$photo]=$photo;
 }
 $images=array_slice(array_values($images),0,12);
 $facts=array_merge(array_map(static fn($line)=>['kind'=>'schedule','text'=>$line],explode("\n",$schedule)),$facts);
 return ['url'=>$url,'source'=>news_partner_sources()[$kind]['name'],'title'=>$title,'date'=>$date,'schedule'=>$schedule,
  'timingKind'=>$timingKind,'tipsOnly'=>!in_array($kind,['animate','parco'],true),'facts'=>$facts,
  'paragraphs'=>array_values(array_unique(array_merge(array_column($facts,'text'),$lines))),'image'=>$images[0]??'','images'=>$images];
}

function news_furuta_rows(string $json,int $now):array{
 $feed=json_decode($json,true);
 if(empty($feed['success'])||!is_array($feed['data']??null))throw new RuntimeException('フルタ製菓の公式一覧を確認できませんでした。');
 $rows=[];
 foreach($feed['data'] as $entry){
  $title=trim((string)($entry['title']??''));
  $date=news_recent_retail_date((string)($entry['published_date']??''),$now);
  $url=news_url((string)($entry['pdf_url']??''));
  if(!$date||!$url||news_retail_kind($url)!=='furuta'||!news_catalog_character($title))continue;
  $facts=[];$images=[];$lines=[];$schedule='';
  // This release links directly to original product photos inside its PDF.
  if($url==='https://furuta.co.jp/api/download.php?type=topic&id=28'&&$date==='2026-11-11'&&str_contains($title,'ふわふわ缶チャーム')){
   $schedule='2026年12月7日 コンビニ先行発売';
   $facts=[['kind'=>'schedule','text'=>$schedule],['kind'=>'price','text'=>'希望小売価格：税込418円']];
   $lines=['全12種。おまけはランダムで1種封入。'];
   $base='https://furuta.co.jp/newsrelease/20261109/';
   foreach(['6af19e0dc443f9.80853511','6af19e18041ec5.88800070','6af19e239958d8.58859791','6af19e2ea67454.82588134'] as $id)$images[]=$base.'media_'.$id.'.webp';
  }
  $rows[$url]=['url'=>$url,'source'=>'フルタ製菓','tipsOnly'=>true,'title'=>$title,'date'=>$date,'schedule'=>$schedule,'facts'=>$facts,
   'paragraphs'=>array_merge(array_column($facts,'text'),$lines),'image'=>$images[0]??'','images'=>$images];
  if(count($rows)>=6)break;
 }
 return $rows;
}

function news_is_pal_release(string $url,string $title):bool{
 return preg_match('~^https://prtimes\.jp/main/html/rd/p/[0-9]+\.000011430\.html$~D',$url)===1
  &&news_catalog_character($title);
}

function news_pal_press_detail(array $item):array{
 $item['source']='PAL CLOSET';
 $item['publisher']='PR TIMES';
 $item['image']=$item['images'][0]??'';
 $periods=[];
 foreach($item['paragraphs'] as $i=>$text){
  if(!preg_match('/^(?:■\s*)?(.*先行予約期間|本販売|一般販売|発売日)[：:]?\s*$/u',$text,$match))continue;
  $when=$item['paragraphs'][$i+1]??'';
  if(!news_partner_date($when)&&!preg_match('/^(?:20[0-9]{2}年)?[0-9]{1,2}月[0-9]{1,2}日/u',$when))continue;
  $label=str_contains($match[1],'先行予約')?'先行予約開始':'販売開始';
  $periods[]=$label.'：'.($label==='先行予約開始'?preg_split('/[～〜]/u',$when,2)[0]:$when);
 }
 if($periods){
  $item['schedule']=implode("\n",$periods);
  $item['facts']=array_merge(array_map(static fn($line)=>['kind'=>'schedule','text'=>$line],$periods),array_values(array_filter($item['facts'],static fn($fact)=>$fact['kind']!=='schedule')));
 }
 return $item;
}

function news_partner_paragraphs(DOMXPath $x,string $path):array{
 $lines=[];
 foreach($x->query($path) as $paragraph){
  // Breaks often separate the channel name, date and next heading.
  $markup=$paragraph->ownerDocument->saveHTML($paragraph);
  $text=html_entity_decode(strip_tags(preg_replace('~<br\s*/?>~i',' ',$markup)),ENT_QUOTES|ENT_HTML5,'UTF-8');
  $line=trim(preg_replace('/\s+/u',' ',$text));
  if($line!==''&&mb_strlen($line)<=650)$lines[]=$line;
 }
 return $lines;
}

function news_kthings_schedule(array $lines):string{
 $schedules=[];
 $datePattern='/(?:20[0-9]{2}年)?[0-9]{1,2}月[0-9]{1,2}日(?:[（(][月火水木金土日][）)])?(?:\s*[0-9]{1,2}(?:[:：][0-9]{2}|時(?:[0-9]{1,2}分)?))?/u';
 foreach($lines as $line){
  foreach(explode('。',$line) as $sentence){
   if(!preg_match('/予約(?:販売|受付)(?:を)?開始|販売(?:を)?(?:開始|決定)/u',$sentence))continue;
   if(!preg_match_all($datePattern,$sentence,$dates,PREG_OFFSET_CAPTURE))continue;
   foreach($dates[0] as $index=>[$date,$offset]){
    $start=$offset+strlen($date);
    $end=$dates[0][$index+1][1]??strlen($sentence);
    $action=substr($sentence,$start,$end-$start);
    if($index>0&&preg_match('/[～〜]\\s*$/u',substr($sentence,0,$offset)))continue;
    $shop=str_contains($action,'店頭');
    $online=preg_match('/EC|通販|オンライン/u',$action);
    $kind=match(true){
     (bool)preg_match('/予約(?:販売|受付)/u',$action)=>'通販予約開始',
     $shop&&$online=> '店頭・公式EC販売開始',
     $shop=>'店頭販売開始',
     (bool)$online=>'公式EC販売開始',
     count($dates[0])===1=>'販売開始',
     default=>'',
    };
    if($kind)$schedules[$kind]??=$kind.'：'.trim($date);
   }
  }
 }
 if(count($schedules)>1)unset($schedules['販売開始']);
 return implode("\n",$schedules);
}

function news_is_qbb_release(string $url,string $title):bool{
 return preg_match('~^https://prtimes\.jp/main/html/rd/p/[0-9]+\.000097662\.html$~D',$url)===1
  &&news_catalog_character($title);
}

function news_qbb_detail(array $item):array{
 $item['source']='QBB';
 $item['publisher']='PR TIMES';
 $item['image']=$item['images'][0]??'';
 // Keep the package rollout separate from contest and social campaign dates.
 $item['facts']=array_values(array_filter($item['facts'],static fn($fact)=>$fact['kind']!=='schedule'
  &&($fact['kind']!=='price'||preg_match('/希望小売価格|参考価格|販売価格|税込価格/u',$fact['text']))));
 foreach($item['paragraphs'] as $line){
  if(!preg_match('/((?:20[0-9]{2}年)?[0-9]{1,2}月(?:[0-9]{1,2}日|上旬|中旬|下旬))(?:[（(]※[0-9]+[）)])?\s*(?:より|から)(順次)?[^。]{0,160}(?:発売|販売)/u',$line,$match))continue;
  $item['schedule']=$match[1].(!empty($match[2])?'から順次':'').'発売';
  array_unshift($item['facts'],['kind'=>'schedule','text'=>$item['schedule']]);
  break;
 }
 return $item;
}

function news_uniqlo_releases(array $lines,int $now):array{
 $since=$now-90*86400;$until=$now+120*86400;$rows=[];
 foreach($lines as $line){
  if(!preg_match('~^(?:(.{1,70}?)[：:]\s*)?(20[0-9]{2})[/.年]([0-9]{1,2})[/.月]([0-9]{1,2})日?(?:[（(]([月火水木金土日])[）)])?\s*[～〜]?$~u',$line,$match))continue;
  if(!checkdate((int)$match[3],(int)$match[4],(int)$match[2]))continue;
  $day=sprintf('%04d-%02d-%02d',$match[2],$match[3],$match[4]);
  $date=new DateTimeImmutable($day,new DateTimeZone('Asia/Tokyo'));
  $weekday=['日','月','火','水','木','金','土'][(int)$date->format('w')];
  if(!empty($match[5])&&$match[5]!==$weekday)continue;
  if($date->getTimestamp()<$since||$date->getTimestamp()>$until)continue;
  $product=trim($match[1]);
  $label=($product!==''?$product.'：':'').$date->format('Y年n月j日').'（'.$weekday.'）発売'.($date->getTimestamp()>$now?'予定':'');
  $rows[]=['label'=>$label,'day'=>$day,'product'=>$product];
 }
 return $rows;
}

function news_is_fleur_release(string $url,string $title):bool{
 return preg_match('~^https://prtimes\.jp/main/html/rd/p/[0-9]+\.000036659\.html$~D',$url)===1
  &&stripos($title,'Maison de FLEUR')!==false&&news_catalog_character($title);
}

function news_fleur_detail(array $item):array{
 $item['source']='Maison de FLEUR';
 $item['publisher']='PR TIMES';
 $item['image']=$item['images'][0]??'';
 $schedule=[];
 foreach($item['paragraphs'] as $line){
  if(preg_match('/^(?:発売日|受注期間|受注販売期間|先行予約期間)[：:]\s*(.+)$/u',$line,$match))$schedule[]=$line;
 }
 if(!$schedule){
  foreach($item['facts'] as $fact){
   if($fact['kind']==='schedule')$schedule[]=$fact['text'];
  }
 }
 if($schedule){
  $item['schedule']=implode("\n",array_unique($schedule));
  $item['facts']=array_merge(array_map(static fn($line)=>['kind'=>'schedule','text'=>$line],$schedule),array_values(array_filter($item['facts'],static fn($fact)=>$fact['kind']!=='schedule')));
 }
 return $item;
}

function news_is_sanrio_ut_announcement(string $url,string $title):bool{
 return preg_match('~^https://www\.sanrio\.co\.jp/news/goods/(?:mx-)?uniqlo(?:-[a-z0-9]+)+/$~iD',$url)===1
  &&preg_match('/ユニクロ|UNIQLO/iu',$title)===1;
}

function news_sanrio_ut_detail(array $item,DOMXPath $x):array{
 $item['source']='ユニクロUT';
 $item['publisher']='サンリオ公式';
 $item['image']=$item['images'][0]??'';
 foreach($x->query('//span[contains(@class,"c-label") and contains(.,"発売日")]') as $label){
  $schedule=news_text($label);
  if(!preg_match('/発売日[：:]\s*(?:20[0-9]{2}年)?[0-9]{1,2}月[0-9]{1,2}日/u',$schedule))continue;
  $item['schedule']=$schedule;
  $item['facts']=array_values(array_filter($item['facts'],static fn($fact)=>$fact['kind']!=='schedule'));
  array_unshift($item['facts'],['kind'=>'schedule','text'=>$schedule]);
  break;
 }
 return $item;
}

function news_brand_press_sources():array{
 return [
  'honeys'=>['name'=>'Honeys','company'=>168340],
  'aeonretail'=>['name'=>'イオン／イオンスタイル','company'=>7505],
  'andst'=>['name'=>'and ST','company'=>1304],
  'snidelhome'=>['name'=>'SNIDEL HOME','company'=>18505],
  'cafecrie'=>['name'=>'カフェ・ド・クリエ','company'=>79423],
  'rainmakers'=>['name'=>'Rainmakers','company'=>84518],
  'shufunotomo'=>['name'=>'主婦の友社','company'=>2372],
  'branchout'=>['name'=>'ブランチ・アウト','company'=>78611],
  'yokohamaporta'=>['name'=>'横浜ポルタ','company'=>151165],
 ];
}

function news_brand_press_kind(string $url,string $title):string{
 if(!news_catalog_character($title)||!preg_match('~^https://prtimes\.jp/main/html/rd/p/[0-9]+\.([0-9]+)\.html$~D',$url,$match))return '';
 foreach(news_brand_press_sources() as $kind=>$source){
  if((int)$match[1]!==$source['company'])continue;
  if($kind==='aeonretail'&&!preg_match('/イオン(?:限定|文具祭|スタイル|リテール)/u',$title))return '';
  if($kind==='snidelhome'&&!preg_match('/SNIDEL\s*HOME/iu',$title))return '';
  if($kind==='cafecrie'&&!str_contains($title,'カフェ・ド・クリエ'))return '';
  if($kind==='yokohamaporta'&&!str_contains($title,'横浜ポルタ'))return '';
  return $kind;
 }
 return '';
}

function news_brand_press_detail(array $item,DOMXPath $x,string $kind):array{
 $item['source']=news_brand_press_sources()[$kind]['name'];
 $item['publisher']='PR TIMES';
 $schedule=[];
 if($kind==='snidelhome'){
  $intro=$item['paragraphs'][0]??'';
  $day='([0-9]{1,2}月[0-9]{1,2}日(?:[（(][月火水木金土日][）)])?)';
  if(preg_match('/'.$day.'よりオンラインストア先行発売/u',$intro,$match))$schedule[]='オンライン先行発売：'.$match[1];
  if(preg_match('/'.$day.'より全国直営店舗にて発売/u',$intro,$match))$schedule[]='店頭発売：'.$match[1];
 }elseif($kind==='cafecrie'){
  foreach($x->query('//*[@id="press-release-body"]//*[self::li or self::p]') as $node){
   $line=news_text($node);
   if(!preg_match('/^(?:・)?(事前予約|店頭発売|オンラインストア発売|販売期間)[：:]\s*((?:20[0-9]{2}年)?[0-9]{1,2}月[0-9]{1,2}日[^。]{0,50})$/u',$line,$match))continue;
   $schedule[$match[1]]=($match[1]==='販売期間'?'ドリンク販売期間':$match[1]).'：'.$match[2];
  }
  $schedule=array_values($schedule);
 }elseif($kind==='yokohamaporta'){
  $item['timingKind']='event';
  $body='//*[@id="press-release-body"]';
  $intro=$item['paragraphs'][0]??'';
  $range='((?:20[0-9]{2}年)?[0-9]{1,2}月[0-9]{1,2}日(?:[（(][月火水木金土日][）)])?)';
  if(preg_match('/'.$range.'(?:から|[～〜])'.$range.'まで開催/u',$intro,$dates))$schedule[]='キャンペーン：'.$dates[1].'～'.$dates[2];
  $heading=$x->query($body.'//*[self::h2 or self::h3 or self::h4][contains(., "POP-UP STORE")]')->item(0);
  for($node=$heading?->nextSibling;$node;$node=$node->nextSibling){
   if(in_array($node->nodeName,['h2','h3','h4'],true))break;
   if($node->nodeName==='p'&&preg_match('/^'.$range.'\s*[～〜]\s*'.$range.'/u',news_text($node),$dates)){
    $schedule[]='POP-UP STORE：'.$dates[1].'～'.$dates[2];break;
   }
  }
 }elseif($kind==='shufunotomo'){
  foreach($item['paragraphs'] as $line){
   if(preg_match('/^発売日[：:]\s*(?:20[0-9]{2}年)?[0-9]{1,2}月[0-9]{1,2}日/u',$line)){$schedule[]=$line;break;}
  }
  $cover=$x->query('//*[@id="press-release-body"]//*[self::h2 or self::h3 or self::h4][contains(., "書誌情報")]/following::img[1]/@src')->item(0);
  $coverUrl=$cover?news_image_url($cover->nodeValue):'';
  if($coverUrl&&in_array($coverUrl,$item['images'],true))$item['images']=array_values(array_unique(array_merge([$coverUrl],$item['images'])));
 }else{
  foreach($item['paragraphs'] as $line){
   if(!preg_match('~((?:20[0-9]{2}年)?[0-9]{1,2}(?:月|/)[0-9]{1,2}日?(?:[（(][月火水木金土日][）)])?(?:\s*[0-9]{1,2}[:：][0-9]{2})?)\s*(?:より|から)?\s*((?:数量限定で)?(?:順次)?(?:全国)?(?:発売|販売開始)(?:予定)?)~u',$line,$release))continue;
   $schedule[]=$release[1].' '.$release[2];
   if($kind==='rainmakers'&&preg_match('/([0-9]{1,2}[:：][0-9]{2})より[^。]*オンライン[^。]*販売を開始/u',$line,$online))$schedule[0].='（公式オンラインは同日'.$online[1].'から）';
   break;
  }
 }
 if($schedule){
  $item['schedule']=implode("\n",$schedule);
  $item['facts']=array_merge(array_map(static fn($line)=>['kind'=>'schedule','text'=>$line],$schedule),
   array_values(array_filter($item['facts'],static fn($fact)=>$fact['kind']!=='schedule')));
 }
 $item['image']=$item['images'][0]??'';
 return $item;
}

function news_recent_brand_examples(int $now,string $onlySource=''):array{
 // Recent announcements remain discoverable if the public feed or detail fetch is incomplete.
 $examples=[
  ['snidelhome','000004564.000018505','2026-11-19','SNIDEL HOME × リトルツインスターズ',
   ['オンライン先行発売：11月26日（木）','店頭発売：12月2日（水）'],
   '18505/4564/18505-4564-72963172f066700394b8ea1a71b8b3de-750x489.jpg',
   ['キキ＆ララのルームウェアと雑貨。']],
  ['cafecrie','000000193.000079423','2026-11-04','カフェ・ド・クリエ × ポムポムプリン ハッピーバッグ・限定ドリンク',
   ['事前予約：2026年11月5日（木）～12月1日（火）','店頭発売：2026年12月2日（水）～','オンラインストア発売：2026年12月2日（水）20時～','ドリンク販売期間：2026年12月2日（水）～2027年3月2日（火）'],
   '79423/193/79423-193-ac4be69e9ded4520881c0db5129efbad-3130x2110.png',
   ['ハッピーバッグの事前予約分は12月2日（水）～12月8日（火）に受け取り。']],
  ['rainmakers','000000349.000084518','2026-11-05','Rainmakersの4ブランドとマイメロディのコラボコスメ',
   ['2026年12月1日（火）数量限定で順次全国発売（公式オンラインは同日11:00から）'],
   '84518/349/84518-349-2cd4a5f6ad3796e34130572c3968e348-720x480.jpg',
   ['Wonjungyo、CipiCipi、upink、GENTYの4ブランド。']],
  ['shufunotomo','000003018.000002372','2026-11-27','サンリオキャラクターズと歩く366日暮らしの歳時記',
   ['発売日：2026年11月27日（金）'],
   '2372/3018/2372-3018-482ffb5715967525b93ba5ef0517591c-1748x1240.jpg',
   ['ISBN：978-4-07-464194-9','定価：2,420円（税込）','Amazon https://www.amazon.co.jp/dp/4074641941','楽天ブックス https://books.rakuten.co.jp/rb/18863659/']],
  ['branchout','000000297.000078611','2026-11-26','AS KNOW AS plus サンリオキャラクターズ フェイクファー付きフードパーカー',
   ['2026年11月26日（木）18:00 発売予定'],
   '78611/297/78611-297-184c29d4cfb933dfbf46d958d2b5e759-1871x2339.jpg',
   ['品番：Q21289','販売先：ZOZOTOWN、Rakuten Fashion、AS KNOW AS plus 店舗。']],
  ['yokohamaporta','000000035.000151165','2026-11-26','横浜ポルタ×クロミ クリスマス2026',
   ['キャンペーン：2026年12月1日（火）～12月25日（金）','POP-UP STORE：2026年12月1日（火）～12月13日（日）'],
   '151165/35/151165-35-cda729b5a656d64f6243a1acd3ae757f-428x182.png',
   ['POP-UP STORE会場：横浜ポルタ 中央催事場。']],
 ];
 $items=[];
 foreach($examples as [$kind,$id,$date,$title,$schedule,$path,$lines]){
  $source=news_brand_press_sources()[$kind]['name'];
  if(($onlySource!==''&&$onlySource!==$source)||!news_recent_retail_date($date,$now))continue;
  $url='https://prtimes.jp/main/html/rd/p/'.$id.'.html';
  $image=news_image_url('https://prcdn.freetls.fastly.net/release_image/'.$path);
  $items[$url]=['url'=>$url,'source'=>$source,'publisher'=>'PR TIMES','title'=>$title,'date'=>$date,
   'schedule'=>implode("\n",$schedule),'timingKind'=>$kind==='yokohamaporta'?'event':'',
   'facts'=>array_map(static fn($line)=>['kind'=>'schedule','text'=>$line],$schedule),
   'paragraphs'=>array_merge($schedule,$lines),'images'=>[$image],'image'=>$image];
 }
 return $items;
}
