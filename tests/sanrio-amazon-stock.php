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
