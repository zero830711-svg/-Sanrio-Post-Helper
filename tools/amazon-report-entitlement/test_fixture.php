<?php
define('RP_TEST',true);require __DIR__.'/report_probe.php';
function check($v){if(!$v)throw new RuntimeException('fixture assertion');}
$row=['filename'=>'private-name','md5'=>'dummy','size'=>10,'lastModified'=>'dummy'];
$res=rp_summary(['reports'=>[$row+['reportType'=>'CREATOR_CENTRAL'],$row+['reportType'=>'CREATOR_CONNECTIONS'],$row]]);
check($res===['state'=>'listed','status'=>200,'report_count'=>3,'creator_central'=>1,'creator_connections'=>1,'unknown'=>1]);
check(rp_summary(['reports'=>[]])['report_count']===0);
check(rp_summary(['reports'=>[['filename'=>'private-name']]])['state']==='invalid_schema');
check(!str_contains(json_encode($res),'private-name'));
echo "fixtures passed\n";
