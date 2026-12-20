<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';

function expect_abema(bool $valid,string $label):void{if(!$valid)throw new RuntimeException($label);}
$check=new DateTimeImmutable('2026-12-21T03:00:00+09:00');
$html='<details id="goods-sellout-apology"><p>
 ① チケットをお持ちのお客様向け ▼受付期間 2026年12月4日（金）12:00〜12月25日（金）23:59
 ② すべてのお客様向け チケットをお持ちでないお客様も含め、グッズの受注販売を実施いたします。
 ▼受付期間 2026年12月26日（土）〜2027年1月10日（日）
 ▼受注受付予定場所 ちいかわぽけっとグッズストア <a href="'.CHII_ABEMA_GENERAL_SHOP.'">'.CHII_ABEMA_GENERAL_SHOP.'</a>
 2．チケットの払い戻しについて ▼受付期間 2026年12月3日（木）11:59まで</p></details>';
$result=chii_abema_rows($html,$check);
expect_abema(count($result['items'])===1,'one general listing only');
$item=$result['items'][0];
expect_abema($item['dateFacts']===['reservation'=>'2026-12-26'],'general opening is not event date, ticket-holder deadline, or refund date');
expect_abema($item['publicOrderEnd']==='2027-01-10'&&str_contains($item['schedule'],'チケット不要'),'correct eligibility and end date');
expect_abema(!preg_match('/12:00|23:59|11:59|在庫/u',$item['schedule']),'do not add a start time, ticket cutoff, refund time, or stock');
$valid=chii_row('abema_market',$item);
expect_abema($valid&&$valid['item']['extraSource']==='abema_market'&&$valid['item']['publicOrderEnd']==='2027-01-10','row retains date bounds and explicit source');
expect_abema(!isset($valid['item']['images']),'must not substitute event graphics for product images');
expect_abema(chii_abema_current($valid['item'],strtotime('2027-01-10T23:59:59+09:00')),'valid through end date JST');
expect_abema(!chii_abema_current($valid['item'],strtotime('2027-01-11T00:00:00+09:00')),'old snapshots expire after end date JST');
foreach([
 str_replace('② すべてのお客様向け','② 条件を満たすお客様向け',$html),
 str_replace('2027年1月10日（日）','2027年1月10日（月）',$html),
 str_replace(CHII_ABEMA_GENERAL_SHOP,'https://invalid.example/',$html),
] as $incorrect){
 $failed=false;
 try{chii_abema_rows($incorrect,$check);}catch(RuntimeException){$failed=true;}
 expect_abema($failed,'reject missing general section, wrong weekday, or unverified store');
}
echo "ABEMA general made-to-order dates isolated from ticket-holder and refund dates\n";
