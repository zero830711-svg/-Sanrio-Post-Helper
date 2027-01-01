<?php
declare(strict_types=1);

// Lolipop's cron uses PHP-CGI without a request. No HTTP request can start a scan.
if(!in_array(PHP_SAPI,['cli','cgi-fcgi'],true)||isset($_SERVER['REQUEST_METHOD'])||getenv('REQUEST_METHOD')!==false){
 http_response_code(404);exit;
}
require_once __DIR__.'/flash-store.php';

const FLASH_SOURCES=['サンリオ公式','PR TIMES','バンダイ キャンディ','バンダイ おもちゃ','ガシャポン公式','リーメント','サンキューマート','タカラトミーアーツ','IP4','ナカジマ（卸）','GoodsMart（卸）','あみあみ（予約）','グルマンディーズ（予約）','shopぬい（予約）','Tokyo Otaku Mode（予約）','チャッピー（ガチャ卸・予約）','F&S（ガチャ予約）','ホビーライフ（ガチャ予約）','ノリーズコレクション（ガチャ予約）','遊you（ガチャ予約）','SMARQUE（ガチャ予約）','A-TOYS（ガチャ仮予約）','あミューズ（ガチャ卸・予約）','キタンクラブ','ブシカプ！','ベネリックカプセルトイ','サンスター文具'];
const FLASH_HOUR=3600000;
const FLASH_DAY=86400000;

function flashPublicationWindow(string $source,$date):?array{
 if(!in_array($source,['サンリオ公式','PR TIMES'],true)||!is_string($date))return null;
 if(!preg_match('~^(\d{4})([-/])(\d{1,2})\2(\d{1,2})(.*)$~D',$date,$match))return null;
 [, $year, , $month, $day, $tail]=$match;
 if(!checkdate((int)$month,(int)$day,(int)$year))return null;
 if($tail===''){
  $start=(gmmktime(0,0,0,(int)$month,(int)$day,(int)$year)-32400)*1000;
  return [$start,$start+FLASH_DAY-1];
 }
 if(!preg_match('~^T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$~D',$tail)||$match[2]!=='-')return null;
 try{$exact=(int)(new DateTimeImmutable($date))->format('Uv');}catch(Throwable $e){return null;}
 $errors=DateTimeImmutable::getLastErrors();
 if($errors!==false&&($errors['warning_count']||$errors['error_count']))return null;
 return [$exact,$exact];
}
function flashPushDeadline(string $source,$date,int $now,bool $continuous):int{
 $published=flashPublicationWindow($source,$date);
 if($published===null)return $continuous?$now+FLASH_HOUR:0;
 [$start,$end]=$published;
 if($start>$now+60000||$end+FLASH_HOUR<=$now||(!$continuous&&$start!==$end))return 0;
 return min($now+FLASH_HOUR,$end+FLASH_HOUR);
}
function flashScanUpdate(array $previous,array $feeds,array $healthy,int $now,bool $bootstrap=false):array{
 $seen=$previous['seen']??[];
 $sourceChecked=$bootstrap?[]:($previous['sourceChecked']??[]);
 $rows=array_values(array_filter($previous['rows']??[],static fn($r)=>is_array($r)&&is_int($r['at']??null)&&$now-$r['at']<FLASH_DAY));
 // The old sender may have delivered these already. Never replay any migration rows.
 if($bootstrap)foreach($rows as &$row)unset($row['pushUntil']);
 unset($row);
 $active=[];$urls=array_fill_keys(array_column($rows,'url'),true);
 foreach($feeds as $source=>$items){
  if(!$items&&$source!=='IP4')continue;
  $active[]=$source;
  $baseline=isset($seen[$source]);$last=$sourceChecked[$source]??null;
  $continuous=isset($healthy[$source])&&is_int($last)&&$last<=$now&&$now-$last<=FLASH_HOUR;
  if(isset($healthy[$source]))$sourceChecked[$source]=$now;
  $keys=array_fill_keys($seen[$source]??[],true);
  foreach($items as $item){
   $title=$item['title']??'';$url=$item['url']??'';$date=$item['date']??'';
   if(!$title||!is_string($url)||!str_starts_with($url,'https://'))continue;
   $key=substr(hash('sha256',$url),0,24);
   if($baseline&&!isset($keys[$key])&&!isset($urls[$url])){
    $row=['source'=>$source,'title'=>$title,'url'=>$url,'date'=>$date,'at'=>$now];
    $pushUntil=$bootstrap?0:flashPushDeadline($source,$date,$now,$continuous);
    if($pushUntil)$row['pushUntil']=$pushUntil;
    if($source==='IP4'){$row['date']='';$row['schedule']=$item['schedule']??'';$row['category']='カプセルトイ';}
    if(!empty($item['advance'])){$row['date']='';$row['schedule']=$item['schedule']??'';$row['category']=($item['advanceKind']??'')==='wholesale'?'卸売先行情報':(($item['reservationState']??'')==='deadline_passed'?'発売前・予約期限経過':'予約候補');}
    $rows[]=$row;$urls[$url]=true;
   }
   $keys[$key]=true;
  }
  $seen[$source]=array_slice(array_keys($keys),-1500);
 }
 usort($rows,static fn($a,$b)=>$b['at']<=>$a['at']);
 return ['seen'=>$seen,'sourceChecked'=>$sourceChecked,'active'=>$active,'sourceCount'=>count(FLASH_SOURCES),'checked'=>$now,'rows'=>array_slice($rows,0,100)];
}

if(defined('FLASH_SCAN_TEST'))return;

define('SPH_NEWS_TEST',true);
define('FLASH_TEST',true);
require_once __DIR__.'/news.php';
require_once __DIR__.'/flash-push.php';
// Independent recovery if scheduled Actions miss two cycles. Never delay the news scan.
register_shutdown_function(static function(){
 try{
  $c=require __DIR__.'/config.php';
  $db=flashConnect($c);
  $state=json_decode($db->query('SELECT body FROM sph_restock_v1 WHERE id=1')->fetchColumn()?:'{}',true);
  if(time()-($state['checked']??0)<1800)return;
  $h=curl_init('https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/restock.php');
  curl_setopt_array($h,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>'',CURLOPT_TIMEOUT=>55,CURLOPT_RETURNTRANSFER=>true,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$c['sync_key']]]);
  curl_exec($h);
 }catch(Throwable $ignored){error_log('Restock recovery unavailable');}
});

try{
 $db=flashConnect(require __DIR__.'/config.php');
 // Scope to this account's database; PHP process exit also releases the advisory lock.
 $locked=(int)$db->query("SELECT GET_LOCK(SHA2(CONCAT(DATABASE(),':sph_flash_scan'),256),0)")->fetchColumn();
 if(!$locked)exit;
 try{
  $db->exec('CREATE TABLE IF NOT EXISTS '.FLASH_SCAN_TABLE.' (id TINYINT UNSIGNED NOT NULL PRIMARY KEY, val MEDIUMTEXT NOT NULL) ENGINE=InnoDB');
  $previous=flashLocalSnapshot($db);$bootstrap=$previous===null;
  if($bootstrap){try{$previous=flashGithubSnapshot();}catch(Throwable $ignored){$previous=[];}}
  $feeds=[];$healthy=[];$coverage=array_fill_keys(FLASH_SOURCES,'unknown');
  // Fetch the selected feeds concurrently, including shared dependencies only once.
  // Keep one parallel fetch, vary the leading sources so a slow tail isn't permanent.
  $rotating=array_values(array_diff(FLASH_SOURCES,['サンリオ公式','PR TIMES','サンキューマート']));
  $offset=(int)($previous['offset']??6)%count($rotating);
  $ordered=array_merge(array_slice($rotating,$offset,5),['サンリオ公式','サンキューマート','PR TIMES'],array_slice($rotating,$offset+5),array_slice($rotating,0,$offset));
  $batch=function_exists('news_select_many_source_feeds')?news_list('',$ordered):null;
  foreach(FLASH_SOURCES as $source){
   // Keep the earlier per-source scanner working during staggered deployment.
   try{$data=$batch??news_list($source);}catch(Throwable $ignored){error_log('Flash source unavailable: '.$source);continue;}
   $state=$data['sourceStatuses'][$source]['state']??'';
   if(in_array($state,['ok','partial'],true)&&is_array($data['items']??null)){
    $feeds[$source]=array_values(array_filter($data['items'],static fn($item)=>in_array($source,[$item['source']??'',$item['publisher']??'',$item['retailer']??''],true)));
   }
   $coverage[$source]=($state==='ok'?(!empty($feeds[$source])?'ok':'empty'):(in_array($state,['partial','failed'],true)?$state:'unknown'));
   if($state==='ok')$healthy[$source]=true;
  }
  $snapshot=flashScanUpdate($previous,$feeds,$healthy,(int)(microtime(true)*1000),$bootstrap);
  $snapshot['offset']=($offset+5)%count($rotating);
  $snapshot['coverage']=$coverage;
  $snapshot['previousChecked']=$previous['checked']??0;
  if(!$snapshot['active'])throw new RuntimeException('No active flash sources');
  flashPublishSnapshot($db,$snapshot);
  $status=200;
  if(!$bootstrap){
   [$run,$private,$public]=flashDeliverySetup($db);
   $status=flashSendTick($db,$run,$private,$public,$snapshot);
  }
  echo json_encode(['checked'=>$snapshot['checked'],'sources'=>$snapshot['active'],'rows'=>count($snapshot['rows']),'bootstrap'=>$bootstrap,'pushStatus'=>$status],JSON_UNESCAPED_UNICODE)."\n";
  if($status!==200)exit(1);
 }finally{$db->query("SELECT RELEASE_LOCK(SHA2(CONCAT(DATABASE(),':sph_flash_scan'),256))");}
}catch(Throwable $error){
 // Never output account details, keys, or database errors to a cron report.
 error_log('Flash scan did not finish; the previous successful snapshot is retained when collection fails.');
 exit(1);
}
