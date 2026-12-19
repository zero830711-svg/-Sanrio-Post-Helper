<?php
declare(strict_types=1);

const CHII_NAMCO_PRIZES = 'https://bandainamco-am.co.jp/game_center/prize/index.html?p=prize_info&q=%E3%81%A1%E3%81%84%E3%81%8B%E3%82%8F';
// The public catalogue GET used by Taito's PrizeNaviSearchCtrl.
const CHII_TAITO_PRIZES = 'https://www.taito.co.jp/api/PrizeNaviTagRelation/?tags=%E3%81%A1%E3%81%84%E3%81%8B%E3%82%8F&offset=0&limit=16';

function chii_prizes_title(string $title): bool {
 return ota_topic($title)==='chiikawa' && !ota_excluded($title) && !ota_game_title($title) && mb_strlen($title)<=180;
}
function chii_prizes_schedule_date(string $raw, string $yearMonth=''): string {
 $raw=mb_convert_kana($raw,'n','UTF-8');
 if (!preg_match('/^(?:(20\d{2})年\s*)?(\d{1,2})月\s*(\d{1,2})日(?:\s*[（(][月火水木金土日][）)])?\s*(?:[～〜~]|から|より)?\s*(?:順次\s*)?(?:入荷|登場)(?:予定)?[!！]?$/uD',trim($raw),$m)) return '';
 $mo=(int)$m[2];
 $y=(int)$m[1];
 if (!$y) {
  if (!preg_match('/^(20\d{2})(0[1-9]|1[0-2])$/D',$yearMonth,$ym) || (int)$ym[2]!==$mo) return '';
  $y=(int)$ym[1];
 }
 $d=(int)$m[3];
 return checkdate($mo,$d,$y)?sprintf('%04d-%02d-%02d',$y,$mo,$d):'';
}
function chii_prizes_result(array $items): array {
 $floor=(new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo')))->modify('-60 days')->format('Y-m-d');
 $items=array_values(array_filter($items,static fn($r)=>($r['dateFacts']['appearance']??$floor)>=$floor));
 usort($items,static fn($a,$b)=>strcmp($b['dateFacts']['appearance']??'', $a['dateFacts']['appearance']??''));
 return ['items'=>array_slice($items,0,16),'failed'=>[],'fetchedAt'=>gmdate('c')];
}
function chii_namco_prize_rows(string $html): array {
 $x=news_doc($html);
 $list=$x->query('//ul[@id="recommend_prize"]')->item(0);
 if (!$list) throw new RuntimeException('ナムコの公式プライズ一覧を確認できませんでした。');
 $anchors=$x->query('.//a[starts-with(@href,"/game_center/prize/detail.html?prize=")]',$list);
 $rows=[];
 foreach ($anchors as $a) {
  $path=$a->getAttribute('href');
  if (!preg_match('~^/game_center/prize/detail\.html\?prize=(P[0-9]{4,8})$~D',$path,$id)) continue;
  $title=news_text($x->query('./dl/dt',$a)->item(0));
  if (!chii_prizes_title($title)) continue;
  $raw=news_text($x->query('./dl/dd[contains(concat(" ",normalize-space(@class)," ")," wm-column-item_a ")]/span',$a)->item(0));
  $date=chii_prizes_schedule_date($raw);
  $url='https://bandainamco-am.co.jp'.$path;
  $row=['url'=>$url,'title'=>$title,'source'=>'ナムコ','otaTopic'=>'chiikawa','manual'=>true,'date'=>'','schedule'=>'ナムコのプライズ'.($raw?'：'.$raw:'（登場時期は要確認）'),'dateFacts'=>$date?['appearance'=>$date]:[]];
  $img=news_text($x->query('./dl/dd[contains(concat(" ",normalize-space(@class)," ")," wm-column-item_p ")]/img/@src',$a)->item(0));
  if (preg_match('~^/images/prize/20[0-9]{2}/(?:0[1-9]|1[0-2])/'.$id[1].'\.(?:jpg|jpeg|png|webp)$~iD',$img)) $row['image']='https://bandainamco-am.co.jp'.$img;
  $rows[$url]=$row;
 }
 return array_values($rows);
}
function chii_taito_prize_rows(string $json): array {
 $data=json_decode($json,true,512,JSON_THROW_ON_ERROR);
 if (!is_array($data)||!array_is_list($data)||($data && !is_array($data[0]['BaseShoppingProductData']??null))) throw new RuntimeException('タイトーの公式プライズ一覧を確認できませんでした。');
 $rows=[];
 foreach ($data as $entry) {
  $base=$entry['BaseShoppingProductData']??[];
  $id=(string)($base['ProductID']??'');
  $title=trim((string)($base['ProductName']??''));
  if (!preg_match('/^\d{10}$/D',$id) || !chii_prizes_title($title) || !in_array('プライズ',$entry['GenreHeaders']??[],true)) continue;
  $raw=trim(strip_tags((string)($entry['PrizeNaviItemReleaseDateFields']??'')));
  // Year/month come from the official item. The day is explicitly the customer-facing
  // game center appearance day, not the API's wholesale shipping "ReleaseDate" day.
  $date=chii_prizes_schedule_date($raw,(string)($entry['ReleaseDateYearsAndMonth']??''));
  $url='https://www.taito.co.jp/prize/'.$id;
  $row=['url'=>$url,'title'=>$title,'source'=>'タイトー','otaTopic'=>'chiikawa','manual'=>true,'date'=>'','schedule'=>'タイトーのプライズ'.($raw?'：'.$raw:'（登場時期は要確認）'),'dateFacts'=>$date?['appearance'=>$date]:[]];
  $img=(string)($base['ImageName01']??'');
  if (($base['ImagePath']??'')==='www.taito.co.jp/Content/images/zone/prize/' && preg_match('/^[0-9]+\.(?:jpg|jpeg|png|webp)$/iD',$img)) $row['image']='https://www.taito.co.jp/Content/images/zone/prize/'.$img;
  $rows[$url]=$row;
 }
 return array_values($rows);
}
function chii_extra_namco_list(): array {
 return chii_prizes_result(chii_namco_prize_rows(news_fetch(CHII_NAMCO_PRIZES)));
}
function chii_extra_taito_list(): array {
 return chii_prizes_result(chii_taito_prize_rows(news_fetch(CHII_TAITO_PRIZES)));
}
