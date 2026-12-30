<?php
declare(strict_types=1);
define('SPH_AMAZON_TEST', true);
require __DIR__.'/../server/lolipop/amazon-creators.php';
try {
 $local=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 $hour=(int)$local->format('G');$minute=(int)$local->format('i');
 if(in_array('--prefetch',$argv,true)&&($hour<6||$hour>=9)){echo "Sanrio Amazon morning prefetch window closed\n";exit(0);}
 $config=require $argv[1];$key=(string)($config['sync_key']??'');
 if($key==='')throw new RuntimeException('Private configuration unavailable');
 $endpoint='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/amazon-creators.php?action=sanrio-stock';
 function san_stock_request(string $url,string $key,?array $payload=null):array{
  $c=curl_init($url);curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>65,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Origin: https://zero830711-svg.github.io','Content-Type: application/json']]);
  if($payload!==null)curl_setopt_array($c,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($payload,JSON_THROW_ON_ERROR)]);
  $d=json_decode((string)curl_exec($c),true);$status=(int)curl_getinfo($c,CURLINFO_HTTP_CODE);curl_close($c);return [$status,is_array($d)?$d:[]];
 }
 [$status,$unauth]=san_stock_request($endpoint,'invalid-test-key');
 if($status!==401||!empty($unauth['items']))throw new RuntimeException('Unauthenticated Sanrio stock cache was not protected');
 [$status,$before]=san_stock_request($endpoint,$key);
 if($status!==200||empty($before['ok'])||!is_array($before['items']??null)||!is_array($before['makerChecks']??null))throw new RuntimeException('Sanrio stock GET contract invalid');
 if(empty($before['configured'])){echo "Sanrio Amazon API not configured; no offer assumed\n";exit(0);}
 if(($before['nextAt']??0)>time()){echo "Sanrio Amazon provider check on hold; no new stock assumed\n";exit(0);}
 // Two rotating makers per scheduled check, bounded by the existing 24/day cap.
 $makers=am_san_stock_makers();
 $offset=((int)$local->format('z')*12+max(0,$hour-6)*4+intdiv($minute,30)*2)%count($makers);
 for($i=0;$i<2;$i++){
 $maker=$makers[($offset+$i)%count($makers)];sleep(6);
 [$status,$result]=san_stock_request($endpoint,$key,['maker'=>$maker]);
 if($status!==200||empty($result['ok'])){echo "Sanrio Amazon $maker verification unavailable (HTTP $status, API ".(int)($result['upstreamStatus']??0)."); no stock assumed\n";exit(0);}
 if(!is_array($result['items']??null)||!is_int($result['checkedAt']??null))throw new RuntimeException('Sanrio stock POST contract invalid');
 foreach($result['items'] as $row)if(($row['inStock']??false)!==true||!am_san_stock_seller($row,time())||($row['maker']??'')!==$maker||!am_asin((string)($row['url']??''))||($row['price']??0)<=0||!am_san_stock_title((string)($row['title']??'')))throw new RuntimeException('Invalid Sanrio stock candidate');
 [$status,$pool]=san_stock_request($endpoint,$key);
 if($status!==200||empty($pool['ok'])||!is_array($pool['items']??null)||!in_array($maker,array_column($pool['makerChecks']??[],'maker'),true))throw new RuntimeException('Protected stock cache read-back failed');
 $ids=[];foreach($pool['items'] as $row){if(isset($ids[$row['asin']??''])||($row['checkedAt']??0)<=time()-1800||($row['inStock']??false)!==true)throw new RuntimeException('Duplicate or stale Sanrio offer returned');$ids[$row['asin']??'']=true;}
 echo "Sanrio Amazon $maker checked: ".count($result['items'])." strictly verified buyable offers; cache ".count($pool['items'])." fresh, exact ASINs; protected read-back OK\n";
 }
} catch(Throwable $e){fwrite(STDERR,$e->getMessage()."\n");exit(1);}
