<?php
declare(strict_types=1);
/* Owner-only, read-only summaries from the two existing isolated analytics tables. */
function ssi_short(string $s,int $n): string { return function_exists('mb_substr')?mb_substr($s,0,$n,'UTF-8'):substr($s,0,$n*3); }
function ssi_num($v): ?float { return is_numeric($v) && is_finite((float)$v) && (float)$v>=0 ? (float)$v : null; }
function ssi_day($s): bool { return is_string($s) && preg_match('/^\d{4}-\d{2}-\d{2}$/D',$s) && checkdate((int)substr($s,5,2),(int)substr($s,8,2),(int)substr($s,0,4)); }
function ssi_days(string $end,int $n): array { $d=new DateTimeImmutable($end,new DateTimeZone('UTC'));$out=[];for($i=$n-1;$i>=0;$i--)$out[]=$d->modify('-'.$i.' day')->format('Y-m-d');return $out; }
function ssi_headers(array $p,string $key): array { if(isset($p[$key])&&is_array($p[$key]))return $p[$key];$alt=$key==='dimensions'?'dimensionHeaders':'metricHeaders';return array_map(static function($x){return $x['name']??'';},$p[$alt]??[]); }
function ssi_url(string $site,string $value): ?string { if(strpos($value,'/')===0 && strpos($value,'//')!==0)$value=$site.$value;$x=parse_url($value);$expected=parse_url($site,PHP_URL_HOST);if(!is_array($x)||($x['scheme']??'')!=='https'||($x['host']??'')!==$expected||isset($x['user'])||isset($x['pass'])||isset($x['port'])||isset($x['query'])||isset($x['fragment']))return null;return $site.($x['path']??'/'); }
function ssi_source(PDO $db,string $table,string $source,?array $health,int $limit=35): array {
 $allowed=['sph_metrics_daily','swl_metrics_daily'];if(!in_array($table,$allowed,true))throw new RuntimeException('table');
 $q=$db->prepare("SELECT report_day,payload,updated_at FROM `$table` WHERE source=? ORDER BY report_day DESC LIMIT ".min(65,max(1,$limit)));$q->execute([$source]);$out=[];$invalid=0;$updated=null;$bytes=0;
 $h=$health['sources'][$source]??null;$returned=is_array($h['returnedDates']??null)?array_fill_keys($h['returnedDates'],true):null;
 foreach($q as $r){$day=$r['report_day'];if(!ssi_day($day)){$invalid++;continue;}if($returned!==null&&!isset($returned[$day]))continue;
  $bytes+=strlen($r['payload']);if($bytes>12*1024*1024){$invalid++;break;}
  try{$p=json_decode($r['payload'],true,512,JSON_THROW_ON_ERROR);if(!is_array($p)||!is_array($p['rows']??null))throw new RuntimeException('shape');$out[$day]=$p;$updated=max($updated??'',(string)$r['updated_at']);}catch(Throwable $e){$invalid++;}
 }
 ksort($out);$state=$h['status']??($out?'legacy':'unavailable');if($invalid)$state='partial';
 if($state==='ok'&&!$out)$state='unavailable';
 return ['records'=>$out,'meta'=>['status'=>$state,'latest'=>$out?array_key_last($out):null,'updated'=>$updated,'dataState'=>$h['dataState']??'legacy','thresholded'=>($h['thresholded']??false)===true,'invalid'=>$invalid]];
}
function ssi_ga(array $source,string $site,bool $total=false,bool $aff=false): array {
 $days=[];$invalid=0;
 foreach($source['records'] as $date=>$p){$dims=ssi_headers($p,'dimensions');$mets=ssi_headers($p,'metrics');$day=['pv'=>0,'sessions'=>0,'amazon'=>null,'rakuten'=>null,'pages'=>[],'traffic'=>[],'clickPages'=>[]];$seen=0;
  foreach($p['rows'] as $row){$dv=$row['dimensionValues']??[];$mv=$row['metricValues']??[];if(count($dv)!==count($dims)||count($mv)!==count($mets)){$invalid++;continue;} $d=[];$m=[];
   foreach($dims as $i=>$k)$d[$k]=(string)($dv[$i]['value']??'');foreach($mets as $i=>$k)$m[$k]=ssi_num($mv[$i]['value']??null);
   if(isset($d['date'])&&$d['date']!==str_replace('-','',$date)){$invalid++;continue;}
   if($aff){$event=$d['eventName']??'';$n=$m['eventCount']??null;$store=$event==='amazon_affiliate_click'?'amazon':($event==='rakuten_affiliate_click'?'rakuten':null);if($store===null||$n===null){$invalid++;continue;}$day[$store]=($day[$store]??0)+$n;$url=ssi_url($site,explode('?',(string)($d['pagePath']??''))[0]);if($url!==null){$day['clickPages'][$url][$store]=($day['clickPages'][$url][$store]??0)+$n;}$seen++;continue;}
   $pv=$m['screenPageViews']??null;if($pv===null||($total&&($m['sessions']??null)===null)){$invalid++;continue;}if(!$total&&(!isset($d['pagePath'])||!isset($d['sessionSourceMedium']))){$invalid++;continue;}
   $day['pv']+=$pv;if($total)$day['sessions']+=$m['sessions'];else{$url=ssi_url($site,explode('?',$d['pagePath'])[0]);if($url!==null)$day['pages'][$url]=($day['pages'][$url]??0)+$pv;$traffic=ssi_short($d['sessionSourceMedium'],100);$day['traffic'][$traffic]=($day['traffic'][$traffic]??0)+$pv;}$seen++;
  }
  if($seen)$days[$date]=$day;
 }
 return ['days'=>$days,'invalid'=>$invalid];
}
function ssi_gsc(array $source,string $kind,string $site): array {
 $days=[];$invalid=0;
 foreach($source['records'] as $date=>$p){$dims=ssi_headers($p,'dimensions');$seen=0;$result=['clicks'=>0,'impressions'=>0,'weighted'=>0,'items'=>[]];foreach($p['rows'] as $row){$keys=$row['keys']??[];$i=ssi_num($row['impressions']??null);$c=ssi_num($row['clicks']??null);$pos=ssi_num($row['position']??null);if(!is_array($keys)||count($keys)!==count($dims)||$i===null||$c===null||$pos===null){$invalid++;continue;} $d=array_combine($dims,$keys);if(($d['date']??null)!==$date){$invalid++;continue;}
  if($kind!=='total'){$value=$d[$kind]??null;if(!is_string($value)||$value===''){$invalid++;continue;}if($kind==='page'){$value=ssi_url($site,$value);if($value===null)continue;}else{$value=ssi_short($value,120);}if(!isset($result['items'][$value]))$result['items'][$value]=['clicks'=>0,'impressions'=>0,'weighted'=>0];$result['items'][$value]['clicks']+=$c;$result['items'][$value]['impressions']+=$i;$result['items'][$value]['weighted']+=$pos*$i;}
  $result['clicks']+=$c;$result['impressions']+=$i;$result['weighted']+=$pos*$i;$seen++;
 }if($seen)$days[$date]=$result;}
 return ['days'=>$days,'invalid'=>$invalid];
}
function ssi_window(array $days,?string $end,int $n): array {
 if(!$end)return ['start'=>null,'end'=>null,'expected'=>$n,'observed'=>0,'rows'=>[]];$dates=ssi_days($end,$n);$out=[];foreach($dates as $d){if(isset($days[$d]))$out[$d]=$days[$d];}return ['start'=>$dates[0],'end'=>$end,'expected'=>$n,'observed'=>count($out),'rows'=>$out];
}
function ssi_percent(?float $current,?float $previous,int $a,int $b): ?float {return $a===7&&$b===7&&$current!==null&&$previous!==null&&$previous>0?round(($current-$previous)/$previous*100,1):null;}
function ssi_sum(array $rows,string $key): ?float { $x=null;foreach($rows as $r){if(isset($r[$key])&&is_numeric($r[$key]))$x=($x??0)+(float)$r[$key];}return $x; }
function ssi_rate(array $x): array {$x['ctr']=$x['impressions']>0?round($x['clicks']/$x['impressions']*100,2):null;$x['position']=$x['impressions']>0?round($x['weighted']/$x['impressions'],1):null;unset($x['weighted']);return $x;}
function ssi_traffic_group(string $s): string { $x=strtolower(trim(explode('/',$s,2)[0]));if(preg_match('/^(?:t\.co|twitter|(?:www\.|m\.)?twitter\.com|x|(?:www\.|m\.)?x\.com)$/D',$x))return 'X';if(preg_match('/^(?:threads|l\.threads\.(?:net|com)|(?:www\.)?threads\.(?:net|com))$/D',$x))return 'Threads';if(preg_match('/^(?:pinterest|(?:[a-z0-9-]+\.)?pinterest\.(?:com|jp|co\.jp)|pin\.it)$/D',$x))return 'Pinterest';if($x==='google'&&stripos($s,'organic')!==false)return 'Google検索';if($x==='(direct)')return '直接';return 'その他'; }
function ssi_ranked(array $map,int $max=10): array { arsort($map,SORT_NUMERIC);$out=[];foreach(array_slice($map,0,$max,true) as $k=>$v)$out[]=['key'=>$k,'count'=>$v];return $out; }
function ssi_ga_window(array $base,array $detail,array $aff,?string $end,int $n,bool $official): array {
 $a=ssi_window($base,$end,$n);$b=ssi_window($detail,$end,$n);$f=ssi_window($aff,$end,$n);$p=[];$t=[];$social=[];$clickPages=[];$trend=[];
 foreach($b['rows'] as $r){foreach($r['pages'] as $k=>$v)$p[$k]=($p[$k]??0)+$v;foreach($r['traffic'] as $k=>$v){$t[$k]=($t[$k]??0)+$v;$g=ssi_traffic_group($k);$social[$g]=($social[$g]??0)+$v;}}
 foreach($f['rows'] as $r)foreach($r['clickPages'] as $u=>$stores)foreach($stores as $k=>$v)$clickPages[$u][$k]=($clickPages[$u][$k]??0)+$v;
 uasort($clickPages,static function($x,$y){return array_sum($y)<=>array_sum($x);});$cp=[];foreach(array_slice($clickPages,0,10,true) as $u=>$v)$cp[]=['url'=>$u,'amazon'=>$v['amazon']??null,'rakuten'=>$v['rakuten']??null];
 if($end)foreach(ssi_days($end,$n) as $d)$trend[]=['date'=>$d,'pv'=>isset($a['rows'][$d])?$a['rows'][$d]['pv']:null];
 $total=ssi_sum($a['rows'],'pv');$previous=$n===7&&$a['start']?ssi_window($base,(new DateTimeImmutable($a['start']))->modify('-1 day')->format('Y-m-d'),7):['observed'=>0,'rows'=>[]];
 $result=['start'=>$a['start'],'end'=>$a['end'],'expected'=>$n,'observed'=>$a['observed'],'pv'=>$total,'sessions'=>$official?ssi_sum($a['rows'],'sessions'):null,'basis'=>$official?'site_daily_totals':'page_rows_only','weekChange'=>$n===7?ssi_percent($total,ssi_sum($previous['rows'],'pv'),$a['observed'],$previous['observed']):null,
 'detailObserved'=>$b['observed'],'traffic'=>ssi_ranked($t),'pages'=>ssi_ranked($p),'social'=>ssi_ranked($social,6),'trend'=>$trend,'affiliate'=>['observed'=>$f['observed'],'amazon'=>ssi_sum($f['rows'],'amazon'),'rakuten'=>ssi_sum($f['rows'],'rakuten'),'pages'=>$cp]];
 return $result;
}
function ssi_search_window(array $base,array $page,array $query,?string $end,int $n): array {
 $a=ssi_window($base,$end,$n);$pages=ssi_window($page,$end,$n);$queries=ssi_window($query,$end,$n);$baseSum=['clicks'=>ssi_sum($a['rows'],'clicks'),'impressions'=>ssi_sum($a['rows'],'impressions'),'weighted'=>ssi_sum($a['rows'],'weighted')];
 $top=function($window){$items=[];foreach($window['rows'] as $r)foreach($r['items'] as $k=>$x){if(!isset($items[$k]))$items[$k]=['clicks'=>0,'impressions'=>0,'weighted'=>0];foreach($x as $metric=>$v)$items[$k][$metric]+=$v;} uasort($items,static function($a,$b){return $b['impressions']<=>$a['impressions'];});$out=[];foreach($items as $k=>$x)$out[]=array_merge(['key'=>$k],ssi_rate($x));return $out;};
 $p=$top($pages);$q=$top($queries);$improve=array_values(array_filter($p,static function($r){return $r['position']!==null&&$r['position']>=4&&$r['position']<=20&&$r['impressions']>=10;}));
 $previous=$n===7&&$a['start']?ssi_window($base,(new DateTimeImmutable($a['start']))->modify('-1 day')->format('Y-m-d'),7):['observed'=>0,'rows'=>[]];
 $trend=[];if($end)foreach(ssi_days($end,$n) as $d)$trend[]=['date'=>$d,'clicks'=>$a['rows'][$d]['clicks']??null,'impressions'=>$a['rows'][$d]['impressions']??null];
 return array_merge(['start'=>$a['start'],'end'=>$a['end'],'expected'=>$n,'observed'=>$a['observed'],'weekChange'=>$n===7?ssi_percent($baseSum['clicks'],ssi_sum($previous['rows'],'clicks'),$a['observed'],$previous['observed']):null,'pageObserved'=>$pages['observed'],'queryObserved'=>$queries['observed'],'pages'=>array_slice($p,0,10),'queries'=>array_slice($q,0,10),'improve'=>array_slice($improve,0,8),'trend'=>$trend],ssi_rate($baseSum));
}
function ssi_index(PDO $db,string $table,string $source): array {
 $q=$db->prepare("SELECT report_day,payload FROM `$table` WHERE source=? ORDER BY report_day DESC LIMIT 29");$q->execute([$source]);$seen=[];$entries=[];$scans=[];$latest=null;$status='unavailable';$lastAudit=null;$study=null;
 foreach($q as $r){try{$p=json_decode($r['payload'],true,512,JSON_THROW_ON_ERROR);if(!is_array($p['audit']??null))continue;$day=$p['scanDate']??$r['report_day'];if(isset($scans[$day]))continue;$scans[$day]=true;if($latest===null){$latest=$day;$status=$p['inspectionHealth']['status']??$p['status']??'legacy';$lastAudit=['attempted'=>count($p['attempted']??$p['audit']),'verified'=>count($p['audit']),'reserved'=>count($p['reserved']??$p['attempted']??$p['audit']),'errors'=>max(0,count($p['attempted']??$p['audit'])-count($p['audit']))];}if(!$study&&isset($p['crawlStudy']))$study=$p['crawlStudy'];foreach($p['audit'] as $a){if(is_array($a)&&count($a)>=3&&!isset($seen[$a[0]])){
   $seen[$a[0]]=$a;
   $site=$table==='sph_metrics_daily'?'https://sanrio-fan.site':'https://smart-worklab.com';
   if(count($entries)<140&&is_string($a[0])&&ssi_url($site,$a[0])===$a[0]){
    $features=$p['features'][$a[0]]??[];$published=$features[0]??($a[5]??null);
    $entries[]=['url'=>$a[0],'verdict'=>(string)$a[1],'coverage'=>ssi_short((string)$a[2],150),'crawl'=>is_string($a[3]??null)?$a[3]:null,'scan'=>$day,'published'=>ssi_day($published)?$published:null,'sitemapReported'=>is_bool($features[1]??null)?$features[1]:null,'referringReported'=>is_bool($features[2]??null)?$features[2]:null];}
  }}}catch(Throwable $e){$status='partial';}}
 $indexed=0;$unknown=0;foreach($seen as $a){if($a[1]==='PASS')$indexed++;elseif(stripos((string)$a[2],'unknown to google')!==false||strpos((string)$a[2],'認識されていません')!==false)$unknown++;}
 return ['status'=>$status,'latest'=>$latest,'latestAudit'=>$lastAudit,'sample'=>count($seen),'indexed'=>$seen?$indexed:null,'unknown'=>$seen?$unknown:null,'other'=>$seen?count($seen)-$indexed-$unknown:null,'study'=>$study,'entries'=>$entries];
}
function ssi_site(PDO $db,string $key): array {
 $table=$key==='sanrio'?'sph_metrics_daily':'swl_metrics_daily';$site=$key==='sanrio'?'https://sanrio-fan.site':'https://smart-worklab.com';$health=null;
 $q=$db->query("SELECT payload FROM `$table` WHERE source='health' ORDER BY report_day DESC LIMIT 1");$h=$q->fetchColumn();if(is_string($h)){try{$health=json_decode($h,true,512,JSON_THROW_ON_ERROR);}catch(Throwable $e){}}
 $names=['ga4','ga4_total','ga4_affclick','gsc_total','gsc_page','gsc_query'];$src=[];$meta=[];foreach($names as $s){$src[$s]=ssi_source($db,$table,$s,$health);$meta[$s]=$src[$s]['meta'];}
 $detail=ssi_ga($src['ga4'],$site);$total=ssi_ga($src['ga4_total'],$site,true);$click=ssi_ga($src['ga4_affclick'],$site,false,true);$gsc=ssi_gsc($src['gsc_total'],'total',$site);$p=ssi_gsc($src['gsc_page'],'page',$site);$qq=ssi_gsc($src['gsc_query'],'query',$site);
 foreach(['ga4'=>$detail,'ga4_total'=>$total,'ga4_affclick'=>$click,'gsc_total'=>$gsc,'gsc_page'=>$p,'gsc_query'=>$qq] as $n=>$parsed){if($parsed['invalid'])$meta[$n]['status']='partial';$meta[$n]['parsedDays']=count($parsed['days']);$meta[$n]['latest']=$parsed['days']?array_key_last($parsed['days']):null;}
 $official=!!$total['days'] && (!$detail['days']||array_key_last($total['days'])>=array_key_last($detail['days']));$ga=$official?$total['days']:$detail['days'];$gaEnd=$ga?array_key_last($ga):null;$gscEnd=$gsc['days']?array_key_last($gsc['days']):null;$periods=[];
 foreach([7,28] as $n)$periods[(string)$n]=['ga'=>ssi_ga_window($ga,$detail['days'],$click['days'],$gaEnd,$n,$official),'search'=>ssi_search_window($gsc['days'],$p['days'],$qq['days'],$gscEnd,$n)];
 return ['domain'=>$site,'status'=>'ok','healthAt'=>$health['at']??null,'sources'=>$meta,'periods'=>$periods,'index'=>ssi_index($db,$table,$key==='sanrio'?'dashboard':'swl_inspect'),'commission'=>['amazon'=>'not_connected','rakuten'=>'not_connected']];
}
/* Article lifecycle: exact canonical URLs, separate GA/GSC time zones, first full
 * local calendar day after publication. Historic daily rows are accepted only
 * when the latest health record reporting that date confirmed that source. */
function ssi_life_dates(array $healths,string $source): array {
 $seen=[];$ok=[];
 foreach($healths as $h){$s=$h['sources'][$source]??null;if(!is_array($s))continue;
  foreach($s['returnedDates']??[] as $d){if(!ssi_day($d)||isset($seen[$d]))continue;$seen[$d]=true;
   if(($s['status']??'')==='ok'&&empty($s['thresholded'])&&($source!=='gsc_page'||($s['dataState']??'')==='final'))$ok[]=$d;
  }
 }return $ok;
}
function ssi_life_history(PDO $db,string $table,string $site): array {
 $healths=[];foreach($db->query("SELECT payload FROM `$table` WHERE source='health' ORDER BY report_day DESC LIMIT 65") as $r){
  $v=json_decode($r['payload'],true);if(is_array($v))$healths[]=$v;
 }
 $out=[];foreach(['ga4','ga4_affclick','gsc_page'] as $s){
  $days=ssi_life_dates($healths,$s);
  $raw=ssi_source($db,$table,$s,['sources'=>[$s=>['returnedDates'=>$days,'status'=>'ok']]],65);
  $p=$s==='gsc_page'?ssi_gsc($raw,'page',$site):ssi_ga($raw,$site,false,$s==='ga4_affclick');
  // Parser-invalid results cannot become scoring evidence.
  $out[$s]=(!empty($p['invalid'])||($raw['meta']['status']??'')==='partial')?[]:$p['days'];
 }return $out;
}
function ssi_life_stamp($v): ?DateTimeImmutable {
 if(!is_string($v)||!preg_match('/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|\+00:00)$/D',$v))return null;
 try{return new DateTimeImmutable($v);}catch(Throwable $e){return null;}
}
function ssi_life_metric(array $days,string $url,string $source,DateTimeImmutable $event,int $n,bool $before=false): array {
 $zone=new DateTimeZone($source==='gsc_page'?'America/Los_Angeles':'Asia/Tokyo');
 $local=$event->setTimezone($zone)->setTime(0,0);$end=$local->modify(($before?'-1':'+'.$n).' day')->format('Y-m-d');
 $dates=ssi_days($end,$n);$observed=0;$matched=0;$values=$source==='gsc_page'?['impressions'=>null,'clicks'=>null,'weighted'=>null]:($source==='ga4'?['pv'=>null]:['amazon'=>null,'rakuten'=>null]);
 foreach($dates as $date){if(!isset($days[$date]))continue;$observed++;$row=$days[$date];
  $metric=$source==='gsc_page'?($row['items'][$url]??null):($source==='ga4'?(isset($row['pages'][$url])?['pv'=>$row['pages'][$url]]:null):($row['clickPages'][$url]??null));
  if(!$metric)continue;$matched++;
  foreach($values as $k=>$v)if(isset($metric[$k])&&is_numeric($metric[$k]))$values[$k]=($v??0)+(float)$metric[$k];
 }
 if($source==='gsc_page'){$values['position']=$values['impressions']>0?round($values['weighted']/$values['impressions'],1):null;$values['ctr']=$values['impressions']>0?round($values['clicks']/$values['impressions']*100,2):null;unset($values['weighted']);}
 return array_merge(['start'=>$dates[0],'end'=>$end,'observed'=>$observed,'matched'=>$matched,'expected'=>$n],$values);
}
function ssi_life_window(array $history,string $url,DateTimeImmutable $event,int $n,bool $before=false): array {
 $out=[];foreach(['ga4'=>'ga','ga4_affclick'=>'affiliate','gsc_page'=>'search'] as $k=>$label)$out[$label]=ssi_life_metric($history[$k]??[],$url,$k,$event,$n,$before);return $out;
}
function ssi_life_article(array $r,array $history,string $site,DateTimeImmutable $now): ?array {
 $u=$r['url']??null;$pub=ssi_life_stamp($r['published']??null);$mod=ssi_life_stamp($r['modified']??null);
 if(!is_string($u)||ssi_url($site,$u)!==$u||$u===$site.'/'||!$pub||!$mod||$pub>$now||$mod<$pub||$mod>$now||!is_string($r['title']??null))return null;
 $age=(int)$pub->diff($now)->format('%a');$modifiedAge=(int)$mod->diff($now)->format('%a');
 $a=['url'=>$u,'title'=>ssi_short($r['title'],180),'published'=>$pub->format(DATE_ATOM),'age'=>$age,'modified'=>$mod->format(DATE_ATOM),'modifiedAge'=>$modifiedAge];
 if($age<=60){$a['windows']=[];foreach([3,7,14,28] as $n)$a['windows'][(string)$n]=ssi_life_window($history,$u,$pub,$n);}
 // A modified timestamp is an observed WordPress update, NOT proof of any SEO action.
 if($mod->getTimestamp()-$pub->getTimestamp()>=86400&&$modifiedAge<=35&&$age>=8){
  $a['change']=['basis'=>'wordpress_modified','before'=>ssi_life_window($history,$u,$mod,7,true),'after'=>ssi_life_window($history,$u,$mod,7)];
 }return $a;
}
function ssi_lifecycle(PDO $db,string $table,string $site): array {
 $q=$db->query("SELECT report_day,payload FROM `$table` WHERE source='article_life' ORDER BY report_day DESC LIMIT 1");$r=$q->fetch(PDO::FETCH_ASSOC);
 if(!$r)return ['state'=>'unavailable','articles'=>[],'updates'=>[],'inventoryCount'=>0,'at'=>null];
 $v=json_decode($r['payload'],true);$now=new DateTimeImmutable('now',new DateTimeZone('UTC'));$at=ssi_life_stamp($v['at']??null);
 $state=$v['state']??'unavailable';if(!in_array($state,['ok','partial','unavailable'],true))$state='unavailable';
 if(!$at||$at>$now||$now->getTimestamp()-$at->getTimestamp()>3*86400)$state='stale';
 $meta=['state'=>$state,'at'=>$at?$at->format(DATE_ATOM):null,'inventoryCount'=>count($v['rows']??[]),'articles'=>[],'updates'=>[],'recentUpdates'=>[]];
 if($state!=='ok')return $meta;
 $history=ssi_life_history($db,$table,$site);$all=[];
 foreach(array_slice($v['rows']??[],0,200) as $item){$a=ssi_life_article($item,$history,$site,$now);if($a)$all[$a['url']]=$a;}
 // Keep exact article bindings for the 60-day cohort, bounded by age groups so
 // recent publications cannot crowd out 28-day comparisons.
 $byAge=[[],[],[],[],[]];$updates=[];
 foreach($all as $a){
  if(isset($a['windows'])){$g=$a['age']<3?0:($a['age']<7?1:($a['age']<14?2:($a['age']<28?3:4)));$byAge[$g][]=$a;}
  if(isset($a['change'])){$updates[]=$a;if($a['modifiedAge']<14)$meta['recentUpdates'][]=$a['url'];}
 }
 foreach($byAge as $group){usort($group,fn($a,$b)=>strcmp($b['published'],$a['published']));foreach(array_slice($group,0,12) as $a){unset($a['change']);$meta['articles'][]=$a;}}
 usort($updates,fn($a,$b)=>strcmp($b['modified'],$a['modified']));
 foreach(array_slice($updates,0,15) as $a){unset($a['windows']);$meta['updates'][]=$a;}
 // Score evidence includes exact URL rows only, never publication cohorts with
 // missing/partial evidence. Frontend applies max rather than adding overlapping scores.
 $meta['learning']=[];
 foreach($all as $a){if(!isset($a['windows'])||$a['age']>45)continue;$w=$a['windows']['7'];$g=$w['search'];$f=$w['affiliate'];
  if($g['observed']===7&&$g['matched']>=5&&$g['impressions']>=20||$f['observed']>=5&&$f['matched']>=3&&(($f['amazon']??0)+($f['rakuten']??0))>=3)
   $meta['learning'][]=['url'=>$a['url'],'search'=>$g,'affiliate'=>$f];
 }
 return $meta;
}

// Fixture tests load the pure functions without touching configuration or a database.
if(defined('SSI_DASHBOARD_TEST'))return;
ini_set('display_errors','0');header('Cache-Control: no-store, private');header('X-Content-Type-Options: nosniff');header('Content-Type: application/json; charset=utf-8');
try{
 $config=require __DIR__.'/config.php';$origin=$_SERVER['HTTP_ORIGIN']??'';
 if($origin!==''&&in_array($origin,$config['allowed_origins']??[],true)){header('Access-Control-Allow-Origin: '.$origin);header('Vary: Origin');}
 header('Access-Control-Allow-Headers: Authorization, Content-Type');header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
 if(($_SERVER['REQUEST_METHOD']??'')==='OPTIONS'){http_response_code(204);exit;}
 if(!in_array($_SERVER['REQUEST_METHOD']??'',['GET','POST'],true)){http_response_code(405);echo '{"ok":false}';exit;}
 $token=preg_match('/^Bearer (.+)$/D',$_SERVER['HTTP_AUTHORIZATION']??'',$m)?$m[1]:'';
 if(empty($config['sync_key'])||!hash_equals((string)$config['sync_key'],$token)){http_response_code(401);echo '{"ok":false}';exit;}
 $db=new PDO($config['db_dsn'],$config['db_user'],$config['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);$out=[];
 if($_SERVER['REQUEST_METHOD']==='POST'){
  $rows=json_decode(file_get_contents('php://input',false,null,0,32768),true);
  if(!is_array($rows)||!$rows||count($rows)>180){http_response_code(400);exit;}
  $db->beginTransaction();
  foreach($rows as $r){
   if(!is_array($r)||array_keys($r)!==range(0,6)||!in_array($r[0],['smart','sanrio'],true)||!is_string($r[1])||!preg_match('/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/D',$r[1])||date('Y-m-d',strtotime($r[1]))!==$r[1])throw new Exception();
   foreach(array_slice($r,2) as $v)if(!is_int($v)||$v<0||$v>100000000)throw new Exception();
   if($r[3]>$r[2]||$r[4]+$r[5]>$r[2])throw new Exception();
   $t=$r[0]==='smart'?'swl_metrics_daily':'sph_metrics_daily';
   $db->prepare("INSERT INTO $t(source,report_day,payload) VALUES('bot_verified',?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)")->execute([$r[1],json_encode(array_slice($r,1))]);
  }
  $db->commit();echo '{"ok":true}';exit;
 }
 foreach(['sanrio','smart'] as $k){try{$out[$k]=ssi_site($db,$k);}catch(Throwable $e){$out[$k]=['status'=>'unavailable'];}}
 foreach(['sanrio'=>'sph_metrics_daily','smart'=>'swl_metrics_daily'] as $key=>$table){
  try{$out[$key]['lifecycle']=ssi_lifecycle($db,$table,$key==='sanrio'?'https://sanrio-fan.site':'https://smart-worklab.com');}catch(Throwable $ignored){$out[$key]['lifecycle']=['state'=>'unavailable','articles'=>[],'updates'=>[],'inventoryCount'=>0,'at'=>null];}
  try{foreach($db->query("SELECT payload FROM $table WHERE source='bot_verified' ORDER BY report_day DESC LIMIT 28") as $r)$out[$key]['bot'][]=json_decode($r['payload'],true);}catch(Throwable $ignored){}
  foreach(['ext_search','ext_speed','bing_url_info'] as $src){
   try{
    $q=$db->prepare("SELECT report_day,payload FROM $table WHERE source=? ORDER BY report_day DESC LIMIT 1");
    $q->execute([$src]);$v=$q->fetch(PDO::FETCH_ASSOC);
    if($v)$out[$key][$src]=['day'=>$v['report_day'],'data'=>json_decode($v['payload'],true)];
   }catch(Throwable $ignored){}
  }
 }
 $threads=null;
 try{$raw=$db->query("SELECT payload FROM sph_metrics_daily WHERE source='threads' ORDER BY report_day DESC LIMIT 1")->fetchColumn();if($raw)$threads=json_decode($raw,true);}catch(Throwable $ignored){}
 $xs=null;
 try{$raw=$db->query("SELECT payload FROM sph_metrics_daily WHERE source='x_search' ORDER BY report_day DESC LIMIT 1")->fetchColumn();if($raw)$xs=json_decode($raw,true);}catch(Throwable $ignored){}
 echo json_encode(['ok'=>true,'schema'=>1,'sites'=>$out,'threads'=>$threads,'xSearch'=>$xs],JSON_THROW_ON_ERROR|JSON_INVALID_UTF8_SUBSTITUTE);
}catch(Throwable $e){http_response_code(503);echo '{"ok":false}';}
