<?php
declare(strict_types=1);
// Dot discovery inbox: independent from posts, drafts, analytics and crawler state.
const DOT_RESEARCH_FINGERPRINT='6e123003223cbb79a8ff626096c1c057c0426c99077a499c5653316fbedd6ccf';
const DOT_RESEARCH_MAX=500;
// Availability is transient; a previously confirmed purchase page cannot stay ready forever.
const DOT_RESEARCH_SALE_TTL=86400;
const DOT_RESEARCH_SALE_STATES=['unverified','preorder','available','soldout','closed'];
function dr_text($v,int $n):string {
 if($v===null)return '';
 if(!is_string($v)||strlen($v)>$n*4||!preg_match('//u',$v)||preg_match('/[\x00-\x08\x0B-\x1F\x7F]/',$v))throw new InvalidArgumentException('text');
 return trim($v);
}
function dr_url($v):string {
 $v=dr_text($v,1200); if($v==='')return '';
 $u=parse_url($v);$h=strtolower($u['host']??'');
 if(!$u||($u['scheme']??'')!=='https'||isset($u['user'])||isset($u['pass'])||isset($u['port'])||!preg_match('/^[a-z0-9.-]+\.[a-z]{2,63}$/D',$h)||str_ends_with($h,'.local')||str_ends_with($h,'.internal')||preg_match('/\s|[<>"\\\\]/',$v))throw new InvalidArgumentException('url');
 // No server-side URL fetching. Only links displayed for human review.
 return $v;
}
function dr_list($v,int $limit,callable $fn):array {
 if(!is_array($v)||!array_is_list($v)||count($v)>$limit)throw new InvalidArgumentException('list');
 return array_values(array_unique(array_filter(array_map($fn,$v),static fn($x)=>$x!=='')));
}
function dr_jan($v):string {
 $v=dr_text($v,13);if(!preg_match('/^\d{13}$/D',$v))throw new InvalidArgumentException('JAN');
 $sum=0;for($i=0;$i<12;$i++)$sum+=(int)$v[$i]*($i%2?3:1);
 if((10-$sum%10)%10!==(int)$v[12])throw new InvalidArgumentException('JAN check');
 return $v;
}
function dr_sale_fields(array $d):array {
 $status=$d['saleState']??'unverified';if(!in_array($status,DOT_RESEARCH_SALE_STATES,true))throw new InvalidArgumentException('saleState');
 $at=$d['saleCheckedAt']??0;$url=dr_url($d['saleEvidenceUrl']??null);$evidence=dr_text($d['saleEvidence']??null,400);
 if(!is_int($at)||$at<0||$at>time()+300)throw new InvalidArgumentException('saleCheckedAt');
 if($status!=='unverified'){
  if(!$at||$url===''||$evidence==='')throw new InvalidArgumentException('sale evidence');
  // The authenticated researcher must supply a direct matching retail listing, not a search result.
  // This does not fetch external pages or infer availability from URLs alone.
  $u=parse_url($url);$h=strtolower($u['host']??'');$path=$u['path']??'';
  if($path===''||$path==='/'||str_starts_with($h,'search.')||(($h==='amazon.co.jp'||str_ends_with($h,'.amazon.co.jp'))&&($path==='/s'||str_starts_with($path,'/s/'))))throw new InvalidArgumentException('direct sale evidence');
 }else{$at=0;$url='';$evidence='';}
 return ['saleState'=>$status,'saleCheckedAt'=>$at,'saleEvidenceUrl'=>$url,'saleEvidence'=>$evidence];
}
function dr_sale_fresh(array $r,?int $now=null):bool {
 $now??=time();$at=$r['saleCheckedAt']??0;
 return in_array($r['saleState']??'unverified',['preorder','available','soldout','closed'],true)&&is_int($at)&&$at>0&&$at<=$now&&$now-$at<=DOT_RESEARCH_SALE_TTL&&($r['saleEvidenceUrl']??'')!==''&&($r['saleEvidence']??'')!=='';
}
function dr_effective_state(array $r,?int $now=null):string {
 $state=$r['state']??'watch';$sale=$r['saleState']??'unverified';
 // Explicit overseas/old references remain references, never auto-post candidates.
 if($state==='reference')return 'reference';
 if($sale==='soldout')return 'restock';
 if($sale==='closed')return 'watch';
 if(dr_sale_fresh($r,$now)&&in_array($sale,['preorder','available'],true)){
  return ($r['imageState']??'unverified')==='verified'&&!empty($r['imageUrls'])?'ready':'watch';
 }
 // Legacy rows and expired sale checks are not ready, but retain previously recorded facts.
 return $state==='ready'?'watch':$state;
}
function dr_public_item(array $r,?int $now=null):array {
 // JSON body migration is lazy; GET never mutates old rows or other tables.
 $r+=['saleState'=>'unverified','saleCheckedAt'=>0,'saleEvidenceUrl'=>'','saleEvidence'=>''];
 $r['state']=dr_effective_state($r,$now);$r['saleFresh']=dr_sale_fresh($r,$now);
 return $r;
}
function dr_item($d):array {
 if(!is_array($d))throw new InvalidArgumentException('item');
 $ip=$d['ip']??'';if(!in_array($ip,['sanrio','chiikawa'],true))throw new InvalidArgumentException('ip');
 $title=dr_text($d['title']??null,220); if($title==='')throw new InvalidArgumentException('title');
 $source=dr_list($d['sourceUrls']??[],8,'dr_url');if(!$source)throw new InvalidArgumentException('source');
 $jans=dr_list($d['jans']??[],20,'dr_jan');sort($jans);
 $state=$d['state']??'watch';if(!in_array($state,['watch','ready','restock','reference'],true))throw new InvalidArgumentException('state');
 $priority=$d['priority']??'B';if(!in_array($priority,['A','B','C'],true))throw new InvalidArgumentException('priority');
 $images=dr_list($d['imageUrls']??[],12,'dr_url');
 $imageState=$d['imageState']??'unverified';if(!in_array($imageState,['unverified','placeholder','verified','restricted'],true))throw new InvalidArgumentException('imageState');
 if($state==='ready'&&($imageState!=='verified'||!$images))throw new InvalidArgumentException('ready requires verified photo');
 $r=['ip'=>$ip,'title'=>$title,'sourceUrls'=>$source,'jans'=>$jans,'state'=>$state,'priority'=>$priority,'imageUrls'=>$images,'imageState'=>$imageState];
 foreach(['characters'=>180,'maker'=>140,'price'=>160,'release'=>180,'reservation'=>300,'competitor'=>300,'reason'=>300,'monetization'=>300,'rarity'=>260,'evidence'=>400] as $k=>$n)$r[$k]=dr_text($d[$k]??null,$n);
 foreach(['amazonUrl','rakutenUrl'] as $k)$r[$k]=dr_url($d[$k]??null);
 // Dates are evidence strings, not coerced to launch dates. Server stamps actual ingestion.
 $r['foundAt']=dr_text($d['foundAt']??null,100);
 if($r['foundAt']==='')throw new InvalidArgumentException('foundAt');
 $r+=dr_sale_fields($d);
 $r['state']=dr_effective_state($r);
 return $r;
}
function dr_norm(string $s):string{return preg_replace('/[\p{P}\p{Z}\s]+/u','',mb_strtolower(mb_convert_kana($s,'asKV','UTF-8'),'UTF-8'))??'';}
function dr_identity(array $r):string{return hash('sha256',$r['ip'].'|'.dr_norm($r['maker']).'|'.dr_norm($r['title']));}
function dr_match(array $a,array $b):bool {
 if($a['ip']!==$b['ip'])return false;
 if(array_intersect($a['jans'],$b['jans']))return true;
 if(dr_identity($a)===dr_identity($b))return true;
 // Same product page AND same normalized title; never merge all items of an official list.
 return dr_norm($a['title'])===dr_norm($b['title'])&&array_intersect($a['sourceUrls'],$b['sourceUrls']);
}
function dr_merge(array $old,array $new):array {
 // Preserve first observation and previously selected links. Unknowns never erase evidence.
 $out=$old;
 foreach($new as $k=>$v){
  if(in_array($k,['foundAt','sourceUrls','jans','imageUrls','amazonUrl','rakutenUrl','imageState','state','saleState','saleCheckedAt','saleEvidenceUrl','saleEvidence'],true))continue;
  if($v!=='')$out[$k]=$v;
 }
 foreach(['sourceUrls'=>8,'jans'=>20] as $k=>$max)$out[$k]=array_slice(array_values(array_unique(array_merge($old[$k],$new[$k]))),0,$max);
 foreach(['amazonUrl','rakutenUrl'] as $k)if($old[$k]===''&&$new[$k]!=='')$out[$k]=$new[$k];
 if($new['imageState']==='verified'&&$new['imageUrls']){$out['imageState']='verified';$out['imageUrls']=$new['imageUrls'];}
 elseif($new['imageState']==='restricted'){$out['imageState']='restricted';$out['imageUrls']=[];}
 elseif(!in_array($old['imageState'],['verified','restricted'],true)&&$new['imageState']==='placeholder'){$out['imageState']='placeholder';$out['imageUrls']=[];}
 // Generic unknowns never erase earlier verification. A later explicit sale check replaces
 // the entire group atomically, including sold-out/closed; old/out-of-order checks cannot win.
 $out+=['saleState'=>'unverified','saleCheckedAt'=>0,'saleEvidenceUrl'=>'','saleEvidence'=>''];
 if(($new['saleState']??'unverified')!=='unverified'&&($new['saleCheckedAt']??0)>=(int)$out['saleCheckedAt']){
  foreach(['saleState','saleCheckedAt','saleEvidenceUrl','saleEvidence'] as $k)$out[$k]=$new[$k];
 }
 $out['state']=$new['state'];$out['state']=dr_effective_state($out);
 return $out;
}
function dr_material(array $r):string {
 $r=dr_public_item($r);
 // Reconfirming the same sale refreshes expiry without re-opening a reviewed card every hour.
 return hash('sha256',json_encode(array_intersect_key($r,array_flip(['state','price','release','reservation','amazonUrl','rakutenUrl','imageState','imageUrls','jans','saleState','saleEvidenceUrl'])),JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR));
}
function dr_auth(string $tok,string $sync):array {
 $dot=$tok!==''&&hash_equals(DOT_RESEARCH_FINGERPRINT,hash('sha256',$tok));
 $app=$tok!==''&&$sync!==''&&hash_equals($sync,$tok);
 return [$dot,$app];
}
function dr_out(array $a,int $s=200):void{http_response_code($s);echo json_encode($a,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);exit;}
if(defined('SPH_DOT_RESEARCH_TEST'))return;
header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');header('Content-Type: application/json; charset=utf-8');
$config=require __DIR__.'/config.php';$origin=$_SERVER['HTTP_ORIGIN']??'';$allowed=in_array($origin,$config['allowed_origins']??[],true);
if($allowed){header('Access-Control-Allow-Origin: '.$origin);header('Vary: Origin');}
header('Access-Control-Allow-Headers: Authorization, Content-Type');header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
$method=$_SERVER['REQUEST_METHOD']??'';if($method==='OPTIONS'){if(!$allowed)http_response_code(403);exit;}
$token=preg_match('/^Bearer (.+)$/D',$_SERVER['HTTP_AUTHORIZATION']??'',$m)?$m[1]:'';
[$dot,$app]=dr_auth($token,(string)($config['sync_key']??''));
$action=$_GET['action']??'list';
if(!$dot&&!$app)dr_out(['ok'=>false],401);
if($method==='POST'&&in_array($action,['upsert','validate'],true)&&!$dot)dr_out(['ok'=>false],403);
if($method==='POST'&&$action==='review'&&(!$app||!$allowed))dr_out(['ok'=>false],403);
if(!in_array($method,['GET','POST'],true)||($method==='GET'&&$action!=='list')||($method==='POST'&&!in_array($action,['upsert','validate','review'],true)))dr_out(['ok'=>false],405);
try{
 $batch=null;
 if($method==='POST'){
  $raw=file_get_contents('php://input',false,null,0,150001);if(!is_string($raw)||strlen($raw)>150000)throw new InvalidArgumentException('body');
  $payload=json_decode($raw,true,32,JSON_THROW_ON_ERROR);
  if(in_array($action,['upsert','validate'],true)){
   if(!is_array($payload)||!is_array($payload['items']??null)||!array_is_list($payload['items'])||count($payload['items'])<1||count($payload['items'])>30)throw new InvalidArgumentException('batch');
   $batch=array_map('dr_item',$payload['items']);if($action==='validate')dr_out(['ok'=>true,'validated'=>count($batch),'stored'=>false]);
  }
 }
 $db=new PDO($config['db_dsn'],$config['db_user'],$config['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
 $db->exec("CREATE TABLE IF NOT EXISTS sph_dot_research_v1 (id CHAR(64) PRIMARY KEY, ip VARCHAR(10) NOT NULL, first_at BIGINT NOT NULL, last_at BIGINT NOT NULL, revision BIGINT NOT NULL, review_state VARCHAR(12) NOT NULL DEFAULT 'new', body MEDIUMTEXT NOT NULL, INDEX(ip,last_at)) ENGINE=InnoDB CHARACTER SET utf8mb4");
 if($method==='GET'){
  $ip=$_GET['ip']??'';if($ip!==''&&!in_array($ip,['sanrio','chiikawa'],true))throw new InvalidArgumentException('ip');
  $q=$db->prepare("SELECT id,first_at,last_at,revision,review_state,body FROM sph_dot_research_v1 ".($ip===''?'':"WHERE ip=? ")."ORDER BY last_at DESC LIMIT ".DOT_RESEARCH_MAX);
  $q->execute($ip===''?[]:[$ip]);$rows=[];
  while($row=$q->fetch(PDO::FETCH_ASSOC)){$body=json_decode($row['body'],true,32,JSON_THROW_ON_ERROR);unset($row['body']);$rows[]=dr_public_item($body)+['id'=>$row['id'],'firstAt'=>(int)$row['first_at'],'lastAt'=>(int)$row['last_at'],'revision'=>(int)$row['revision'],'reviewState'=>$row['review_state']];}
  dr_out(['ok'=>true,'items'=>$rows,'checkedAt'=>time()]);
 }
 if($action==='review'){
  $id=$payload['id']??'';$state=$payload['reviewState']??'';if(!is_string($id)||!preg_match('/^[a-f0-9]{64}$/D',$id)||!in_array($state,['new','reviewed','dismissed'],true))throw new InvalidArgumentException('review');
  $q=$db->prepare('UPDATE sph_dot_research_v1 SET review_state=? WHERE id=?');$q->execute([$state,$id]);dr_out(['ok'=>true]);
 }
 $db->beginTransaction();
 $q=$db->query('SELECT id,ip,first_at,last_at,revision,review_state,body FROM sph_dot_research_v1 ORDER BY first_at ASC FOR UPDATE');$rows=$q->fetchAll(PDO::FETCH_ASSOC);$known=[];
 foreach($rows as $row)$known[$row['id']]=$row+['item'=>json_decode($row['body'],true,32,JSON_THROW_ON_ERROR)];
 $time=time();$insert=$db->prepare('INSERT INTO sph_dot_research_v1(id,ip,first_at,last_at,revision,review_state,body) VALUES(?,?,?,?,?,?,?)');
 $update=$db->prepare('UPDATE sph_dot_research_v1 SET last_at=?,revision=?,review_state=?,body=? WHERE id=?');$stats=['created'=>0,'updated'=>0,'unchanged'=>0];$ids=[];
 foreach($batch as $item){
  $id=null;foreach($known as $key=>$row)if(dr_match($row['item'],$item)){$id=$key;break;}
  if($id===null){
   if(count($known)>=DOT_RESEARCH_MAX)throw new InvalidArgumentException('inbox limit');
   $id=dr_identity($item);$insert->execute([$id,$item['ip'],$time,$time,1,'new',json_encode($item,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR)]);$known[$id]=['item'=>$item,'revision'=>1,'review_state'=>'new'];$stats['created']++;
  }else{
   $row=$known[$id];$merged=dr_merge($row['item'],$item);$changed=dr_material($merged)!==dr_material($row['item']);$rev=(int)$row['revision']+($changed?1:0);
   $review=$changed&&$row['review_state']==='reviewed'?'new':$row['review_state'];
   $update->execute([$time,$rev,$review,json_encode($merged,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR),$id]);
   $known[$id]=['item'=>$merged,'revision'=>$rev,'review_state'=>$review];$stats[$changed?'updated':'unchanged']++;
  }$ids[]=$id;
 }
 $db->commit();dr_out(['ok'=>true]+$stats+['ids'=>$ids]);
}catch(Throwable $e){if(isset($db)&&$db->inTransaction())$db->rollBack();dr_out(['ok'=>false,'error'=>$e instanceof InvalidArgumentException||$e instanceof JsonException?'候補の形式を確認してください。':'候補の保存・取得に失敗しました。'],($e instanceof InvalidArgumentException||$e instanceof JsonException)?400:500);}
