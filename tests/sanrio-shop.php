<?php
declare(strict_types=1);
define('LW_TEST_ONLY',true);require __DIR__.'/../server/lolipop/lovely-watch.php';
function sanrio_check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
$url='https://item.rakuten.co.jp/sanrio/4550337000000/';$settings=['affiliateId'=>'original-account'];$sanrio=LW_MARKET_SHOPS['sanrio'];
$row=['itemCode'=>'sanrio:10012345','itemName'=>'ハローキティ ポーチ','itemUrl'=>$url,'itemPrice'=>2200,'mediumImageUrls'=>[['imageUrl'=>'https://thumbnail.image.rakuten.co.jp/@0_mall/sanrio/cabinet/202610/pouch.jpg?_ex=128x128'],['imageUrl'=>'https://image.rakuten.co.jp/other/cabinet/wrong.jpg']],'affiliateUrl'=>'https://hb.afl.rakuten.co.jp/hgc/original1234/?pc='.rawurlencode($url)];
$data=lw_market_data(['items'=>[$row,$row],'pageCount'=>3],$settings,$sanrio,1);$item=$data['items'][0];
sanrio_check(count($data['items'])===1&&$data['nextPage']===2,'Product URL deduplication and bounded pagination');
sanrio_check($item['date']===''&&$item['catalogUpdate']&&$item['priceAtFetch']===2200,'No inferred release/publication date or availability claim');
sanrio_check($item['productInfo']['itemCode']==='sanrio:10012345'&&$item['productIds']===['rakuten:sanrio:4550337000000'],'API code independent from URL identity');
sanrio_check($item['matchedAffiliate']['url']===$row['affiliateUrl'],'Original API affiliate URL preserved');
sanrio_check($item['productInfo']['images']===['https://image.rakuten.co.jp/sanrio/cabinet/202610/pouch.jpg?_ex=1200x1200'],'Only official shop photos');
sanrio_check(lw_market_data(['items'=>[$row],'pageCount'=>30],$settings,$sanrio,20)['nextPage']===null,'Page limit');
sanrio_check(lw_market_data(['items'=>[$row],'pageCount'=>1],$settings,$sanrio,1,$url)['item']['url']===$url,'Exact requested product');
foreach([$url.'?x=1',$url.'#x',str_replace('/sanrio/','/other/',$url),str_replace('.co.jp/','.co.jp.evil.test/',$url)] as $bad)sanrio_check(lw_market_shop($bad)===null,'Strict detail route');
foreach(['itemCode'=>'other:10012345','itemUrl'=>'https://item.rakuten.co.jp/other/item/','itemName'=>''] as $k=>$v){$bad=$row;$bad[$k]=$v;$failed=false;try{lw_market_item($bad,$settings,$sanrio);}catch(RuntimeException $e){$failed=true;}sanrio_check($failed,'Wrong shop or missing identity rejected');}
$failed=false;try{lw_market_data(['items'=>[$row]],$settings,$sanrio,1,str_replace('4550337000000','other',$url));}catch(RuntimeException $e){$failed=true;}sanrio_check($failed,'Mismatched detail rejected');
$tracking=$row;$tracking['itemUrl']=$row['affiliateUrl'];unset($tracking['affiliateUrl']);sanrio_check(lw_market_data(['items'=>[$tracking]],$settings,$sanrio,1)['items'][0]['url']===$url,'Current API tracking destination normalized');
$failed=false;try{lw_market_data(['items'=>[$row]],$settings,$sanrio,1,$url,'sanrio:wrong');}catch(RuntimeException $e){$failed=true;}sanrio_check($failed,'Requested API code mismatch rejected');
$shop=LW_MARKET_SHOPS['thankyou-shop'];
$thankyouUrl='https://item.rakuten.co.jp/thank-you-mart/01-12345/';
$thankyou=array_replace($row,[
    'itemCode'=>'thank-you-mart:10012345',
    'itemName'=>'ウサハナ ミニポーチ',
    'itemUrl'=>$thankyouUrl,
    'mediumImageUrls'=>['https://thumbnail.image.rakuten.co.jp/@0_mall/thank-you-mart/cabinet/202612/pouch.jpg?_ex=128x128',$item['thumbnail']],
    'affiliateUrl'=>'https://hb.afl.rakuten.co.jp/hgc/original1234/?pc='.rawurlencode($thankyouUrl),
]);
$other=array_replace($thankyou,['itemCode'=>'thank-you-mart:other','itemName'=>'無地のポーチ','itemUrl'=>'https://item.rakuten.co.jp/thank-you-mart/other/']);
$list=lw_market_data(['items'=>[$thankyou,$other,$thankyou],'pageCount'=>3],$settings,$shop,1);
sanrio_check(count($list['items'])===1&&$list['nextPage']===2,'Only Sanrio merchandise in the Thank You Mart list');
$found=$list['items'][0];
sanrio_check($found['source']===$shop['name']&&$found['url']===$thankyouUrl&&$found['matchedAffiliate']['url']===$thankyou['affiliateUrl'],'Thank You Mart source and affiliate identity');
sanrio_check($found['productInfo']['images']===['https://image.rakuten.co.jp/thank-you-mart/cabinet/202612/pouch.jpg?_ex=1200x1200'],'Only Thank You Mart photos');
sanrio_check(lw_market_data(['items'=>[$other],'pageCount'=>3],$settings,$shop,1)['nextPage']===2,'Filtered page does not end pagination');
sanrio_check(lw_market_shop($thankyouUrl)===$shop&&!lw_market_item_code('sanrio:10012345',$shop),'Reject another shop code for a Thank You Mart URL');
sanrio_check(lw_market_data(['items'=>[$thankyou]],$settings,$shop,1,$thankyouUrl,$thankyou['itemCode'])['item']['url']===$found['url'],'Exact Thank You Mart detail');
// The public list may supply a photo proof without caching or publishing the sync key.
$now=1800000000;$photoKey='test-key-for-photo-proofs';
$photoItem=lw_market_photo_proofs($found,$shop,$photoKey,$now+86400);
$proof=$photoItem['productInfo']['imageProofs'][0];
$image=$photoItem['productInfo']['images'][0];$code=$photoItem['productInfo']['itemCode'];
sanrio_check(lw_market_verified_photo($thankyouUrl,$code,0,$image,$proof,$shop,$photoKey,$now)===$image,'A listed exact image can be downloaded without a new item lookup');
sanrio_check(lw_market_verified_photo($thankyouUrl,$code,1,$image,$proof,$shop,$photoKey,$now)==='','Reject another photo index');
sanrio_check(lw_market_verified_photo($thankyouUrl,$code,0,str_replace('pouch.jpg','different.jpg',$image),$proof,$shop,$photoKey,$now)==='','Reject another cabinet image');
sanrio_check(lw_market_verified_photo($thankyouUrl,'thank-you-mart:other',0,$image,$proof,$shop,$photoKey,$now)==='','Reject another item code');
sanrio_check(lw_market_verified_photo($other['itemUrl'],$code,0,$image,$proof,$shop,$photoKey,$now)==='','Reject another item URL');
sanrio_check(lw_market_verified_photo($thankyouUrl,$code,0,$image,$proof,$shop,$photoKey,$now+86401)==='','Reject expired proofs');
sanrio_check(lw_market_verified_photo($thankyouUrl,$code,0,$image,$proof,$shop,'wrong-key',$now)==='','Reject a different installation key');
sanrio_check(lw_market_photo_url($image.'&redirect=x',$shop)===''&&lw_market_photo_url(str_replace('/thank-you-mart/','/other/',$image),$shop)==='','Reject unexpected parameters and other shop photos');
$hair='https://image.rakuten.co.jp/thank-you-mart/cabinet/09col13/09-08933.jpg?_ex=1200x1200';
sanrio_check(lw_market_photo_url($hair,$shop)===$hair,'Accept the pictured Sugarbunnies hair tie image');
sanrio_check(lw_character_keyword(' がおぱわるぅ ')==='がおぱわるぅ'&&lw_character_keyword('パティ＆ジミー')==='パティ＆ジミー','Official character query and punctuation');
sanrio_check(lw_character_keyword('a')===''&&lw_character_keyword(['クロミ'])===''&&lw_character_keyword('https://example.com')==='','Reject invalid character queries');
// Both API paths must read the same timestamp and refuse a burst before any network call.
$settings=lw_validate_settings(['applicationId'=>'throttle-test-'.bin2hex(random_bytes(8)),'affiliateId'=>'12345678.12345678.12345678.12345678','accessKey'=>'test-access-key-no-credentials']);
$base=sys_get_temp_dir().'/sph-rakuten-'.hash('sha256',realpath(__DIR__.'/../server/lolipop').'|resolve-v2|'.json_encode($settings));
$stamp=(string)(microtime(true)+60);file_put_contents($base.'.lock',$stamp);
set_error_handler(static function(int $n,string $message):bool{throw new ErrorException($message,0,$n);});
try{
 foreach([static fn()=>lw_gour_search('',$settings,'sanrio'),static fn()=>lw_affiliate('sanrio:rate-test',$settings)] as $call){$message='';try{$call();}catch(Throwable $e){$message=$e->getMessage();}sanrio_check(str_contains($message,'1秒ほど待って'),'Shared throttle rejects burst before network');sanrio_check(file_get_contents($base.'.lock')===$stamp,'Rejected request does not reset timestamp');}
}finally{restore_error_handler();unlink($base.'.lock');}
echo "Official Sanrio shop API identity, exact affiliate link, photo scope, deduplication and unknown dates passed\n";
