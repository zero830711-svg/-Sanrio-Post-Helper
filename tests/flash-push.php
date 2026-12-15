<?php
declare(strict_types=1);
define('FLASH_TEST',true);
require __DIR__.'/../server/lolipop/flash-push.php';
$now=1797353614440;
$new=['at'=>$now-1000,'pushUntil'=>$now+599000];
$other=['at'=>$now-2000,'pushUntil'=>$now+5000];
$rows=[
 ['at'=>$now-1000], // Old snapshot or backlog.
 ['at'=>$now-1000,'pushUntil'=>$now], // Stale at delivery.
 ['at'=>$now-1000,'pushUntil'=>(string)($now+70)], // No implicit numeric coercion.
 ['at'=>$now-1000,'pushUntil'=>$now+3600000], // Outside the allowed lifetime.
 ['at'=>$now+61000,'pushUntil'=>$now+62000], // Future detection.
 ['at'=>$now-3600001,'pushUntil'=>$now+1], // Detection window expired.
 $new,$other
];
if(flashPushRows($rows,0,$now)!==[$new,$other])throw new RuntimeException('Unexpected notification eligibility');
if(flashPushRows($rows,$new['at'],$now)!==[])throw new RuntimeException('Already notified rows must not be sent');
echo "Flash delivery guards passed.\n";
