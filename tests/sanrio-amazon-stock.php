<?php
declare(strict_types=1);
define('SPH_AMAZON_TEST',true);
require __DIR__.'/../server/lolipop/amazon-creators.php';
function san_check(bool $value,string $message):void{if(!$value)throw new RuntimeException($message);}
$settings=['credentialId'=>'amzn1.application-oa2-client.'.str_repeat('s',32),'secret'=>'FAKE_TEST_NOT_REAL_123456','version'=>'3.3','partnerTag'=>'test-22'];
$row=['asin'=>'B000000001','detailPageURL'=>'https://www.amazon.co.jp/dp/B000000001?tag=test-22&ref_=original',
 'itemInfo'=>['title'=>['displayValue'=>'スケーター サンリオ ハローキティ 弁当箱'],'byLineInfo'=>['brand'=>['displayValue'=>'スケーター(Skater)']],'externalIds'=>['eans'=>['displayValues'=>['4973307654321']]]],
 'images'=>['primary'=>['medium'=>['url'=>'https://m.media-amazon.com/images/I/test.jpg']]],
 'offersV2'=>['listings'=>[['condition'=>['value'=>'New'],'isBuyBoxWinner'=>true,'merchantInfo'=>['id'=>'AN1VRQENFRJN5'],'availability'=>['type'=>'IN_STOCK'],'price'=>['money'=>['currency'=>'JPY','amount'=>880]]]]]];
$result=static fn(array $row)=>am_results(['searchResult'=>['items'=>[$row]]],false,[],'test-22','スケーター',true,'sanrio');
san_check(count($result($row))===1&&$result($row)[0]['price']===880,'Strict legitimate available product rejected');
foreach(['OUTOFSTOCK','PREORDER','LEADTIME','UNKNOWN',''] as $type){$wrong=$row;$wrong['offersV2']['listings'][0]['availability']['type']=$type;san_check(!$result($wrong),'Unknown stock accepted');}
foreach(['ちいかわ スケーター 弁当箱','サンリオ 非正規 弁当箱','サンリオ 予約 スケーター 弁当箱','メーカー商品'] as $title){$wrong=$row;$wrong['itemInfo']['title']['displayValue']=$title;san_check(!$result($wrong),'Unverified title accepted');}
$wrong=$row;$wrong['itemInfo']['byLineInfo']['brand']['displayValue']='不明メーカー';san_check(!$result($wrong),'Unknown manufacturer accepted');
$wrong=$row;$wrong['offersV2']['listings'][0]['merchantInfo']['id']='THIRDPARTY';san_check(!$result($wrong),'Third party merchant accepted');
$wrong=$row;$wrong['offersV2']['listings'][0]['price']['money']['currency']='USD';san_check(!$result($wrong),'Unverified currency accepted');
$wrong=$row;$wrong['offersV2']['listings'][0]['price']['money']['amount']=0;san_check(!$result($wrong),'Missing price accepted');
$wrong=$row;$wrong['detailPageURL']='https://www.amazon.co.jp/dp/B000000002?tag=test-22';san_check(!$result($wrong),'Mismatched ASIN accepted');
$wrong=$row;$wrong['detailPageURL']='https://www.amazon.co.jp/dp/B000000001?tag=other-22';san_check(!$result($wrong),'Incorrect affiliate tag accepted');
san_check(!am_results(['searchResult'=>['items'=>[$row]]],false,[],'test-22','スケーター',true),'Chiikawa mode accepted Sanrio item');
$calls=[];$at=1800000000;
$search=static function($s,$maker)use(&$calls,$result,$row){$calls[]=$maker;return ['items'=>$result($row),'partnerTag'=>$s['partnerTag']];};
[$state,$first]=am_san_stock_tick([],$settings,'スケーター',$at,$search);
$public=am_san_stock_public($state,$settings,$at);
san_check(count($public['items'])===1&&$public['items'][0]['asin']==='B000000001'&&$public['items'][0]['url']===$row['detailPageURL']&&$public['items'][0]['checkedAt']===$at,'Exact source URL and timestamp not retained');
san_check(!str_contains(json_encode($public),$settings['secret'])&&!isset($public['fingerprint']),'Secret fields exposed');
[$state,$cache]=am_san_stock_tick($state,$settings,'スケーター',$at+1799,$search);
san_check(count($calls)===1&&$cache['checkedAt']===$at&&!empty($cache['cached']),'Cache rechecked or freshness fabricated');
san_check(am_san_stock_public($state,$settings,$at+1800)['items']===[],'Stale offer returned');
san_check(am_san_stock_public($state,array_replace($settings,['partnerTag'=>'other-22']),$at+1)['items']===[],'Old account items reused');
[$state,$failure]=am_san_stock_tick($state,$settings,'粧美堂',$at+10,static function(){throw new AmConnectionException(429,false);});
san_check(!$failure['ok']&&$state['nextAt']===$at+10+21600&&am_san_stock_public($state,$settings,$at+10)['upstreamStatus']===429,'Provider backoff not exposed');
[$state,$hold]=am_san_stock_tick($state,$settings,'丸眞',$at+11,$search);
san_check(!$hold['ok']&&count($calls)===1,'Backoff bypass');
$limitState=am_san_stock_state([],$settings,$at);$limitState['attemptDay']=gmdate('Y-m-d',$at+32400);$limitState['attempts']=24;
[$limitState,$held]=am_san_stock_tick($limitState,$settings,'スケーター',$at,$search);
san_check(!$held['ok']&&$limitState['nextAt']>$at&&count($calls)===1,'Daily cap bypassed');
echo "Sanrio Amazon exact ASIN/tag/official maker/new retail stock checks, fresh private cache and provider backoff verified.\n";
$market=$row;$market['itemInfo']['externalIds']['eans']['displayValues']=['4973307654325'];
// Derive checksum rather than assume a real product code.
$prefix='497330765432';$sum=0;for($i=0;$i<12;$i++)$sum+=(int)$prefix[$i]*($i%2?3:1);
$jan=$prefix.((10-$sum%10)%10);
$market['itemInfo']['externalIds']['eans']['displayValues']=[$jan];
$market['offersV2']['listings'][0]['merchantInfo']=['id'=>'A2DEX23KBU434D','name'=>'あみあみ'];
$pending=$result($market);
san_check(count($pending)===1&&!empty($pending[0]['marketPending']),'Documented merchant not recognized');
$spoof=$market;$spoof['offersV2']['listings'][0]['merchantInfo']['id']='FAKESELLER';
san_check(!$result($spoof),'Merchant name impersonation accepted');
$valid=['items'=>[['itemCode'=>'casmin:fixture','itemUrl'=>'https://item.rakuten.co.jp/casmin/fixture/','itemName'=>'スケーター サンリオ ハローキティ 弁当箱','itemCaption'=>'JANコード：'.$jan,'availability'=>1,'itemPrice'=>880]]];
[$checked,$held]=am_san_verify_market($pending,$at,static fn()=>[]);
san_check($checked===[]&&$held===1,'Marketplace offer escaped without corroboration');
[$checked,$held]=am_san_verify_market($pending,$at,static fn($shop,$value)=>$valid);
san_check(count($checked)===1&&$held===0&&am_san_stock_seller($checked[0],$at),'Exact JAN official shop corroboration rejected');
san_check($checked[0]['url']===$market['detailPageURL']&&$checked[0]['sellerEvidence']==='https://www.amiami.jp/top/page/t/fakesite.html','Original Amazon URL or proof lost');
san_check(!am_san_stock_seller($checked[0],$at+1800),'Stale marketplace evidence accepted');
$bad=$valid;$bad['items'][0]['itemCaption']='JANコード：'.$jan.' JANコード：4900000000000';
san_check(am_san_match($pending[0],$bad,'casmin',$at)===null,'Multiple conflicting JANs accepted');
$bad=$valid;$bad['items'][0]['availability']=0;
san_check(am_san_match($pending[0],$bad,'casmin',$at)===null,'Unavailable cross-check accepted');
$bad=$valid;$bad['items'][0]['itemCode']='other:fixture';
san_check(am_san_match($pending[0],$bad,'casmin',$at)===null,'Wrong store item accepted');
$modelrow=$market;$modelrow['itemInfo']['externalIds']=[];$modelrow['itemInfo']['title']['displayValue'].=' 型番：ABC-123';
$model=$result($modelrow)[0];
$modelproof=$valid;$modelproof['items'][0]['itemCaption']='型番：ABC-123';
san_check(am_san_match($model,$modelproof,'casmin',$at)['kind']==='型番','Exact explicit model rejected');
$modelproof['items'][0]['itemCaption']='型番：ABC-1234';
san_check(am_san_match($model,$modelproof,'casmin',$at)===null,'Prefix-only model accepted');
[$state,$verified]=am_san_stock_tick([],$settings,'スケーター',$at,static fn()=>['items'=>$pending],static fn()=> $valid);
san_check(count(am_san_stock_public($state,$settings,$at)['items'])===1,'Marketplace proof missing from authenticated pool');
san_check(!in_array('サンリオ',am_chii_makers(),true)&&in_array('サンリオ',am_san_stock_makers(),true),'Other IP maker list altered');
echo "Documented exact merchant, pending hold, exact JAN/model, proof freshness, cross-IP guard verified.\n";
