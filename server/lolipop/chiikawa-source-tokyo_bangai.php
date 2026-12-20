<?php
declare(strict_types=1);

// First-party monthly venue cards. Use only the exact EVENT heading/range on
// the same card. An event date is never an entry-ticket or application date.
function chii_tokyo_bangai_day(string $raw):string{
 if(!preg_match('/^(20\d{2})\.(\d{2})\.(\d{2})\.(mon|tue|wed|thu|fri|sat|sun)$/D',trim($raw),$m))return '';
 if(!checkdate((int)$m[2],(int)$m[3],(int)$m[1]))return '';
 $day=$m[1].'-'.$m[2].'-'.$m[3];
 return strtolower((new DateTimeImmutable($day,new DateTimeZone('Asia/Tokyo')))->format('D'))===$m[4]?$day:'';
}
function chii_tokyo_bangai_rows(string $body,DateTimeImmutable $now):array{
 $doc=news_doc($body);$rows=[];$invalid=false;
 $list=$doc->query('//main//ul[contains(concat(" ",normalize-space(@class)," ")," event-list ")]');
 if(!$list||!$list->length)throw new RuntimeException('Tokyo Station First Avenue calendar not recognized');
 $cards=$doc->query('//main//ul[contains(concat(" ",normalize-space(@class)," ")," event-list ")]/li/a[@href]');
 foreach($cards as $card){
  $title=news_text($doc->query('.//p[contains(concat(" ",normalize-space(@class)," ")," txt01 ")]',$card)->item(0));
  $tag=news_text($doc->query('.//*[contains(concat(" ",normalize-space(@class)," ")," tag ")]',$card)->item(0));
  if($tag!=='EVENT'||!ota_topic($title)||ota_excluded($title)||ota_game_title($title)||mb_strlen($title)>130||preg_match('/終了|開催中止|延期/u',$title))continue;
  if(!preg_match('~^detail/(index_cd-[0-9]{6}\.html)$~D',$card->getAttribute('href'),$m)){$invalid=true;continue;}
  $url='https://www.tokyoeki-1bangai.co.jp/event/detail/'.$m[1];
  $start=chii_tokyo_bangai_day(news_text($doc->query('.//span[contains(concat(" ",normalize-space(@class)," ")," start ")]',$card)->item(0)));
  $endNode=$doc->query('.//span[contains(concat(" ",normalize-space(@class)," ")," end ")]',$card)->item(0);
  $end=$endNode?chii_tokyo_bangai_day(news_text($endNode)):$start;
  if(!$start||!$end||$start>$end){$invalid=true;continue;}
  if($end<$now->format('Y-m-d')||$start>$now->modify('+60 days')->format('Y-m-d'))continue;
  $location=news_text($doc->query('.//p[contains(concat(" ",normalize-space(@class)," ")," txt03 ")]',$card)->item(0));
  if($location&&!preg_match('/東京駅一番街|東京キャラクターストリート/u',$location))$location='';
  $facts=['event_start'=>$start,'event_end'=>$end];
  $rows[$url]=['url'=>$url,'title'=>$title,'source'=>'東京駅一番街','otaTopic'=>'chiikawa','manual'=>true,'dateFacts'=>$facts,
   'schedule'=>chii_event_schedule($facts).($location&&mb_strlen($location)<=70?' ・ 会場：'.$location:'')];
 }
 return ['items'=>array_slice(array_values($rows),0,20),'failed'=>$invalid?['venue-card']:[]];
}
function chii_extra_tokyo_bangai_list():array{
 $now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 $url='https://www.tokyoeki-1bangai.co.jp/event/index_yearmonth-'.$now->format('Ym').'.html';
 return chii_tokyo_bangai_rows(news_fetch($url),$now)+['fetchedAt'=>gmdate('c')];
}
