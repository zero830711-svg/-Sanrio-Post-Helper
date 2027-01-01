<?php
declare(strict_types=1);
require_once __DIR__.'/sanrio-copy-evidence.php';
// Authenticated, bounded morning preparation for the existing published daily
// blog feed. The blog publisher and its exact images/affiliate links remain
// authoritative. No SNS submission or photo bytes are sent to the AI.
function sd_url($v):bool{
 return is_string($v)&&preg_match('~\Ahttps://sanrio-fan\.site/sf-daily-product-[a-f0-9]{20}/\z~D',$v)===1;
}
function sd_clean($v,int $max):string{
 if(!is_string($v)||!mb_check_encoding($v,'UTF-8'))return '';
 $s=trim(preg_replace('~\s+~u',' ',strip_tags($v)));
 // Product titles occasionally carry sales keywords, hashtags or URLs.
 $s=preg_replace('~https?://\S+|#[\p{L}\p{N}_]+|[♡♥☆★✦─━]|(?:大人気|人気商品|最安値?|今だけ|期間限定|限定|新作品?|新発売|登場|再入荷|予約受付|発売中|好評発売|在庫あり|在庫切れ|完売|割引|無料|先着|残りわずか)|[0-9０-９][0-9０-９,，]*\s*円~u','',$s);
 return mb_substr(trim(preg_replace('~\s+~u',' ',$s)),0,$max);
}
function sd_exact_item(array $r):bool{
 // The prior publisher verified this exact source, article and photo.
 // Missing publication/photo proof must not be converted into a prepared post.
 if(!sd_url($r['blogUrl']??null)||!is_string($r['code']??null)||$r['code']===''||!is_string($r['url']??null))return false;
 if(!preg_match('~\Ahttps://item\.rakuten\.co\.jp/[a-z0-9_-]+/[a-zA-Z0-9_-]+/\z~D',$r['url']))return false;
 if(!is_string($r['image']??null)||!preg_match('~\Ahttps://(?:[a-z0-9.-]+\.)?(?:rakuten\.co\.jp|r10s\.jp)/[^\s<>]+\z~Di',$r['image']))return false;
 return true;
}
function sd_material(array $r):array{
 $main=sd_clean($r['title']??'',110);
 $title=sd_clean($r['displayTitle']??$main,110)?:$main;
 if($title==='')return [];
 $lines=[$title];
 $comp=$r['comparison']??[];
 $names=[];$facts=[];
 if(is_array($comp)&&count($comp)>=2&&count($comp)<=4){
  foreach($comp as $x){$n=sd_clean($x['title']??'',110);if($n==='')return []; $names[]=$n;}
  // Do not lend the lead item's dimensions or price to another comparison item.
  $lines[]='比較対象：'.count($names).'商品';
  foreach($names as $n)$lines[]='比較対象商品：'.$n;
 }else{
  $lines[]='同一商品の掲載名：'.$main;
  // Only the exact item's verified description snippets and specs.
  foreach(array_slice(is_array($r['snsFacts']??null)?$r['snsFacts']:[],0,4) as $v)if(is_string($v))foreach(sp_copy_facts($v) as $f){$lines[]='販売元の商品説明：'.$f;$facts[]=$f;}
  $spec=$r['specs']??[];
  if(is_array($spec))foreach(['サイズ'] as $label){$v=sd_clean($spec[$label]??'',70);if($v!==''){$lines[]=$label.'：'.$v;$facts[]=$label.'：'.$v;}}
  $shop=sd_clean($r['shopLabel']??'',65);if($shop!=='')$lines[]='掲載店：'.$shop;
 }
 // No price or stock in the prepared copy. These must be revalidated at share.
 $material=['mode'=>'product','title'=>$title,'text'=>"商品情報\n資料：".implode("\n",$lines),'links'=>[],'blogUrl'=>$r['blogUrl'],'variantCount'=>3,'extendedProduct'=>true];
 $style=$names?'':($r['snsStyle']??'');if(in_array($style,['detail','design','use','fan'],true))$material['style']=$style;
 $fingerprint=hash('sha256',json_encode(['sanrio-daily-sns:fan-v3',$r['code'],$r['url'],$material],JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR));
 return ['input'=>$material,'fingerprint'=>$fingerprint,'names'=>$names,'title'=>$title,'facts'=>$facts];
}
function sd_valid_drafts($drafts,string $blog):?array{
 if(!sd_url($blog)||!is_array($drafts)||count($drafts)!==3)return null;
 $out=[];$seen=[];
 foreach(array_values($drafts) as $i=>$row){
  $text=$row['text']??null;
  if(!is_string($text)||!mb_check_encoding($text,'UTF-8')||trim($text)===''||strlen($text)>5000)return null;
  preg_match_all('~https?://[^\s<>]+~u',$text,$links);
  if($links[0]!==[$blog]||preg_match_all('/(?<![\p{L}\p{N}_])#pr\b/iu',$text)!==1||!str_ends_with(trim($text),'#pr'))return null;
  $body=str_replace($blog,'',$text);
  if(preg_match('~[♡♥☆★✦─━]|売り切れ必至|大人気|人気商品|最安|今だけ|現在販売中|限定|新作|新発売|登場|再入荷|予約受付|発売中|好評発売|在庫あり|完売|割引|無料|先着|残りわずか|[0-9０-９][0-9０-９,，]*\s*円~u',$body))return null;
  $count=mb_strlen($body)+23;$weight=23;
  foreach(preg_split('//u',$body,-1,PREG_SPLIT_NO_EMPTY) as $c){$n=mb_ord($c,'UTF-8');$weight+=($n<=4351||($n>=8192&&$n<=8205)||($n>=8208&&$n<=8223)||($n>=8242&&$n<=8247))?1:2;}
  $key=trim($text);if($count>($i===0?200:500)||($i===0&&$weight>280)||isset($seen[$key]))return null;
  $seen[$key]=true;$out[]=['text'=>$key];
 }
 return $out;
}
function sd_fallback(array $m,string $blog):?array{
 $title=preg_replace('/【(?:公式|楽天市場店|PR)】/u','',$m['title']);
 $parts=preg_split('/\s+/u',trim($title),-1,PREG_SPLIT_NO_EMPTY);$clean=[];$seen=[];
 foreach($parts as $part){$key=mb_strtolower($part);if(isset($seen[$key])||preg_match('/^(?:ギフト|プレゼント|おすすめ|かわいい|可愛い|グッズ|公式|通販|楽天市場店)$/u',$part))continue;$seen[$key]=true;$clean[]=$part;}
 $name=mb_substr(implode(' ',$clean)?:$title,0,68);
 if($name==='')return null;
 $suffix="\n\n🔎 ブログで詳細をチェック\n".$blog."\n\n#サンリオ #pr";
 $pair=str_contains($name,'クロミ')?'💜✨':(str_contains($name,'ポムポムプリン')?'💛🧡':'🎀💖');
 $names=$m['names'];
 if($names){
  $n=count($names);$list=implode("\n",array_map(static fn($v)=>'💖 '.mb_substr($v,0,65),$names));
  $body=["🌟【サンリオグッズ{$n}点を比較】🌟\n{$name}","{$pair}【サンリオグッズ比較】{$pair}\n{$list}\n気になるグッズの詳細をまとめました。","🎀【{$name}】🎀\n{$n}点のグッズを見比べたい方へ。"];
 }else{
  $facts=$m['facts'];$single='';
  foreach($facts as $f)if(mb_strlen($f)<=40){$single="\n💖 ".$f;break;}
  $more=$facts?"\n💖 ".implode("\n✨ ",array_slice($facts,0,2)):'';
  $shortName=mb_substr($name,0,$single?45:68);
  $body=["{$pair}【{$shortName}】{$pair}".$single,"🌸 {$name} 🌸".$more."\n写真と仕様をブログにまとめました。","💖 サンリオ好きさんへ 💖\n{$name}、お気に入りに加えたくなるグッズですね。"];
 }
 return sd_valid_drafts(array_map(static fn($s)=>['text'=>$s.$suffix],$body),$blog);
}
function sd_prepare(array $feed,array $prior,callable $generate,int $now):array{
 if(($feed['mode']??'')!=='apply'||!is_array($feed['items']??null)||count($feed['items'])>3)throw new RuntimeException('Unexpected daily feed');
 $day=(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
 if(($feed['day']??'')!==$day)return $feed;
 $old=[];$retained=0;
 if(($prior['day']??'')===$day)foreach($prior['items']??[] as $p){
  if(!is_array($p)||!sd_exact_item($p))continue;
  $old[$p['code']]=$p['snsPreparation']??null;
  // The existing publisher fixes the three codes for the day. Temporary
  // source misses or unavailable verification must not erase a previously
  // verified publishing result or introduce substitute articles.
  $found=null;foreach($feed['items'] as $i=>$candidate)if(($candidate['code']??null)===$p['code']){$found=$i;break;}
  if($found!==null&&sd_exact_item($feed['items'][$found]))continue;
  if($found===null&&count($feed['items'])>=3)continue;
  $p['retainedPrevious']=true;$retained++;
  if($found===null)$feed['items'][]=$p;else $feed['items'][$found]=$p;
 }
 if($retained){
  // The older timestamp is important: the editor's fresh check is a
  // previous snapshot, not proof of present stock.
  if(is_string($prior['checkedAt']??null)&&strtotime($prior['checkedAt'])>0&&strtotime($prior['checkedAt'])<strtotime((string)($feed['checkedAt']??'')))$feed['checkedAt']=$prior['checkedAt'];
  $feed['publishedCount']=count(array_filter($feed['items'],static fn($r)=>is_array($r)&&sd_exact_item($r)));
 }
 $feed['snsRetainedCount']=count(array_filter($feed['items'],static fn($r)=>!empty($r['retainedPrevious'])));

 $attempts=0;$counts=['verified-ai'=>0,'safe-fallback'=>0];
 foreach($feed['items'] as &$row){
  unset($row['snsPreparation']);
  if(!is_array($row)||!sd_exact_item($row))continue;
  $m=sd_material($row);if(!$m)continue;
  $saved=$old[$row['code']]??null;$blog=$row['blogUrl'];
  if(is_array($saved)&&($saved['blogUrl']??null)===$blog&&($saved['fingerprint']??null)===$m['fingerprint']&&isset($counts[$saved['generation']??''])&&sd_valid_drafts($saved['drafts']??null,$blog)){
   // Includes a safe fallback. Re-running the same date/product is free,
   // even if the prior Groq request failed, and no alternate post is created.
   $row['snsPreparation']=$saved;$counts[$saved['generation']]++;continue;
  }
  $drafts=null;$generation='safe-fallback';
  if($attempts<3){
   ++$attempts;
   try{
    $res=$generate($m['input']);
    if(($res['ok']??false)===true&&($res['configured']??false)===true&&($res['generation']??'')==='verified-rewrite'&&($res['copyQuality']??'')==='fan-v3'){
     $drafts=sd_valid_drafts($res['drafts']??null,$blog);
     if($drafts)$generation='verified-ai';
    }
   }catch(Throwable $e){/* no API keys or publisher material in logs */}
  }
  if(!$drafts)$drafts=sd_fallback($m,$blog);
  if(!$drafts)continue;
  $row['snsPreparation']=['generation'=>$generation,'copyQuality'=>'fan-v3','blogUrl'=>$blog,'fingerprint'=>$m['fingerprint'],'generatedAt'=>gmdate('c',$now),'drafts'=>$drafts];
  $counts[$generation]++;
 }
 unset($row);
 $feed['snsPreparedCount']=array_sum($counts);
 $feed['snsAiCount']=$counts['verified-ai'];
 $feed['snsFallbackCount']=$counts['safe-fallback'];
 echo 'Morning SNS: '.$feed['snsPreparedCount'].' prepared, AI '.$feed['snsAiCount'].', fallback '.$feed['snsFallbackCount'].', requests '.$attempts."\n";
 return $feed;
}
function sd_request(string $path,string $key,?array $data=null):array{
 if(!in_array($path,['daily-pipeline.php','news.php?action=product-groq-draft','news.php?action=product-copy-status'],true)||$key==='')return [];
 $base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/';
 $ch=curl_init($base.$path);$raw='';
 curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>false,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>6,CURLOPT_TIMEOUT=>$data===null?12:88,
 CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Origin: https://zero830711-svg.github.io','Content-Type: application/json'],
 CURLOPT_WRITEFUNCTION=>static function($c,$s)use(&$raw){if(strlen($raw)+strlen($s)>700000)return 0; $raw.=$s;return strlen($s);}]);
 if($data!==null)curl_setopt_array($ch,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($data,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR)]);
 $ok=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_RESPONSE_CODE);curl_close($ch);
 $out=json_decode($raw,true);return $ok!==false&&$status===200&&is_array($out)?$out:[];
}
// When deploying on today's existing feed, enrich only missing material and
// only from the same official Rakuten listing. No WordPress or stock mutation.
function sd_current_caption(array $item,array $settings):array{
 $url=(string)($item['url']??'');$code=(string)($item['code']??'');
 if(!preg_match('~\Ahttps://item\.rakuten\.co\.jp/(sanrio|thank-you-mart|gourmandise|casmin|cocobeaumo|sun-star|marushin-onlineshop)/[a-zA-Z0-9_-]+/\z~D',$url,$m)||!preg_match('/^'.preg_quote($m[1],'/').':[a-zA-Z0-9_-]+$/D',$code))return [];
 if(empty($settings['applicationId'])||empty($settings['accessKey']))return [];
 $params=['applicationId'=>$settings['applicationId'],'itemCode'=>$code,'formatVersion'=>2,'availability'=>0,'hits'=>30,'elements'=>'count,itemCode,itemUrl,itemCaption'];
 $c=curl_init('https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701?'.http_build_query($params,'','&',PHP_QUERY_RFC3986));$body='';
 curl_setopt_array($c,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>12,CURLOPT_HTTPHEADER=>['accessKey: '.$settings['accessKey'],'Origin: https://fan-info.zombie.jp'],CURLOPT_REFERER=>'https://fan-info.zombie.jp/',CURLOPT_WRITEFUNCTION=>static function($c,$s)use(&$body){if(strlen($body)+strlen($s)>500000)return 0;$body.=$s;return strlen($s);}]);
 $ok=curl_exec($c);$status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
 $d=json_decode($body,true);return $ok!==false&&$status===200&&is_array($d)?sp_copy_exact_facts($d,$code,$url):[];
}
function sd_enrich_current(array $feed,string $configPath):array{
 $styleMissing=false;$captionCount=0;
 $settingsPath=dirname($configPath).'/settings.php';
 $settings=is_file($settingsPath)?require $settingsPath:[];
 foreach($feed['items'] as &$item){
  if(!is_array($item)||!sd_exact_item($item)||count($item['comparison']??[])>1)continue;
  if(!array_key_exists('snsFacts',$item)){
   $item['snsFacts']=[];
   if($captionCount<3&&is_array($settings)){if($captionCount++)usleep(1200000);try{$item['snsFacts']=sd_current_caption($item,$settings);}catch(Throwable $e){}}
  }
  if(!array_key_exists('snsStyle',$item))$styleMissing=true;
 }
 unset($item);
 if($styleMissing){
  try{
   if(!defined('SPH_DAILY_TEST'))define('SPH_DAILY_TEST',true);
   require_once __DIR__.'/fetch-daily-sanrio.php';
   $copy=$feed['items'];apply_archive_scores($copy,archive_priorities($configPath));
   // Keep every original ranking, metrics and theme field; transfer only the
   // newly-analyzed, anonymous enum.
   foreach($feed['items'] as $i=>&$item)if(!array_key_exists('snsStyle',$item))$item['snsStyle']=$copy[$i]['snsStyle']??'';
   unset($item);
  }catch(Throwable $e){foreach($feed['items'] as &$item)if(!array_key_exists('snsStyle',$item))$item['snsStyle']='';unset($item);}
 }
 return $feed;
}
if(realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
 try{
  $config=require $argv[1];$key=(string)($config['sync_key']??'');if($key==='')throw new RuntimeException('Sync key unavailable');
  $file=$argv[2];
  // Read the last private feed for optional idempotence. The publisher's fresh
  // file remains intact if this preparation fails at any point.
  $prior=sd_request('daily-pipeline.php',$key);
  if(($argv[3]??'')==='--current-only'){
   if(($prior['ok']??false)!==true||($prior['mode']??'')!=='apply'||($prior['day']??'')!==(new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo')))->format('Y-m-d'))throw new RuntimeException('Current verified feed unavailable');
   $feed=$prior;unset($feed['ok']);$feed=sd_enrich_current($feed,$argv[1]);
  }else $feed=json_decode(file_get_contents($file),true,32,JSON_THROW_ON_ERROR);
  // A deployment and daily job can run together. Readiness checks cost no
  // model call. If the new server is not yet ready, keep the prior feed (on
  // current-only) or retain the published feed with clearly labeled fallback.
  $ready=false;for($i=0;$i<6;$i++){if($i) sleep(12);$status=sd_request('news.php?action=product-copy-status',$key);if(($status['copyQuality']??'')==='fan-v3'){$ready=true;break;}}
  if(!$ready&&($argv[3]??'')==='--current-only')throw new RuntimeException('New product copy endpoint unavailable');
  $next=sd_prepare($feed,$prior,static fn($d)=>$ready?sd_request('news.php?action=product-groq-draft',$key,$d):[],time());
  if(file_put_contents($file.'.sns-next',json_encode($next,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR),LOCK_EX)===false||!rename($file.'.sns-next',$file))throw new RuntimeException('Daily SNS output unavailable');
 }catch(Throwable $e){fwrite(STDERR,"Morning SNS preparation incomplete; verified blog feed kept.\n");exit(1);}
}
