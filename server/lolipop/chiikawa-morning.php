<?php
declare(strict_types=1);
// Private morning preparation cache. Never stores user draft history or credentials;
// live posting is always a separate manual action in the application.
function cm_day(int $now):string{return (new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');}
function cm_public_url(mixed $url):bool{
 if(!is_string($url)||strlen($url)>2000||!str_starts_with($url,'https://'))return false;
 $u=parse_url($url);return is_array($u)&&!empty($u['host'])&&!isset($u['user'])&&!isset($u['pass'])&&!isset($u['port'])&&!preg_match('/[\x00-\x20]/',$url);
}
function cm_validate(array $d,int $now):bool{
 if(($d['asOf']??'')!==cm_day($now)||!is_int($d['preparedAt']??null)||$d['preparedAt']>$now+60||$d['preparedAt']<$now-86400||!is_array($d['items']??null)||!array_is_list($d['items'])||count($d['items'])>5)return false;
 $seen=[];$oldStock=0;
 foreach($d['items'] as $r){
  if(!is_array($r)||!in_array($r['kind']??'',['official','stock'],true)||!cm_public_url($r['url']??null)||!cm_public_url($r['image']??null)||isset($seen[$r['url']])||!is_string($r['title']??null)||mb_strlen($r['title'])<2||mb_strlen($r['title'])>500||!preg_match('/ちいかわ|chiikawa/iu',$r['title'])||!is_int($r['width']??null)||!is_int($r['height']??null)||max($r['width'],$r['height'])<640||min($r['width'],$r['height'])<1||$r['width']*$r['height']>30000000||!is_array($r['drafts']??null)||!array_is_list($r['drafts'])||count($r['drafts'])<1||count($r['drafts'])>3||!in_array($r['generation']??'', ['ai','mixed','fallback'],true))return false;
  if($r['kind']==='stock'&&++$oldStock>1)return false;
  if($r['kind']==='stock'&&(!in_array($r['provider']??'',['amazon','rakuten'],true)||!is_int($r['price']??null)||$r['price']<0||!is_int($r['checkedAt']??null)||$r['checkedAt']>$now+60||$r['checkedAt']<$now-7200||!cm_public_url($r['affiliate']??null)))return false;
  foreach($r['drafts'] as $t)if(!is_string($t)||!str_contains($t,'#ちいかわ')||mb_strlen($t)>145||preg_match('~https?://|#pr\b|[\x00-\x08\x0b\x0c\x0e-\x1f<>]~iu',$t))return false;
  $seen[$r['url']]=true;
 }
 return true;
}
function cm_cache_path():string{return __DIR__.'/.chiikawa-morning-cache.php';}
function cm_cache_read():array{
 $raw=@file_get_contents(cm_cache_path());$prefix="<?php exit; ?>\n";
 return is_string($raw)&&str_starts_with($raw,$prefix)?(json_decode(substr($raw,strlen($prefix)),true)?:[]):[];
}
function cm_cache_write(array $d):void{
 $tmp=__DIR__.'/.cm-'.bin2hex(random_bytes(12)).'.php';if(!$tmp)throw new RuntimeException('Cache unavailable');
 try{chmod($tmp,0600);if(file_put_contents($tmp,"<?php exit; ?>\n".json_encode($d,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES),LOCK_EX)===false||!rename($tmp,cm_cache_path()))throw new RuntimeException('Cache unavailable');}
 finally{if(is_file($tmp))unlink($tmp);}
}
if(defined('CM_TEST'))return;
$config=require __DIR__.'/config.php';$origin=(string)($_SERVER['HTTP_ORIGIN']??'');$allowed=in_array($origin,$config['allowed_origins']??[],true);
if($allowed){header('Access-Control-Allow-Origin: '.$origin);header('Vary: Origin');}
header('Access-Control-Allow-Headers: Authorization, Content-Type');header('Access-Control-Allow-Methods: GET, POST, OPTIONS');header('Cache-Control: no-store');header('Content-Type: application/json; charset=utf-8');
function cm_out(array $d,int $status=200):never{http_response_code($status);echo json_encode($d,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);exit;}
$method=$_SERVER['REQUEST_METHOD']??'GET';if($method==='OPTIONS'){http_response_code($allowed?204:403);exit;}
$token='';if(preg_match('/^Bearer\s+(.+)$/i',$_SERVER['HTTP_AUTHORIZATION']??'',$m))$token=trim($m[1]);$key=(string)($config['sync_key']??'');if(!$key||!hash_equals($key,$token))cm_out(['ok'=>false],401);
if($origin!==''&&!$allowed)cm_out(['ok'=>false],403);
$now=time();
try{
 if($method==='GET'){$d=cm_cache_read();if(($d['asOf']??'')!==cm_day($now))$d=['asOf'=>cm_day($now),'preparedAt'=>null,'items'=>[]];else{$stock=0;$d['items']=array_values(array_filter($d['items']??[],static function($r)use(&$stock){return ($r['kind']??'')!=='stock'||++$stock===1;}));}cm_out(['ok'=>true]+$d);}
 // Only the scheduled runner (no website Origin) writes this cache.
 if($method!=='POST'||$origin!=='')cm_out(['ok'=>false],403);
 $raw=file_get_contents('php://input',false,null,0,128001);$d=json_decode((string)$raw,true);
 if(strlen((string)$raw)>128000||!is_array($d)||!cm_validate($d,$now))cm_out(['ok'=>false],422);
 $old=cm_cache_read();if(($old['asOf']??'')===cm_day($now)&&($old['preparedAt']??0)>$d['preparedAt'])cm_out(['ok'=>false],409);
 cm_cache_write($d);cm_out(['ok'=>true,'count'=>count($d['items']),'asOf'=>$d['asOf']]);
}catch(Throwable){cm_out(['ok'=>false],502);}
