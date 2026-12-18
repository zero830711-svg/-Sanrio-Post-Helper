<?php
// Test live deployed endpoint, printing only counts and safe public sample titles.
try{
 $config=require $argv[1];$key=$config['sync_key']??'';if(!$key)throw new RuntimeException();
 $names=['ナカジマ（卸）','GoodsMart（卸）','あみあみ（予約）','グルマンディーズ（予約）','shopぬい（予約）','Tokyo Otaku Mode（予約）','チャッピー（ガチャ卸・予約）','F&S（ガチャ予約）','ホビーライフ（ガチャ予約）','ノリーズコレクション（ガチャ予約）','遊you（ガチャ予約）','SMARQUE（ガチャ予約）','A-TOYS（ガチャ仮予約）','あミューズ（ガチャ卸・予約）'];
 $request=static function(array $query)use($key):array{
  $curl=curl_init('https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/news.php?'.http_build_query($query));
  curl_setopt_array($curl,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>45,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key]]);
  $body=curl_exec($curl);$code=curl_getinfo($curl,CURLINFO_RESPONSE_CODE);curl_close($curl);
  $data=json_decode((string)$body,true);
  if($code!==200||empty($data['ok']))throw new RuntimeException();
  return $data;
 };
 $total=0;$healthy=0;
 foreach($names as $name){
  try{
   $data=$request(['action'=>'list-source','source'=>$name]);$rows=array_values(array_filter($data['items']??[],static fn($r)=>!empty($r['advance'])&&$r['source']===$name&&$r['date']===''));
   printf("%s: %s; %d rows\n",$name,$data['sourceStatuses'][$name]['state']??'unknown',count($rows));
   if($name==='ナカジマ（卸）'&&$rows){
    $urls=array_filter(array_column($rows,'listPreview'));
    printf("Nakajima previews: %d/%d, JANs: %d\n",count($urls),count($rows),count(array_filter(array_column($rows,'jan'))));
    if($urls&&preg_match('~^https://nakajima-btob\.com/[a-zA-Z0-9_./-]+$~D',reset($urls))){
     $probe=curl_init(reset($urls));curl_setopt_array($probe,[CURLOPT_TIMEOUT=>10,CURLOPT_WRITEFUNCTION=>static fn($c,$s)=>strlen($s)]);
     curl_exec($probe);printf("Preview HTTP %d, image: %s\n",curl_getinfo($probe,CURLINFO_RESPONSE_CODE),str_starts_with((string)curl_getinfo($probe,CURLINFO_CONTENT_TYPE),'image/')?'yes':'no');
    }
   }
   if($rows){$total+=count($rows);$healthy++;$item=$request(['action'=>'detail','url'=>$rows[0]['url']])['item']??[];printf("  detail verified: %s; %s\n",!empty($item['advance'])?'yes':'no',$item['schedule']??'');}
  }catch(Throwable $ignored){echo "$name: unavailable\n";}
 }
 printf("Advance total: %d; sources with rows: %d/%d\n",$total,$healthy,count($names));
 if(!$healthy)exit(1);
}catch(Throwable $ignored){fwrite(STDERR,"Verification unavailable.\n");exit(1);}
