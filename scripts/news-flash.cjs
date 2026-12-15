const fs=require('node:fs'), {execFileSync}=require('node:child_process');
const sources=['サンリオ公式','PR TIMES','バンダイ キャンディ','バンダイ おもちゃ','ガシャポン公式','リーメント','サンキューマート','タカラトミーアーツ','IP4'];
function update(previous,feeds,now){
 const seen=previous.seen||{}, rows=(previous.rows||[]).filter(x=>now-x.at<86400000);
 const active=[];
 for(const [source,items] of Object.entries(feeds)){
  // An IP4 catalogue can be valid even in a month with no Sanrio capsules.
  if(!items.length&&source!=='IP4')continue;
  active.push(source);
  const baseline=!!seen[source];
  const keys=new Set(seen[source]||[]);
  for(const {title,url,date,schedule} of items){
   if(!title||!url?.startsWith('https://'))continue;
   const id=require('node:crypto').createHash('sha256').update(url).digest('hex').slice(0,24);
   if(baseline&&!keys.has(id)&&!rows.some(x=>x.url===url)){
    const row={source,title,url,date,at:now};
    // IP4 publishes a release month, not a publication date or retail launch day.
    if(source==='IP4')Object.assign(row,{date:'',schedule:schedule||'',category:'カプセルトイ'});
    rows.push(row);
   }
   keys.add(id);
  }
  seen[source]=Array.from(keys).slice(-1500);
 }
 return {seen,active,sourceCount:sources.length,checked:now,rows:rows.sort((a,b)=>b.at-a.at).slice(0,100)};
}
module.exports=update;
if(require.main===module){
 const file=process.argv[2],previous=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
 const feeds={};
 for(const source of sources){
  try{
   const data=JSON.parse(execFileSync('php',['-d','display_errors=stderr','-r',
    'define("SPH_NEWS_TEST",true);require "server/lolipop/news.php";echo json_encode(news_list($argv[1]),JSON_THROW_ON_ERROR);',source],{timeout:22000,encoding:'utf8'}));
   if(data.sourceStatuses[source]?.state!=='failed')feeds[source]=data.items;
  }catch{console.warn(source,'取得失敗')}
 }
 const result=update(previous,feeds,Date.now());
 console.log(result.active,result.rows.length);
 if(!result.active.length)throw Error('No feeds');
 fs.writeFileSync(file,JSON.stringify(result));
}
