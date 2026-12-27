<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';
$source=$argv[1]??'';
if(!in_array($source,CHII_PUBLIC_BACKUP_KEYS,true))exit(2);
try{
 $fetch='chii_extra_'.$source.'_list';$result=in_array($source,['ckrestaurant','ramenbuta','suizokukan'],true)?chii_series_catalog($source):(in_array($source,['epoch','dreams'],true)?chii_catalog_list($source):$fetch());
 if($source==='dreams'&&!empty($result['failed']))exit(1);
 $rows=array_values(array_filter($result['items']??[],static fn($item)=>chii_row($source,$item)!==null));
 if(!$rows)exit(1);
 $fetched=strtotime((string)($result['fetchedAt']??''));
 if(!$fetched||$fetched>time()||$fetched<time()-1800)exit(1);
 // This file contains only normalized facts sourced from public shop/event pages, never user data.
 echo chii_json(['source'=>$source,'items'=>$rows,'fetchedAt'=>gmdate('c',$fetched),'failed'=>$result['failed']??[]]);
}catch(Throwable){exit(1);}
