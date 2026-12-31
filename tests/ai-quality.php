<?php
declare(strict_types=1);
define('SPH_NEWS_TEST',true);
require __DIR__.'/../server/lolipop/news.php';
function aq_expect($v,string $reason):void{if(!$v)throw new RuntimeException($reason);}
$path=sys_get_temp_dir().'/sph-ai-quality-test-'.bin2hex(random_bytes(8)).'.json';
$at=new DateTimeImmutable('2026-12-31T00:00:00+09:00');
try{
 $empty=news_ai_quality_status($path,$at);
 aq_expect($empty['available']&&$empty['recordedSince']===null&&count($empty['days'])===7,'empty window must not claim observed activity');
 $before=$at->modify('-8 days');news_ai_quality_record('news',[],['text'=>'old'],null,$path,$before);
 $drafts=[['text'=>'private product text https://example.test/private']];
 // Count one live partial, one cached partial, one live repaired full success.
 news_ai_quality_record('productVariants',['expected'=>3,'live'=>true,'validationRejected'=>2,'photoAttempt'=>true],['drafts'=>$drafts,'photoStatus'=>'not_used'],null,$path,$at);
 news_ai_quality_record('productVariants',['expected'=>3,'cached'=>true],['drafts'=>$drafts,'repaired'=>true],null,$path,$at);
 news_ai_quality_record('productVariants',['expected'=>3,'live'=>true,'repair'=>true,'auditRejected'=>3],['drafts'=>array_fill(0,3,$drafts[0])],null,$path,$at);
 news_ai_quality_record('news',['live'=>true],null,new RuntimeException('Groqの利用上限です（429）。SECRET-KEY'),$path,$at);
 news_ai_quality_record('chiikawa',['expected'=>3,'live'=>true],['ok'=>true,'aiCount'=>1,'fallback'=>true,'drafts'=>array_fill(0,3,$drafts[0])],null,$path,$at);
 news_ai_quality_record('chiikawa',['expected'=>3,'live'=>true,'failureReason'=>'provider'],['ok'=>true,'aiCount'=>0,'fallback'=>true],null,$path,$at);
 news_ai_quality_record('gemini',[],['configured'=>false],null,$path,$at);
 
 news_ai_quality_record('legacyProduct',['expected'=>1],null,new RuntimeException('AIが処理中です。'),$path,$at);
 $summary=news_ai_quality_status($path,$at);
 aq_expect($summary['available']&&$summary['recordedSince']==='2026-12-31','JST date and retention');
 $n=$summary['totals'];
 aq_expect($n['requests']===8&&$n['success']===1&&$n['partial']===3&&$n['failure']===3&&$n['unconfigured']===1,'mutually exclusive outcome counts include cache');
 aq_expect($n['cached']===1&&$n['live']===5&&$n['repairAttempts']===1&&$n['repairRecovered']===1,'live/cache/repair count');
 aq_expect($n['approvedDrafts']===6&&$n['validationRejected']===2&&$n['auditRejected']===3&&$n['photoNotUsed']===1,'approved and rejected draft/photo counters');
 aq_expect($summary['failureReasons']['quota']===1&&$summary['failureReasons']['provider']===1&&$summary['failureReasons']['busy']===1,'categorized failure counts');
 aq_expect($summary['flows']->chiikawa['counts']['partial']===1,'chiikawa fallbacks separated');
 $persisted=file_get_contents($path);
 aq_expect(!str_contains($persisted,'SECRET-KEY')&&!str_contains($persisted,'https://')&&!str_contains($persisted,'private product')&&!str_contains($persisted,'2026-12-23'),'no sensitive payload or days older than seven');
 aq_expect((fileperms($path)&0777)===0600,'private file permissions');
 // Busy metric storage does not block returning or cause duplicate counts.
 $lock=fopen($path.'.lock','c+');flock($lock,LOCK_EX);
 news_ai_quality_record('news',[],['text'=>'ignored'],null,$path,$at);
 flock($lock,LOCK_UN);fclose($lock);
 aq_expect(news_ai_quality_status($path,$at)['totals']['requests']===8,'nonblocking metric lock');
 file_put_contents($path,'not valid');
 aq_expect(!news_ai_quality_status($path,$at)['available'],'corrupt store must report unavailable rather than false zero');
 news_ai_quality_record('news',[],['text'=>'ignored'],null,$path,$at);
 aq_expect(file_get_contents($path)==='not valid','preserve corrupt store, fail open');
 echo "AI quality: private bounded counters, JST, cache vs live, partial vs fallback, categories and nonblocking storage passed.\n";
}finally{@unlink($path);@unlink($path.'.lock');}
