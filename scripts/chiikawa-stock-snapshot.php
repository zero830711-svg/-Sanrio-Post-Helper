<?php
declare(strict_types=1);
define('SPH_FLOW_TEST',true);define('SPH_STOCK_RUNNER',true);
require __DIR__.'/../server/lolipop/product-flow.php';
$settings=lw_validate_settings(require $argv[1]);
$shops=[];$checkedAt=[];$count=0;$start=time();
$batch=pf_chii_public_batch(array_keys(PF_CHII_SHOPS),$settings);
foreach(PF_CHII_SHOPS as $shop=>$maker){
 try {
  $result=$batch[$shop]??['rows'=>[],'at'=>time(),'reason'=>'unavailable'];$rows=[];
  foreach($result['rows'] as $r){unset($r['affiliate'],$r['linkMode']);$rows[]=$r;}
  $shops[$shop]=$rows;$checkedAt[$shop]=$result['at'];$count+=count($rows);
  fwrite(STDERR,"Chiikawa official shop ".$shop.": ".count($rows)." buyable product pages verified (".($result['reason']??'cached').")\n");
 }catch(Throwable){fwrite(STDERR,"Chiikawa official shop ".$shop.": unavailable\n");}
}
if(!$count)exit(1);
echo "<?php\nreturn ".var_export(['at'=>$start,'checkedAt'=>$checkedAt,'shops'=>$shops],true).";\n";
