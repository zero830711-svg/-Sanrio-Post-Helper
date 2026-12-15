const fs=require('node:fs'), {execFileSync}=require('node:child_process');
const sources=['サンリオ公式','PR TIMES','バンダイ キャンディ','バンダイ おもちゃ','ガシャポン公式','リーメント','サンキューマート','タカラトミーアーツ','IP4'];
const HOUR=60*60*1000, DAY=24*HOUR, JST=9*HOUR;
function publicationWindow(source,date){
 // Only these feeds expose publication dates. Other feeds may have release dates.
 if(!['サンリオ公式','PR TIMES'].includes(source)||typeof date!=='string')return null;
 const m=date.match(/^(\d{4})([-/])(\d{1,2})\2(\d{1,2})(.*)$/);
 if(!m)return null;
 const [,year,,month,day,tail]=m;
 const start=Date.UTC(+year,+month-1,+day)-JST, jst=new Date(start+JST);
 if(jst.getUTCFullYear()!==+year||jst.getUTCMonth()!==+month-1||jst.getUTCDate()!==+day)return null;
 if(!tail)return {start,end:start+DAY-1};
 if(!/^T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/.test(tail))return null;
 const exact=Date.parse(date);
 return Number.isFinite(exact)?{start:exact,end:exact}:null;
}
function pushDeadline(source,date,now,continuous){
 const published=publicationWindow(source,date);
 // A precise publication timestamp can establish freshness even after a gap.
 // An unknown timestamp or whole-day date can only qualify in continuous monitoring.
 if(!published)return continuous?now+HOUR:0;
 if(published.start>now+60000||published.end+HOUR<=now)return 0;
 if(!continuous&&published.start!==published.end)return 0;
 return Math.min(now+HOUR,published.end+HOUR);
}
function update(previous,feeds,now,healthy=new Set(Object.keys(feeds))){
 const seen=previous.seen||{}, rows=(previous.rows||[]).filter(x=>now-x.at<86400000);
 const active=[], sourceChecked={...previous.sourceChecked};
 for(const [source,items] of Object.entries(feeds)){
  // An IP4 catalogue can be valid even in a month with no Sanrio capsules.
  if(!items.length&&source!=='IP4')continue;
  active.push(source);
  const baseline=!!seen[source], last=sourceChecked[source];
  // Do not borrow a global timestamp from an old snapshot: a particular source may have been offline.
  const continuous=healthy.has(source)&&Number.isFinite(last)&&last<=now&&now-last<=HOUR;
  if(healthy.has(source))sourceChecked[source]=now;
  const keys=new Set(seen[source]||[]);
  for(const {title,url,date,schedule} of items){
   if(!title||!url?.startsWith('https://'))continue;
   const id=require('node:crypto').createHash('sha256').update(url).digest('hex').slice(0,24);
   if(baseline&&!keys.has(id)&&!rows.some(x=>x.url===url)){
    const row={source,title,url,date,at:now};
    const pushUntil=pushDeadline(source,date,now,continuous);
    if(pushUntil)row.pushUntil=pushUntil;
    // IP4 publishes a release month, not a publication date or retail launch day.
    if(source==='IP4')Object.assign(row,{date:'',schedule:schedule||'',category:'カプセルトイ'});
    rows.push(row);
   }
   keys.add(id);
  }
  seen[source]=Array.from(keys).slice(-1500);
 }
 return {seen,active,sourceChecked,sourceCount:sources.length,checked:now,rows:rows.sort((a,b)=>b.at-a.at).slice(0,100)};
}
module.exports=update;
if(require.main===module){
 const file=process.argv[2],previous=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
 const feeds={}, healthy=new Set();
 for(const source of sources){
  try{
   const data=JSON.parse(execFileSync('php',['-d','display_errors=stderr','-r',
    'define("SPH_NEWS_TEST",true);require "server/lolipop/news.php";echo json_encode(news_list($argv[1]),JSON_THROW_ON_ERROR);',source],{timeout:22000,encoding:'utf8'}));
   const state=data.sourceStatuses[source]?.state;
   if(state==='ok'||state==='partial')feeds[source]=data.items;
   if(state==='ok')healthy.add(source);
  }catch{console.warn(source,'取得失敗')}
 }
 const result=update(previous,feeds,Date.now(),healthy);
 console.log(result.active,result.rows.length);
 if(!result.active.length)throw Error('No feeds');
 fs.writeFileSync(file,JSON.stringify(result));
}
