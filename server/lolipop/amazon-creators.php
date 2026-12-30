<?php
declare(strict_types=1);
// Runtime files stay on persistent hosting storage. PHP guards also protect them if
// directory access rules are unavailable; credentials never live in plain JSON.
function am_guard():string{return "<?php http_response_code(404); exit; __halt_compiler();\n";}
function am_write(string $path,array $data):void{
 $tmp=tempnam(dirname($path),'private-');if($tmp===false)throw new RuntimeException('保存できません。');
 $guarded=$tmp.'.php';if(!rename($tmp,$guarded)){unlink($tmp);throw new RuntimeException('保存できません。');}
 chmod($guarded,0600);try{if(file_put_contents($guarded,am_guard().json_encode($data,JSON_THROW_ON_ERROR),LOCK_EX)===false||!rename($guarded,$path))throw new RuntimeException('保存できません。');}finally{if(is_file($guarded))unlink($guarded);}
}
function am_read(string $path):array{
 if(!is_file($path))return [];$raw=file_get_contents($path);if($raw===false)throw new RuntimeException('保存データを読み込めません。');
 if(str_starts_with($raw,am_guard()))$raw=substr($raw,strlen(am_guard()));
 try{$d=json_decode($raw,true,512,JSON_THROW_ON_ERROR);}catch(Throwable $e){throw new RuntimeException('保存データを確認できません。上書きせず管理者に確認してください。');}
 if(!is_array($d))throw new RuntimeException('保存データの形式を確認してください。');return $d;
}
function am_storage(string $dir,string $legacy):string{
 if(!is_dir($dir)&&!mkdir($dir,0700,true)&&!is_dir($dir))throw new RuntimeException('保存先を準備できません。');chmod($dir,0700);
 if(!is_file($dir.'/.htaccess')&&file_put_contents($dir.'/.htaccess',"Require all denied\nDeny from all\n",LOCK_EX)===false)throw new RuntimeException('保存先を保護できません。');
 $lock=fopen($dir.'/migration.lock.php','c+');if(!$lock||!flock($lock,LOCK_EX))throw new RuntimeException('保存先を確認できません。');chmod($dir.'/migration.lock.php',0600);
 try{foreach(['settings','auto','token'] as $name){$target=$dir.'/'.$name.'.php';$old=$legacy.'/'.$name.'.json';if(!is_file($target)&&is_file($old))am_write($target,am_read($old));}}finally{flock($lock,LOCK_UN);fclose($lock);}
 return $dir;
}
function am_dir():string{return am_storage(__DIR__.'/.amazon-creators-private',sys_get_temp_dir().'/sph-amazon-creators-'.hash('sha256',__DIR__));}
function am_validate(array $d):array{
 foreach(['credentialId','secret','version','partnerTag'] as $field)if(isset($d[$field])&&!is_string($d[$field]))throw new RuntimeException('認証情報の入力内容を確認してください。');
 $id=trim((string)($d['credentialId']??''));$secret=trim((string)($d['secret']??''));$version=(string)($d['version']??'3.3');$tag=trim((string)($d['partnerTag']??''));
 if(!preg_match('/^amzn1\.application-oa2-client\.[A-Za-z0-9]{16,128}$/D',$id))throw new RuntimeException('認証情報IDを確認してください。');
 if(!preg_match('/^[\x21-\x7E]{16,512}$/D',$secret))throw new RuntimeException('シークレットを確認してください。');
 if(!in_array($version,['3.1','3.2','3.3'],true))throw new RuntimeException('バージョンを確認してください。');
 if(!preg_match('/^[a-zA-Z0-9_-]{1,80}-22$/D',$tag))throw new RuntimeException('日本のトラッキングID（末尾 -22）を確認してください。');
 return ['credentialId'=>$id,'secret'=>$secret,'version'=>$version,'partnerTag'=>$tag];
}
function am_public(array $s):array{return ['storageVersion'=>'persistent-3534','configured'=>!empty($s['credentialId'])&&!empty($s['secret']),'version'=>$s['version']??'3.3','partnerTag'=>$s['partnerTag']??'ononbrothers2-22'];}
function am_endpoint(string $version):string{return ['3.1'=>'https://api.amazon.com/auth/o2/token','3.2'=>'https://api.amazon.co.uk/auth/o2/token','3.3'=>'https://api.amazon.co.jp/auth/o2/token'][$version]??throw new RuntimeException('認証バージョンを確認してください。');}
function am_http(string $url,array $payload,array $headers=[]):array{
 if(!in_array($url,['https://api.amazon.com/auth/o2/token','https://api.amazon.co.uk/auth/o2/token','https://api.amazon.co.jp/auth/o2/token','https://creatorsapi.amazon/catalog/v1/searchItems'],true))throw new RuntimeException('接続先を確認できません。');
 $c=curl_init($url);$body='';
 curl_setopt_array($c,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($payload,JSON_THROW_ON_ERROR),CURLOPT_HTTPHEADER=>array_merge(['Content-Type: application/json'],$headers),CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>25,CURLOPT_WRITEFUNCTION=>static function($c,$chunk)use(&$body){if(strlen($body)+strlen($chunk)>1000000)return 0;$body.=$chunk;return strlen($chunk);}]);
 $ok=curl_exec($c);$status=(int)curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
 if($ok===false)throw new RuntimeException('Amazonへの接続が時間切れ、または通信エラーになりました。自動再試行はしません。');
 return ['status'=>$status,'data'=>json_decode($body,true)?:[]];
}
final class AmConnectionException extends RuntimeException{
 public string $stage;public int $upstreamStatus;
 public function __construct(int $status,bool $token){parent::__construct(am_error($status,$token));$this->stage=$token?'authentication':'product-search';$this->upstreamStatus=$status;}
}
function am_error(int $status,bool $token):string{
 if($status===429)return 'Amazonの利用上限に達しました。時間をおいて接続確認してください。';
 if($status===401||($token&&$status===400))return '認証情報ID・シークレット・バージョンを確認してください。';
 if($status===403)return $token?'Amazonの認証段階でアクセスを拒否されました。認証情報・バージョンとAmazon側の利用資格を確認してください。':'Amazonの認証は通りましたが、商品APIの利用権限をまだ確認できません。作成直後の反映待ちの可能性がありますが、このエラーだけでは断定できません。';
 return 'Amazonから商品情報を取得できませんでした（HTTP '.$status.'）。';
}
function am_product_image_url(string $url):bool{
 return preg_match('~^https://(?:m\.media-amazon\.com|images-(?:na|fe)\.ssl-images-amazon\.com)/images/I/[A-Za-z0-9_.,%+()-]+\.(?:jpe?g|png|webp)$~iD',$url)===1;
}
function am_send_image(string $url):void{
 $curl=curl_init($url);$body='';
 curl_setopt_array($curl,[CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>20,CURLOPT_WRITEFUNCTION=>static function($curl,string $chunk)use(&$body):int{
  if(strlen($body)+strlen($chunk)>6000000)return 0;
  $body.=$chunk;return strlen($chunk);
 }]);
 $ok=curl_exec($curl);$status=curl_getinfo($curl,CURLINFO_RESPONSE_CODE);curl_close($curl);
 $image=$ok&&$status===200?@getimagesizefromstring($body):false;
 if(!$image||!in_array($image['mime'],['image/jpeg','image/png','image/webp'],true)||$image[0]*$image[1]>30000000){
  throw new RuntimeException('Amazonの写真を取得できませんでした。再試行するか、端末の写真を選んでください。');
 }
 header('Content-Type: '.$image['mime']);echo $body;exit;
}
function am_results(array $data,bool $withEans=false,array $verifiedJans=[],string $partnerTag='',string $maker='',bool $stockOnly=false,string $stockIp='chiikawa'):array{
 $out=[];foreach(array_slice($data['searchResult']['items']??[],0,10) as $row){
  $title=$row['itemInfo']['title']['displayValue']??'';$url=$row['detailPageURL']??'';$image=$row['images']['primary']['medium']['url']??'';
  $p=parse_url((string)$url);if(!is_string($title)||!$title||($p['scheme']??'')!=='https'||($p['host']??'')!=='www.amazon.co.jp'||isset($p['user'])||isset($p['pass'])||isset($p['port']))continue;
  $ip=parse_url((string)$image);if(($ip['scheme']??'')!=='https'||!in_array($ip['host']??'',['m.media-amazon.com','images-na.ssl-images-amazon.com','images-fe.ssl-images-amazon.com'],true)||isset($ip['user'])||isset($ip['pass'])||isset($ip['port']))$image='';
  if($maker!==''){
   $info=$row['itemInfo']['byLineInfo']??[];
   $names=[$info['brand']['displayValue']??'',$info['manufacturer']['displayValue']??''];
   if(!array_filter($names,static fn($name)=>is_string($name)&&preg_match('/^(?:株式会社)?'.preg_quote($maker,'/').'(?:株式会社)?(?:[（(][^()（）]*[）)])?$/u',trim($name))))continue;
   $asin=am_asin($url);parse_str($p['query']??'',$params);
   if(!$asin||($row['asin']??'')!==$asin||($params['tag']??'')!==$partnerTag||preg_match('/中古|非公式|並行輸入|訳あり/u',$title))continue;
   foreach($row['offersV2']['listings']??[] as $offer){
    if(($offer['condition']['value']??'')!=='New'||($offer['isBuyBoxWinner']??false)!==true)continue;
    $sellerId=(string)($offer['merchantInfo']['id']??'');$retail=$sellerId==='AN1VRQENFRJN5';
    if(!$retail&&(!$stockOnly||$stockIp!=='sanrio'||!am_san_store($sellerId)))continue;
    if($stockOnly){
     if(!in_array(str_replace('_','',strtoupper((string)($offer['availability']['type']??''))),['INSTOCK','INSTOCKSCARCE'],true)||!am_product_image_url($image))continue;
     if($stockIp==='sanrio'){
      if(!am_san_stock_title($title)||($offer['price']['money']['currency']??'')!=='JPY'||!is_numeric($offer['price']['money']['amount']??null)||(float)$offer['price']['money']['amount']<1)continue;
     }elseif(!preg_match('/ちいかわ|chiikawa/iu',$title)||preg_match('/予約|発売予定|取り寄せ|受注|非正規|在庫切れ|完売|サンリオ|すみっコぐらし|ポケモン|ディズニー|スヌーピー|ミッフィー/iu',$title))continue;
    }
    $codes=array_unique($row['itemInfo']['externalIds']['eans']['displayValues']??[]);
    $jan=count($codes)===1&&preg_match('/^[0-9]{13}$/D',(string)reset($codes))?(string)reset($codes):'';
    $model=am_san_model($title);
    if(!$retail&&!am_san_jan($jan)&&!$model)continue;
    $out[]=['title'=>mb_substr($title,0,500),'url'=>$url,'image'=>$image,'maker'=>$maker,'seller'=>$retail?'Amazon.co.jp':am_san_store($sellerId)['name'],'jan'=>$jan,'sellerId'=>$sellerId,'model'=>$model]+(!$retail?['marketPending'=>true]:[])+($stockOnly?['inStock'=>true,'price'=>(($offer['price']['money']['currency']??'')==='JPY'?(int)($offer['price']['money']['amount']??0):0)]:[]);
    break;
   }
   continue;
  }
  if($verifiedJans){
   $eans=array_values(array_unique($row['itemInfo']['externalIds']['eans']['displayValues']??[]));
   $jan=count($eans)===1?$eans[0]:'';
   $asin=am_asin($url);parse_str($p['query']??'',$query);
   if(!in_array($jan,$verifiedJans,true)||!$asin||($row['asin']??'')!==$asin||($query['tag']??'')!==$partnerTag
       ||preg_match('/中古|訳あり|並行輸入|[0-9０-９]+\s*(?:個|点|箱|本)セット|まとめ買い/u',$title))continue;
   foreach($row['offersV2']['listings']??[] as $offer){
    $seller=$offer['merchantInfo']??[];
    if(($offer['condition']['value']??'')!=='New'||($offer['isBuyBoxWinner']??false)!==true)continue;
    $sellerId=$seller['id']??'';
    $amazonRetail=$sellerId==='AN1VRQENFRJN5';
    $sellerName=trim(is_string($seller['name']??null)?$seller['name']:'');
    if(!$amazonRetail&&(!preg_match('/^[A-Z0-9]{8,22}$/D',(string)$sellerId)||$sellerName===''||preg_match('/^Amazon(?:[. ]|$)/i',$sellerName)))continue;
    $out[]=['asin'=>$asin,'jan'=>$jan,'url'=>$url,'image'=>am_product_image_url($image)?$image:'',
        'seller'=>$amazonRetail?'Amazon.co.jp':mb_substr($sellerName,0,100),'needsSellerReview'=>!$amazonRetail];
    break;
   }
   continue;
  }
  $out[]=['title'=>mb_substr($title,0,500),'url'=>$url,'image'=>$image]+($withEans?['eans'=>array_values(array_unique($row['itemInfo']['externalIds']['eans']['displayValues']??[]))]:[]);
 }return $out;
}
function am_search(array $s,string $keywords,?callable $transport=null,int $page=1,bool $withEans=false,array $verifiedJans=[],string $sortBy='',string $maker='',bool $stockOnly=false,string $stockIp='chiikawa'):array{
 if(!in_array($sortBy,['','NewestArrivals'],true))throw new RuntimeException('並び順を確認してください。');
 if($page<1||$page>10)throw new RuntimeException('検索ページは1〜10で指定してください。');
 $s=am_validate($s);$keywords=trim($keywords);if(!$keywords||mb_strlen($keywords)>120)throw new RuntimeException('検索語を120文字以内で入力してください。');
 $call=$transport??'am_http';$tokenPath=am_dir().'/token.php';$fingerprint=hash('sha256',json_encode($s));$cache=$transport?[]:am_read($tokenPath);
 if(($cache['fingerprint']??'')===$fingerprint&&($cache['expires']??0)>time()+60)$token=$cache['token'];
 else{
  $r=$call(am_endpoint($s['version']),['grant_type'=>'client_credentials','client_id'=>$s['credentialId'],'client_secret'=>$s['secret'],'scope'=>'creatorsapi::default'],[]);
  $token=$r['data']['access_token']??'';if($r['status']!==200||!is_string($token)||!preg_match('/^[\x21-\x7E]{10,10000}$/D',$token))throw new AmConnectionException($r['status'],true);
  if(!$transport)am_write($tokenPath,['fingerprint'=>$fingerprint,'token'=>$token,'expires'=>time()+min(3600,max(0,(int)($r['data']['expires_in']??0)))]);
 }
 $resources=$withEans?['itemInfo.title','itemInfo.externalIds']:['itemInfo.title','images.primary.medium'];
 if($verifiedJans||$maker!=='')$resources=['itemInfo.title','itemInfo.externalIds','images.primary.medium','offersV2.listings.merchantInfo','offersV2.listings.condition','offersV2.listings.isBuyBoxWinner'];
 if($maker!=='')$resources[]='itemInfo.byLineInfo';
 if($stockOnly)array_push($resources,'offersV2.listings.availability','offersV2.listings.price');
 $payload=['keywords'=>$keywords,'searchIndex'=>'All','itemCount'=>10,'itemPage'=>$page,'marketplace'=>'www.amazon.co.jp','partnerTag'=>$s['partnerTag'],'resources'=>$resources];
 if($sortBy!=='')$payload['sortBy']=$sortBy;
 $r=$call('https://creatorsapi.amazon/catalog/v1/searchItems',$payload,['Authorization: Bearer '.$token,'x-marketplace: www.amazon.co.jp']);
 if($r['status']!==200){if(!$transport&&$r['status']===401&&is_file($tokenPath))unlink($tokenPath);throw new AmConnectionException($r['status'],false);}
 if(!isset($r['data']['searchResult'])||!is_array($r['data']['searchResult']))throw new RuntimeException('Amazonの商品検索結果を確認できませんでした。');
 $total=$r['data']['searchResult']['totalResultCount']??null;if(!is_int($total)||$total<0)$total=null;
 $rawCount=count($r['data']['searchResult']['items']??[]);
 return ['connected'=>true,'items'=>am_results($r['data'],$withEans,$verifiedJans,$s['partnerTag'],$maker,$stockOnly,$stockIp),'partnerTag'=>$s['partnerTag'],'page'=>$page,'pageSize'=>10,'totalResults'=>$total,'hasMore'=>$page<10&&$rawCount>0&&($total!==null?$total>$page*10:$rawCount>=10)]+($sortBy!==''?['sortBy'=>$sortBy]:[]);
}
// Shared server-side discovery cache: URLs/text expire within 24 hours; no image bytes.
function am_asin(string $url):string{
 $p=parse_url($url);if(($p['scheme']??'')!=='https'||($p['host']??'')!=='www.amazon.co.jp'||isset($p['user'])||isset($p['pass'])||isset($p['port']))return '';
 return preg_match('~/(?:dp|gp/product)/([A-Z0-9]{10})(?:/|$)~i',$p['path']??'',$m)?strtoupper($m[1]):'';
}
function am_auto_characters():array{return ["ハローキティ","マイメロディ","リトルツインスターズ","ポムポムプリン","シナモロール","クロミ","ポチャッコ","ハンギョドン","タキシードサム","けろけろけろっぴ","バッドばつ丸","あひるのペックル","ぐでたま","マイスウィートピアノ","ウィッシュミーメル","こぎみゅん","はなまるおばけ","がおぱわるぅ","ぼんぼんりぼん","ディアダニエル","チャーミーキティ","まるもふびより","コロコロクリリン","マロンクリーム","シュガーバニーズ","ウサハナ","マシュマロみたいなふわふわにゃんこ","チョコキャット","KIRIMIちゃん.","おさるのもんきち","ゴロピカドン","ジュエルペット","みんなのたあ坊","リトルフォレストフェロォ","ルロロマニック","JOCHUM"];}
function am_makers():array{
 return ['ナカジマコーポレーション','粧美堂','カミオジャパン','ティーズファクトリー','ケイカンパニー','マリモクラフト','サンアート','スケーター'];
}
function am_auto_queries():array{
 $queries=['サンリオ'];$makers=am_makers();$i=0;
 foreach(am_auto_characters() as $character){
  foreach(['ぬいぐるみ','ポーチ','文房具','キーホルダー'] as $category){
   $queries[]=$character.' '.$category;
   if(++$i%3===0)$queries[]=$makers[(int)($i/3-1)%count($makers)].' サンリオ';
  }
 }
 return $queries;
}
function am_auto_items(array $state,int $now):array{
 return array_values(array_filter($state['items']??[],static fn($item)=>is_array($item)&&($item['fetchedAt']??0)>$now-86400&&($item['fetchedAt']??0)<=$now&&am_asin((string)($item['url']??''))!==''));
}
function am_auto_public(array $state,int $now):array{
 $queries=am_auto_queries();$next=max(0,(int)($state['queryIndex']??0))%count($queries);
 return ['items'=>am_auto_items($state,$now),'partnerTag'=>$state['partnerTag']??'','updatedAt'=>$state['updatedAt']??0,'lastAttemptAt'=>$state['lastAttemptAt']??0,'nextAt'=>$state['nextAt']??0,'lastQuery'=>$state['lastQuery']??'','nextQuery'=>$queries[$next],'queryCount'=>count($queries),'autoState'=>$state['autoState']??'empty','autoError'=>$state['autoError']??''];
}
function am_auto_tick(array $state,array $settings,int $now,?callable $search=null):array{
 // A browser opening, cron run and manual refresh all share this cooldown.
 if(($state['nextAt']??0)>$now)return $state;
 $queries=am_auto_queries();$index=max(0,(int)($state['queryIndex']??0))%count($queries);$query=$queries[$index];
 $state['lastAttemptAt']=$now;$state['nextAt']=$now+1800;$state['lastQuery']=$query;
 try{
  $brand=explode(' ',$query)[0];
  $maker=in_array($brand,am_makers(),true)?$brand:'';
  $result=$search?$search($settings,$query):am_search($settings,$query,null,1,false,[],'',$maker);
  $pool=[];
  foreach(am_auto_items($state,$now) as $item)$pool[am_asin($item['url'])]=$item;
  foreach($result['items']??[] as $item){
   $asin=am_asin((string)($item['url']??''));$title=(string)($item['title']??'');
   $characterPattern=implode('|',array_map(static fn($name)=>preg_quote($name,'/'),am_auto_characters()));if(!$asin||!preg_match('/サンリオ|キキララ|'.$characterPattern.'/u',$title))continue;
   if($maker!==''&&(($item['maker']??'')!==$maker||($item['seller']??'')!=='Amazon.co.jp'))continue;
   if($maker===''&&!empty($pool[$asin]['maker']))continue;
   $pool[$asin]=['asin'=>$asin,'title'=>mb_substr($title,0,500),'url'=>$item['url'],'image'=>$item['image']??'','fetchedAt'=>$now,'query'=>$query]+($maker!==''?['maker'=>$maker,'seller'=>'Amazon.co.jp','jan'=>$item['jan']??'']:[]);
  }
  uasort($pool,static fn($a,$b)=>$b['fetchedAt']<=>$a['fetchedAt']);$state['items']=array_slice($pool,0,300,true);
  $state['updatedAt']=$now;$state['partnerTag']=$result['partnerTag']??$settings['partnerTag'];$state['queryIndex']=($index+1)%count($queries);$state['autoState']='ok';$state['autoError']='';unset($state['failureStage'],$state['upstreamStatus']);
 }catch(Throwable $e){
  $state['items']=am_auto_items($state,$now);$state['autoState']='error';
  $state['autoError']=$e instanceof AmConnectionException?$e->getMessage():'Amazon候補の取得に失敗しました。取得済み候補は保持しています。';
  if($e instanceof AmConnectionException){$state['failureStage']=$e->stage;$state['upstreamStatus']=$e->upstreamStatus;if(in_array($e->upstreamStatus,[401,403,429],true))$state['nextAt']=$now+21600;}
 }
 return $state;
}
// A distinct private stock cache: scheduled maker searches and user requests
// share short-lived evidence and provider backoff, without rewriting any
// existing account settings or Sanrio discovery state.
function am_chii_makers():array{return ['スケーター','グルマンディーズ','粧美堂','カミオジャパン','マリモクラフト','サンスター文具','丸眞','エンスカイ','バンダイ','サン・アロー'];}
function am_chii_stock_state(array $state,array $settings,int $now):array{
 $fingerprint=hash('sha256',json_encode(am_validate($settings),JSON_THROW_ON_ERROR));
 if(($state['fingerprint']??'')!==$fingerprint)return ['fingerprint'=>$fingerprint,'makers'=>[],'nextAt'=>0];
 $state['makers']=array_filter($state['makers']??[],static fn($entry)=>is_array($entry)&&($entry['checkedAt']??0)>$now-1800&&($entry['checkedAt']??0)<=$now);
 return $state;
}
function am_chii_stock_cached(array $state,array $settings,string $maker,int $now):?array{
 $state=am_chii_stock_state($state,$settings,$now);
 if(isset($state['makers'][$maker]))return $state['makers'][$maker]+['cached'=>true];
 if(($state['nextAt']??0)>$now)return ['ok'=>false,'items'=>[],'error'=>'Amazonへの確認を保留しています。時間をおいて再試行してください。','stage'=>$state['stage']??'unknown','upstreamStatus'=>$state['upstreamStatus']??0];
 return null;
}
function am_chii_stock_tick(array $state,array $settings,string $maker,int $now,?callable $search=null):array{
 if(!in_array($maker,am_chii_makers(),true))throw new RuntimeException('メーカーを確認してください。');
 $state=am_chii_stock_state($state,$settings,$now);
 if(($result=am_chii_stock_cached($state,$settings,$maker,$now))!==null)return [$state,$result];
 try{
  $result=$search?$search($settings,$maker):am_search($settings,$maker.' ちいかわ',null,1,false,[],'',$maker,true);
  $result+=['ok'=>true,'checkedAt'=>$now];
  // Fresh result timestamp is the start of the actual provider request, not
  // a later cache read. An empty successful search can also be cached.
  $state['makers'][$maker]=$result;$state['nextAt']=0;unset($state['stage'],$state['upstreamStatus']);
 }catch(Throwable $e){
  $state['nextAt']=$now+300;
  $state['stage']=$e instanceof AmConnectionException?$e->stage:'unknown';
  $state['upstreamStatus']=$e instanceof AmConnectionException?$e->upstreamStatus:0;
  if(in_array($state['upstreamStatus'],[401,403,429],true))$state['nextAt']=$now+21600;
  $result=['ok'=>false,'items'=>[],'error'=>$e instanceof AmConnectionException?$e->getMessage():'Amazonの商品確認に失敗しました。','stage'=>$state['stage'],'upstreamStatus'=>$state['upstreamStatus']];
 }
 return [$state,$result];
}
// Sanrio-only shopping candidates. Keep them separate from general discovery and
// Chiikawa caches. Only exact, new Amazon.co.jp retail Buy Box offers are eligible.
function am_san_stock_makers():array{return ['スケーター','グルマンディーズ','ナカジマコーポレーション','粧美堂','カミオジャパン','ティーズファクトリー','ケイカンパニー','マリモクラフト','サンアート','サンスター文具','丸眞','エンスカイ','バンダイ','サン・アロー','サンリオ','タカラトミー','リーメント','ハシートップイン','エフトイズ','アイプランニング','グッドスマイルカンパニー'];}
// Exact merchant IDs documented by the operator (reviewed 2026-12-30).
// A brand storefront or matching seller display name is NOT seller verification.
function am_san_store(string $id):?array{
 $stores=[
  'A2DEX23KBU434D'=>['name'=>'あみあみ','evidence'=>'https://www.amiami.jp/top/page/t/fakesite.html','shops'=>['amiami']],
  'A3M7P37SHEXB2L'=>['name'=>'アキバのエックス','evidence'=>'https://www.x-jpn.co.jp/store/store-18220/','shops'=>[]],
  'A3D2SCXCVGQNAP'=>['name'=>'アキバホビー','evidence'=>'https://shop.akbh.jp/en/pages/info-fakesite','shops'=>[]],
 ];
 return $stores[$id]??null;
}
function am_san_jan(string $jan):bool{
 if(!preg_match('/^\d{13}$/D',$jan))return false;$sum=0;
 for($i=0;$i<12;$i++)$sum+=(int)$jan[$i]*($i%2?3:1);
 return (10-$sum%10)%10===(int)$jan[12];
}
function am_san_model(string $title):string{
 preg_match_all('/(?:型番|品番|model)[：:\s]+([A-Z][A-Z0-9-]{3,32})(?![A-Z0-9-])/iu',$title,$m);
 $codes=array_values(array_unique(array_map('strtoupper',$m[1]??[])));
 return count($codes)===1&&preg_match('/[0-9]/',$codes[0])?$codes[0]:'';
}
function am_san_shops(array $row):array{
 $official=['スケーター'=>'casmin','グルマンディーズ'=>'gourmandise','粧美堂'=>'cocobeaumo','サンリオ'=>'sanrio'];
 $shop=$official[$row['maker']??'']??'';
 return array_values(array_unique(array_filter(array_merge([$shop],am_san_store($row['sellerId']??'')['shops']??[]))));
}
function am_san_match(array $row,array $data,string $shop,int $now):?array{
 $jan=(string)($row['jan']??'');$model=(string)($row['model']??'');$kind=am_san_jan($jan)?'JAN':'型番';$value=$kind==='JAN'?$jan:$model;
 if(!$value||!in_array($shop,am_san_shops($row),true))return null;
 $matched=[];
 foreach($data['items']??$data['Items']??[] as $item){
  $item=$item['item']??$item['Item']??$item;if(!is_array($item))continue;
  $url=(string)($item['itemUrl']??'');$p=parse_url($url);
  if(($p['scheme']??'')!=='https'||($p['host']??'')!=='item.rakuten.co.jp'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||!preg_match('~^/'.preg_quote($shop,'~').'/([a-zA-Z0-9_-]+)/?$~D',$p['path']??'',$m)||($item['itemCode']??'')!==$shop.':'.$m[1])continue;
  $name=(string)($item['itemName']??'');
  if(!am_san_stock_title($name)||preg_match('/[0-9０-９]+\s*(?:個|点|箱|本)セット|まとめ買い|ばら売り/u',$name.' '.$row['title']))continue;
  $caption=html_entity_decode(strip_tags((string)($item['itemCaption']??'')),ENT_QUOTES|ENT_HTML5,'UTF-8');
  if($kind==='JAN'){
   preg_match_all('/(?:JAN(?:コード)?|バーコード)[：:\s]*([0-9]{13})(?![0-9])/iu',$name.' '.$caption,$ids);
   $unique=array_values(array_unique($ids[1]??[]));
   if(($unique&&$unique!==[$value])||(!$unique&&$m[1]!==$value))continue;
  }elseif(am_san_model($name.' '.$caption)!==$value||!str_contains($name.' '.$caption,(string)$row['maker']))continue;
  if((int)($item['availability']??0)!==1||(int)($item['itemPrice']??0)<1)continue;
  $matched[$item['itemCode']]=['url'=>'https://item.rakuten.co.jp/'.$shop.'/'.$m[1].'/','shop'=>$shop,'kind'=>$kind,'value'=>$value,'checkedAt'=>$now];
 }
 return count($matched)===1?reset($matched):null;
}
function am_san_rakuten_search(string $shop,string $value):array{
 $path=__DIR__.'/.rakuten-settings.php';if(!is_file($path))return [];
 $s=require $path;if(!is_array($s))return [];
 foreach(['applicationId','affiliateId','accessKey'] as $key)if(!is_string($s[$key]??null)||!$s[$key]||preg_match('/[\r\n]/',$s[$key]))return [];
 // No affiliate URL is requested or substituted; this is product identity evidence.
 $params=['applicationId'=>$s['applicationId'],'shopCode'=>$shop,'keyword'=>$value,'availability'=>1,'hits'=>10,'formatVersion'=>2,'elements'=>'itemCode,itemName,itemUrl,itemCaption,itemPrice,availability'];
 $url='https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701?'.http_build_query($params,'','&',PHP_QUERY_RFC3986);
 $c=curl_init($url);$body='';
 curl_setopt_array($c,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>7,CURLOPT_HTTPHEADER=>['accessKey: '.$s['accessKey'],'Origin: https://fan-info.zombie.jp'],CURLOPT_REFERER=>'https://fan-info.zombie.jp/',CURLOPT_WRITEFUNCTION=>static function($c,$bytes)use(&$body){if(strlen($body)+strlen($bytes)>500000)return 0;$body.=$bytes;return strlen($bytes);}]);
 $ok=curl_exec($c);$status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
 if($ok===false||$status!==200)return [];
 return json_decode($body,true)?:[];
}
function am_san_stock_seller(array $row,int $now):bool{
 if(($row['seller']??'')==='Amazon.co.jp'&&($row['sellerId']??'AN1VRQENFRJN5')==='AN1VRQENFRJN5')return true;
 $store=am_san_store($row['sellerId']??'');$match=$row['rakutenMatch']??[];
 if(!$store||($row['seller']??'')!==$store['name']||($row['sellerEvidence']??'')!==$store['evidence']||!empty($row['marketPending'])||!is_array($match))return false;
 $kind=am_san_jan((string)($row['jan']??''))?'JAN':'型番';$value=$kind==='JAN'?$row['jan']:($row['model']??'');
 return $value!==''&&($match['kind']??'')===$kind&&($match['value']??'')===$value&&in_array($match['shop']??'',am_san_shops($row),true)&&is_int($match['checkedAt']??null)&&$match['checkedAt']<=$now&&$match['checkedAt']>$now-1800&&preg_match('~^https://item\.rakuten\.co\.jp/'.preg_quote($match['shop'],'~').'/[a-zA-Z0-9_-]+/$~D',$match['url']??'')===1;
}
function am_san_verify_market(array $items,int $now,?callable $rakuten=null):array{
 $out=[];$remaining=2;$held=0;
 foreach($items as $row){
  if(empty($row['marketPending'])){if(am_san_stock_seller($row,$now))$out[]=$row;continue;}
  $store=am_san_store($row['sellerId']??'');$value=am_san_jan((string)($row['jan']??''))?$row['jan']:($row['model']??'');$match=null;
  if($store&&$value)foreach(am_san_shops($row) as $shop){
   if($remaining<=0)break;$remaining--;
   try{$data=($rakuten??'am_san_rakuten_search')($shop,$value);$match=am_san_match($row,$data,$shop,$now);}catch(Throwable $e){$match=null;}
   if($match)break;
  }
  if(!$match){$held++;continue;}
  unset($row['marketPending']);$row['sellerEvidence']=$store['evidence'];$row['rakutenMatch']=$match;
  if(am_san_stock_seller($row,$now))$out[]=$row;else $held++;
 }
 return [$out,$held];
}
function am_san_stock_title(string $title):bool{
 $names=implode('|',array_map(static fn($v)=>preg_quote($v,'/'),am_auto_characters()));
 return preg_match('/サンリオ|sanrio|ハローキティ|hello\s*kitty|キキララ|'.$names.'/iu',$title)===1
  &&preg_match('/予約|発売予定|取り寄せ|受注|非正規|非公式|互換品|類似品|在庫切れ|完売|中古|並行輸入|訳あり|ちいかわ|chiikawa/iu',$title)===0;
}
function am_san_stock_state(array $state,array $settings,int $now):array{
 $state=am_chii_stock_state($state,$settings,$now);
 return $state;
}
function am_san_stock_public(array $state,array $settings,int $now):array{
 if(!am_public($settings)['configured'])return ['ok'=>true,'configured'=>false,'items'=>[],'makerChecks'=>[],'nextAt'=>0,'lastAttemptAt'=>0];
 $state=am_san_stock_state($state,$settings,$now);$pool=[];$checks=[];
 foreach($state['makers']??[] as $maker=>$entry){
  if(!in_array($maker,am_san_stock_makers(),true)||empty($entry['ok']))continue;
  $checks[]=['maker'=>$maker,'checkedAt'=>(int)$entry['checkedAt'],'count'=>count($entry['items']??[]),'marketHeld'=>(int)($entry['marketHeld']??0)];
  foreach($entry['items']??[] as $row){
   $asin=am_asin((string)($row['url']??''));if(!$asin||($row['inStock']??false)!==true||!am_san_stock_seller($row,$now)||($row['maker']??'')!==$maker||($row['price']??0)<=0||!am_product_image_url((string)($row['image']??''))||!am_san_stock_title((string)($row['title']??'')))continue;
   parse_str(parse_url($row['url'],PHP_URL_QUERY)??'',$params);if(($params['tag']??'')!==$settings['partnerTag'])continue;
   $candidate=$row+['asin'=>$asin,'checkedAt'=>(int)$entry['checkedAt']];
   if(!isset($pool[$asin])||$pool[$asin]['checkedAt']<$candidate['checkedAt'])$pool[$asin]=$candidate;
  }
 }
 return ['ok'=>true,'configured'=>true,'partnerTag'=>$settings['partnerTag'],'items'=>array_values($pool),'makerChecks'=>$checks,'nextAt'=>(int)($state['nextAt']??0),'lastAttemptAt'=>(int)($state['lastAttemptAt']??0),'upstreamStatus'=>(int)($state['upstreamStatus']??0),'lastError'=>(string)($state['lastError']??'')];
}
function am_san_stock_tick(array $state,array $settings,string $maker,int $now,?callable $search=null,?callable $rakuten=null):array{
 if(!in_array($maker,am_san_stock_makers(),true))throw new RuntimeException('メーカーを確認してください。');
 $state=am_san_stock_state($state,$settings,$now);
 if(($result=am_chii_stock_cached($state,$settings,$maker,$now))!==null)return [$state,$result];
 $day=gmdate('Y-m-d',$now+32400);
 if(($state['attemptDay']??'')!==$day){$state['attemptDay']=$day;$state['attempts']=0;}
 if((int)($state['attempts']??0)>=24){
  $state['nextAt']=(intdiv($now+32400,86400)+1)*86400-32400;
  $state['lastError']='本日のAmazon自動確認の上限に達しました。';$state['upstreamStatus']=0;
  return [$state,['ok'=>false,'items'=>[],'error'=>$state['lastError'],'upstreamStatus'=>0]];
 }
 $state['attempts']=(int)($state['attempts']??0)+1;$state['lastAttemptAt']=$now;
 try{
  $result=$search?$search($settings,$maker):am_search($settings,$maker.' サンリオ',null,1,false,[],'',$maker,true,'sanrio');
  [$result['items'],$result['marketHeld']]=am_san_verify_market($result['items']??[],$now,$rakuten);
  $result+=['ok'=>true,'checkedAt'=>$now];
  $state['makers'][$maker]=$result;$state['nextAt']=0;unset($state['stage'],$state['upstreamStatus'],$state['lastError']);
 }catch(Throwable $e){
  $state['stage']=$e instanceof AmConnectionException?$e->stage:'unknown';
  $state['upstreamStatus']=$e instanceof AmConnectionException?$e->upstreamStatus:0;
  $state['nextAt']=$now+(in_array($state['upstreamStatus'],[401,403,429],true)?21600:300);
  $state['lastError']=$e instanceof AmConnectionException?$e->getMessage():'Amazonの商品確認に失敗しました。';
  $result=['ok'=>false,'items'=>[],'error'=>$state['lastError'],'stage'=>$state['stage'],'upstreamStatus'=>$state['upstreamStatus']];
 }
 return [$state,$result];
}
if(defined('SPH_AMAZON_TEST'))return;
function am_out(array $d,int $status=200):void{http_response_code($status);header('Content-Type: application/json; charset=utf-8');echo json_encode($d,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);exit;}
$config=require __DIR__.'/config.php';$origin=$_SERVER['HTTP_ORIGIN']??'';header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
if(in_array($origin,$config['allowed_origins']??[],true)){header('Access-Control-Allow-Origin: '.$origin);header('Vary: Origin');}
header('Access-Control-Allow-Headers: Authorization, Content-Type');header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
if(($_SERVER['REQUEST_METHOD']??'')==='OPTIONS')exit;
$auth=$_SERVER['HTTP_AUTHORIZATION']??'';$token=preg_match('/^Bearer (.+)$/D',$auth,$m)?$m[1]:'';$key=(string)($config['sync_key']??'');
if(!$key||!hash_equals($key,$token))am_out(['ok'=>false,'error'=>'アプリの同期キーを確認してください。'],401);
try{
 $action=$_GET['action']??'settings';$method=$_SERVER['REQUEST_METHOD']??'GET';$path=am_dir().'/settings.php';
 if($action==='settings'&&$method==='GET')am_out(['ok'=>true]+am_public(am_read($path)));
 if($action==='sanrio-stock'&&$method==='GET')am_out(am_san_stock_public(am_read(am_dir().'/sanrio-stock.php'),am_read($path),time()));
 if($action==='candidates'&&$method==='GET')am_out(['ok'=>true]+am_auto_public(am_read(am_dir().'/auto.php'),time())+am_public(am_read($path)));
 if($method!=='POST')am_out(['ok'=>false,'error'=>'POSTで実行してください。'],405);
 if(!in_array($origin,$config['allowed_origins']??[],true))am_out(['ok'=>false,'error'=>'許可されたアプリから実行してください。'],403);
 $raw=(string)file_get_contents('php://input',false,null,0,8193);$d=json_decode($raw,true);if(strlen($raw)>8192||!is_array($d))am_out(['ok'=>false,'error'=>'入力内容を確認してください。'],400);
 if($action==='image'){
  $url=$d['url']??null;
  if(!is_string($url)||!am_product_image_url($url))am_out(['ok'=>false,'error'=>'Amazonの商品画像URLを確認してください。'],400);
  am_send_image($url);
 }
 if($action==='settings'){$s=am_validate($d);am_write($path,$s);am_write(am_dir().'/auto.php',[]);am_write(am_dir().'/chiikawa-stock.php',[]);am_write(am_dir().'/sanrio-stock.php',[]);$tokenPath=am_dir().'/token.php';if(is_file($tokenPath))unlink($tokenPath);am_out(['ok'=>true]+am_public($s));}
 if(!in_array($action,['search','discover','verified-character','chiikawa-stock','sanrio-stock'],true))am_out(['ok'=>false,'error'=>'操作を確認してください。'],400);
 $page=$d['page']??1;if($action!=='discover'&&(!is_int($page)||$page<1||$page>10))am_out(['ok'=>false,'error'=>'検索ページは1〜10で指定してください。'],400);
 $sortBy=$action==='search'?($d['sortBy']??''):'';
 if(!in_array($sortBy,['','NewestArrivals'],true))am_out(['ok'=>false,'error'=>'並び順を確認してください。'],400);
 $verifiedJans=[];$stockMaker='';$sanStock=$action==='sanrio-stock';
 if($action==='chiikawa-stock'||$sanStock){
  $stockMaker=$d['maker']??'';
  if(!is_string($stockMaker)||!in_array($stockMaker,$sanStock?am_san_stock_makers():am_chii_makers(),true)||($sanStock&&$page!==1))am_out(['ok'=>false],400);
 }
 if($action==='verified-character'){
  $verifiedJans=$d['jans']??null;
  if(!is_array($verifiedJans)||!array_is_list($verifiedJans)||!$verifiedJans||count($verifiedJans)>200
      ||array_filter($verifiedJans,static fn($jan)=>!is_string($jan)||!preg_match('/^[0-9]{13}$/D',$jan)))
   am_out(['ok'=>false,'error'=>'照合用の商品JANを確認してください。'],400);
 }
 $s=am_read($path);if(!am_public($s)['configured'])am_out(['ok'=>false,'error'=>'先に認証情報を保存してください。'],400);
 $stockPath=am_dir().($sanStock?'/sanrio-stock.php':'/chiikawa-stock.php');
 if($stockMaker!==''&&$page===1){$hit=am_chii_stock_cached(am_read($stockPath),$s,$stockMaker,time());if($hit!==null)am_out($hit,empty($hit['ok'])?502:200);}
 $lock=fopen(am_dir().'/search.lock.php','c+');chmod(am_dir().'/search.lock.php',0600);if(!$lock||!flock($lock,LOCK_EX|LOCK_NB))throw new RuntimeException('Amazonを確認中です。少し待ってください。');
 try{
  if($action==='discover'){
   $state=am_read(am_dir().'/auto.php');
   if(($state['nextAt']??0)>time())$result=['ok'=>true,'cached'=>true]+am_auto_public($state,time());
   else{
    $last=(int)stream_get_contents($lock);if(time()-$last<5)throw new RuntimeException('5秒以上間隔をあけてください。');rewind($lock);ftruncate($lock,0);fwrite($lock,(string)time());fflush($lock);
    $state=am_auto_tick($state,$s,time());am_write(am_dir().'/auto.php',$state);$result=['ok'=>($state['autoState']??'')!=='error']+am_auto_public($state,time());
    if(!$result['ok'])$result+=['error'=>$state['autoError'],'stage'=>$state['failureStage']??'unknown','upstreamStatus'=>$state['upstreamStatus']??0];
   }
  }elseif($stockMaker!==''&&$page===1){
   $state=am_read($stockPath);$result=am_chii_stock_cached($state,$s,$stockMaker,time());
   if($result===null){
    rewind($lock);$last=(int)stream_get_contents($lock);if(time()-$last<5)throw new RuntimeException('5秒以上間隔をあけてください。');
    rewind($lock);ftruncate($lock,0);fwrite($lock,(string)time());fflush($lock);
    // Shared provider backoff: do not add Sanrio queries after another recent
    // discovery hit an API entitlement/rate-limit error.
    if($sanStock){
     foreach([am_read(am_dir().'/auto.php'),am_read(am_dir().'/chiikawa-stock.php')] as $other){
      if(($other['nextAt']??0)>time()&&in_array((int)($other['upstreamStatus']??0),[401,403,429],true)){
       $state=am_san_stock_state($state,$s,time());$state['nextAt']=(int)$other['nextAt'];$state['upstreamStatus']=(int)$other['upstreamStatus'];$state['lastAttemptAt']=time();$state['lastError']='AmazonのAPI確認を保留中です。';am_write($stockPath,$state);
       $result=['ok'=>false,'items'=>[],'error'=>$state['lastError'],'upstreamStatus'=>$state['upstreamStatus']];break;
      }
     }
    }
    if($result===null){[$state,$result]=$sanStock?am_san_stock_tick($state,$s,$stockMaker,time()):am_chii_stock_tick($state,$s,$stockMaker,time());am_write($stockPath,$state);}
   }
  }else{$last=(int)stream_get_contents($lock);if(time()-$last<5)throw new RuntimeException('5秒以上間隔をあけてください。');rewind($lock);ftruncate($lock,0);fwrite($lock,(string)time());fflush($lock);$result=am_search($s,$stockMaker!==''?$stockMaker.' ちいかわ':(string)($d['keywords']??'サンリオ'),null,$page,false,$verifiedJans,$sortBy,$stockMaker,$stockMaker!=='');if($stockMaker!=='')$result['checkedAt']=time();}
 }
 finally{flock($lock,LOCK_UN);fclose($lock);}
 am_out($result+['ok'=>true],empty($result['ok'])&&isset($result['ok'])?502:200);
}catch(AmConnectionException $e){am_out(['ok'=>false,'error'=>$e->getMessage(),'stage'=>$e->stage,'upstreamStatus'=>$e->upstreamStatus],502);
}catch(Throwable $e){am_out(['ok'=>false,'error'=>$e->getMessage()],502);}
