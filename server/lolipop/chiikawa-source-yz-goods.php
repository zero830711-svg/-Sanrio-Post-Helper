<?php
declare(strict_types=1);

const CHII_YZ_GOODS_URL='https://yz-store.com/pages/9090-chiikawa';

// Read the official online-sale table, not the separate in-person / apparel schedules.
function chii_yz_jp_day(array $m):string{
 $day=chii_iso_date((int)$m[1],(int)$m[2],(int)$m[3]);
 if(!$day)return '';
 $weekday=['日','月','火','水','木','金','土'][(int)(new DateTimeImmutable($day,new DateTimeZone('Asia/Tokyo')))->format('w')];
 return $weekday===$m[4]?$day:'';
}
function chii_yz_goods_rows(string $body,DateTimeImmutable $now):array{
 if(!$body)throw new RuntimeException('YZ STORE not available');
 $xpath=news_doc($body);$headers=$xpath->query('//h1[contains(concat(" ",normalize-space(@class)," ")," cc9090-hero__title ")]');
 $online=$xpath->query('//*[@id="cc9090-online"]');
 $goods=$xpath->query('//*[@id="cc9090-items"]//h3[normalize-space(.)="GOODS"]');
 if($headers->length!==1||$online->length!==1||$goods->length!==1)throw new RuntimeException('YZ STORE goods layout not recognized');
 $title=news_text($headers->item(0));
 if(!preg_match('/^9090\s*[×x]\s*ちいかわ/u',$title)||ota_excluded($title)||ota_game_title($title)||mb_strlen($title)>90)throw new RuntimeException('YZ STORE campaign not recognized');
 if(preg_match('/中止|延期|終了しました|終了いたしました/u',$title))return [];
 $fields=[];$required=['発売日時'=>true,'販売方法'=>true,'受注期間'=>true];
 foreach($xpath->query('.//dt',$online->item(0)) as $dt){
  $key=news_text($dt);
  if(!isset($required[$key]))continue;
  if(isset($fields[$key]))throw new RuntimeException('YZ STORE duplicate field');
  $fields[$key]=news_text($xpath->query('following-sibling::dd[1]',$dt)->item(0));
 }
 if(!preg_match('/グッズ\s*[：:]\s*全商品受注販売(?:$|\s)/u',$fields['販売方法']??''))throw new RuntimeException('YZ STORE goods order method not verified');
 $jp='(20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日\s*[（(]([日月火水木金土])[）)]';
 $range='/^グッズ\s*[：:]\s*'.$jp.'\s*[〜～]\s*'.$jp.'$/u';
 if(!preg_match($range,$fields['受注期間']??'',$m))throw new RuntimeException('YZ STORE exact order period missing');
 $start=chii_yz_jp_day(array_slice($m,0,5));
 $end=chii_yz_jp_day(array_merge([''],array_slice($m,5,4)));
 if(!$start||!$end||$start>$end)throw new RuntimeException('YZ STORE invalid order period');
 if($end<$now->format('Y-m-d')||$start>$now->modify('+90 days')->format('Y-m-d'))return [];
 $hour='';
 if(preg_match('/^(20\d{2})\/(\d{1,2})\/(\d{1,2})\s*[（(]([日月火水木金土])[）)]\s*(午前|午後)?([0-2]?\d):([0-5]\d)\s*[〜～]\s*[（(]日本時間[）)]$/u',$fields['発売日時']??'',$o)&&chii_yz_jp_day($o)===$start){
  $h=(int)$o[6];
  if($o[5]!==''&&$h>=1&&$h<=12)$hour=sprintf(' %02d:%02d（日本時間）',$h%12+($o[5]==='午後'?12:0),(int)$o[7]);
  elseif($o[5]===''&&$h<24)$hour=sprintf(' %02d:%02d（日本時間）',$h,(int)$o[7]);
 }
 preg_match('/(第[一二三四五六七八九十0-9]+弾)/u',$title,$edition);
 return [[
  'url'=>CHII_YZ_GOODS_URL,'source'=>'YZ STORE（9090）',
  'title'=>'9090 × ちいかわ'.(isset($edition[1])?' '.$edition[1]:'').' オンライン受注グッズ',
  'otaTopic'=>'chiikawa','manual'=>true,'dateFacts'=>['reservation'=>$start],
  'schedule'=>'グッズ受注：'.str_replace('-','/',$start).$hour.'〜'.str_replace('-','/',$end).' ・ オンライン（詳細は公式）',
 ]];
}
function chii_extra_yz_goods_list():array{
 $now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 return ['items'=>chii_yz_goods_rows(news_fetch(CHII_YZ_GOODS_URL),$now),'failed'=>[],'fetchedAt'=>gmdate('c')];
}
