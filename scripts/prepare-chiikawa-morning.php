<?php
declare(strict_types=1);
define('CM_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-morning.php';

function cm_canonical(string $u):string{
 if(preg_match('~^https://www\.amazon\.co\.jp/(?:dp|gp/product)/([A-Z0-9]{10})(?:[/?#]|$)~i',$u,$m))return 'https://www.amazon.co.jp/dp/'.strtoupper($m[1]);
 if(preg_match('~^https://item\.rakuten\.co\.jp/([A-Za-z0-9_-]+/[A-Za-z0-9_-]+)(?:[/?#]|$)~',$u,$m))return 'https://item.rakuten.co.jp/'.$m[1].'/';
 if(!cm_public_url($u))return '';
 if(preg_match('~^https://chiikawa\.toho-movie\.jp/specialitem\.html#item(?:0[1-9]|[1-9][0-9])$~D',$u))return $u;
 return preg_replace('/#.*$/','',$u)??'';
}
function cm_state(array $history):array{
 $latest=[];foreach($history as $e){if(($e['kind']??'')==='stock-wait'&&($e['state']??'')!=='skip')continue;
  $u=cm_canonical((string)($e['item']['url']??''));if(!$u)continue;$keys=[$u,...array_filter($e['keys']??[],static fn($k)=>is_string($k)&&str_starts_with($k,'daily:'))];
  foreach($keys as $k)if(!isset($latest[$k])||$latest[$k]['time']<($e['time']??0))$latest[$k]=$e;
 }
 return $latest;
}
function cm_excluded(array $state,string $url,string $dailyKey=''):bool{
 foreach(array_filter([$url,$dailyKey?'daily:'.$dailyKey:'']) as $k)if(isset($state[$k])&&in_array($state[$k]['state']??'',['done','skip'],true))return true;
 return false;
}
function cm_title(string $raw):string{
 $s=trim(preg_replace('/\s+/u',' ',strip_tags($raw))??'');return str_replace(['♡','♥','☆','★','✦','♪','♫'],'',$s);
}
function cm_stock_presentation(string $raw):array{
 $name=cm_title($raw);$types=['cable'=>'マスコットマグネットケーブル|マグネットケーブル|Type[- ]?Cケーブル|USBケーブル|充電ケーブル','lip'=>'リップクリーム|リップスティック|リップバーム','sticker'=>'フロッキーぷにぷにステッカー|ボンボンドロップシール|フロッキーステッカー|ぷにぷにステッカー|ステッカー|シール','keychain'=>'マスコットホルダー|バッグチャーム|キーホルダー|チャーム|ストラップ','plush'=>'ぬいぐるみ|ぬいポーチ|マスコット','pouch'=>'ショルダー付きマルチポケット|マルチポケット|ティッシュポーチ|ミニポーチ|ポーチ|バッグ|ケース','stationery'=>'ロングヘアクリップ|ヘアクリップ|ヘアバンド|シュシュ|コードリールケース|メモ帳|ボールペン|シャープペン|ペンケース|弁当箱|ランチボックス|水筒|タンブラー|マグカップ|ハンカチ|タオル|クリアファイル|ノート|消しゴム'];
 [$theme,$core]=['general',''];foreach($types as $k=>$re)if(preg_match('~'.$re.'~iu',$name,$m)&&mb_strlen($m[0])>mb_strlen($core))[$theme,$core]=[$k,$m[0]];
 $chars=[];foreach(['ハチワレ','うさぎ','モモンガ','くりまんじゅう','ラッコ','シーサー','古本屋','カニちゃん','あのこ','鎧さん'] as $ch)if(str_contains($name,$ch))$chars[]=$ch;
 if(!$core){$parts=preg_split('/\s+/u',preg_replace('/【公式】|【正規品】/u','',$name));$s='';foreach(array_unique($parts) as $p){if(preg_match('/^(ギフト|プレゼント|かわいい|可愛い|女子|男子|女の子|男の子|子供用|大人|グッズ|通販|送料無料)$/u',$p))continue;if(mb_strlen($s.' '.$p)>42)break;$s=trim($s.' '.$p);} $core=$s?:mb_substr($name,0,38);}
 $title=(str_contains($core,'ちいかわ')?'':'ちいかわ ').(count($chars)===1&&!str_contains($core,$chars[0])?$chars[0].' ':'').$core;
 $lines=[];if($theme==='cable'&&preg_match('/PD\s*(\d{1,3})\s*W\s*対応/iu',$name,$m))$lines[]='PD'.$m[1].'W対応';
 if($theme==='lip'&&preg_match('/ワセリン\s*配合/u',$name))$lines[]='ワセリン配合';
 if(count($chars)>1)$lines[]='デザイン：'.implode('・',$chars);
 return ['title'=>$title,'theme'=>$theme,'lines'=>$lines,'family'=>$theme==='general'?$title:$core];
}
function cm_official_rows(array $daily,array $state,?string $today=null):array{
 $today??=cm_day(time());
 $out=[];$seen=[];
 foreach($daily['candidates']??[] as $entry){
  $item=$entry['item']??[];$u=cm_canonical((string)($item['url']??''));$title=cm_title((string)($item['title']??''));$dayKey=(string)($item['dailyKey']??'');
  $image='';foreach(array_merge(is_array($item['images']??null)?$item['images']:[],[$item['image']??'',$item['thumbnail']??'']) as $im)if(cm_public_url($im)){$image=$im;break;}
  if(!$u||isset($seen[$u])||cm_excluded($state,$u,$dayKey)||!$image||!preg_match('/ちいかわ|chiikawa/iu',$title)||mb_strlen($title)>90)continue;
  // A verified, exact dated collection that is not yet on sale is valid news.
  // An unavailable undated item is not a stock opportunity.
  $release=(string)($entry['facts']['release']??'');
  if(($entry['facts']['offerAvailable']??null)===false&&!(($item['market']??false)===true&&$release>$today&&$release<=(new DateTimeImmutable($today))->modify('+14 days')->format('Y-m-d')&&($item['releaseCollection']??'')==='https://chiikawamarket.jp/collections/'.str_replace('-','',$release)))continue;
  $seen[$u]=true;$facts=$entry['facts']??[];$lines=[];$dates=[];
  $stamp=$u==='https://www.sej.co.jp/cmp/ck2612/stamp/';$movie=($item['extraSource']??'')==='movie';
  foreach(['reservation'=>'予約開始','admission'=>'受付開始','booking_deadline'=>'受付締切','release'=>'発売日','appearance'=>'登場予定','first_sale'=>'先行販売','event_start'=>'開催開始','event_end'=>'開催終了'] as $k=>$label)if(preg_match('/^20\d\d-\d\d-\d\d$/D',(string)($facts[$k]??''))){$dates[$k]=$facts[$k];if($movie&&$k==='event_start')$label='特典配布開始予定';if($movie&&$k==='event_end')$label='配布予定最終日';if($stamp&&$k==='event_start')$label='おみくじ券開封開始';if($stamp&&$k==='event_end')$label='おみくじ券開封締切';$lines[]=$label.'：'.$facts[$k];}
  if(($movie||$stamp)&&is_string($item['schedule']??null)&&mb_strlen($item['schedule'])<=90)$lines[]=$item['schedule'];
  if(preg_match('/^[0-9,]+円$/u',(string)($facts['price']??$item['price']??'')))$lines[]='掲載価格：'.($facts['price']??$item['price']);
  $src=(string)($item['extraSource']??(!empty($item['market'])?'market':(match($item['source']??''){'バンダイ'=>'bandai','タカラトミーアーツ'=>'takara',default=>'list'})));
  $short=[];foreach($lines as $l){if(mb_strlen(implode("\n",[$title,...$short,$l]))>118)break;$short[]=$l;}
  $payload=['kind'=>'single','rich'=>true,'title'=>$title,'lines'=>$short,'source'=>$src,'url'=>$u,'dates'=>$dates,'fresh'=>true,'limit'=>280,'variantCount'=>3];
  $out[]=['kind'=>'official','url'=>$u,'title'=>$title,'image'=>$image,'provider'=>$src,'dayKey'=>$dayKey,'facts'=>['dates'=>$dates,'price'=>(string)($facts['price']??$item['price']??'')],'payload'=>$payload,'family'=>preg_replace('/[（(][^）)]{1,20}[）)]$/u','',$title),'maker'=>(string)($item['source']??'')];
 }
 return $out;
}
function cm_stock_rows(string $provider,array $d,array $state,int $now):array{
 $out=[];$checked=$d['checkedAt']??0;if(!is_int($checked)||$checked<$now-7200||$checked>$now+60)return [];
 foreach($d['items']??[] as $r){
  $raw=(string)($r['title']??'');$url=cm_canonical((string)($r['url']??''));$aff=$provider==='amazon'?($r['url']??''):($r['affiliate']??'');$image=$r['image']??'';
  if(!$url||cm_excluded($state,$url)||($r['inStock']??false)!==true||!cm_public_url($aff)||!cm_public_url($image)||!preg_match('/ちいかわ|chiikawa/iu',$raw)||preg_match('/中古|非公式|非正規|予約|発売予定|取り寄せ|受注|在庫切れ|完売|並行輸入/u',$raw))continue;
  if($provider==='amazon'&&(($r['seller']??'')!=='Amazon.co.jp'||!str_starts_with($url,'https://www.amazon.co.jp/dp/')||!str_contains($aff,'tag=')))continue;
  if($provider==='rakuten'&&!preg_match('~^https://item\.rakuten\.co\.jp/(?:casmin|gourmandise|cocobeaumo|sp-rendez-vous|marushin-onlineshop|lecdirect|lecdirect-2)/~',$url))continue;
  $p=cm_stock_presentation($raw);$payload=['kind'=>'single','rich'=>true,'shop'=>true,'title'=>$p['title'],'lines'=>$p['lines'],'shopTheme'=>$p['theme'],'shopUrl'=>$url,'shopSourceTitle'=>$raw,'shopCode'=>(string)($r['code']??''),'shopDetails'=>array_slice(is_array($r['details']??null)?$r['details']:[],0,6),'visibleLimit'=>96,'limit'=>194,'variantCount'=>3];
  $out[]=['kind'=>'stock','provider'=>$provider,'code'=>(string)($r['code']??''),'url'=>$url,'title'=>$raw,'image'=>$image,'affiliate'=>$aff,'checkedAt'=>$checked,'price'=>(int)($r['price']??0),'payload'=>$payload,'family'=>$p['family'],'maker'=>(string)($r['maker']??''),'theme'=>$p['theme']];
 }
 return $out;
}
function cm_order(array $official,array $stock):array{
 // Preserve the collector's urgency ordering, but avoid filling with similar
 // variants or a single publisher. No ordinary stock before official news.
 $result=[];$seen=[];$makers=[];$topics=[];
 $take=static function($r)use(&$result,&$seen,&$makers,&$topics){$seen[$r['url']]=true;$makers[$r['maker']]=true;$topics[$r['family']]=true;$result[]=$r;};
 foreach($official as $r){if(isset($seen[$r['url']])||isset($topics[$r['family']])||isset($makers[$r['maker']]))continue;$take($r);if(count($result)>=5)break;}
 foreach($official as $r){if(count($result)>=9)break;if(!isset($seen[$r['url']])&&!isset($topics[$r['family']]))$take($r);}
 usort($stock,static fn($a,$b)=>[($a['price']>0&&$a['price']<=1000)?0:1,$a['maker'],$a['url']]<=>[($b['price']>0&&$b['price']<=1000)?0:1,$b['maker'],$b['url']]);
 foreach($stock as $r){if(!isset($seen[$r['url']]))$take($r);if(count($result)>=14)break;}
 return $result;
}
function cm_old_stock_used(array $state,string $day):bool{
 foreach($state as $r){$t=(int)($r['time']??0);$item=$r['item']??[];
  if(($r['state']??'')==='done'&&$t>0&&cm_day((int)floor($t/1000))===$day&&(!empty($item['evergreen'])||!empty($item['ideaShop']))&&empty($item['shopRestock'])&&($r['postType']??'')!=='restock')return true;
 }return false;
}
function cm_original(string $provider,string $url):string{
 if($provider==='rakuten'){
  $u=parse_url($url);if(in_array($u['host']??'',['thumbnail.image.rakuten.co.jp','shop.r10s.jp','image.rakuten.co.jp','tshop.r10s.jp'],true)&&preg_match('~^/(?:@0_mall/)?([a-zA-Z0-9_-]+/cabinet/[a-zA-Z0-9_./%\-]+\.(?:jpe?g|png|webp))$~i',$u['path']??'',$m)&&!str_contains($m[1],'..')&&(!isset($u['query'])||preg_match('/^(?:_ex=\d{1,4}x\d{1,4}|(?:fitin|downsize)=\d{1,4}:(?:\d{1,4}|\*))$/',$u['query'])))return 'https://image.rakuten.co.jp/'.$m[1];
 }elseif($provider==='amazon')return preg_replace('/\._(?:AC_)?(?:SL|SX|SY|SS|UL|UX|UY|US)\d{1,4}(?:_(?:(?:SL|SX|SY|SS|UL|UX|UY|US|QL)\d{1,4}|SR\d{1,4},\d{1,4}|CR\d{1,4},\d{1,4},\d{1,4},\d{1,4}))*_(?=\.(?:jpe?g|png|webp)$)/i','',$url)??$url;
 return $url;
}
function cm_http(string $url,?string $key,?array $body=null,int $timeout=30,bool $origin=true,int $max=6000000):array{
 $c=curl_init($url);$bytes='';$headers=$key?['Authorization: Bearer '.$key]:[];if($key&&$origin)$headers[]='Origin: https://zero830711-svg.github.io';if($body!==null)$headers[]='Content-Type: application/json';
 curl_setopt_array($c,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>$timeout,CURLOPT_HTTPHEADER=>$headers,CURLOPT_USERAGENT=>'SanrioPostHelper Morning/1.0',CURLOPT_WRITEFUNCTION=>static function($c,$chunk)use(&$bytes,$max){if(strlen($bytes)+strlen($chunk)>$max)return 0;$bytes.=$chunk;return strlen($chunk);}]);
 if($body!==null)curl_setopt_array($c,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($body,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES)]);
 $ok=curl_exec($c);$status=(int)curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);return [$ok===false?0:$status,$bytes];
}
function cm_json_call(string $url,string $key,?array $body=null,int $timeout=30,bool $origin=true):array{
 [$status,$body]=cm_http($url,$key,$body,$timeout,$origin);$d=json_decode($body,true);return $status===200&&is_array($d)&&!empty($d['ok'])?$d:[];
}
function cm_photo(array $r,string $base,string $key):?array{
 $image=$r['image'];$p=$r['provider'];$best=null;
 if($r['kind']==='stock'){
  foreach(array_unique([cm_original($p,$image),$image]) as $url){
   [$status,$bytes]=cm_http($base.($p==='rakuten'?'product-flow.php':'amazon-creators.php').'?action=image',$key,['url'=>$url],20);
   $size=$status===200?@getimagesizefromstring($bytes):false;if($size&&in_array($size['mime'],['image/jpeg','image/png','image/webp'],true)&&max($size[0],$size[1])>=640&&$size[0]*$size[1]<=30000000){$best=$size;break;}
  }
 }else{
  $host=parse_url($image,PHP_URL_HOST);
  if(in_array($host,['prcdn.freetls.fastly.net','prtimes.jp','www.bandai.co.jp','toy.bandai.co.jp','bandai-a.akamaihd.net','assets-toy.bandai.co.jp','www.takaratomy-arts.co.jp'],true)||($host==='cdn.shopify.com'&&$p==='market'&&str_contains($image,'/s/files/1/0626/7142/1681/'))){
   [$status,$bytes]=cm_http($image,null,null,15);
  }else{
   [$status,$bytes]=cm_http($base.'chiikawa-collect.php?'.http_build_query(['source'=>'photo','feed'=>$p,'url'=>$r['url'],'image'=>$image],'','&',PHP_QUERY_RFC3986),$key,null,15);
  }
  $size=$status===200?@getimagesizefromstring($bytes):false;if($size&&in_array($size['mime'],['image/jpeg','image/png','image/webp'],true)&&max($size[0],$size[1])>=640&&$size[0]*$size[1]<=30000000)$best=$size;
 }
 return $best?['width'=>$best[0],'height'=>$best[1]]:null;
}
function cm_weight(string $s):int{
 $n=0;foreach(preg_split('//u',$s,-1,PREG_SPLIT_NO_EMPTY) as $ch){$cp=mb_ord($ch);$n+=($cp<=0x10ff||($cp>=0x2000&&$cp<=0x200d)||($cp>=0x2010&&$cp<=0x201f)||($cp>=0x2032&&$cp<=0x2037))?1:2;}return $n;
}
function cm_drafts(array $r,array $d):array{
 $raw=$d['drafts']??(isset($d['text'])?[['text'=>$d['text']]]:[]);$texts=[];$title=$r['payload']['title'];$shop=$r['kind']==='stock';$max=$shop?96:145;$limit=$shop?194:280;
 foreach($raw as $entry){$t=(string)($entry['text']??'');$t=trim(str_replace(['♡','♥','☆','★','✦','♪'],['💗','💗','✨','✨','✨','🎵'],$t));if(mb_strlen($t)<6||mb_strlen($t)>$max||cm_weight($t)>$limit||!str_contains($t,'#ちいかわ')||!str_contains($t,$title)||preg_match('~https?://|#pr\b|[<>]~iu',$t))continue;$texts[$t]=true;}
 if($texts){$generated=!empty($d['fallback'])?(($d['aiCount']??0)>0?'mixed':'fallback'):'ai';return ['drafts'=>array_keys($texts),'generation'=>$generated];}
 $lines=['🎀【'.$title.'】🎀'];foreach($r['payload']['lines'] as $l)if(mb_strlen(implode("\n",[...$lines,$l,'#ちいかわ']))<=$max&&cm_weight(implode("\n",[...$lines,$l,'#ちいかわ']))<=$limit)$lines[]=$l;
 $t=implode("\n",[...$lines,'#ちいかわ']);return mb_strlen($t)<=$max&&cm_weight($t)<=$limit?['drafts'=>[$t],'generation'=>'fallback']:['drafts'=>[],'generation'=>'fallback'];
}
if(defined('CM_RUNNER_TEST'))return;
$config=require $argv[1];$key=(string)($config['sync_key']??'');if(!$key)throw new RuntimeException('Private configuration unavailable');
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/';$day=cm_day(time());
$existing=cm_json_call($base.'chiikawa-morning.php',$key);
if(($existing['asOf']??'')===$day&&($existing['policy']??'')==='news-first-v1'&&count(array_filter($existing['items']??[],fn($r)=>$r['kind']==='official'))>=3){echo 'Morning preparation already complete: '.count($existing['items'])." items\n";exit(0);}
$history=cm_json_call($base.'chiikawa-collect.php?source=history',$key);if(!isset($history['entries']))throw new RuntimeException('Private posting journal unavailable');
$state=cm_state($history['entries']);$daily=cm_json_call($base.'chiikawa-collect.php?source=today',$key);
$official=($daily['asOf']??'')===$day?cm_official_rows($daily,$state,$day):[];
$stock=[];if(!cm_old_stock_used($state,$day)){foreach(['casmin','gourmandise','cocobeaumo','sp-rendez-vous','marushin-onlineshop','lecdirect','lecdirect-2'] as $shop){$d=cm_json_call($base.'product-flow.php?action=chiikawa-stock',$key,['shop'=>$shop],20);$stock=array_merge($stock,cm_stock_rows('rakuten',$d,$state,time()));}
$makers=['スケーター','グルマンディーズ','粧美堂','カミオジャパン','マリモクラフト','サンスター文具','丸眞','エンスカイ','バンダイ','サン・アロー'];
$tz=new DateTimeZone('Asia/Tokyo');$rotation=intdiv((new DateTimeImmutable('today',$tz))->getTimestamp(),86400)*2;
foreach([0,1] as $off){if($off)sleep(6);$d=cm_json_call($base.'amazon-creators.php?action=chiikawa-stock',$key,['maker'=>$makers[($rotation+$off)%count($makers)]],30);$stock=array_merge($stock,cm_stock_rows('amazon',$d,$state,time()));}}
$prepared=[];$existingByUrl=array_column($existing['items']??[],null,'url');$calls=0;$tried=0;
foreach(cm_order($official,$stock) as $r){
 if(count($prepared)>=5||$tried>=12||$calls>=5)break;
 if($r['kind']==='stock'&&count(array_filter($prepared,fn($a)=>$a['kind']==='stock'))>=1)continue;$tried++;
 $photo=cm_photo($r,$base,$key);if(!$photo)continue;
 $prev=$existingByUrl[$r['url']]??null;
 if($prev&&$prev['title']===$r['title']&&$prev['image']===$r['image']&&($prev['price']??null)===($r['price']??null)&&($prev['facts']??null)===($r['facts']??null))$text=['drafts'=>$prev['drafts'],'generation'=>$prev['generation']];
 else{$calls++;$d=cm_json_call($base.'otaota.php?action=listing_draft',$key,$r['payload'],80);$text=cm_drafts($r,$d);}
 if(!$text['drafts'])continue;
 $prepared[]=array_intersect_key($r,array_flip(['kind','provider','code','url','title','image','affiliate','price','checkedAt','dayKey','facts']))+$photo+$text;
}
if(!$prepared)echo "No photo-backed verified morning drafts; leaving candidate count empty rather than reusing old stock\n";
$d=['asOf'=>$day,'policy'=>'news-first-v1','preparedAt'=>time(),'items'=>$prepared];if(!cm_validate($d,time()))throw new RuntimeException('Morning cache validation failed');
$save=cm_json_call($base.'chiikawa-morning.php',$key,$d,25,false);
if(($save['count']??-1)!==count($prepared))throw new RuntimeException('Morning cache save failed');
$read=cm_json_call($base.'chiikawa-morning.php',$key);
if(($read['asOf']??'')!==$day||($read['items']??[])!==$prepared)throw new RuntimeException('Morning cache read-back mismatch');
echo 'Morning prep: '.count($prepared).' photo-backed items ('.count(array_filter($prepared,fn($r)=>$r['kind']==='official')).' official, '.count(array_filter($prepared,fn($r)=>$r['kind']==='stock')).' stock); generation '.json_encode(array_count_values(array_column($prepared,'generation')))."\n";
