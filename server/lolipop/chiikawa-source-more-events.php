<?php
declare(strict_types=1);

// Direct official store/venue feeds. Only scoped news links and sourced dates are accepted.
function chii_more_event_urls():array{
 return ['chiikawapark'=>'https://chiikawapark-tokyo.jp/news/', 'mogumogu'=>'https://www.chiikawamogumogu.jp/news/feed/'];
}
function chii_more_event_iso(string $date):string{
 if(!preg_match('~^(20\d{2})[.-](\d{1,2})[.-](\d{1,2})$~D',trim($date),$m)||!checkdate((int)$m[2],(int)$m[3],(int)$m[1]))return '';
 return sprintf('%04d-%02d-%02d',$m[1],$m[2],$m[3]);
}
function chii_more_event_url(string $source,string $s):string{
 $s=trim($s);
 if($source==='chiikawapark'&&preg_match('~^(?:https://chiikawapark-tokyo\.jp)?(/news/[a-z0-9_-]{6,24})/?$~D',$s,$m))return 'https://chiikawapark-tokyo.jp'.$m[1].'/';
 if($source==='mogumogu'&&preg_match('~^https://www\.chiikawamogumogu\.jp(/20\d{2}/\d{2}/\d{2}/(?:post-)?\d+)/?$~D',$s,$m))return 'https://www.chiikawamogumogu.jp'.$m[1].'/';
 return '';
}
function chii_more_event_relevant(string $title):bool{
 return !preg_match('/不正アクセス|個人情報|メンテナンス|営業時間|休業|販売終了|配布終了|中止|お詫び|復旧|休止|規約改定/u',$title)
     && (bool)preg_match('/予約|入店|OPEN|オープン|開催|グリーティング|新キャラクター|ノベルティ|プレゼント|グッズ|商品|再入荷|限定|景品|販売|登場|発売|フェア|キャンペーン/iu',$title);
}
function chii_more_event_base(string $title,string $url,string $source,string $announced,DateTimeImmutable $now):?array{
 if(!$title||mb_strlen($title)>170||!$announced||!chii_more_event_relevant($title)
   ||$announced<$now->modify('-62 days')->format('Y-m-d')||$announced>$now->format('Y-m-d'))return null;
 return ['title'=>$title,'url'=>$url,'source'=>$source,'otaTopic'=>'chiikawa','manual'=>true,
  'dateFacts'=>['announced'=>$announced],'schedule'=>'実施日・対象条件は公式ページで確認'];
}
// A dated heading must be substantiated by a full, consistent calendar date in its own article.
// Publication date is never substituted for the start, and a first wave is not an overall end.
function chii_more_event_context(array $row,string $body):array{
 $title=mb_convert_kana($row['title'],'n','UTF-8');
 $body=mb_convert_kana($body,'n','UTF-8');
 if(!preg_match('/(\d{1,2})月\s*(\d{1,2})日\s*(?:[（(][^）)]{1,8}[）)])?\s*(?:〜|～|–)?/u',$title,$start))return $row;
 if(!preg_match('/開催|グリーティング|OPEN|オープン|入店予約実施|ノベルティ/iu',$title))return $row;
 $isAdmission=(bool)preg_match('/入店予約実施/u',$title);
 $mo=(int)$start[1];$day=(int)$start[2];$dates=[];
 preg_match_all('/(20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日/u',$body.' '.$title,$matches,PREG_SET_ORDER);
 foreach($matches as $m)if($mo===(int)$m[2]&&$day===(int)$m[3]&&checkdate($mo,$day,(int)$m[1])){
  $date=sprintf('%04d-%02d-%02d',$m[1],$mo,$day);
  if($date>=$row['dateFacts']['announced'])$dates[$date]=true;
 }
 if(count($dates)!==1)return $row;
 $date=array_key_first($dates);$end='';
 if(preg_match('/[～〜–]\s*(20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日/u',$title,$m)&&checkdate((int)$m[2],(int)$m[3],(int)$m[1])){
  $last=sprintf('%04d-%02d-%02d',$m[1],$m[2],$m[3]);
  if($last>=$date)$end=$last;
 }
 $row['dateFacts']['event_start']=$date;
 if($end)$row['dateFacts']['event_end']=$end;
 $name=$isAdmission?'入店予約対象日':(preg_match('/OPEN|オープン/iu',$title)?'オープン':'開催'.($end?'期間':'開始'));
 $row['schedule']=$name.'：'.str_replace('-','/',$date).($end?'〜'.str_replace('-','/',$end):'');
 return $row;
}
function chii_more_park_rows(string $html,DateTimeImmutable $now):array{
 $x=news_doc($html);
 $cards=$x->query('//*[starts-with(@class,"news_newsItem__")]');
 if(!$cards||!$cards->length)throw new RuntimeException('ちいかわパークの公式ニュース一覧を確認できませんでした。');
 $rows=[];$recognized=0;
 foreach($cards as $card){
  $a=$x->query('.//a[starts-with(@class,"news_newsItemLink__")]', $card)->item(0);
  if(!$a instanceof DOMElement)continue;
  $url=chii_more_event_url('chiikawapark',$a->getAttribute('href'));
  $date=chii_more_event_iso(news_text($x->query('.//*[starts-with(@class,"news_newsItemDate__")]', $card)->item(0)));
  if(!$url||!$date)continue;
  $recognized++;
  $row=chii_more_event_base(news_text($a),$url,'ちいかわパーク',$date,$now);
  if($row)$rows[$url]=$row;
 }
 if(!$recognized)throw new RuntimeException('ちいかわパークの記事と掲載日を確認できませんでした。');
 return array_slice(array_values($rows),0,12);
}
function chii_more_mogu_rows(string $xml,DateTimeImmutable $now):array{
 $doc=new DOMDocument();
 if(!$doc->loadXML($xml,LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING)||$doc->doctype)throw new RuntimeException('もぐもぐ本舗の公式RSSを確認できませんでした。');
 $x=new DOMXPath($doc);
 $entries=$x->query('/rss/channel/item');$rows=[];$recognized=0;
 if(!$entries||!$entries->length)throw new RuntimeException('もぐもぐ本舗の記事を確認できませんでした。');
 foreach($entries as $item){
  $url=chii_more_event_url('mogumogu',news_text($x->query('./link',$item)->item(0)));
  $raw=news_text($x->query('./pubDate',$item)->item(0));
  $timestamp=$raw!==''?strtotime($raw):false;
  if(!$url||$timestamp===false)continue;
  $date=(new DateTimeImmutable('@'.$timestamp))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
  $recognized++;
  $row=chii_more_event_base(news_text($x->query('./title',$item)->item(0)),$url,'ちいかわもぐもぐ本舗',$date,$now);
  if(!$row)continue;
  $html=$x->query('./*[local-name()="encoded"]',$item)->item(0);
  $body=$html?html_entity_decode(strip_tags(preg_replace('~<[^/>]*>~',' $0',$html->textContent)??''),ENT_QUOTES|ENT_HTML5,'UTF-8'):'';
  $rows[$url]=chii_more_event_context($row,$body);
 }
 if(!$recognized)throw new RuntimeException('もぐもぐ本舗の記事と掲載日を確認できませんでした。');
 return array_slice(array_values($rows),0,12);
}
function chii_more_event_list(string $source):array{
 $url=chii_more_event_urls()[$source];
 $now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 $rows=[];$failed=[];
 try{
  $html=news_fetch($url);
  $rows=$source==='mogumogu'?chii_more_mogu_rows($html,$now):chii_more_park_rows($html,$now);
  if($source==='chiikawapark'){
   $details=[];$indexes=[];
   foreach($rows as $i=>$row){
    if(count($details)>=4)break;
    if(!preg_match('/\d{1,2}月\s*\d{1,2}日.*(?:開催|グリーティング|登場)/u',$row['title']))continue;
    $details[]=['url'=>$row['url'],'kind'=>'html'];$indexes[]=$i;
   }
   if($details)foreach(news_fetch_feeds($details) as $i=>$body){
    if(!is_string($body))continue; // The listing's publication date remains valid.
    $x=news_doc($body);
    $main=$x->query('//main')->item(0);
    if($main)$rows[$indexes[$i]]=chii_more_event_context($rows[$indexes[$i]],news_text($main));
   }
  }
 }catch(RuntimeException){$failed[]=parse_url($url,PHP_URL_HOST);}
 return ['items'=>$rows,'failed'=>$failed,'fetchedAt'=>gmdate('c')];
}
function chii_extra_chiikawapark_list():array{return chii_more_event_list('chiikawapark');}
function chii_extra_mogumogu_list():array{return chii_more_event_list('mogumogu');}
