<?php
declare(strict_types=1);
define('SPH_FLOW_TEST',true);
require __DIR__.'/../server/lolipop/product-flow.php';
function daily_candidate(array $row,array $shop,array $names,bool $availabilityFiltered=false,array &$reject=[]):?array {
 $code=(string)($row['itemCode']??'');$p=lw_product((string)($row['itemUrl']??''));
 if((array_key_exists('availability',$row)&&(string)$row['availability']!=='1')||(!array_key_exists('availability',$row)&&!$availabilityFiltered)){ $reject['availability']=($reject['availability']??0)+1;return null;}
 // Rakuten's API itemCode is an internal seller ID and may differ from the public URL slug.
 // Both must come from the same API row, be in the same exact approved shop, and the affiliate is validated below.
 if(!$p||$p['store']!=='楽天'){ $reject['url']=($reject['url']??0)+1;return null;}
 if(!str_starts_with($p['id'],'rakuten:'.$shop['code'].':')||!preg_match('/^'.preg_quote($shop['code'],'/').':[a-zA-Z0-9_-]+$/D',$code)||pf_blocked_shop($row)){ $reject['identity']=($reject['identity']??0)+1;return null;}
 $title=(string)($row['itemName']??'');
 if(preg_match('/中古|リユース|開封済|非正規|非公式|模倣|互換|風デザイン|予約|取り寄せ|受注生産|完売|在庫切れ/iu',$title)){ $reject['notEligible']=($reject['notEligible']??0)+1;return null;}
 $item=pf_catalog_candidate($row,$names);
 if(!$item){ $reject['candidate']=($reject['candidate']??0)+1;return null;}
 if(!str_starts_with((string)(parse_url($item['image'],PHP_URL_PATH)??''),'/'.$shop['code'].'/')){ $reject['photoPath']=($reject['photoPath']??0)+1;return null;}
 // API-issued affiliate link must resolve to the exact matching item (no redirects/clicks).
 $params=[];parse_str((string)(parse_url($item['affiliate'],PHP_URL_QUERY)??''),$params);
 $target=is_string($params['pc']??null)?lw_product($params['pc']):null;
 if(isset($params['pc'])&&(!$target||$target['id']!==$p['id'])){ $reject['affiliateDestination']=($reject['affiliateDestination']??0)+1;return null;}
 // If the API link has no explicit pc parameter, its exact itemCode is verified by the existing API-link validator.
 try{lw_affiliate_result(['items'=>[$row]],$code,'');}catch(Throwable $e){$reject['affiliate']=($reject['affiliate']??0)+1;return null;}
 $item['shop']=$shop['name'];
 $photos=[$item['image']];
 foreach($row['mediumImageUrls']??[] as $entry){
  $image=pf_image_url((string)(is_array($entry)?($entry['imageUrl']??''):$entry));if(!$image)continue;
  $full=pf_image_fetch_candidates($image)[0]??'';
  if($full&&str_starts_with((string)(parse_url($full,PHP_URL_PATH)??''),'/'.$shop['code'].'/')&&!in_array($full,$photos,true))$photos[]=$full;
  if(count($photos)>=3)break;
 }
 $item['photoCandidates']=$photos;
 $caption=html_entity_decode(strip_tags(str_ireplace(['<br>','<br/>','<br />'],"\n",(string)($row['itemCaption']??''))),ENT_QUOTES|ENT_HTML5,'UTF-8');
 return $item+['url'=>$p['url'],'shopLabel'=>$shop['name'],'caption'=>mb_substr($caption,0,3000),'price'=>max(0,(int)($row['itemPrice']??0)),'available'=>true,'affiliateConfirmed'=>true,'checkedAt'=>gmdate('c')];
}
function daily_search(array $shop,array $settings):array {
 $params=['applicationId'=>$settings['applicationId'],'affiliateId'=>$settings['affiliateId'],'shopCode'=>$shop['code'],'availability'=>1,'imageFlag'=>1,'hits'=>30,'formatVersion'=>2,'elements'=>'count,itemCode,itemName,itemUrl,itemCaption,itemPrice,availability,mediumImageUrls,affiliateUrl,shopName','sort'=>'-updateTimestamp'];
 if($shop['keyword']!==''){$params['keyword']=$shop['keyword'];if($shop['code']==='thank-you-mart')$params['orFlag']=1;}
 $url='https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701?'.http_build_query($params,'','&',PHP_QUERY_RFC3986);
 $ch=curl_init($url);$body='';
 curl_setopt_array($ch,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>25,CURLOPT_HTTPHEADER=>['accessKey: '.$settings['accessKey'],'Origin: https://fan-info.zombie.jp'],CURLOPT_REFERER=>'https://fan-info.zombie.jp/',CURLOPT_WRITEFUNCTION=>static function($ch,$bytes)use(&$body){if(strlen($body)+strlen($bytes)>1000000)return 0;$body.=$bytes;return strlen($bytes);}]);
 $ok=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_RESPONSE_CODE);curl_close($ch);
 if($ok===false||$status!==200)throw new RuntimeException('Rakuten filtered search failed (HTTP '.$status.')');
 $data=json_decode($body,true);if(!is_array($data))throw new RuntimeException('Invalid API response');
 return lw_rakuten_search_data($data);
}

function archive_priorities(string $path):array {
 if(!is_file($path))return [];
 $config=require $path;
 $token=$config['sync_key']??'';
 if(!is_string($token)||$token===''||preg_match('/[\r\n]/',$token))return [];
 $ch=curl_init('https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/api2580.php?action=pull');
 curl_setopt_array($ch,[CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$token],CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>6,CURLOPT_TIMEOUT=>30,CURLOPT_RETURNTRANSFER=>true,CURLOPT_MAXFILESIZE=>50000000]);
 $body=curl_exec($ch);if(!$body||curl_getinfo($ch,CURLINFO_RESPONSE_CODE)!==200)return [];
 $data=json_decode($body,true);if(($data['ok']??false)!==true)return [];
 $scores=[];
 foreach($data['items']??[] as $x){
  if(!is_array($x)||!empty($x['_deleted'])||!empty($x['excluded']))continue;
  $clicks=max(0,(int)($x['urlClicks']??0));$saves=max(0,(int)($x['bookmarks']??0));
  if(!$clicks&&!$saves)continue;
  $weight=min(8,(int)floor(log(1+$clicks+2*$saves,2)));
  $text=implode(' ',array_filter([$x['text']??null,$x['title']??null,$x['rakuten']??null,$x['productUrl']??null,$x['affiliateUrl']??null],'is_string'));
  preg_match_all('~https://item\.rakuten\.co\.jp/([a-zA-Z0-9_-]+/[a-zA-Z0-9_-]+)(?=/|[?#\s]|$)~',rawurldecode($text),$m);
  if(count(array_unique($m[1]))===1)$scores[$m[1][0]]=max($scores[$m[1][0]]??0,$weight);
  foreach(['イラスト','ぬいぐるみ','寝具','マスコット','フィギュア','キーホルダー','ヘアクリップ','ポーチ','シール','チャーム','バッグ'] as $topic){
   if(str_contains($text,$topic))$scores[$topic]=max($scores[$topic]??0,min(3,intdiv($weight,2)));
  }
 }
 return $scores;
}
if(defined('SPH_DAILY_TEST'))return;
if($argc!==3){fwrite(STDERR,"Usage: fetch-daily-sanrio.php SETTINGS OUTPUT\n");exit(2);}
try{
 $settings=lw_validate_settings(require $argv[1]);$names=['サンリオ','Sanrio'];
 foreach(pf_catalog_characters() as [$primary,$aliases])$names=array_merge($names,$aliases);
 $shops=LW_MARKET_SHOPS;
 $shops['gourmandise']=['code'=>'gourmandise','name'=>'グルマンディーズ 楽天市場店','keyword'=>'サンリオ'];
 $items=[];$success=0;
 foreach($shops as $shop){
  try{
   usleep(1400000);$data=daily_search($shop,$settings);$success++;$reject=[];$accepted=0;
   foreach($data['items']??[] as $row){if(!is_array($row))continue;$item=daily_candidate($row,$shop,$names,true,$reject);if($item){$items[$item['code']]=$item;$accepted++;}}
   echo 'DAILY source='.$shop['code'].' rows='.count($data['items']??[]).' accepted='.$accepted.' rejected='.json_encode($reject)."\n";
  }catch(Throwable $e){fwrite(STDERR,'Daily source unavailable: '.$shop['code']."\n");}
 }
 if(!$success)throw new RuntimeException('No reliable source response.');
 try{$scores=archive_priorities(dirname($argv[1]).'/config.php');}catch(Throwable $e){$scores=[];}
 foreach($items as &$v){
  $path=trim((string)parse_url($v['url'],PHP_URL_PATH),'/');
  $priority=$scores[$path]??0;
  foreach($scores as $topic=>$weight)if(!str_contains($topic,'/')&&str_contains($v['title'],$topic))$priority=max($priority,$weight);
  $v['archivePriority']=$priority;
 }
 unset($v);
 echo 'DAILY archive ranking '.($scores?'enabled':'fallback')."\n";
 file_put_contents($argv[2],json_encode(array_values($items),JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR),LOCK_EX);chmod($argv[2],0600);
 echo 'DAILY verified shop responses='.$success.' product candidates='.count($items)."\n";
}catch(Throwable $e){fwrite(STDERR,"Daily collection failed; existing catalog and drafts retained.\n");exit(1);}
