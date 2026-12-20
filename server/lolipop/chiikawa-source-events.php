<?php
declare(strict_types=1);

// Chiikawa-only official event sources; no endpoint or publication side effects.
function chii_event_dates(string $s): array {
 $s=mb_convert_kana($s,'n','UTF-8');
 $d='(20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日';
 $md='(\d{1,2})月\s*(\d{1,2})日';
 if(!preg_match('~'.$d.'(?:\s*[（(][^）)]{1,8}[）)])?(?:\s*(?:[0-2]?\d:[0-5]\d)?\s*[～〜–]\s*(?:(20\d{2})年\s*)?'.$md.')?~u',$s,$m))return [];
 $y=(int)$m[1];$mo=(int)$m[2];$da=(int)$m[3];
 if(!checkdate($mo,$da,$y))return [];
 $start=sprintf('%04d-%02d-%02d',$y,$mo,$da);
 $out=['event_start'=>$start];
 if(isset($m[6])){
  $ey=$m[4]===''?$y:(int)$m[4];$em=(int)$m[5];$ed=(int)$m[6];
  if(!checkdate($em,$ed,$ey))return [];
  $end=sprintf('%04d-%02d-%02d',$ey,$em,$ed);
  if($end<$start)return [];
  $out['event_end']=$end;
 }elseif(preg_match('~[～〜–]\s*(?:20\d{2}年)?\s*\d~u',substr($s,strpos($s,$m[0])+strlen($m[0]))))return [];
 return $out;
}
function chii_event_current(array $f, DateTimeImmutable $now):bool{
 $today=$now->format('Y-m-d');
 return ($f['event_start']??'')!==''&&$f['event_start']<=$now->modify('+100 days')->format('Y-m-d')&&
   (isset($f['event_end'])?$f['event_end']>=$today:$f['event_start']>=$now->modify('-30 days')->format('Y-m-d'));
}
function chii_event_schedule(array $f):string{
 return '開催'.(isset($f['event_end'])?'期間':'開始').'：'.str_replace('-','/',$f['event_start']).
  (isset($f['event_end'])?'〜'.str_replace('-','/',$f['event_end']):'');
}
function chii_info_event_url(string $s):string{
 $s=trim($s);
 if(preg_match('~^(?:https://chiikawa-info\.jp/|\./|/)?(p[0-9]{2}/[A-Za-z0-9_-]+/)(?:index\.html)?$~D',$s,$m))return 'https://chiikawa-info.jp/'.$m[1].'index.html';
 return '';
}
function chii_extra_info_rows(string $html,DateTimeImmutable $now):array{
 $x=news_doc($html);$rows=[];$structured=false;
 foreach($x->query('//a[@href]') as $a){
  $url=chii_info_event_url($a->getAttribute('href'));if(!$url||isset($rows[$url]))continue;
  $h=$x->query('.//h2|.//h3|.//h4',$a)->item(0)?:$x->query('ancestor::*[self::h2 or self::h3 or self::h4][1]',$a)->item(0);
  $title=news_text($h?:$a);
  if(!$title||mb_strlen($title)>130||!ota_topic($title))continue;
  if(!preg_match('/POP\s*UP|ポップアップ|まじかる|ちいかわらんど|ちいかわクリニック|催事|イベント/iu',$title))continue;
  $structured=true;
  if(preg_match('/終了|中止|延期/u',$title)||ota_excluded($title)||ota_game_title($title))continue;
  // A containing card must have exactly one distinct official detail URL; never borrow an adjacent card's date.
  for($n=$a,$i=0;$n instanceof DOMElement&&$i<5;$n=$n->parentNode,$i++){
   $links=[$url=>true];
   foreach($x->query('.//a[@href]',$n) as $other){$u=chii_info_event_url($other->getAttribute('href'));if($u)$links[$u]=true;}
   if(count($links)!==1)break;
   $txt=news_text($n);
   if(mb_strlen($txt)>400)break;
   if(preg_match('/終了|中止|延期/u',$txt))break;
   $f=chii_event_dates($txt);
   if(!$f)continue;
   // Ensure no parent card combines different rounds or dates.
   preg_match_all('/20\d{2}年\s*\d{1,2}月\s*\d{1,2}日/u',$txt,$matches);
   if(count(array_unique($matches[0]))>(isset($f['event_end'])?2:1))break;
   if(chii_event_current($f,$now))$rows[$url]=['url'=>$url,'title'=>$title,'source'=>'ちいかわインフォ','otaTopic'=>'chiikawa','manual'=>true,'dateFacts'=>$f,'schedule'=>chii_event_schedule($f)];
   break;
  }
 }
 if(!$structured)throw new RuntimeException('ちいかわインフォのイベント一覧を確認できませんでした。');
 return array_values($rows);
}
function chii_extra_info_list():array{
 $urls=['https://chiikawa-info.jp/pus.html','https://chiikawa-info.jp/ck_land.html','https://chiikawa-info.jp/ck_pocket.html'];
 $feed=news_fetch_feeds(array_map(static fn($url)=>['url'=>$url,'kind'=>'html'],$urls));
 $rows=[];$failed=[];$now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 foreach($urls as $i=>$url){
  try{if(!is_string($feed[$i]??null))throw new RuntimeException('unavailable');foreach(chii_extra_info_rows($feed[$i],$now) as $row)$rows[$row['url']]=$row;}
  catch(RuntimeException $e){$failed[]=basename($url);}
 }
 $rows=array_slice(array_values($rows),0,32);
 foreach(array_chunk($rows,8,true) as $batch){
  $indexes=array_keys($batch);
  foreach(news_fetch_feeds(array_values(array_map(static fn($row)=>['url'=>$row['url'],'kind'=>'html'],$batch))) as $i=>$body)
   if(is_string($body))$rows[$indexes[$i]]=chii_with_event_photos($rows[$indexes[$i]],'info',$body);
 }
 return ['items'=>$rows,'failed'=>$failed,'fetchedAt'=>gmdate('c')];
}
function chii_sej_campaign_url(string $s):string{
 return preg_match('~^(?:https://www\.sej\.co\.jp)?(/cmp/[a-z0-9][a-z0-9_-]{1,48}\.html)$~D',trim($s),$m)?'https://www.sej.co.jp'.$m[1]:'';
}
function chii_extra_seven_links(string $html):array{
 $x=news_doc($html);$urls=[];
 $as=$x->query('//ul[contains(concat(" ",normalize-space(@class)," ")," link-img-list ")]//a[@href] | //*[contains(concat(" ",normalize-space(@class)," ")," p-mv__slide ")]//a[@href]');
 if(!$as||!$as->length)throw new RuntimeException('セブン‐イレブンのキャンペーン一覧を確認できませんでした。');
 foreach($as as $a){
  $u=chii_sej_campaign_url($a->getAttribute('href'));if(!$u)continue;
  $tag=$x->query('.//img/@alt',$a)->item(0);
  $label=trim(news_text($a).' '.news_text($tag));
  if(ota_topic($label)&&!ota_excluded($label)&&!ota_game_title($label))$urls[$u]=true;
 }
 return array_slice(array_keys($urls),0,12);
}
function chii_extra_seven_row(string $html,string $url,DateTimeImmutable $now):?array{
 $x=news_doc($html);
 $title=news_text($x->query('//title')->item(0));
 $title=trim(preg_replace('/[｜|]\s*セブン.{0,2}イレブン.*$/u','',$title)??'');
 if(!$title||!ota_topic($title)||ota_excluded($title)||ota_game_title($title)||preg_match('/開催中止|実施中止/u',$title))throw new RuntimeException('公式キャンペーンの見出しを確認できませんでした。');
 $terms=[];$liveTerms=[];$f=[];
 foreach($x->query('//*[contains(concat(" ",normalize-space(@class)," ")," term__ttl ")]') as $n){
  $label=news_text($n);if(!in_array($label,['実施期間','対象期間','開催期間'],true))continue;
  $detail=$x->query('following-sibling::*[1]',$n)->item(0);
  if(!($detail instanceof DOMElement))continue;
  $val=news_text($detail);
  if(!$val||mb_strlen($val)>150||preg_match('/終了|中止|延期/u',$val))continue;
  $terms[$val]=true;
  $dates=chii_event_dates($val);
  if($dates&&chii_event_current($dates,$now))$liveTerms[$val]=$dates;
 }
 // An overview can advertise several promotions. No single event date is asserted in that case.
 // The official campaign index supplies a current listing, not a publication date.
 $schedule='開催期間・対象条件は公式ページで確認';
 if(count($terms)===1&&count($liveTerms)===1){$f=array_values($liveTerms)[0];$schedule=chii_event_schedule($f);}
 $row=['url'=>$url,'title'=>$title,'source'=>'セブン‐イレブン','otaTopic'=>'chiikawa','manual'=>true,'schedule'=>$schedule];
 if($f)$row['dateFacts']=$f;
 $images=chii_seven_campaign_photos($x,$url);if($images){$row['image']=$images[0];$row['images']=$images;}
 return $row;
}
const CHII_SEJ_EHOMAKI='https://www.sej.co.jp/products/ehomaki.html';
// This campaign URL is reused annually. Only the 2027 Chiikawa collaboration is supported.
function chii_sej_ehomaki_row(string $html,DateTimeImmutable $now):?array{
 $x=news_doc($html);
 $title=news_text($x->query('//title')->item(0));
 if(!str_contains($title,'恵方巻'))throw new RuntimeException('恵方巻の公式ページを確認できませんでした。');
 if(!preg_match('/2027年.{0,44}恵方巻/u',$title))return null;
 $region=$x->query('//section[contains(concat(" ",normalize-space(@class)," ")," yoyaku-kikan ")]')->item(0);
 if(!$region)throw new RuntimeException('予約期間の表示を確認できませんでした。');
 $start=[];$end=[];
 foreach(['店頭ご予約期間','7NOWご予約期間'] as $channel){
  $label=$x->query('.//dt[normalize-space(.)="'.$channel.'"]',$region);
  if($label->length!==1)throw new RuntimeException('予約経路が不明です。');
  $v=news_text($x->query('following-sibling::dd[1]',$label->item(0))->item(0));
  if(!preg_match('/^(2026)年(\d{1,2})月(\d{1,2})日\s*[（(][月火水木金土日][）)]\s*([01]\d|2[0-3]):([0-5]\d)\s*[～〜]\s*(2027)年(\d{1,2})月(\d{1,2})日/u',$v,$m))throw new RuntimeException('予約開始日時を確認できませんでした。');
  $d=chii_iso_date((int)$m[1],(int)$m[2],(int)$m[3]);$e=chii_iso_date((int)$m[6],(int)$m[7],(int)$m[8]);
  if(!$d||!$e||$d>=$e)throw new RuntimeException('予約期間が不正です。');
  $start[]=$d.'T'.$m[4].':'.$m[5];$end[]=$e;
 }
 if($start[0]!==$start[1])throw new RuntimeException('予約経路ごとの開始日時が違います。');
 $today=$now->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
 if($today>max($end))return null;
 $pickup=[];$photos=[];$prices=[];
 $pickMap=['ちいかわサラダ恵方巻'=>['サラダ','salad'],'ちいかわ海老カツタルタル恵方巻'=>['海老カツ','seafood-cutlet']];
 foreach($pickMap as $name=>[$short,$slug]){
  $h=$x->query('//*[@id="ehomaki"]//h3[normalize-space(.)="'.$name.'"]');
  if($h->length===0&&count($prices)===0)continue;
  if($h->length!==1)throw new RuntimeException('ちいかわ商品の表示が不明です。');
  $card=$x->query('ancestor::li[contains(concat(" ",normalize-space(@class)," ")," item ")][1]',$h->item(0))->item(0);
  if(!$card)throw new RuntimeException('商品詳細がありません。');
  $price=news_text($x->query('.//*[contains(concat(" ",normalize-space(@class)," ")," item_price ")]/dd',$card)->item(0));
  if(!preg_match('/税込\s*([1-9][0-9]{0,3}\.[0-9]{2})円/u',$price,$p))throw new RuntimeException('税込価格が不明です。');
  $prices[]=$short.$p[1].'円';
  $range=news_text($x->query('.//table[thead//th[normalize-space(.)="受取期間"]]/tbody//td',$card)->item(0));
  if(!preg_match('/^(2027)年(\d{1,2})月(\d{1,2})日\s*[（(][月火水木金土日][）)]\s*[～〜]\s*(?:(2027)年)?(\d{1,2})月(\d{1,2})日\s*[（(][月火水木金土日][）)]$/u',$range,$r))throw new RuntimeException('商品受取期間が不明です。');
  $a=chii_iso_date((int)$r[1],(int)$r[2],(int)$r[3]);$b=chii_iso_date((int)($r[4]?:$r[1]),(int)$r[5],(int)$r[6]);
  if(!$a||!$b||$a>$b||$a<max($end))throw new RuntimeException('受取期間が不正です。');
  $pickup[]=[(int)$r[2].'/'.(int)$r[3],(int)$r[5].'/'.(int)$r[6]];
  $path='/library/contents/products/ehomaki2027/img/items/'.$slug.'-no-text.jpg';
  if($x->query('.//img[@src="'.$path.'"]',$card)->length)$photos[]='https://www.sej.co.jp'.$path;
 }
 if(!$prices)return null;
 if(count($prices)!==count($pickMap)||$pickup[0]!==$pickup[1])throw new RuntimeException('ちいかわ対象商品の情報がそろっていません。');
 [$day,$clock]=explode('T',$start[0]);
 $schedule='店頭・7NOW予約開始：'.str_replace('-','/',$day).' '.$clock.'／受取：'.implode('〜',$pickup[0]).'／'.implode('・',$prices).'（税込）';
 $row=['url'=>CHII_SEJ_EHOMAKI,'title'=>'セブンのちいかわ恵方巻','source'=>'セブン‐イレブン','otaTopic'=>'chiikawa','manual'=>true,'schedule'=>$schedule,'dateFacts'=>['reservation'=>$day]];
 if($photos){$row['image']=$photos[0];$row['images']=$photos;}
 return $row;
}
function chii_extra_seven_list():array{
 $failed=[];$rows=[];$now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 $sources=news_fetch_feeds([['url'=>'https://www.sej.co.jp/cmp/','kind'=>'html'],['url'=>CHII_SEJ_EHOMAKI,'kind'=>'html']]);
 try{
  if(!is_string($sources[1]??null))throw new RuntimeException('unavailable');
  $season=chii_sej_ehomaki_row($sources[1],$now);if($season)$rows[]=$season;
 }catch(RuntimeException $e){$failed[]='ehomaki';}
 try{
  $index=$sources[0]??null;
  if(!is_string($index))throw new RuntimeException('unavailable');
  $urls=chii_extra_seven_links($index);
 }catch(RuntimeException $e){$urls=[];$failed[]='cmp';}
 if($urls)$pages=news_fetch_feeds(array_map(static fn($url)=>['url'=>$url,'kind'=>'html'],$urls));
 foreach($urls as $i=>$url){
  try{if(!is_string($pages[$i]??null))throw new RuntimeException('unavailable');$row=chii_extra_seven_row($pages[$i],$url,$now);if($row)$rows[]=$row;}
  catch(RuntimeException $e){$failed[]=basename($url);}
 }
 return ['items'=>$rows,'failed'=>$failed,'fetchedAt'=>gmdate('c')];
}
