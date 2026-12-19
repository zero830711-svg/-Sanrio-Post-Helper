<?php
declare(strict_types=1);

// Official venue coverage of the standard Chiikawa POP UP STORE. These are
// venue notices, not extra occurrences of the event listed by Chiikawa Info.
function chii_next_venue_configs():array{
 return [
  'takashimaya_kyoto'=>['label'=>'京都高島屋','seed'=>'https://www.takashimaya.co.jp/kyoto/departmentstore/topics/13_1_20261210113307/?category=event-campaign','index'=>'https://www.takashimaya.co.jp/kyoto/departmentstore/topics/event-campaign.html','knownEnd'=>'2027-01-06','location'=>'京都高島屋S.C.（百貨店）7階 催会場'],
  'sogo_omiya'=>['label'=>'そごう大宮店','seed'=>'https://www.sogo-seibu.jp/omiya/topics/chiikawa-2612','index'=>'https://www.sogo-seibu.jp/omiya/sitemap.xml','knownEnd'=>'2027-01-12','location'=>'そごう大宮店 7階 催事場'],
 ];
}
function chii_next_venue_url(string $key,string $url):string{
 $url=trim($url);
 if($key==='takashimaya_kyoto'&&preg_match('~^(?:https://www\.takashimaya\.co\.jp)?(/kyoto/departmentstore/topics/13_1_\d{14})/?(?:\?category=event-campaign)?(?:\#contents)?$~D',$url,$m))
  return 'https://www.takashimaya.co.jp'.$m[1].'/?category=event-campaign';
 if($key==='sogo_omiya'&&preg_match('~^(?:https://www\.sogo-seibu\.jp)?(/omiya/topics/chiikawa-?\d{4,8})/?$~D',$url,$m))return 'https://www.sogo-seibu.jp'.$m[1];
 return '';
}
function chii_next_venue_index(string $key,string $body):array{
 $x=news_doc($body);$out=[];
 foreach($x->query('//main//a[@href]') as $link){
  if(!preg_match('/^ちいかわ\s*POP\s*UP\s*STORE(?:$|[\s■（(])/iu',news_text($link)))continue;
  $url=chii_next_venue_url($key,$link->getAttribute('href'));
  if($url)$out[$url]=true;
  if(count($out)>=3)break;
 }
 return array_keys($out);
}
function chii_next_venue_xml(string $body,string $root):DOMXPath{
 $doc=new DOMDocument();
 if(trim($body)===''||!$doc->loadXML($body,LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING)||$doc->doctype||$doc->documentElement?->localName!==$root)
  throw new RuntimeException('Official venue sitemap not recognized');
 return new DOMXPath($doc);
}
function chii_next_sogo_sitemap(string $body):string{
 $x=chii_next_venue_xml($body,'sitemapindex');
 foreach($x->query('/*/*[local-name()="sitemap"]/*[local-name()="loc"]') as $node){
  $url=news_text($node);
  if(preg_match('~^https://www\.sogo-seibu\.jp/omiya/dynamic-topics_p_[0-9a-f_]{36}_0_5000-sitemap\.xml$~D',$url))return $url;
 }
 throw new RuntimeException('Official Omiya topics sitemap not recognized');
}
function chii_next_sogo_topic_urls(string $body,DateTimeImmutable $now):array{
 $x=chii_next_venue_xml($body,'urlset');$urls=[];
 foreach($x->query('/*/*[local-name()="url"]') as $node){
  $url=chii_next_venue_url('sogo_omiya',news_text($x->query('./*[local-name()="loc"]',$node)->item(0)));
  if(!$url)continue;
  $updated=news_text($x->query('./*[local-name()="lastmod"]',$node)->item(0));
  if(!preg_match('/^20\d{2}-\d{2}-\d{2}$/D',$updated)||$updated<$now->modify('-120 days')->format('Y-m-d'))continue;
  $urls[$url]=$updated; // A sitemap update is not an event date.
 }
 arsort($urls,SORT_STRING);
 return array_slice(array_keys($urls),0,3);
}
function chii_next_venue_date(int $year,int $month,int $day,string $weekday):string{
 if(!checkdate($month,$day,$year))return '';
 $iso=sprintf('%04d-%02d-%02d',$year,$month,$day);
 $d=new DateTimeImmutable($iso,new DateTimeZone('Asia/Tokyo'));
 if($weekday!==['日','月','火','水','木','金','土'][(int)$d->format('w')])return '';
 return $iso;
}
function chii_next_venue_facts(string $term,string $article):array{
 $term=mb_convert_kana($term,'n','UTF-8');
 $article=mb_convert_kana($article,'n','UTF-8');
 if(!preg_match('/^■\s*(?:(20\d{2})年\s*)?(\d{1,2})月\s*(\d{1,2})日\s*[（(]([日月火水木金土])[）)]\s*[～〜–]\s*(?:(20\d{2})年\s*)?(\d{1,2})月\s*(\d{1,2})日\s*[（(]([日月火水木金土])[）)]/u',$term,$m))return [];
 $y=(int)$m[1];$ey=(int)$m[5];$month=(int)$m[2];$day=(int)$m[3];$em=(int)$m[6];$ed=(int)$m[7];
 // Kyoto's yearless start is backed by a matching explicit year and weekday in the same notice's admissions paragraph.
 if(!$y){
  if(!$ey||!preg_match('/(20\d{2})年\s*'.preg_quote((string)$month,'/').'月\s*'.preg_quote((string)$day,'/').'日\s*[（(]'.preg_quote($m[4],'/').'[）)]/u',$article,$backing))return [];
  $y=(int)$backing[1];
 }
 if(!$ey){if($em<$month)return [];$ey=$y;}
 $s=chii_next_venue_date($y,$month,$day,$m[4]);$e=chii_next_venue_date($ey,$em,$ed,$m[8]);
 if(!$s||!$e||$e<$s||(new DateTimeImmutable($s))->diff(new DateTimeImmutable($e))->days>75)return [];
 return ['event_start'=>$s,'event_end'=>$e];
}
// Only a labeled start with an explicit year qualifies, not the dates requiring a ticket.
function chii_venue_admission_start(string $text,string $eventEnd):string{
 $text=mb_convert_kana($text,'n','UTF-8');
 preg_match_all('/(?:入場整理券|入店整理券|入場チケット|入店チケット|入店予約)(?:の)?\s*(?:の)?(?:予約受付開始|受付開始|予約開始|配布開始)(?:日時?|日)?\s*[：:]?\s*(20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日/u',$text,$ms,PREG_SET_ORDER);
 $dates=[];foreach($ms as $m){
  if(!checkdate((int)$m[2],(int)$m[3],(int)$m[1]))continue;
  $value=sprintf('%04d-%02d-%02d',(int)$m[1],(int)$m[2],(int)$m[3]);
  if($value&&$value<=$eventEnd)$dates[$value]=true;
 }
 return count($dates)===1?array_key_first($dates):'';
}
function chii_next_venue_image(string $key,string $image):string{
 if($key==='takashimaya_kyoto'&&preg_match('~^https://www\.takashimaya\.co\.jp/image/[a-zA-Z0-9_-]{3,80}\.(?:jpe?g|png|webp)$~D',$image))return $image;
 if($key==='sogo_omiya'&&preg_match('~^(https://static\.wixstatic\.com/media/4fd7f2_[a-f0-9]{32})(?:\~mv2|%7Emv2)(\.(?:jpe?g|png|webp))(?:/v1/[^?#]+)?$~iD',$image,$m))return $m[1].'~mv2'.$m[2];
 return '';
}
function chii_next_venue_row(string $key,string $url,string $body,DateTimeImmutable $now):?array{
 $cfg=chii_next_venue_configs()[$key];$x=news_doc($body);
 if(chii_next_venue_url($key,$url)!==$url)throw new RuntimeException('Invalid official venue URL');
 $root=$x->query($key==='takashimaya_kyoto'?'//main//*[contains(concat(" ",normalize-space(@class)," ")," detail_wrap ")]':'//main')->item(0);
 if(!$root)throw new RuntimeException('Official venue article not recognized');
 $title=news_text($x->query($key==='takashimaya_kyoto'?'.//h2':'.//h1',$root)->item(0));
 if(!preg_match('/^ちいかわ\s*POP\s*UP\s*STORE$/iu',$title))throw new RuntimeException('Chiikawa POP UP STORE title not recognized');
 $mainText=news_text($root);
 if(preg_match('/開催(?:を|は)?(?:中止|延期)|(?:中止|延期)のお知らせ/u',$mainText))return null;
 $facts=[];
 foreach($x->query('.//p',$root) as $p){
  $txt=news_text($p);if(!preg_match('/^■\s*(?:20\d{2}年\s*)?\d{1,2}月/u',$txt))continue;
  $facts=chii_next_venue_facts($txt,$mainText);break;
 }
 if(!$facts)throw new RuntimeException('Official venue event dates not recognized');
 if($facts['event_end']<$now->format('Y-m-d')||$facts['event_start']>$now->modify('+100 days')->format('Y-m-d'))return null;
 $loc=$cfg['location'];
 $admission=chii_venue_admission_start($mainText,$facts['event_end']);
 if($admission)$facts['admission']=$admission;
 $row=['title'=>$title.'（'.$cfg['label'].'）','source'=>$cfg['label'],'url'=>$url,'otaTopic'=>'chiikawa','manual'=>true,'dateFacts'=>$facts,
  'schedule'=>($admission?'整理券受付開始：'.str_replace('-','/',$admission).'／':'').'開催期間：'.str_replace('-','/',$facts['event_start']).'〜'.str_replace('-','/',$facts['event_end']).'／'.$loc.'。休業日・入場方法は公式ページで確認'];
 $meta=$x->query('//meta[@property="og:image"]/@content')->item(0);
 $image=chii_next_venue_image($key,news_text($meta));
 if($image)$row['image']=$image;
 return $row;
}
function chii_next_venue_list(string $key):array{
 $cfg=chii_next_venue_configs()[$key];$now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 $urls=[];$items=[];$failed=[];$today=$now->format('Y-m-d');
 // Sogo's public HTML index does not expose those links; use its public store sitemap.
 try{
  $list=news_fetch($cfg['index']);
  $urls=$key==='sogo_omiya'?chii_next_sogo_topic_urls(news_fetch(chii_next_sogo_sitemap($list)),$now):chii_next_venue_index($key,$list);
 }catch(RuntimeException){if($today>$cfg['knownEnd'])$failed[]=$cfg['index'];}
 if($today<=$cfg['knownEnd'])$urls[]=$cfg['seed'];
 $urls=array_values(array_unique($urls));
 if($urls)foreach(news_fetch_feeds(array_map(static fn(string $url)=>['url'=>$url,'kind'=>'html'],$urls)) as $i=>$body){
  try{
   if(!is_string($body))throw new RuntimeException('Unavailable venue notice');
   $row=chii_next_venue_row($key,$urls[$i],$body,$now);if($row)$items[]=$row;
  }catch(RuntimeException){$failed[]=$urls[$i];}
 }
 return ['items'=>$items,'failed'=>$failed,'fetchedAt'=>gmdate('c')];
}
function chii_extra_takashimaya_kyoto_list():array{return chii_next_venue_list('takashimaya_kyoto');}
function chii_extra_sogo_omiya_list():array{return chii_next_venue_list('sogo_omiya');}
