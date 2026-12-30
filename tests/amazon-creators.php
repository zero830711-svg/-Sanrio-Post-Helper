<?php
declare(strict_types=1);
define('SPH_AMAZON_TEST',true);
require __DIR__.'/../server/lolipop/amazon-creators.php';
function check_am(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
function reject_am(callable $f):void{try{$f();}catch(RuntimeException $e){return;}throw new RuntimeException('Invalid credentials accepted');}
check_am(am_product_image_url('https://m.media-amazon.com/images/I/A1+BC._AC_SL500_.jpg'),'Catalog image was rejected');
foreach(['http://m.media-amazon.com/images/I/test.jpg','https://m.media-amazon.com.evil.test/images/I/test.jpg','https://m.media-amazon.com/images/I/test.svg','https://m.media-amazon.com/other/test.jpg'] as $bad)check_am(!am_product_image_url($bad),'Invalid image URL accepted');
$settings=['credentialId'=>'amzn1.application-oa2-client.'.str_repeat('a',32),'secret'=>'FAKE_TEST_SECRET_NOT_REAL_123456','version'=>'3.3','partnerTag'=>'test-22'];
check_am(am_validate($settings)===$settings,'Credential validation changed values');
check_am(am_endpoint('3.3')==='https://api.amazon.co.jp/auth/o2/token','Japan token host mismatch');
reject_am(fn()=>am_validate(array_replace($settings,['version'=>'https://evil.test'])));
reject_am(fn()=>am_validate(array_replace($settings,['credentialId'=>'wrong'])));
reject_am(fn()=>am_validate(array_replace($settings,['partnerTag'=>'wrong-20'])));
check_am(!str_contains(json_encode(am_public($settings)),$settings['secret'])&&!array_key_exists('credentialId',am_public($settings)),'Credentials exposed in public settings');
$calls=[];
$transport=static function($url,$payload,$headers)use(&$calls){$calls[]=[$url,$payload,$headers];if(count($calls)===1)return ['status'=>200,'data'=>['access_token'=>'FAKE_TOKEN_NOT_REAL_123456','expires_in'=>3600]];
 return ['status'=>200,'data'=>['searchResult'=>['items'=>[['detailPageURL'=>'https://www.amazon.co.jp/dp/B000000001?tag=test-22','itemInfo'=>['title'=>['displayValue'=>'サンリオのテスト商品']],'images'=>['primary'=>['medium'=>['url'=>'https://m.media-amazon.com/images/I/test.jpg']]]],['detailPageURL'=>'https://evil.test','itemInfo'=>['title'=>['displayValue'=>'Bad link']]]]]]];};
$result=am_search($settings,'サンリオ',$transport);
check_am($calls[0][1]['scope']==='creatorsapi::default'&&$calls[0][1]['client_secret']===$settings['secret'],'OAuth request mismatch');
check_am($calls[1][0]==='https://creatorsapi.amazon/catalog/v1/searchItems'&&$calls[1][1]['marketplace']==='www.amazon.co.jp'&&$calls[1][1]['partnerTag']==='test-22','Search request mismatch');
check_am($calls[1][1]['itemCount']===10&&$calls[1][1]['itemPage']===1,'Search must request ten items on page one');
check_am(count($result['items'])===1&&$result['items'][0]['image']==='https://m.media-amazon.com/images/I/test.jpg','Result URL validation failed');
check_am(!str_contains(json_encode($result),$settings['secret'])&&!str_contains(json_encode($result),'FAKE_TOKEN'),'Token or secret returned in search');
check_am(str_contains(am_error(403,false),'利用権限')&&str_contains(am_error(401,true),'認証情報'),'Authentication and API access not distinguished');
$file=am_dir().'/unit-test.json';try{am_write($file,$settings);check_am((fileperms($file)&0777)===0600,'Private file permissions incorrect');check_am(am_read($file)===$settings,'Saved credentials damaged');}finally{if(is_file($file))unlink($file);}
echo "Amazon JP auth, secret redaction, search payload, URL safety and private storage verified\n";

foreach([true,false] as $tokenFailure){
 $count=0;
 try{
  am_search($settings,'サンリオ',static function()use(&$count,$tokenFailure){$count++;return (!$tokenFailure&&$count===1)?['status'=>200,'data'=>['access_token'=>'FAKE_TOKEN_NOT_REAL_123456','expires_in'=>3600]]:['status'=>403,'data'=>['message'=>'PRIVATE_PROVIDER_RESPONSE']];});
  throw new RuntimeException('403 accepted');
 }catch(AmConnectionException $e){
  check_am($e->stage===($tokenFailure?'authentication':'product-search')&&$e->upstreamStatus===403,'Failed stage not identified');
  check_am(!str_contains($e->getMessage(),'PRIVATE_PROVIDER_RESPONSE')&&!str_contains($e->getMessage(),'48時間'),'Unsafe or misleading error');
  check_am($count===($tokenFailure?1:2),'Unexpected automatic retry');
 }
}
echo "Authentication and product permission failures distinguished without exposing provider responses\n";

$now=1800000000;$requests=[];
$fixture=static function($s,$query)use(&$requests){$requests[]=$query;return ['partnerTag'=>'test-22','items'=>[
 ['title'=>'サンリオ キティのバッグ','url'=>'https://www.amazon.co.jp/dp/B000000001?tag=test-22&ref_=original','image'=>'https://m.media-amazon.com/images/I/test.jpg'],
 ['title'=>'サンリオ 同じ商品','url'=>'https://www.amazon.co.jp/dp/B000000001?tag=test-22&ref_=duplicate','image'=>''],
 ['title'=>' unrelated product','url'=>'https://www.amazon.co.jp/dp/B000000002?tag=test-22','image'=>''],
 ['title'=>'サンリオ 不正ホスト','url'=>'https://www.amazon.co.jp.evil.test/dp/B000000003','image'=>'']
 ]];};
$state=am_auto_tick([],$settings,$now,$fixture);
check_am(count(am_auto_public($state,$now)['items'])===1,'ASIN dedupe or Sanrio filtering failed');
check_am($requests===['サンリオ'],'First query is not broad discovery');
$cached=am_auto_tick($state,$settings,$now+1799,$fixture);check_am($cached===$state&&count($requests)===1,'Cache cooldown made extra API calls');
$next=am_auto_tick($state,$settings,$now+1800,$fixture);check_am($requests[1]==='ハローキティ ぬいぐるみ','Search rotation failed');
check_am(count(am_auto_public($next,$now+1800)['items'])===1,'Duplicate product accumulated');
check_am(am_auto_public($next,$now+1800+86400)['items']===[],'Expired product content displayed');
$failed=am_auto_tick($next,$settings,$now+3600,static function(){throw new AmConnectionException(429,false);});
check_am(count(am_auto_public($failed,$now+3600)['items'])===1&&$failed['queryIndex']===$next['queryIndex'],'Failure lost candidates or advanced query');
check_am($failed['nextAt']===$now+3600+21600&&$failed['autoState']==='error','Rate-limit backoff missing');
$unexpected=am_auto_tick([],$settings,$now,static function(){throw new RuntimeException('PRIVATE_TOKEN_RESPONSE');});
check_am(!str_contains(json_encode(am_auto_public($unexpected,$now)),'PRIVATE_TOKEN'),'Discovery error leaked provider content');
check_am(count(am_auto_queries())===193,'Discovery rotation changed');check_am(in_array('JOCHUM キーホルダー',am_auto_queries(),true)&&in_array('タキシードサム ぬいぐるみ',am_auto_queries(),true),'All-character discovery coverage missing');
$jochum=am_auto_tick([],$settings,$now,static fn()=>['partnerTag'=>'test-22','items'=>[['title'=>'JOCHUM キーホルダー','url'=>'https://www.amazon.co.jp/dp/B000000004','image'=>'']]]);check_am(count(am_auto_public($jochum,$now)['items'])===1,'Expanded character filter rejected JOCHUM');
echo "Amazon discovery ASIN dedupe, query rotation, cache TTL, retained candidates and backoff verified\n";

$pageCalls=[];
$paged=static function($url,$payload,$headers)use(&$pageCalls){$pageCalls[]=$payload;if(isset($payload['grant_type']))return ['status'=>200,'data'=>['access_token'=>'FAKE_TOKEN_NOT_REAL_123456']];$items=[];for($i=0;$i<10;$i++)$items[]=['detailPageURL'=>'https://www.amazon.co.jp/dp/B'.sprintf('%09d',$i),'itemInfo'=>['title'=>['displayValue'=>'商品 '.$i]]];return ['status'=>200,'data'=>['searchResult'=>['items'=>$items,'totalResultCount'=>99]]];};
$page2=am_search($settings,'サンリオ',$paged,2);check_am(count($page2['items'])===10&&$page2['page']===2&&$page2['hasMore']===true&&$page2['totalResults']===99,'Pagination metadata or ten results missing');check_am($pageCalls[1]['itemPage']===2,'Page two was not requested');
$last=am_search($settings,'サンリオ',$paged,10);check_am($last['hasMore']===false,'Page ten must stop');
$newest=am_search($settings,'サンリオ',$paged,2,false,[],'NewestArrivals');
check_am($newest['sortBy']==='NewestArrivals'&&end($pageCalls)['sortBy']==='NewestArrivals','Newest sort must be forwarded to Amazon');
$before=count($pageCalls);reject_am(fn()=>am_search($settings,'サンリオ',$paged,0));reject_am(fn()=>am_search($settings,'サンリオ',$paged,11));check_am(count($pageCalls)===$before,'Invalid pages made external requests');
$empty=am_search($settings,'見つからない',static fn($url,$p,$h)=>isset($p['grant_type'])?['status'=>200,'data'=>['access_token'=>'FAKE_TOKEN_NOT_REAL_123456']]:['status'=>200,'data'=>['searchResult'=>['items'=>[],'totalResultCount'=>0]]]);check_am($empty['items']===[]&&$empty['hasMore']===false,'Empty result must not continue');
echo "Ten-result search, explicit page selection, page limit and empty results verified\n";

// Persistent storage must survive removal of the old temporary directory.
$storageTest=sys_get_temp_dir().'/sph-am-storage-test-'.bin2hex(random_bytes(8));
mkdir($storageTest,0700);mkdir($storageTest.'/old',0700);
try{
 file_put_contents($storageTest.'/old/settings.json',json_encode($settings));
 $pool=['items'=>[['asin'=>'B000000001','url'=>'https://www.amazon.co.jp/dp/B000000001?tag=original-22','title'=>'サンリオ','fetchedAt'=>time()]],'queryIndex'=>4];
 file_put_contents($storageTest.'/old/auto.json',json_encode($pool));
 $persistent=am_storage($storageTest.'/persistent',$storageTest.'/old');
 check_am(am_read($persistent.'/settings.php')===$settings,'Legacy credentials were not migrated');
 check_am(am_read($persistent.'/auto.php')===$pool,'Legacy candidate links or rotation were changed');
 check_am(str_starts_with(file_get_contents($persistent.'/settings.php'),am_guard()),'Credentials lack an executable PHP guard');
 unlink($storageTest.'/old/settings.json');unlink($storageTest.'/old/auto.json');rmdir($storageTest.'/old');
 check_am(am_storage($storageTest.'/persistent',$storageTest.'/old')===$persistent&&am_read($persistent.'/settings.php')===$settings,'Persistent settings depended on temporary storage');
 mkdir($storageTest.'/old',0700);file_put_contents($storageTest.'/old/settings.json',json_encode(array_replace($settings,['secret'=>'OLD_FAKE_SECRET_DO_NOT_USE'])));
 check_am(am_read(am_storage($persistent,$storageTest.'/old').'/settings.php')===$settings,'Migration overwrote current credentials');
 file_put_contents($storageTest.'/bad.php','not json');reject_am(fn()=>am_read($storageTest.'/bad.php'));
 check_am(am_public($settings)['storageVersion']==='persistent-3534','Storage version missing');
 echo "Persistent storage, legacy candidate/settings migration, PHP guards and corrupt-file protection verified\n";
}finally{
 foreach(glob($storageTest.'/persistent/*')?:[] as $f)unlink($f);@unlink($storageTest.'/persistent/.htaccess');@rmdir($storageTest.'/persistent');
 foreach(glob($storageTest.'/old/*')?:[] as $f)unlink($f);@rmdir($storageTest.'/old');@unlink($storageTest.'/bad.php');@rmdir($storageTest);
}

$eanSearch=['searchResult'=>['items'=>[[
    'itemInfo'=>['title'=>['displayValue'=>'サンリオ玩具'],'externalIds'=>['eans'=>['displayValues'=>['4904810959199']]]],
    'detailPageURL'=>'https://www.amazon.co.jp/dp/B0FFGJ8P3Q',
]]]];
if((am_results($eanSearch,true)[0]['eans']??[])!==['4904810959199']||isset(am_results($eanSearch)[0]['eans'])){
    throw new RuntimeException('EANs must only be returned for explicit JAN lookups');
}

$listing=['condition'=>['value'=>'New'],'isBuyBoxWinner'=>true,'merchantInfo'=>['id'=>'AN1VRQENFRJN5']];
$verifiedItem=['asin'=>'B000000001','detailPageURL'=>'https://www.amazon.co.jp/dp/B000000001?tag=test-22',
 'itemInfo'=>['title'=>['displayValue'=>'サンリオ商品'],'externalIds'=>['eans'=>['displayValues'=>['4550624664301']]]],
 'offersV2'=>['listings'=>[$listing]]];
$makerRow=$verifiedItem;
$makerRow['itemInfo']['byLineInfo']['manufacturer']['displayValue']='株式会社ナカジマコーポレーション';
$makerResult=static fn($row)=>am_results(['searchResult'=>['items'=>[$row]]],false,[],'test-22',am_makers()[0]);
check_am(am_auto_queries()[4]==='ナカジマコーポレーション サンリオ','Manufacturer slot missing');
check_am(($makerResult($makerRow)[0]['jan']??'')==='4550624664301','Maker match failed');
check_am(!$makerResult($verifiedItem),'Unconfirmed maker accepted');
$makerRow['offersV2']['listings'][0]['merchantInfo']['id']='OTHER';
check_am(!$makerResult($makerRow),'Unconfirmed seller accepted');
$verified=static fn(array $item):array=>am_results(['searchResult'=>['items'=>[$item]]],false,['4550624664301'],'test-22');
check_am(count($verified($verifiedItem))===1,'Official JAN and Amazon retail offer were rejected');
foreach([
 [],
 [array_replace($listing,['merchantInfo'=>['id'=>'ASPOOF1234','name'=>'Amazon.co.jp']])],
 [array_replace($listing,['merchantInfo'=>['id'=>'AVALID1234']])],
 [array_replace($listing,['condition'=>['value'=>'Used']])],
 [array_replace($listing,['isBuyBoxWinner'=>false])],
] as $listings)check_am(!$verified(array_replace($verifiedItem,['offersV2'=>['listings'=>$listings]])),'An unverified offer was accepted');
foreach([['9999999999999'],['4550624664301','9999999999999']] as $eans){
 $item=$verifiedItem;$item['itemInfo']['externalIds']['eans']['displayValues']=$eans;
 check_am(!$verified($item),'A non-matching or mixed JAN was accepted');
}

$namedShop=array_replace($listing,['merchantInfo'=>['id'=>'AVALID1234','name'=>'玩具店']]);
$thirdParty=$verified(array_replace($verifiedItem,['offersV2'=>['listings'=>[$namedShop]]]))[0]??[];
check_am(($thirdParty['needsSellerReview']??null)===true&&($thirdParty['seller']??null)==='玩具店','Named reseller must require explicit review');
$chiiRow=['asin'=>'B000000001','detailPageURL'=>'https://www.amazon.co.jp/dp/B000000001?tag=test-22','itemInfo'=>['title'=>['displayValue'=>'スケーター ちいかわ 弁当箱'],'byLineInfo'=>['brand'=>['displayValue'=>'スケーター(Skater)']]],'images'=>['primary'=>['medium'=>['url'=>'https://m.media-amazon.com/images/I/test.jpg']]],'offersV2'=>['listings'=>[['condition'=>['value'=>'New'],'isBuyBoxWinner'=>true,'merchantInfo'=>['id'=>'AN1VRQENFRJN5'],'availability'=>['type'=>'IN_STOCK'],'price'=>['money'=>['currency'=>'JPY','amount'=>880]]]]]];
$chiiFn=static fn($row)=>am_results(['searchResult'=>['items'=>[$row]]],false,[],'test-22','スケーター',true);
check_am(count($chiiFn($chiiRow))===1,'Verified Chiikawa Amazon product rejected');
foreach(['OUTOFSTOCK','PREORDER','LEADTIME','UNKNOWN',''] as $type){$bad=$chiiRow;$bad['offersV2']['listings'][0]['availability']['type']=$type;check_am(!$chiiFn($bad),'Unconfirmed stock accepted');}
$bad=$chiiRow;$bad['offersV2']['listings'][0]['merchantInfo']['id']='OTHERSELLER';check_am(!$chiiFn($bad),'Non-Amazon seller accepted');
$bad=$chiiRow;$bad['itemInfo']['byLineInfo']['brand']['displayValue']='Unknown';check_am(!$chiiFn($bad),'Unknown brand accepted');
echo "Chiikawa Amazon seller, brand and explicit in-stock test passed\n";

$at=1800000000;$calls=[];
$search=static function($s,$maker)use(&$calls){$calls[]=$maker;return ['items'=>[['title'=>'ちいかわ テスト商品','maker'=>$maker,'url'=>'https://www.amazon.co.jp/dp/B000000001?tag=test-22','image'=>'https://m.media-amazon.com/images/I/test.jpg','seller'=>'Amazon.co.jp','inStock'=>true]],'partnerTag'=>$s['partnerTag']];};
[$chiState,$chiResult]=am_chii_stock_tick([],$settings,'スケーター',$at,$search);
check_am(count($calls)===1&&$chiResult['checkedAt']===$at&&$chiResult['ok']===true,'Chiikawa stock fetch missing evidence timestamp');
[$chiState,$cached]=am_chii_stock_tick($chiState,$settings,'スケーター',$at+1799,$search);
check_am(count($calls)===1&&$cached['checkedAt']===$at&&!empty($cached['cached']),'Cached stock claimed a fresh check or made duplicate call');
[$chiState,$second]=am_chii_stock_tick($chiState,$settings,'グルマンディーズ',$at+1799,$search);
check_am($calls===['スケーター','グルマンディーズ']&&$second['checkedAt']===$at+1799,'Second maker did not receive independent evidence');
check_am(am_chii_stock_cached($chiState,$settings,'スケーター',$at+1800)===null,'Stale stock cache not expired');
check_am(am_chii_stock_cached($chiState,array_replace($settings,['partnerTag'=>'different-22']),'グルマンディーズ',$at+1799)===null,'Different credentials reused old affiliate data');
[$chiState,$bad]=am_chii_stock_tick($chiState,$settings,'粧美堂',$at+1800,static function(){throw new AmConnectionException(429,false);});
check_am(!$bad['ok']&&$chiState['nextAt']===$at+1800+21600&&$bad['upstreamStatus']===429,'Provider backoff missing');
[$chiState,$paused]=am_chii_stock_tick($chiState,$settings,'バンダイ',$at+1801,$search);
check_am(!$paused['ok']&&count($calls)===2&&$paused['items']===[],'Unverified stock returned or retry bypassed provider cooldown');
echo "Independent Chiikawa maker cache, true timestamps, expiry and provider backoff verified\n";
