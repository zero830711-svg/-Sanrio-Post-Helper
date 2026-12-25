<?php
declare(strict_types=1);
// Separate Sanrio overseas photo proxy. Only images in the verified public snapshot.
function so_photo_ok(string $url):bool{
 if(strlen($url)>1800)return false;
 $p=parse_url($url);if(!is_array($p)||($p['scheme']??'')!=='https'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||isset($p['fragment']))return false;
 $host=$p['host']??'';$path=$p['path']??'';
 $hosts=['www.easycard.com.tw','files.huashan1914.com','www.huashan1914.com','www.7-11.com.tw','www.7-eleven.com.hk','shoplineimg.com','gotoptoy.com','cdn.shopify.com','img.cjnews.cj.net','www.tmoney.co.kr','tmoney.co.kr'];
 if(!in_array($host,$hosts,true)&&!preg_match('~^wx[1-4]\.sinaimg\.cn$~D',$host))return false;
 if(!preg_match('~\.(?:jpg|jpeg|png|webp)$~iD',$path)||preg_match('~(?:\.\.|%2e|%2f|%5c)~i',$path)||str_contains($path,chr(92)))return false;
 if($host==='cdn.shopify.com'&&!str_starts_with($path,'/s/files/1/0657/8064/6038/'))return false;
 if($host==='shoplineimg.com'&&!str_starts_with($path,'/5cc813ba527c4b0001a31e32/'))return false;
 return true;
}
function so_registered(array $snapshot,string $id,string $url):bool{
 if(($snapshot['schema']??null)!==1||!is_array($snapshot['items']??null)||!so_photo_ok($url))return false;
 foreach($snapshot['items'] as $row)if(is_array($row)&&($row['verification']??'')==='official'&&($row['identity']??'')===$id&&in_array($url,is_array($row['images']??null)?$row['images']:[],true))return true;
 return false;
}
function so_fetch(string $url,int $max,int $timeout):string{
 $body='';$c=curl_init($url);
 curl_setopt_array($c,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>$timeout,CURLOPT_USERAGENT=>'SanrioPostHelper/1.0 (official publication photo)',CURLOPT_WRITEFUNCTION=>static function($c,string $part)use(&$body,$max):int{if(strlen($body)+strlen($part)>$max)return 0;$body.=$part;return strlen($part);}]);
 $ok=curl_exec($c);$status=curl_getinfo($c,CURLINFO_HTTP_CODE);curl_close($c);
 if(!$ok||$status!==200)throw new RuntimeException('source unavailable');return $body;
}
function so_snapshot_has(string $id,string $url):bool{
 if(!so_photo_ok($url)||!preg_match('/^[a-z0-9_]+:[a-f0-9]{24}$/D',$id))return false;
 $prefix='https://raw.githubusercontent.com/zero830711-svg/-Sanrio-Post-Helper/';
 foreach(['sanrio-overseas/overseas.json','main/data/sanrio-overseas.json'] as $path){
  try{$data=json_decode(so_fetch($prefix.$path,1500000,8),true);if(is_array($data)&&so_registered($data,$id,$url))return true;}catch(Throwable $e){}
 }
 return false;
}
if(defined('SO_TEST_ONLY'))return;
header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
$config=is_file(__DIR__.'/config.php')?require __DIR__.'/config.php':[];
$origin=$_SERVER['HTTP_ORIGIN']??'';$method=$_SERVER['REQUEST_METHOD']??'GET';
if($origin!==''){
 if(!in_array($origin,$config['allowed_origins']??[],true)){http_response_code(403);exit;}
 header('Access-Control-Allow-Origin: '.$origin);header('Vary: Origin');header('Access-Control-Allow-Headers: Authorization');header('Access-Control-Allow-Methods: GET, OPTIONS');
 if($method==='OPTIONS'){http_response_code(204);exit;}
}
$token='';if(preg_match('/^Bearer\s+(.+)$/i',$_SERVER['HTTP_AUTHORIZATION']??'',$m))$token=trim($m[1]);$key=(string)($config['sync_key']??'');
if(!$key||!hash_equals($key,$token)){http_response_code(401);exit;}
if($method!=='GET'){http_response_code(405);exit;}
try{
 $id=(string)($_GET['id']??'');$url=(string)($_GET['image']??'');
 if(!so_snapshot_has($id,$url)){http_response_code(404);exit;}
 $body=so_fetch($url,6000000,15);$size=@getimagesizefromstring($body);
 if(!$size||!in_array($size['mime']??'',['image/jpeg','image/png','image/webp'],true)||$size[0]*$size[1]>30000000){http_response_code(415);exit;}
 header('Content-Type: '.$size['mime']);echo $body;
}catch(Throwable $e){http_response_code(502);}
