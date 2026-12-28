<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';
function expect_chii(bool $value): void {if(!$value)throw new RuntimeException('Chiikawa collection invariant failed');}
expect_chii(chii_jan('4571609412267')==='4571609412267'&&chii_jan('4571609412260')==='');
$before=['source'=>CHII_FEEDS['market'],'title'=>'ちいかわ ちいプラ ちいかわと自転車','officialTitle'=>'ちいかわ ちいプラ ちいかわと自転車【2026年12月18日先行予約・2026年12月25日発売】【2027年1月下旬より順次発送】','date'=>'2026-12-18T23:15:00+00:00','url'=>'https://chiikawamarket.jp/products/4571609412267','price'=>'1,650円','otaTopic'=>'chiikawa','officialProductCode'=>'4571609412267'];
$v=chii_row('market',$before);expect_chii($v!==null&&$v['jan']==='4571609412267');
expect_chii($v['facts']['listed']==='2026-12-19'&&$v['facts']['reservation']==='2026-12-18'&&$v['facts']['release']==='2026-12-25'&&$v['facts']['shipping']==='2027-01/下旬');
expect_chii(chii_row('market',array_replace($before,['url'=>$before['url'].'-01']))['key']===$v['key']);
expect_chii(chii_row('market',array_replace($before,['url'=>'https://chiikawamarket.jp.evil.example/products/1']))===null);
expect_chii(chii_row('market',array_replace($before,['title'=>'サンリオ商品']))===null);
expect_chii(chii_url('list','https://prtimes.jp/main/html/rd/p/000000475.000057928.html')!=='');
expect_chii(chii_url('takara','https://www.takaratomy-arts.co.jp/items/item.html?n=Y904455')!=='');
expect_chii(chii_url('bandai','https://www.bandai.co.jp/candy/products/2026/4570117923098000.html')!=='');
$facts=$v['facts'];$init=chii_event_plan(null,$facts);
expect_chii($init['new']&&count($init['dates'])===4);
expect_chii(chii_event_plan($facts,$facts)===['new'=>false,'changes'=>[],'dates'=>[]]);
$delta=chii_event_plan($facts,array_replace($facts,['release'=>'2027-01-02','shipping'=>null]));
expect_chii($delta['dates']===['release'=>'2027-01-02']&&!isset($delta['changes']['shipping'])&&$delta['changes']['release']['from']==='2026-12-25');
expect_chii(chii_dates(['schedule'=>'発売時期：2027年2月下旬'],'takara')['release']==='2027-02/下旬');
expect_chii(chii_dates(['title'=>'ちいかわ 2027年2月31日発売'],'list')['release']===null);
echo "Chiikawa collector URL, JAN, date separation, and change tracking fixtures passed\n";
$dated=['source'=>CHII_FEEDS['market'],'title'=>'ちいかわ 新作マスコット','date'=>'2026-12-24T18:00:00+09:00','url'=>'https://chiikawamarket.jp/products/new-dated-fixture','otaTopic'=>'chiikawa','market'=>true,'offerAvailable'=>false,'dateFacts'=>['release'=>'2027-01-08'],'releaseCollection'=>'https://chiikawamarket.jp/collections/20270108'];
$checked=chii_row('market',$dated);
expect_chii($checked['facts']['release']==='2027-01-08'&&$checked['item']['releaseCollection']===$dated['releaseCollection']&&$checked['item']['offerAvailable']===false);
expect_chii(chii_dates(array_replace($dated,['releaseCollection'=>'https://example.com/collections/20270108']),'market')['release']===null);
$growthDay=new DateTimeImmutable('2026-12-25',new DateTimeZone('Asia/Tokyo'));
expect_chii(chii_today_rank($checked['facts'],$growthDay)['kind']==='listed');
echo "Verified future market release survives sold-out/pre-sale state without claiming availability\n";

$sourceColumns=array_map('chii_storage_source',array_keys(CHII_FEEDS));
expect_chii(count($sourceColumns)===count(array_unique($sourceColumns)));
foreach(CHII_FEEDS as $key=>$label)expect_chii(chii_public_source(chii_storage_source($key))===$key);
expect_chii(chii_storage_source('bandai_capsule')==='bandai_capsu'&&chii_storage_source('takashimaya_kyoto')==='takashimaya_');
if(($dsn=getenv('CHII_TEST_DSN'))!==false&&$dsn!==''){
 $db=chii_db(['db_dsn'=>$dsn,'db_user'=>'chiitest','db_password'=>'fixture-only']);
 chii_init($db);
 $now=time();
 $result=['fetchedAt'=>gmdate('c',$now),'items'=>[$before],'failed'=>[]];
 $first=chii_store($db,'market',$result,$now);$again=chii_store($db,'market',$result,$now+1);
 expect_chii($first['new']===1&&$first['changed']===0&&$again['new']===0&&$again['changed']===0);
 $after=$before;$after['officialTitle']=str_replace('2026年12月25日発売','2026年12月26日発売予定',$after['officialTitle']);
 $result['items']=[$after];$result['fetchedAt']=gmdate('c',$now+2);
 expect_chii(chii_store($db,'market',$result,$now+2)['changed']===1);
 $stale=chii_store($db,'market',['fetchedAt'=>gmdate('c',$now),'items'=>[$before],'snapshot'=>true],$now+3);
 expect_chii($stale['changed']===0);
 $r=chii_report($db);expect_chii($r['counts']===['items'=>1,'listings'=>1,'events'=>7,'runs'=>4]);
 expect_chii($r['sources']['market']['result']==='snapshot');
 echo "Isolated MySQL storage, idempotency, date update and stale-source tests passed\n";
}

$jst=new DateTimeZone('Asia/Tokyo');$today=new DateTimeImmutable('2026-12-19 00:00:00',$jst);
expect_chii(chii_today_rank(['release'=>'2026-12-19','admission'=>'2026-12-20'],$today)['kind']==='admission_soon');
expect_chii(chii_today_rank(['release'=>'2026-12-19','reservation'=>'2026-12-19','listed'=>'2026-12-18'],$today)['kind']==='reservation_today');
expect_chii(chii_today_rank(['release'=>'2026-12-26','listed'=>'2026-12-18'],$today)['kind']==='release_soon');
expect_chii(chii_today_rank(['announced'=>'2026-12-18'],$today)['kind']==='announced');
expect_chii(chii_today_rank(['announced'=>'2026-12-17','shipping'=>'2026-12-19','release'=>'2026-12/下旬'],$today)===null);
expect_chii(chii_today_rank(['listed'=>'2026-12-19','offerAvailable'=>false],$today)===null);
if(isset($db)){
 $result['items']=[$before];$result['fetchedAt']='2026-12-19T00:00:00+09:00';
 // A new fixture URL and identity keep the SQL test isolated from the earlier scenario.
 $result['items'][0]['url']='https://chiikawamarket.jp/products/shortlist-fixture';$result['items'][0]['officialProductCode']='';$result['items'][0]['date']='2026-12-17T10:00:00+09:00';
 chii_store($db,'market',$result,$today->getTimestamp());
 $deck=chii_today($db,$today->modify('+9 hours')->getTimestamp());
 $pick=array_values(array_filter($deck['candidates'],static fn($r)=>str_ends_with($r['item']['url'],'/shortlist-fixture')))[0]??[];
 expect_chii($deck['asOf']==='2026-12-19'&&($pick['reason']??'')==='release_soon'&&!isset($pick['sort']));
}

$shop=['source'=>'あみあみ','otaTopic'=>'chiikawa','title'=>'ちいかわ 自転車グッズ','url'=>'https://www.amiami.jp/top/detail/detail?gcode=FIGURE-123456','verifiedJan'=>'4571609412267','schedule'=>'予約掲載 ・ 販売元の発売表記：2027年4月（日付未定）','dateFacts'=>['reservation'=>'2026-12-19','release'=>'2027-04-01']];
$mfg=['source'=>'エンスカイ','otaTopic'=>'chiikawa','title'=>'ちいかわ 自転車グッズ','url'=>'https://www.ensky.co.jp/item/1234.html','verifiedJan'=>'4571609412267','schedule'=>'発売日：2026年12月19日','dateFacts'=>['release'=>'2026-12-19']];
$event=['source'=>'ちいかわインフォ','otaTopic'=>'chiikawa','title'=>'ちいかわ イベント','url'=>'https://chiikawa-info.jp/p26/event/index.html','dateFacts'=>['event_start'=>'2026-12-19','event_end'=>'2026-12-23','reservation'=>'2026-12-00']];
$shopRow=chii_row('amiami',$shop);$mfgRow=chii_row('ensky',$mfg);$eventRow=chii_row('info',$event);
expect_chii($shopRow&&$mfgRow&&$eventRow&&$shopRow['key']===$mfgRow['key']&&$mfgRow['key']===$v['key']);
expect_chii($shopRow['facts']['reservation']===null&&$shopRow['facts']['release']===null&&$eventRow['facts']['reservation']===null);
expect_chii(chii_today_rank($eventRow['facts'],$today)['kind']==='event_start_today');
expect_chii(chii_today_rank(array_replace($eventRow['facts'],['event_end'=>'2026-12-18']),$today)===null);
expect_chii(chii_row('amiami',array_replace($shop,['url'=>'https://www.amiami.jp.evil.example/top/detail/detail?gcode=FIGURE-123456']))===null);
expect_chii(chii_extra_image('seven','https://www.sej.co.jp/library/contents/cmp/ck2612/matome/img/kv_ck2612.jpg')&&!chii_extra_image('seven','https://www.sej.co.jp.evil.example/x.jpg'));
if(isset($db)){
 $checkTime=$today->modify('+10 hours')->getTimestamp();
 $run=static fn($items)=>['items'=>$items,'failed'=>[],'fetchedAt'=>gmdate('c',$checkTime)];
 chii_store($db,'amiami',$run([$shop]),$checkTime);
 chii_store($db,'ensky',$run([$mfg]),$checkTime);
 chii_store($db,'info',$run([$event]),$checkTime);
 $officialCapsule=['url'=>'https://www.bandai.co.jp/catalog/item.php?jan_cd=4582770055139000','title'=>'ちいかわ マカロンミラーチャーム','source'=>'バンダイ公式ガチャ','otaTopic'=>'chiikawa','dateFacts'=>['release'=>'2026-12/下旬']];
 $officialVenue=['url'=>'https://www.takashimaya.co.jp/kyoto/departmentstore/topics/13_1_20261210113307/?category=event-campaign','title'=>'ちいかわ POP UP STORE（京都高島屋）','source'=>'京都高島屋','otaTopic'=>'chiikawa','dateFacts'=>['event_start'=>(new DateTimeImmutable('@'.$checkTime))->setTimezone(new DateTimeZone('Asia/Tokyo'))->modify('+2 days')->format('Y-m-d')]];
 chii_store($db,'bandai_capsule',$run([$officialCapsule]),$checkTime);
 chii_store($db,'takashimaya_kyoto',$run([$officialVenue]),$checkTime);
 $views=chii_extra_views($db,$checkTime);
 expect_chii(($views['bandai_capsule']['items'][0]['url']??'')===$officialCapsule['url']);
 expect_chii(($views['bandai_capsule']['items'][0]['firstCollectedAt']??'')===gmdate('c',$checkTime));
 expect_chii(($views['takashimaya_kyoto']['items'][0]['url']??'')===$officialVenue['url']);
 expect_chii(count(array_filter(chii_today($db,$checkTime)['weekly'],static fn($r)=>($r['item']['url']??'')===$officialVenue['url']))===1);

 expect_chii(count($views)===count(CHII_EXTRA_FEEDS)&&$views['amiami']['items'][0]['verifiedJan']==='4571609412267'&&!$views['amiami']['failed']);
 chii_run_record($db,'info','failed',null,0,0,0);
 expect_chii(chii_extra_views($db,$checkTime)['info']['snapshot']);
 $deck=chii_today($db,$checkTime);
 $pick=array_values(array_filter($deck['candidates'],static fn($r)=>$r['item']['url']===$mfg['url']))[0]??[];
 expect_chii(in_array($shop['url'],array_column($pick['item']['relatedSources']??[],'url'),true)&&($pick['reason']??'')==='release_today');
 expect_chii(!chii_extra_views($db,$checkTime+37*3600)['info']['items']);
}
echo "Five-source endpoint fixtures: verified JAN, exact event dates, and retailer date separation passed\n";

$backupTime=$today->modify('+9 hours')->getTimestamp();
$backup=chii_json(['source'=>'info','items'=>[$event],'fetchedAt'=>gmdate('c',$backupTime)]);
expect_chii(chii_public_backup('info',$backup,$backupTime+3600)['snapshot']===true);
expect_chii(chii_public_backup('info',$backup,$backupTime+37*3600)===null&&chii_public_backup('amiami',$backup,$backupTime+1)===null);
echo "Public-source fallback freshness and source separation passed\n";

if(isset($db)){
 $weeklyNames=array_column(array_column($deck['weekly']??[],'item'),'title');
 expect_chii(in_array($event['title'],$weeklyNames,true)&&in_array($mfg['title'],$weeklyNames,true));
 foreach($deck['weekly'] as $entry)expect_chii(($entry['reason']??'')!=='listing_found');
}

expect_chii(chii_today_rank(['appearance'=>'2026-12-19'],$today)['kind']==='appearance_today');
expect_chii(chii_dates(['dateFacts'=>['appearance'=>'2026-12']],'namco')['appearance']==='2026-12');
expect_chii(chii_url('taito','https://www.taito.co.jp/prize/1234567890')!=='');
expect_chii(chii_url('namco','https://bandainamco-am.co.jp/game_center/prize/detail.html?prize=P15708')!=='');

$familyRow=chii_row('family',['url'=>'https://www.family.co.jp/goods/charakuji/4754152.html','title'=>'アニメちいかわ ヤーッ!!グミ','source'=>'ファミリーマート','otaTopic'=>'chiikawa','dateFacts'=>['release'=>'2026-12-21'],'schedule'=>'発売日：12月21日 午後から順次発売']);
expect_chii($familyRow!==null&&$familyRow['key']===hash('sha256','url:https://www.bandai.co.jp/candy/products/2026/4570117933547000.html'));
expect_chii($familyRow['facts']['release']==='2026-12-21');
expect_chii(chii_today_rank(['appearance'=>'2026-12/上旬'],$today)===null);

$verifiedBooking=['source'=>'ちいかわもぐもぐ本舗','otaTopic'=>'chiikawa','title'=>'鎌倉店 事前入店予約のスケジュールについて','url'=>'https://www.chiikawamogumogu.jp/2026/12/10/post-2908/','dateFacts'=>['admission'=>'2026-12-21','booking_deadline'=>'2026-12-24'],'bookingDeadlineAt'=>'2026-12-24T18:00:00+09:00'];
$cutoffFacts=chii_row('mogumogu',$verifiedBooking)['facts'];
$deadlineDay=new DateTimeImmutable('2026-12-24 00:00:00',$jst);
expect_chii(chii_today_rank($cutoffFacts,$deadlineDay,$deadlineDay->modify('+17 hours')->getTimestamp())['kind']==='booking_deadline_today');
expect_chii(chii_today_rank($cutoffFacts,$deadlineDay,$deadlineDay->modify('+18 hours')->getTimestamp())===null);
expect_chii(chii_row('mogumogu',array_replace($verifiedBooking,['bookingDeadlineAt'=>'2026-12-24T18:00:00Z']))['facts']['booking_deadline']===null);
echo "Official timed booking cutoff ranks independently and expires at the stated time\n";
$mark=['id'=>'https://item.rakuten.co.jp/casmin/chii/','keys'=>['url:https://item.rakuten.co.jp/casmin/chii/'],'state'=>'done','time'=>time()*1000,'item'=>['title'=>'ちいかわ 弁当箱','url'=>'https://item.rakuten.co.jp/casmin/chii/']];
if(!chii_history_entry($mark,time())||chii_history_entry(array_replace($mark,['state'=>'invalid']),time())||chii_history_entry(array_replace($mark,['time'=>time()*1000+9999999]),time()))throw new RuntimeException('Chiikawa posting history validation failed');
