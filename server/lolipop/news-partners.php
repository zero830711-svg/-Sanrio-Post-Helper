<?php
declare(strict_types=1);

function news_partner_sources():array{
 return [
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
 if(isset(news_partner_sources()[news_retail_kind($url)])||in_array($host,['image.parco.jp','contents.palcloset.jp'],true)
  ||in_array($url,[news_partner_sources()['pal_press']['feed'],news_partner_sources()['pal']['feed'],news_partner_sources()['qbb']['feed']],true)||preg_match('~\.(?:000011430|000097662)\.html$~D',$url)
  ||($host==='prcdn.freetls.fastly.net'&&str_starts_with((string)parse_url($url,PHP_URL_PATH),'/release_image/97662/'))){
  curl_setopt_array($curl,[CURLOPT_CONNECTTIMEOUT=>12,CURLOPT_TIMEOUT=>15,CURLOPT_ENCODING=>'']);
 }
}

function news_partner_url(string $host,string $path,array $query):string{
 if($host==='furuta.co.jp'&&$path==='/api/download.php'&&($query['type']??null)==='topic'&&is_string($query['id']??null)&&ctype_digit($query['id'])){
  return 'https://furuta.co.jp/api/download.php?type=topic&id='.$query['id'];
 }
 $pattern=match($host){
  'kthings.jp'=>'~^/news/[a-z0-9_-]+/?$~iD',
  'www.cando-web.co.jp'=>'~^/special/[a-z0-9_-]+\.html$~iD',
  'heart-ltd.jp'=>'~^/product/[0-9]+/?$~D',
  'www.animate.co.jp'=>'~^/(?:onlyshop|fair)/[0-9]+/?$~D',
  'www.movic.jp'=>'~^/shop/special/[a-z0-9_-]+\.aspx$~iD',
  default=>'',
 };
 if(!$pattern||!preg_match($pattern,$path))return '';
 return 'https://'.$host.rtrim($path,'/').(str_ends_with($path,'.html')||$host==='www.movic.jp'?'':'/');
}

function news_partner_date(string $text):string{
 if(!preg_match('~^(20[0-9]{2})[.年/-]([0-9]{1,2})[.月/-]([0-9]{1,2})(?:日|$|[T ])~u',$text,$match))return '';
 if(!checkdate((int)$match[2],(int)$match[3],(int)$match[1]))return '';
 return sprintf('%04d-%02d-%02d',$match[1],$match[2],$match[3]);
}

function news_partner_field(DOMXPath $x,string $label):string{
 return news_text($x->query('//dt[normalize-space(.)="'.$label.'"]/following-sibling::dd[1]')->item(0));
}

function news_partner_detail(string $html,string $url,string $kind):array{
 $x=news_doc($html);
 $titlePath=match($kind){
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
