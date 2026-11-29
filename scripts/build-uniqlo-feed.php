<?php
declare(strict_types=1);

define('SPH_NEWS_TEST',true);
require __DIR__.'/../server/lolipop/news.php';

$path=__DIR__.'/../server/lolipop/.uniqlo-news-feed.json';
if(($argv[1]??'')==='--seed'){
 $seed=__DIR__.'/uniqlo-news-initial.json';
 $data=json_decode((string)file_get_contents($seed),true,512,JSON_THROW_ON_ERROR);
 if(!is_int($data['checkedAt']??null)||time()-$data['checkedAt']>86400)throw new RuntimeException('Initial official UT listing is no longer current.');
 if(!copy($seed,$path))throw new RuntimeException('Could not copy the initial UT listing.');
 echo count($data['details'])." recently verified UT candidates from the initial check.\n";
 exit;
}

$html=news_fetch(news_partner_sources()['uniqlo']['feed'],4000000);
if(!str_contains($html,'data-label="Lineup_'))throw new RuntimeException('Official UT collection listing was unavailable.');
$candidates=news_uniqlo_candidates($html);
$urls=array_keys($candidates);
$pages=news_fetch_feeds(array_map(static fn($url)=>['url'=>$url],$urls));
if($urls&&!array_filter($pages))throw new RuntimeException('Official UT collection pages were unavailable.');
$details=[];
foreach($urls as $i=>$url){
 if($pages[$i]===null)continue;
 try{$item=news_parse($pages[$i],$url);}catch(RuntimeException $error){continue;}
 if(!$item['images']||!news_uniqlo_matches_list_day($item,$candidates[$url]))continue;
 unset($item['releaseDays']);
 $details[$url]=$item;
}
$data=json_encode(['checkedAt'=>time(),'details'=>$details],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
if(file_put_contents($path,$data,LOCK_EX)===false)throw new RuntimeException('Could not save the official UT feed.');
echo count($details)." verified UT candidates.\n";
