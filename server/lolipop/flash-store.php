<?php
declare(strict_types=1);

const FLASH_GITHUB_SNAPSHOT='https://raw.githubusercontent.com/zero830711-svg/-Sanrio-Post-Helper/refs/heads/news-flash/flash.json';
const FLASH_SCAN_TABLE='sph_flash_scan';

function flashConnect(array $config):PDO{
 return new PDO($config['db_dsn'],$config['db_user'],$config['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
}
function flashSnapshotDecode(string $json):array{
 $state=json_decode($json,true,64,JSON_THROW_ON_ERROR);
 if(!is_array($state)||!is_int($state['checked']??null)||!is_array($state['active']??null)||!is_array($state['rows']??null))
  throw new RuntimeException('Invalid flash snapshot');
 return $state;
}
function flashLocalSnapshot(PDO $db):?array{
 try{
  $val=$db->query('SELECT val FROM '.FLASH_SCAN_TABLE.' WHERE id=1')->fetchColumn();
 }catch(PDOException $error){
  if($error->getCode()!=='42S02')throw $error;
  return null; // Web endpoint deployed, but CLI bootstrap has not run yet.
 }
 return $val===false?null:flashSnapshotDecode($val);
}
function flashGithubSnapshot():array{
 $ch=curl_init(FLASH_GITHUB_SNAPSHOT.'?t='.floor(time()/60));
 curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>10]);
 $body=curl_exec($ch);$code=curl_getinfo($ch,CURLINFO_HTTP_CODE);
 if($code!==200||!is_string($body))throw new RuntimeException('Flash bootstrap feed unavailable');
 return flashSnapshotDecode($body);
}
function flashPublicSnapshot(array $snapshot):array{
 $rows=[];
 foreach($snapshot['rows'] as $row){
  if(!is_array($row))continue;
  $rows[]=array_intersect_key($row,array_flip(['source','title','url','date','at','schedule','category']));
 }
 $coverage=[];
 foreach(($snapshot['coverage']??[]) as $source=>$state){
  if(is_string($source)&&in_array($state,['ok','empty','partial','failed','unknown'],true))$coverage[$source]=$state;
 }
 return ['coverage'=>$coverage,'previousChecked'=>(int)($snapshot['previousChecked']??0),'active'=>$snapshot['active'],'checked'=>$snapshot['checked'],'sourceCount'=>$snapshot['sourceCount']??8,'rows'=>$rows];
}
function flashPublishSnapshot(PDO $db,array $snapshot):void{
 $query=$db->prepare('INSERT INTO '.FLASH_SCAN_TABLE.' (id,val) VALUES (1,?) ON DUPLICATE KEY UPDATE val=VALUES(val)');
 $query->execute([json_encode($snapshot,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES)]);
}
