<?php
declare(strict_types=1);
// Read-only production lookup. Only counts/configuration booleans are printed.
define('SPH_FLOW_TEST',true);
require __DIR__.'/../server/lolipop/product-flow.php';
$config=require $argv[1];$key=(string)($config['sync_key']??'');
if($key==='')throw new RuntimeException('Private configuration unavailable');
$base='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/';
function lookup_smoke(string $url,string $key,?array $body=null):array{
 $c=curl_init($url);
 curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>30,
  CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Origin: https://zero830711-svg.github.io','Content-Type: application/json']]);
 if($body!==null)curl_setopt_array($c,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($body,JSON_THROW_ON_ERROR)]);
 $json=json_decode((string)curl_exec($c),true);$status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
 return [$status,is_array($json)?$json:[]];
}
$query='ちいかわ マカロンミラーチャーム';
$payload=['keywords'=>$query,'page'=>1];
[$status,$data]=lookup_smoke($base.'product-flow.php?action=affiliate-search-link',$key,$payload);
if($status!==200||empty($data['ok'])||!pf_safe_affiliate((string)($data['searchAffiliate']??'')))throw new RuntimeException('Rakuten tagged search-result fallback was not verified');
echo "Chiikawa Rakuten tagged search-result fallback verified\n";
[$status,$data]=lookup_smoke($base.'product-flow.php?action=affiliate-search',$key,$payload);
if($status===200&&!empty($data['ok'])){
 foreach(($data['items']??[]) as $row)if(!pf_safe_affiliate((string)($row['affiliate']??'')))throw new RuntimeException('Rakuten returned an untagged selection');
 echo "Chiikawa Rakuten API search offers: ".count($data['items']??[])." (not identity matches)\n";
}else echo "Chiikawa Rakuten API search unavailable; fallback remains verified\n";
[$status,$data]=lookup_smoke($base.'amazon-creators.php?action=settings',$key);
$tag=(string)($data['partnerTag']??'');
if($status===200&&preg_match('/^[a-zA-Z0-9_-]{1,80}-22$/D',$tag))echo "Chiikawa Amazon configured search-result tag verified\n";
else echo "Chiikawa Amazon fallback tag unavailable\n";
[$status,$data]=lookup_smoke($base.'amazon-creators.php?action=search',$key,$payload);
if($status===200&&!empty($data['ok'])){
 $n=0;foreach(($data['items']??[]) as $row){
  parse_str((string)parse_url((string)($row['url']??''),PHP_URL_QUERY),$qs);
  if($tag!==''&&($qs['tag']??'')===$tag)$n++;
 }
 echo "Chiikawa Amazon API tagged offers: ".$n." (not identity matches)\n";
}else echo "Chiikawa Amazon API search unavailable; HTTP ".$status."\n";
