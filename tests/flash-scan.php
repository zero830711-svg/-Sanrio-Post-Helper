<?php
declare(strict_types=1);
define('FLASH_SCAN_TEST',true);
define('FLASH_TEST',true);
require __DIR__.'/../server/lolipop/flash-scan.php';
require __DIR__.'/../server/lolipop/flash-push.php';
function flashCheck(bool $ok,string $failure):void{
 if(!$ok)throw new RuntimeException($failure);
}
$now=1797353614440;
$prior=$now-300000;
$publish='2026-12-16T01:43:34+0900';
$old='2026-12-15T09:10:00+0900';
$recent=['title'=>'recent','date'=>$publish,'url'=>'https://prtimes.jp/main/html/rd/p/recent.html'];
$morning=['title'=>'morning','date'=>$old,'url'=>'https://prtimes.jp/main/html/rd/p/morning.html'];
$ip4=['title'=>'capsule','url'=>'https://www.ip4.co.jp/cupsuletoy/example/','date'=>'','schedule'=>'2026年12月'];
$legacy=['checked'=>$prior,'active'=>['PR TIMES','IP4'],'seen'=>['PR TIMES'=>[],'IP4'=>[]],'rows'=>[['source'=>'PR TIMES','at'=>$prior,'title'=>'legacy','url'=>'https://prtimes.jp/legacy','pushUntil'=>$prior+FLASH_HOUR]]];
$first=flashScanUpdate($legacy,['PR TIMES'=>[$recent,$morning],'IP4'=>[$ip4]],['PR TIMES'=>true,'IP4'=>true],$now,true);
flashCheck(count($first['rows'])===4,'First scan must retain both migrated and locally detected rows');
flashCheck(flashPushRows($first['rows'],0,$now)===[],'Migration must be silent even for exact fresh timestamps or old eligible rows');
flashCheck(isset($first['sourceChecked']['IP4']),'A successful scan bootstraps continuity');
flashCheck(count($first['seen']['IP4'])===1,'Capsule must be indexed in dedup history');
$extra=array_replace($ip4,['url'=>'https://www.ip4.co.jp/cupsuletoy/extra/']);
$second=flashScanUpdate($first,['PR TIMES'=>[$recent,$morning],'IP4'=>[$ip4,$extra,$extra]],['PR TIMES'=>true,'IP4'=>true],$now+300000);
$push=flashPushRows($second['rows'],0,$now+300000);
flashCheck(count($push)===1&&$push[0]['url']===$extra['url'],'Next on-time scan must deduplicate and notify only genuinely new items');
flashCheck($push[0]['date']===''&&$push[0]['schedule']==='2026年12月'&&$push[0]['category']==='カプセルトイ','Capsule release month must not become a publication date');
flashCheck(flashPushRows($second['rows'],$push[0]['at'],$now+300001)===[],'Existing subscription stamp must prevent re-delivery');
$third=flashScanUpdate($second,['PR TIMES'=>[$recent]],['PR TIMES'=>true],$now+17*FLASH_HOUR);
$fresh=array_replace($recent,['url'=>'https://prtimes.jp/fresh','date'=>gmdate('Y-m-d\TH:i:s\Z',(int)(($now+17*FLASH_HOUR)/1000)-600)]);
$live=flashScanUpdate($third,['PR TIMES'=>[$fresh],'IP4'=>[array_replace($ip4,['url'=>'https://www.ip4.co.jp/cupsuletoy/recovery/'])]],['PR TIMES'=>true,'IP4'=>true],$now+17*FLASH_HOUR+1000);
$push=flashPushRows($live['rows'],0,$live['checked']);
flashCheck(count($push)===1&&$push[0]['url']===$fresh['url'],'Long source outage allows recent exact publication, never undated backlog');
flashCheck(flashPushDeadline('サンリオ公式','2026/12/15',$now,true)===0,'Previous-day Sanrio article must not be pushed when even end-of-day is >1h old');
flashCheck(flashPushDeadline('PR TIMES',$publish,$now,false)===(int)(new DateTimeImmutable($publish))->format('Uv')+FLASH_HOUR,'Exact timestamp governs deadline');
$public=flashPublicSnapshot(flashSnapshotDecode(json_encode($second,JSON_THROW_ON_ERROR)));
flashCheck(!array_key_exists('seen',$public)&&!array_key_exists('sourceChecked',$public),'Public projection must not leak dedup state');
flashCheck(!array_key_exists('pushUntil',$public['rows'][0])&&count($public['rows'])===5,'The public projection must preserve all visible rows, not delivery metadata');
$advance=['url'=>'https://nakajima-btob.com/product.php?id=10','title'=>'サンリオ 新作','date'=>'','advance'=>true,'advanceKind'=>'wholesale','schedule'=>'2027年5月 発売予定'];
$base=flashScanUpdate($second,['ナカジマ（卸）'=>[$advance]],['ナカジマ（卸）'=>true],$now+600000);
flashCheck(count($base['rows'])===count($second['rows']),'First advance scan is baseline only');
$new=flashScanUpdate($base,['ナカジマ（卸）'=>[$advance,array_replace($advance,['url'=>'https://nakajima-btob.com/product.php?id=11'])]],['ナカジマ（卸）'=>true],$now+900000);
flashCheck($new['rows'][0]['category']==='卸売先行情報'&&$new['rows'][0]['date']===''&&$new['rows'][0]['schedule']===$advance['schedule'],'New advance detection keeps release and discovery dates distinct');
echo "Flash scanner bootstrap, dedup, freshness and public snapshot tests passed.\n";

$probe=flashPublicSnapshot(['coverage'=>['A'=>'empty','B'=>'failed','C'=>'invalid'],'previousChecked'=>$prior]+$second);
flashCheck($probe['coverage']===['A'=>'empty','B'=>'failed']&&$probe['previousChecked']===$prior,'Only known source states are public');
foreach(['キタンクラブ','ブシカプ！','ベネリックカプセルトイ','サンスター文具'] as $maker){
 flashCheck(in_array($maker,FLASH_SOURCES,true),'Missing maker');
 $base=flashScanUpdate([],[$maker=>[$recent]],[$maker=>true],$prior);
 flashCheck(!$base['rows'],'Do not replay catalog on first scan');
}
