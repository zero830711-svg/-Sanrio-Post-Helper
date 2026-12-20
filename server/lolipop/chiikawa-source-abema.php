<?php
declare(strict_types=1);

const CHII_ABEMA_NEWS='https://contents-abema.com/chiikawa-christmas-market/news/';
const CHII_ABEMA_ORDERS=CHII_ABEMA_NEWS.'#goods-sellout-apology';
const CHII_ABEMA_GENERAL_SHOP='https://chiikawa-pocket-goods-store.com/';

function chii_abema_day(string $year,string $month,string $day,string $weekday):string{
 $parts=['日','月','火','水','木','金','土'];
 if(!checkdate((int)$month,(int)$day,(int)$year))return '';
 $value=sprintf('%04d-%02d-%02d',(int)$year,(int)$month,(int)$day);
 $dt=new DateTimeImmutable($value,new DateTimeZone('Asia/Tokyo'));
 return $parts[(int)$dt->format('w')]===$weekday?$value:'';
}

function chii_abema_rows(string $html,DateTimeImmutable $now):array{
 $doc=news_doc($html);
 $notices=$doc->query('//details[@id="goods-sellout-apology"]');
 if($notices->length!==1)throw new RuntimeException('Official made-to-order notice not found');
 $article=$notices->item(0);
 // This notice also contains ticket-holder and refund dates. Only the copy
 // between the public-sales and refunds headings belongs to public sales.
 $body=mb_convert_kana(news_text($article),'as','UTF-8');
 if(!preg_match('/②\s*すべてのお客様向け\s*(.*?)\s*2[．.]\s*チケットの払い戻しについて/u',$body,$section))throw new RuntimeException('Public sales section not recognized');
 $general=$section[1];
 if(!str_contains($general,'チケットをお持ちでないお客様')||!str_contains($general,'受注販売')||
    !str_contains($general,'ちいかわぽけっとグッズストア')||
    !str_contains($general,CHII_ABEMA_GENERAL_SHOP)||
    !preg_match('~▼受付期間\s+(20\d{2})年(\d{1,2})月(\d{1,2})日\(([月火水木金土日])\)\s*[〜～]\s*(20\d{2})年(\d{1,2})月(\d{1,2})日\(([月火水木金土日])\)\s+▼受注受付予定場所~u',$general,$dates))
  throw new RuntimeException('Public sales dates or channel not recognized');
 $start=chii_abema_day($dates[1],$dates[2],$dates[3],$dates[4]);
 $end=chii_abema_day($dates[5],$dates[6],$dates[7],$dates[8]);
 if(!$start||!$end||$end<$start||$end>gmdate('Y-m-d',strtotime($start.'T00:00:00Z')+31*86400))throw new RuntimeException('Invalid public sales dates');
 $day=$now->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
 if($day>$end)return ['items'=>[],'failed'=>[]];
 return ['items'=>[[
  'url'=>CHII_ABEMA_ORDERS,'title'=>'ちいかわクリスマスマーケット グッズの一般受注',
  'source'=>'ちいかわクリスマスマーケット','otaTopic'=>'chiikawa','manual'=>true,
  'dateFacts'=>['reservation'=>$start],'publicOrderEnd'=>$end,
  'schedule'=>sprintf('一般受注：%s〜%s（チケット不要）',str_replace('-','/',$start),str_replace('-','/',$end))
 ]],'failed'=>[]];
}

function chii_extra_abema_market_list():array{
 $now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 return chii_abema_rows(news_fetch(CHII_ABEMA_NEWS),$now)+['fetchedAt'=>gmdate('c')];
}

function chii_abema_current(array $item,int $now):bool{
 $end=$item['publicOrderEnd']??'';
 return is_string($end)&&preg_match('/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/D',$end)&&
  $end>=(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
}
