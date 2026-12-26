<?php
declare(strict_types=1);
define('SPH_FLOW_TEST',true);
require __DIR__.'/../server/lolipop/product-flow.php';
function daily_candidate(array $row,array $shop,array $names):?array {
 $code=(string)($row['itemCode']??'');$p=lw_product((string)($row['itemUrl']??''));
 if((string)($row['availability']??'')!=='1'||!$p||$p['id']!=='rakuten:'.$code||!str_starts_with($code,$shop['code'].':')||pf_blocked_shop($row))return null;
 $title=(string)($row['itemName']??'');
 if(preg_match('/中古|リユース|開封済|非正規|非公式|模倣|互換|風デザイン|予約|取り寄せ|受注生産|完売|在庫切れ/iu',$title))return null;
 $item=pf_catalog_candidate($row,$names);
 if(!$item||!str_starts_with((string)(parse_url($item['image'],PHP_URL_PATH)??''),'/'.$shop['code'].'/'))return null;
 // API-issued affiliate link must resolve to the exact matching item (no redirects/clicks).
 $params=[];parse_str((string)(parse_url($item['affiliate'],PHP_URL_QUERY)??''),$params);
 $target=is_string($params['pc']??null)?lw_product($params['pc']):null;
 if(!$target||$target['id']!==$p['id'])return null;
 $item['shop']=$shop['name'];
 $caption=html_entity_decode(strip_tags(str_ireplace(['<br>','<br/>','<br />'],"\n",(string)($row['itemCaption']??''))),ENT_QUOTES|ENT_HTML5,'UTF-8');
 return $item+['url'=>$p['url'],'shopLabel'=>$shop['name'],'caption'=>mb_substr($caption,0,3000),'price'=>max(0,(int)($row['itemPrice']??0)),'available'=>true,'checkedAt'=>gmdate('c')];
}
if(defined('SPH_DAILY_TEST'))return;
if($argc!==3){fwrite(STDERR,"Usage: fetch-daily-sanrio.php SETTINGS OUTPUT\n");exit(2);}
try{
 $settings=lw_validate_settings(require $argv[1]);$names=['サンリオ','Sanrio'];
 foreach(pf_catalog_characters() as [$primary,$aliases])$names=array_merge($names,$aliases);
 $shops=LW_MARKET_SHOPS;
 $shops['gourmandise']=['code'=>'gourmandise','name'=>'グルマンディーズ 楽天市場店','keyword'=>'サンリオ'];
 $items=[];$success=0;
 foreach($shops as $shop){
  try{
   usleep(1400000);$data=lw_gour_search($shop['keyword'],$settings,$shop['code'],1);$success++;
   foreach($data['items']??[] as $row){if(!is_array($row))continue;$item=daily_candidate($row,$shop,$names);if($item)$items[$item['code']]=$item;}
  }catch(Throwable $e){fwrite(STDERR,'Daily source unavailable: '.$shop['code']."\n");}
 }
 if(!$success)throw new RuntimeException('No reliable source response.');
 file_put_contents($argv[2],json_encode(array_values($items),JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR),LOCK_EX);chmod($argv[2],0600);
 echo 'DAILY verified shop responses='.$success.' product candidates='.count($items)."\n";
}catch(Throwable $e){fwrite(STDERR,"Daily collection failed; existing catalog and drafts retained.\n");exit(1);}
