<?php
declare(strict_types=1);

const CHII_MARUI_MIZONOKUCHI_FEED='https://www.0101.co.jp/contents2/storenews/078/store_article_list.json';
function chii_marui_day(string $s):string{
 if(!preg_match('/^(20[0-9]{2})([0-9]{2})([0-9]{2})$/D',$s,$m)||!checkdate((int)$m[2],(int)$m[3],(int)$m[1]))return '';
 return $m[1].'-'.$m[2].'-'.$m[3];
}
function chii_marui_rows(string $json,DateTimeImmutable $now):array{
 $data=json_decode($json,true,32);
 $articles=$data['store_article_list']['store_article']??null;
 if(!is_array($articles)||count($articles)>200)throw new RuntimeException('Marui official event list not recognized');
 if(!array_is_list($articles))$articles=[$articles];
 $now=$now->setTimezone(new DateTimeZone('Asia/Tokyo'));
 $today=$now->format('Y-m-d');$horizon=$now->modify('+90 days')->format('Y-m-d');$rows=[];
 foreach($articles as $a){
  if(!is_array($a)||($a['store_article_class']??'')!=='01'||($a['web_post_flag']??'')!=='1'||($a['article_list_hide_flag']??'')!=='0')continue;
  $id=$a['store_article_seq']??'';$title=trim(html_entity_decode(strip_tags((string)($a['title']??'')),ENT_QUOTES|ENT_HTML5,'UTF-8'));
  if(!is_string($id)||!preg_match('/^[1-9][0-9]{0,8}$/D',$id)||!preg_match('/^ちいかわ\s*POP\s*UP\s*STORE$/iu',$title)||ota_excluded($title)||ota_game_title($title))continue;
  $start=chii_marui_day((string)($a['pln_implmnttn_st_date']??''));$end=chii_marui_day((string)($a['pln_implmnttn_ed_date']??''));
  if(!$start||!$end||$end<$start||$end<$today||$start>$horizon)continue;
  $webStart=chii_marui_day((string)($a['start_date']??''));$webEnd=(string)($a['end_date']??'');
  if(!$webStart||$webStart>$today||($webEnd!=='99991231'&&chii_marui_day($webEnd)<$today))continue;
  $url=chii_url('marui_events','https://www.0101.co.jp/078/event/detail.html?article_seq='.$id.'&article_type=sto');
  if(!$url)continue;
  $row=['url'=>$url,'title'=>$title.'（マルイファミリー溝口）','source'=>'マルイ催事','otaTopic'=>'chiikawa','manual'=>true,
   'dateFacts'=>['event_start'=>$start,'event_end'=>$end],
   'schedule'=>'開催期間：'.str_replace('-','/',$start).'〜'.str_replace('-','/',$end).'（休業日・整理券は公式案内へ）'];
  $p=$a['main_img']??'';
  if(is_string($p)&&str_starts_with($p,'/contents2/storenews/078/')){
   $image='https://www.0101.co.jp'.$p;
   if(chii_extra_image('marui_events',$image)){$row['image']=$image;$row['images']=[$image];}
  }
  $rows[$url]=$row;
 }
 return array_slice(array_values($rows),0,12);
}
function chii_extra_marui_events_list():array{
 $items=[];$failed=[];
 try{
  $now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
  $items=chii_marui_rows(news_fetch(CHII_MARUI_MIZONOKUCHI_FEED),$now);
 }catch(RuntimeException){$failed=['marui-mizonokuchi-catalog'];}
 return ['items'=>$items,'failed'=>$failed,'fetchedAt'=>gmdate('c')];
}
