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
expect_chii(chii_today_rank(['release'=>'2026-12-19','reservation'=>'2026-12-19','listed'=>'2026-12-18'],$today)['kind']==='release_today');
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
