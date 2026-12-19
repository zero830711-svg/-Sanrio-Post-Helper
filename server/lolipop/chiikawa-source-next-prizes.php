<?php
declare(strict_types=1);

const CHII_GIGO_PRIZE_SEARCH='https://www.gigo.co.jp/search?q=%E3%81%A1%E3%81%84%E3%81%8B%E3%82%8F';
const CHII_GIGO_PRIZE_UPCOMING='https://www.gigo.co.jp/prizes?filter=upcoming';

function chii_next_prizes_title(string $title): bool {
 return ota_topic($title)==='chiikawa' && !ota_excluded($title) && !ota_game_title($title) && mb_strlen($title)<=180;
}
function chii_next_prizes_stamp(string $raw): string {
 if (!preg_match('/^(20\d{2})[-.](\d{1,2})[-.](\d{1,2})$/D',$raw,$m)) return '';
 return checkdate((int)$m[2],(int)$m[3],(int)$m[1])?sprintf('%04d-%02d-%02d',(int)$m[1],(int)$m[2],(int)$m[3]):'';
}
function chii_next_prizes_result(array $items,array $failed=[]): array {
 $floor=(new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo')))->modify('-60 days')->format('Y-m-d');
 $items=array_values(array_filter($items,static fn($r)=>($r['dateFacts']['appearance']??$floor)>=$floor));
 usort($items,static fn($a,$b)=>strcmp($b['dateFacts']['appearance']??'', $a['dateFacts']['appearance']??''));
 return ['items'=>array_slice($items,0,18),'failed'=>array_values(array_unique($failed)),'fetchedAt'=>gmdate('c')];
}
function chii_gigo_prize_rows(string $html,bool $search=false): array {
 $x=news_doc($html);
 $grid='//ul[contains(concat(" ",normalize-space(@class)," ")," content-card-grid ")]';
 $root=$search?$x->query('//section[@id="contents"]')->item(0):$x->query($grid)->item(0);
 if (!$root) throw new RuntimeException('GiGOの公式景品一覧を確認できませんでした。');
 $rows=[];
 foreach ($x->query(($search?'.'.$grid:'.').'/li/a[h3]', $root) as $a) {
  $path=$a->getAttribute('href');
  if (!preg_match('~^/prizes/([a-z0-9-]{3,90})$~D',$path,$code)) continue;
  $title=news_text($x->query('./h3',$a)->item(0));
  if (!chii_next_prizes_title($title)) continue;
  $raw=news_text($x->query('./span[following-sibling::h3][1]',$a)->item(0));
  $date=preg_match('/^(20\d{2}\.\d{1,2}\.\d{1,2})(?:[（(][月火水木金土日][）)])?\s*[〜～]$/uD',$raw,$m)?chii_next_prizes_stamp($m[1]):'';
  $url='https://www.gigo.co.jp'.$path;
  $row=['url'=>$url,'title'=>$title,'source'=>'GiGO','otaTopic'=>'chiikawa','manual'=>true,'date'=>'','schedule'=>'GiGOのプライズ'.($raw?'（展開予定：'.$raw.'）':'（展開時期は要確認）'),'dateFacts'=>$date?['appearance'=>$date]:[]];
  $img=news_text($x->query('./img/@src',$a)->item(0));
  if (preg_match('~^https://assets\.gigo\.co\.jp/img/prizes/(?:[0-9]{4}/)?'.preg_quote($code[1],'~').'\.(?:jpg|jpeg|png|webp)$~iD',$img)) $row['image']=$img;
  $rows[$url]=$row;
 }
 return array_values($rows);
}
function chii_extra_gigo_list(): array {
 $items=[];$failed=[];
 $urls=[CHII_GIGO_PRIZE_SEARCH,CHII_GIGO_PRIZE_UPCOMING];
 $bodies=news_fetch_feeds(array_map(static fn($url)=>['url'=>$url,'kind'=>'html'],$urls));
 foreach ($urls as $i=>$url) {
  try {
   if (!is_string($bodies[$i]??null)) throw new RuntimeException();
   foreach (chii_gigo_prize_rows($bodies[$i],$i===0) as $row) $items[$row['url']]=$row;
  } catch (RuntimeException $e) {
   $failed[]=$i===0?'GiGO公式検索':'GiGO登場予定';
  }
 }
 if (count($failed)===count($urls)) throw new RuntimeException('GiGOの公式景品情報を取得できませんでした。');
 return chii_next_prizes_result($items,$failed);
}

const CHII_SEGA_PRIZE_INDEX='https://segaplaza.jp/jsons/search-db.json';
const CHII_SEGA_PRIZE_DATES='https://segaplaza.jp/jsons/search-db2.json';

function chii_sega_prize_rows(string $catalog,string $dates): array {
 $data=json_decode($catalog,true,512,JSON_THROW_ON_ERROR);
 $dateData=json_decode($dates,true,512,JSON_THROW_ON_ERROR);
 if (!is_array($data['prize']??null) || !array_is_list($data['prize']) || !is_array($dateData['prize']??null))
  throw new RuntimeException('セガプラザの公式景品一覧を確認できませんでした。');
 $floor=(new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo')))->modify('-60 days')->format('Y-m');
 $rows=[];
 foreach ($data['prize'] as $entry) {
  if (!is_array($entry) || ($entry[5]??'')!=='chiikawa') continue;
  $id=(string)($entry[0]??'');$title=trim((string)($entry[1]??''));
  $raw=(string)($dateData['prize'][$id][0]??'');
  if (!preg_match('/^[A-Z][0-9]{5,8}$/D',$id) || !chii_next_prizes_title($title)) continue;
  if (preg_match('/^20\d{2}-(?:0[1-9]|1[0-2])(?:-|$)/D',$raw) && substr($raw,0,7)<$floor) continue;
  $date=chii_next_prizes_stamp($raw);
  $schedule='セガのプライズ（登場時期は要確認）';
  if (preg_match('/^(20\d{2})-(0[1-9]|1[0-2])(?:-(上旬|中旬|下旬))?$/uD',$raw,$m)) $schedule='セガのプライズ：'.$m[1].'年'.(int)$m[2].'月'.($m[3]??'').'登場予定';
  $url='https://segaplaza.jp/prize/'.$id.'/';
  $rows[$url]=['url'=>$url,'title'=>$title,'source'=>'セガプラザ','otaTopic'=>'chiikawa','manual'=>true,'date'=>'','schedule'=>$schedule,'dateFacts'=>[], '_catalogAppearance'=>$date];
 }
 $rows=array_values($rows);
 usort($rows,static fn($a,$b)=>strcmp($b['_catalogAppearance'],$a['_catalogAppearance']));
 return array_slice($rows,0,18);
}
function chii_sega_prize_detail(string $html,array $row): ?array {
 if (!preg_match('~^https://segaplaza\.jp/prize/([A-Z][0-9]{5,8})/$~D',$row['url'],$id)) return null;
 $x=news_doc($html);
 $match=false;
 foreach ($x->query('//script[@type="application/ld+json"]') as $script) {
  $object=json_decode((string)$script->textContent,true);
  if (!is_array($object) || ($object['@type']??'')!=='Product' || ($object['@id']??'')!==$row['url']) continue;
  $normalize=static fn(string $s):string=>preg_replace('/\s+/u',' ',trim($s))??'';
  if ($normalize((string)($object['name']??''))===$normalize($row['title'])) {$match=true;break;}
 }
 if (!$match) return null;
 $expected=$row['_catalogAppearance']??'';
 unset($row['_catalogAppearance']);
 if ($expected!=='') {
  foreach ($x->query('//span[contains(concat(" ",normalize-space(@class)," ")," dateSuffix ")]') as $suffix) {
   $tag=$suffix->parentNode->parentNode;
   if (!$tag instanceof DOMElement || chii_next_prizes_stamp($tag->getAttribute('data-type'))!==$expected || news_text($suffix)!=='より順次登場') continue;
   $date=news_text($x->query('./preceding-sibling::span[1]',$suffix)->item(0));
   if (!preg_match('/^(20\d{2})年(\d{1,2})月(\d{1,2})日$/uD',$date,$m) || chii_next_prizes_stamp($m[1].'-'.$m[2].'-'.$m[3])!==$expected) continue;
   $row['dateFacts']['appearance']=$expected;
   $row['schedule']='セガのプライズ：'.$date.'より順次登場';
   break;
  }
 }
 $image=news_text($x->query('//meta[@property="og:image"]/@content')->item(0));
 $safe=preg_quote($id[1],'~');
 if (preg_match('~^https://segaplaza\.jp/images-v3/prize/'.$safe.'_[0-9a-f]+/(?:large|small)/'.$safe.'_[0-9]+\.(?:jpg|jpeg|png|webp)$~iD',$image)) $row['image']=$image;
 return $row;
}
function chii_extra_sega_list(): array {
 $rows=chii_sega_prize_rows(news_fetch(CHII_SEGA_PRIZE_INDEX,5500000),news_fetch(CHII_SEGA_PRIZE_DATES,2400000));
 $items=[];$failed=[];
 $bodies=news_fetch_feeds(array_map(static fn($r)=>['url'=>$r['url'],'kind'=>'html'],$rows));
 foreach ($rows as $i=>$row) {
  $verified=is_string($bodies[$i]??null)?chii_sega_prize_detail($bodies[$i],$row):null;
  if ($verified) $items[]=$verified;
  else $failed[]='セガプラザ商品詳細';
 }
 return chii_next_prizes_result($items,$failed);
}
