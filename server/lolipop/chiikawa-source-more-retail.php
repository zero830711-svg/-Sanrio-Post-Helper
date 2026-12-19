<?php
declare(strict_types=1);

// Official retailer discovery for Chiikawa only. Dates come from explicit fields,
// never from a filename, an asset timestamp, an index sort order, or the current year.
function chii_retail_url(string $href,string $source):string{
 $host=$source==='lawson'?'www.lawson.co.jp':'www.family.co.jp';
 $href=trim($href);
 if(str_starts_with($href,'//'))$href='https:'.$href;
 elseif(str_starts_with($href,'/'))$href='https://'.$host.$href;
 $prefix='https://'.$host;
 if(!str_starts_with($href,$prefix.'/'))return '';
 $path=substr($href,strlen($prefix));
 if($source==='lawson')return preg_match('~^/lab/entertainment/art/[a-zA-Z0-9_-]+\.html$~D',$path)?$href:'';
 if(preg_match('~^/goods/[a-z0-9]+/[0-9]{5,10}(?:\.html)?$~D',$path))return str_ends_with($path,'.html')?$href:$href.'.html';
 return preg_match('~^/(?:company/news_releases/20[0-9]{2}/20[0-9]{6}_[0-9]+|campaign/spot/[a-zA-Z0-9_-]+)\.html$~D',$path)?$href:'';
}
function chii_retail_date(string $text):string{
 $text=mb_convert_kana(trim($text),'n','UTF-8');
 if(!preg_match('/^(20\d{2})(?:年\s*|\.)(\d{1,2})(?:月\s*|\.)(\d{1,2})(?=日|$)/u',$text,$m))return '';
 return checkdate((int)$m[2],(int)$m[3],(int)$m[1])?sprintf('%04d-%02d-%02d',$m[1],$m[2],$m[3]):'';
}
function chii_retail_title(string $title):bool{
 return ota_topic($title)==='chiikawa'&&!ota_excluded($title)&&!ota_game_title($title)&&
  !preg_match('/(?:中止|延期|終了しました|終了いたしました)/u',$title)&&mb_strlen($title)<=180;
}
function chii_retail_recent(string $date,DateTimeImmutable $now):bool{
 return $date!==''&&$date>=$now->modify('-35 days')->format('Y-m-d')&&$date<=$now->modify('+100 days')->format('Y-m-d');
}
function chii_retail_img(string $src,string $source):string{
 $host=$source==='lawson'?'www.lawson.co.jp':'www.family.co.jp';
 $src=trim($src);if(str_starts_with($src,'/'))$src='https://'.$host.$src;
 $path=$source==='lawson'?'/lab/entertainment/art/__icsFiles/afieldfile/[0-9]{4}/[0-9]{2}/[0-9]{2}/[a-zA-Z0-9_.-]+\.(?:jpe?g|png|webp)':'/content/dam/family/goods/[0-9]+\.(?:jpe?g|png|webp)';
 return preg_match('~^https://'.preg_quote($host,'~').$path.'$~iD',$src)?$src:'';
}
function chii_retail_index(string $html,string $source,string $feed):array{
 if(trim($html)==='')throw new RuntimeException('empty source');
 $x=news_doc($html);$rows=[];$seen=false;
 foreach($x->query('//a[@href]') as $a){
  $url=chii_retail_url($a->getAttribute('href'),$source);if(!$url)continue;
  $path=parse_url($url,PHP_URL_PATH);
  if($source==='family'&&(
   (str_starts_with($feed,'goods/')&&!str_starts_with($path,'/goods/'))||
   ($feed==='company/news_releases.html'&&!str_starts_with($path,'/company/'))||
   ($feed==='campaign.html'&&!str_starts_with($path,'/campaign/'))))continue;
  $seen=true;
  $node=$x->query('.//*[contains(concat(" ",normalize-space(@class)," ")," lab_top_title_article ") or contains(concat(" ",normalize-space(@class)," ")," ly-mod-infoset3-ttl ")]',$a)->item(0);
  $title=news_text($node?:$a);
  if(!$title)$title=news_text($x->query('.//img/@alt',$a)->item(0));
  if(!chii_retail_title($title)||isset($rows[$url]))continue;
  $date='';
  if($source==='lawson')$date=chii_retail_date(news_text($x->query('.//time',$a)->item(0)));
  elseif(str_starts_with($path,'/company/')){
   $article=$x->query('ancestor::article[1]',$a)->item(0);
   if($article)$date=chii_retail_date(news_text($x->query('.//*[contains(concat(" ",normalize-space(@class)," ")," ly-txt-date ")]',$article)->item(0)));
  }
  $thumb=chii_retail_img(news_text($x->query('.//img/@src',$a)->item(0)),$source);
  $rows[$url]=['title'=>$title,'date'=>$date,'thumbnail'=>$thumb,'weekly'=>$feed==='goods/newgoods.html'];
 }
 if(!$seen)throw new RuntimeException('source index not recognized');
 return $rows;
}
function chii_retail_row(string $html,string $url,string $source,array $meta,DateTimeImmutable $now):?array{
 if(chii_retail_url($url,$source)!==$url||trim($html)==='')return null;
 $x=news_doc($html);
 $title='';
 foreach(['//main//h1', '//h1', '//meta[@property="og:title"]/@content','//title'] as $query){
  foreach($x->query($query) as $n){
   $candidate=news_text($n);
   $candidate=trim(preg_replace('/\s*[｜|]\s*(?:商品情報|ニュースリリース|ファミリーマート|ローソン).*$/u','',$candidate)??'');
   if(!chii_retail_title($candidate))continue;
   $title=$candidate;break 2;
  }
 }
 if(!$title)return null;
 $release='';$saleTiming='';$date=(string)($meta['date']??'');$ambiguous=false;
 if($source==='family'&&str_starts_with($url,'https://www.family.co.jp/goods/')){
  foreach($x->query('//li') as $n){
   $s=news_text($n);
   if(!preg_match('/^発売日\s*[：:]\s*(.+)$/u',$s,$m)||mb_strlen($s)>120)continue;
   $d=chii_retail_date($m[1]);if(!$d)continue;
   if($release!==''&&$release!==$d){$ambiguous=true;break;}
   $release=$d;
   if(preg_match('/(午後|午前|[0-9]{1,2}時(?:[0-9]{1,2}分)?)(?:から|より)[ 　]*(順次発売|発売)/u',$m[1],$timing))$saleTiming=$timing[0];
   elseif(str_contains($m[1],'順次発売'))$saleTiming='順次発売';
  }
 }
 if($ambiguous)$release='';
 $relevant=$release?:$date;
 if($relevant!==''&&!chii_retail_recent($relevant,$now))return null;
 if($relevant===''&&empty($meta['weekly'])&&!str_contains($url,'/campaign/spot/'))return null;
 $thumb=chii_retail_img(news_text($x->query('//meta[@property="og:image"]/@content')->item(0)),$source)?:($meta['thumbnail']??'');
 $schedule=$release?'発売日：'.str_replace('-','/',$release).($saleTiming?' '.$saleTiming:''):'発売・取り扱いは公式ページで確認';
 if($source==='family'&&str_starts_with($url,'https://www.family.co.jp/goods/')){
  $main=$x->query('//main')->item(0)?:$x->query('//body')->item(0);
  if(preg_match('/本商品のご予約[、,・\s]*店舗でのお取り置き販売は実施しておりません/u',news_text($main)))$schedule.=' ・ 予約・取り置きなし';
 }
 $dates=$release?['release'=>$release]:[];
 if($date!=='')$dates['announced']=$date;
 $row=['url'=>$url,'title'=>$title,'date'=>$date,'source'=>$source==='lawson'?'ローソン':'ファミリーマート','otaTopic'=>'chiikawa','manual'=>true,'schedule'=>$schedule,'dateFacts'=>$dates];
 // Prefer the product-page photo with exactly the same item ID over generic metadata.
 if($source==='family'&&preg_match('~/goods/[a-z0-9]+/([0-9]+)\.html$~D',$url,$product)){
  foreach($x->query('//img/@data-src | //img/@src') as $node){
   $img=chii_retail_img((string)$node->nodeValue,'family');
   if($img&&pathinfo((string)parse_url($img,PHP_URL_PATH),PATHINFO_FILENAME)===$product[1]){$thumb=$img;break;}
  }
 }
 if($thumb)$row['thumbnail']=$thumb;
 return $row;
}
function chii_retail_source_list(string $source):array{
 $host=$source==='lawson'?'www.lawson.co.jp':'www.family.co.jp';
 $feeds=$source==='lawson'?['lab/entertainment/index.html','lab/entertainment/book/','lab/entertainment/kuji/']:
  ['goods/newgoods.html','goods/charakuji.htm','company/news_releases.html','campaign.html'];
 $bodies=news_fetch_feeds(array_map(static fn($path)=>['url'=>'https://'.$host.'/'.$path,'kind'=>'html'],$feeds));
 $candidates=[];$failed=[];$rows=[];$now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 foreach($feeds as $i=>$feed){
  try{
   if(!is_string($bodies[$i]??null))throw new RuntimeException('unavailable');
   foreach(chii_retail_index($bodies[$i],$source,$feed) as $url=>$meta){
    if($meta['date']!==''&&!chii_retail_recent($meta['date'],$now))continue;
    if(!isset($candidates[$url]))$candidates[$url]=$meta;
   }
  }catch(RuntimeException $e){$failed[]=trim($feed,'/');}
 }
 $urls=array_slice(array_keys($candidates),0,12);
 $details=$urls?news_fetch_feeds(array_map(static fn($url)=>['url'=>$url,'kind'=>'html'],$urls)):[];
 foreach($urls as $i=>$url){
  if(!is_string($details[$i]??null)){$failed[]=basename($url);continue;}
  $r=chii_retail_row($details[$i],$url,$source,$candidates[$url],$now);
  if($r)$rows[]=$r;
 }
 return ['items'=>$rows,'failed'=>$failed,'fetchedAt'=>gmdate('c')];
}
function chii_extra_lawson_list():array{return chii_retail_source_list('lawson');}
function chii_extra_family_list():array{return chii_retail_source_list('family');}
