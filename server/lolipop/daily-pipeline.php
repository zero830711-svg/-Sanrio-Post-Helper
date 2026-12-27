<?php
declare(strict_types=1);
$config=require __DIR__.'/config.php';
$origin=$_SERVER['HTTP_ORIGIN']??'';
header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
header('Content-Type: application/json; charset=utf-8');
if(in_array($origin,$config['allowed_origins']??[],true)){
 header('Access-Control-Allow-Origin: '.$origin);header('Vary: Origin');
}
header('Access-Control-Allow-Headers: Authorization');header('Access-Control-Allow-Methods: GET, OPTIONS');
if(($_SERVER['REQUEST_METHOD']??'')==='OPTIONS')exit;
$token=preg_match('/^Bearer (.+)$/D',$_SERVER['HTTP_AUTHORIZATION']??'',$m)?$m[1]:'';
if(empty($config['sync_key'])||!hash_equals((string)$config['sync_key'],$token)){http_response_code(401);echo '{"ok":false}';exit;}
if(($_SERVER['REQUEST_METHOD']??'')!=='GET'){http_response_code(405);echo '{"ok":false}';exit;}
// Inspect one explicit short URL. No GET fallback, cookies or second hop.
if(($_GET['action']??'')==='inspect'){
 $source=$_GET['source']??'';
 if(!is_string($source)||!preg_match('~\Ahttps://(a\.r10\.to|r10\.to|link\.amazon|amzn\.to|amzn\.asia|a\.co)/[A-Za-z0-9_-]{3,80}/?\z~D',$source,$m)){
  http_response_code(400);echo '{"ok":false}';exit;
 }
 $rakuten=str_ends_with($m[1],'r10.to');
 $ch=curl_init($source);
 curl_setopt_array($ch,[CURLOPT_NOBODY=>true,CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>10,CURLOPT_USERAGENT=>'SanrioPostHelper-LinkCheck/1.0']);
 $ok=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_RESPONSE_CODE);
 $target=(string)curl_getinfo($ch,CURLINFO_REDIRECT_URL);curl_close($ch);
 $result=['ok'=>true,'type'=>'unknown','status'=>$status];
 if($ok!==false&&in_array($status,[301,302,303,307,308],true)&&strlen($target)<8192){
  for($i=0;$i<3;$i++){
   $u=parse_url($target);
   if(!$u||($u['scheme']??'')!=='https'||isset($u['user'])||isset($u['port'])||isset($u['pass']))break;
   $h=strtolower($u['host']??'');$p=$u['path']??'';
   if($rakuten&&in_array($h,['hb.afl.rakuten.co.jp','hbb.afl.rakuten.co.jp','app.rakuten.co.jp'],true)){
    parse_str($u['query']??'',$params);
    $target=$params['pc']??$params['m']??$params['url']??'';
    if(!is_string($target))break;
    continue;
   }
   if($rakuten&&$h==='item.rakuten.co.jp'&&preg_match('~^/([a-z0-9_-]+)/([a-z0-9_-]+)/?$~iD',$p,$parts)&&$parts[2]!=='c'){
    $result['type']='product';$result['target']='https://item.rakuten.co.jp/'.$parts[1].'/'.$parts[2].'/';
   }elseif($rakuten&&$h==='search.rakuten.co.jp')$result['type']='search';
   elseif(!$rakuten&&in_array($h,['amazon.co.jp','www.amazon.co.jp','m.amazon.co.jp'],true)){
    if(preg_match('~^/(?:[^/]+/)?(?:dp|gp/product|gp/aw/d)/([a-z0-9]{10})(?:/|$)~i',$p,$parts)){
     $result['type']='product';$result['target']='https://www.amazon.co.jp/dp/'.strtoupper($parts[1]);
    }elseif(preg_match('~^/(?:s|gp/search)(?:/|$)~',$p))$result['type']='search';
   }
   break;
  }
 }
 echo json_encode($result,JSON_UNESCAPED_SLASHES);exit;
}
define('SPH_DAILY_PRIVATE_READ',true);
$path=__DIR__.'/daily-pipeline-data.php';
if(!is_file($path)){http_response_code(404);echo '{"ok":false,"status":"not_ready"}';exit;}
$data=require $path;
if(!is_array($data)||($data['mode']??'')!=='apply'){http_response_code(503);echo '{"ok":false}';exit;}
echo json_encode(['ok'=>true]+$data,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
