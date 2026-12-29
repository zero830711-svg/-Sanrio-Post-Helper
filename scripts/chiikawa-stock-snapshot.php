<?php
declare(strict_types=1);
define('SPH_FLOW_TEST',true);define('SPH_STOCK_RUNNER',true);
require __DIR__.'/../server/lolipop/product-flow.php';
$settings=lw_validate_settings(require $argv[1]);
$shops=[];$count=0;$start=time();
foreach(PF_CHII_SHOPS as $shop=>$maker){
 try {
  $result=pf_chii_public_stock($shop,$settings);$rows=[];
  foreach($result['rows'] as $r){unset($r['affiliate'],$r['linkMode']);$rows[]=$r;}
  $shops[$shop]=$rows;$count+=count($rows);
  fwrite(STDERR,"Chiikawa official shop ".$shop.": ".count($rows)." buyable product pages verified (".($result['reason']??'cached').")\n");
 }catch(Throwable){fwrite(STDERR,"Chiikawa official shop ".$shop.": unavailable\n");}
}
if(!$count)exit(1);
echo "<?php\nreturn ".var_export(['at'=>$start,'shops'=>$shops],true).";\n";
