<?php
define('SSI_DASHBOARD_TEST',true);require __DIR__.'/../server/lolipop/sanrio-sites-insights.php';
function check($v,$m){if(!$v){fwrite(STDERR,"FAIL $m\n");exit(1);}echo "PASS $m\n";}
function row($d,$m){return ['dimensionValues'=>array_map(fn($v)=>['value'=>$v],$d),'metricValues'=>array_map(fn($v)=>['value'=>(string)$v],$m)];}
$site='https://sanrio-fan.site';
$legacy=['records'=>['2026-12-30'=>['dimensionHeaders'=>[['name'=>'pagePath'],['name'=>'sessionSourceMedium']],'metricHeaders'=>[['name'=>'screenPageViews'],['name'=>'sessions']],'rows'=>[row(['/a/','t.co / referral'],[7,3]),row(['/b/','www.pinterest.com / referral'],[4,2]),row(['/c/','google / organic'],[9,2]),row(['/a/','not-x.com / referral'],[2,1])]]]];
$details=ssi_ga($legacy,$site)['days'];check($details['2026-12-30']['pv']===22.0,'legacy Sanrio GA4 rows compatible');
$smart=['records'=>['2026-12-30'=>['dimensions'=>['date','pagePath','sessionSourceMedium'],'metrics'=>['screenPageViews','sessions'],'rows'=>[row(['20261230','/excel/','threads.net / referral'],[10,4])]]]];
check(ssi_ga($smart,'https://smart-worklab.com')['days']['2026-12-30']['pv']===10.0,'legacy Smart GA4 date dimensions compatible');
$aff=['records'=>['2026-12-30'=>['dimensions'=>['date','eventName','pagePath'],'metrics'=>['eventCount'],'rows'=>[row(['20261230','amazon_affiliate_click','/a/'],[2])]]]];
$clicks=ssi_ga($aff,$site,false,true)['days'];$w=ssi_ga_window($details,$details,$clicks,'2026-12-30',7,false);
check($w['observed']===1&&$w['expected']===7&&$w['pv']===22.0&&$w['sessions']===null&&$w['weekChange']===null,'missing dates not zero; no summed page sessions');
check($w['affiliate']['amazon']===2.0&&$w['affiliate']['rakuten']===null,'only observed event counts; absent other event unknown');
check($w['social'][0]['key']==='Google検索' && in_array('X',array_column($w['social'],'key'),true),'explicit SNS sources');
check(ssi_traffic_group('not-x.com / referral')==='その他'&&ssi_traffic_group('threads.net / referral')==='Threads','no substring false attribution');
$d=[];foreach(ssi_days('2026-12-30',14) as $i=>$date)$d[$date]=['pv'=>$i<7?5:10,'sessions'=>2];$w=ssi_ga_window($d,[],[],'2026-12-30',7,true);check($w['pv']===70.0&&$w['sessions']===14.0&&$w['weekChange']===100.0,'complete-week comparable site-level totals');
$g=['records'=>['2026-12-27'=>['dimensions'=>['date'],'rows'=>[['keys'=>['2026-12-27'],'clicks'=>3,'impressions'=>20,'position'=>7.0]]]]];$gsc=ssi_gsc($g,'total',$site)['days'];
$page=['records'=>['2026-12-27'=>['dimensions'=>['date','page'],'rows'=>[['keys'=>['2026-12-27',$site.'/a/'],'clicks'=>1,'impressions'=>10,'position'=>12.0],['keys'=>['2026-12-27','https://evil.test/a/'],'clicks'=>2,'impressions'=>10,'position'=>5]]]]];$pages=ssi_gsc($page,'page',$site)['days'];$sw=ssi_search_window($gsc,$pages,[],'2026-12-27',28);check($sw['clicks']===3.0&&$sw['ctr']===15.0&&$sw['observed']===1&&count($sw['improve'])===1,'GSC totals weighted, valid-host candidate only');
check(ssi_search_window([],[],[],null,7)['clicks']===null&&ssi_ga_window([],[],[],null,28,false)['pv']===null,'unavailable does not fabricate zero');
check(ssi_url($site,'javascript:alert(1)')===null&&ssi_url($site,'https://sanrio-fan.site.evil.test/a/')===null&&ssi_url($site,'//evil.test/a')===null,'safe article hyperlink domain');
$stamp=new DateTimeImmutable('2026-12-25T00:30:00Z');$u=$site.'/a/';
$life=ssi_life_window(['ga4'=>['2026-12-26'=>['pages'=>[$u=>3]],'2026-12-27'=>['pages'=>[$site.'/other/'=>9]]],'ga4_affclick'=>['2026-12-26'=>['clickPages'=>[$u=>['amazon'=>2]]]],'gsc_page'=>['2026-12-25'=>['items'=>[$u=>['impressions'=>20,'clicks'=>2,'weighted'=>160]]]]],$u,$stamp,3);
check($life['ga']['start']==='2026-12-26'&&$life['search']['start']==='2026-12-25','publication window begins next full day per source timezone');
check($life['ga']['observed']===2&&$life['ga']['matched']===1&&$life['ga']['pv']===3.0,'site days and exact article days differ');
check($life['affiliate']['amazon']===2.0&&$life['affiliate']['rakuten']===null&&$life['search']['ctr']===10.0&&$life['search']['position']===8.0,'click sources distinct and weighted');
$before=ssi_life_window([],$u,$stamp,7,true);
check($before['ga']['end']==='2026-12-24'&&$before['search']['end']==='2026-12-23'&&$before['ga']['pv']===null,'previous window excludes update day and missing stays unknown');
$health1=['sources'=>['ga4'=>['status'=>'ok','returnedDates'=>['2026-12-25'],'thresholded'=>true]]];$health2=['sources'=>['ga4'=>['status'=>'ok','returnedDates'=>['2026-12-25','2026-12-24']]]];
check(ssi_life_dates([$health1,$health2],'ga4')===['2026-12-24'],'latest thresholded data does not borrow prior validity');
check(ssi_life_dates([['sources'=>['gsc_page'=>['status'=>'ok','dataState'=>'legacy','returnedDates'=>['2026-12-24']]]]],'gsc_page')===[],'non-final Search Console not used for lifecycle learning');
$rec=['url'=>$u,'title'=>'ポーチ','published'=>'2026-12-15T00:00:00+00:00','modified'=>'2026-12-29T00:00:00+00:00'];
$a=ssi_life_article($rec,[],$site,new DateTimeImmutable('2026-12-31T02:00:00Z'));
check(isset($a['windows']['3'],$a['windows']['7'],$a['windows']['14'],$a['windows']['28'],$a['change'])&&$a['change']['basis']==='wordpress_modified','milestones and observed modification comparison');
$rec['url']='https://example.org/a/';check(ssi_life_article($rec,[],$site,new DateTimeImmutable('2026-12-31T02:00:00Z'))===null,'foreign article denied');
