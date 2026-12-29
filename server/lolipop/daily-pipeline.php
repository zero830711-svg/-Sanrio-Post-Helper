<?php
declare(strict_types=1);
$config=require __DIR__.'/config.php';
$origin=$_SERVER['HTTP_ORIGIN']??'';
header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
header('Content-Type: application/json; charset=utf-8');
if(in_array($origin,$config['allowed_origins']??[],true)){
 header('Access-Control-Allow-Origin: '.$origin);header('Vary: Origin');
}
header('Access-Control-Allow-Headers: Authorization, Content-Type');header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
if(($_SERVER['REQUEST_METHOD']??'')==='OPTIONS')exit;
$token=preg_match('/^Bearer (.+)$/D',$_SERVER['HTTP_AUTHORIZATION']??'',$m)?$m[1]:'';
if(empty($config['sync_key'])||!hash_equals((string)$config['sync_key'],$token)){http_response_code(401);echo '{"ok":false}';exit;}
if(($_GET['action']??'')==='workspace'){
 try{
  $method=$_SERVER['REQUEST_METHOD']??'';
  if(!in_array($method,['GET','POST'],true)){http_response_code(405);exit;}
  $db=new PDO($config['db_dsn'],$config['db_user'],$config['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
  $db->exec("CREATE TABLE IF NOT EXISTS sph_work_state_v1 (uid CHAR(64) PRIMARY KEY, stamp BIGINT NOT NULL, body MEDIUMTEXT NOT NULL) CHARACTER SET utf8mb4");
  if($method==='POST'){
   $raw=file_get_contents('php://input',false,null,0,1800001);
   $rows=json_decode($raw,true,32);
   if(strlen($raw)>1800000||!is_array($rows)||count($rows)>100)throw new InvalidArgumentException();
   $q=$db->prepare("INSERT INTO sph_work_state_v1(uid,stamp,body) VALUES(?,?,?) ON DUPLICATE KEY UPDATE body=IF(VALUES(stamp)>stamp,VALUES(body),body),stamp=GREATEST(stamp,VALUES(stamp))");
   $db->beginTransaction();
   foreach($rows as $r){
    if(!is_array($r)||!in_array($r['s']??'',['daily','draft','queue','stock','grouping','links','watch','flow','posted','recall','news','overseas','used'],true)||!is_string($r['k']??null)||strlen($r['k'])>5000||!is_int($r['t']??null)||$r['t']<1||$r['t']>time()*1000+600000||!array_key_exists('v',$r))throw new InvalidArgumentException();
    $q->execute([hash('sha256',$r['s'].'|'.$r['k']),$r['t'],json_encode($r,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR)]);
   }
   $db->commit();echo '{"ok":true}';exit;
  }
  $q=$db->query('SELECT body FROM sph_work_state_v1');
  echo '{"ok":true,"rows":[';$comma='';
  while(($line=$q->fetchColumn())!==false){echo $comma.$line;$comma=',';}
  echo ']}';
 }catch(Throwable $e){if(isset($db)&&$db->inTransaction())$db->rollBack();http_response_code($e instanceof InvalidArgumentException?400:500);echo '{"ok":false}';}
 exit;
}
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
