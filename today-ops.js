/* Sanrio Today only. Local availability observations never modify archive/drafts. */
const todayOps=(()=>{
 'use strict';
 const KEY='sphTodayAvailabilityV1',DAY=86400000;
 let rawCache=null,dataCache={},statusCache=new WeakMap();
 const read=()=>{try{const raw=localStorage.getItem(KEY)||'{}';if(raw!==rawCache){rawCache=raw;dataCache=JSON.parse(raw)||{};statusCache=new WeakMap();}return dataCache;}catch{return {};}};
 const ids=item=>typeof revenueProductIds==='function'?revenueProductIds(item):[];
 const links=item=>typeof todayAffiliateLinks==='function'?todayAffiliateLinks(item).filter(l=>l.kind==='amazon'||l.kind==='rakuten'):[];
 const identity=item=>JSON.stringify([ids(item).sort(),links(item).map(l=>l.url).sort()]);
 const key=item=>String(item.id);
 function observation(item,now=Date.now()){
  const r=read()[key(item)];
  if(!r||r.identity!==identity(item)||!Number.isFinite(r.at)||r.at>now)return null;
  if(r.state==='ended')return r;
  return now-r.at<DAY?r:null;
 }
 function save(item,state,source='手動',now=Date.now()){
  try{const data=read();data[key(item)]={state,source,identity:identity(item),at:now};
   const entries=Object.entries(data).sort((a,b)=>b[1].at-a[1].at).slice(0,1500);
   localStorage.setItem(KEY,JSON.stringify(Object.fromEntries(entries)));rawCache=null;statusCache=new WeakMap();return true;
  }catch{rawCache=null;dataCache={};statusCache=new WeakMap();return false;}
 }
 function expiredSale(item,now=Date.now()){
  const text=String(item.title||'')+'\n'+String(item.text||'');
  if(!/セール|特価|割引|値下げ|クーポン/.test(text))return false;
  const posted=new Date(postedTime(item));if(!Number.isFinite(+posted)||!+posted)return false;
  for(const line of text.split(/[。！？\n]/)){
   if(!/セール|割引|クーポン|特価/.test(line)||!/終了|締切|まで|期間/.test(line))continue;
   // Only an explicit, complete end date; relative/ambiguous dates never exclude.
   const match=[...line.normalize('NFKC').matchAll(/(20\d{2})[年/-](\d{1,2})[月/-](\d{1,2})日?/g)].at(-1);
   if(!match||!/まで|終了|締切/.test(line.slice(match.index+match[0].length)))continue;
   const date=match[1]+'-'+match[2].padStart(2,'0')+'-'+match[3].padStart(2,'0');
   if(domesticCandidates.day(date)&&date<domesticCandidates.today(now))return true;
  }
  return false;
 }
 function oldPromo(item){return Date.now()-postedTime(item)>30*DAY&&/セール|特価|割引|値下げ|クーポン/.test(String(item.title||'')+' '+String(item.text||''));}
 function checkStatus(item){
  read();const stamp=Math.floor(Date.now()/60000),cached=statusCache.get(item);if(cached?.stamp===stamp)return cached.value;
  const memo=value=>{statusCache.set(item,{stamp,value});return value;};
  const record=observation(item);
  if(record?.state==='ended'||expiredSale(item))return memo({kind:'ended',label:'終了確認済み・期限経過'});
  if(record?.state==='available')return memo({kind:'available',label:(record.source==='楽天API'?'楽天購入可能商品掲載':'販売確認済み')+'（'+new Date(record.at).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tokyo'})+'）'});
  return memo({kind:'review',label:oldPromo(item)?'過去のセール・条件を要確認':'販売状況を要確認'});
 }
 let checking=false,lastAuto=0,attempted=new Set();
 async function checkRakuten(item){
  const products=ids(item).filter(id=>id.startsWith('rakuten:'));
  if(products.length!==1||!cloudSettings().key||!links(item).some(l=>l.kind==='rakuten'))return false;
  const code=products[0].slice(8),keyword=code.split(':')[1];
  if(!/^[^:]+:[^:]+$/.test(code)||keyword.length<2||keyword.length>80)return false;
  const endpoint=new URL((cloudSettings().url||DEFAULT_CLOUD_API_URL).replace(/\/api[0-9]*\.php(?:\?.*)?$/,'/product-flow.php'));
  endpoint.searchParams.set('action','affiliate-search');
  const r=await fetch(endpoint.href,{method:'POST',headers:{Authorization:'Bearer '+cloudSettings().key,'Content-Type':'application/json'},body:JSON.stringify({keywords:keyword,page:1}),cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(!r.ok)return false;const d=await r.json();
  // Backend searches availability=1. No exact match is NOT proof of sold out.
  if(d.ok!==true||!Array.isArray(d.items)||!d.items.some(row=>row.code===code&&ids({rakuten:row.url}).includes('rakuten:'+code)))return false;
  if(observation(item)?.state==='ended')return false;
  return save(item,'available','楽天API');
 }
 async function autoCheck(items){
  if(checking||Date.now()-lastAuto<120000||document.hidden||!cloudSettings().key)return;
  checking=true;lastAuto=Date.now();let changed=false;
  try{
   for(const item of items.filter(x=>checkStatus(x).kind==='review'&&ids(x).filter(id=>id.startsWith('rakuten:')).length===1&&!attempted.has(identity(x))).slice(0,3)){
    attempted.add(identity(item));try{if(await checkRakuten(item))changed=true;}catch{}
   }
  }finally{checking=false;if(changed)document.dispatchEvent(new Event('sph-today-availability'));}
 }
 function urlKey(raw){
  try{const u=new URL(String(raw).replace(/[。、,）】」』]+$/g,''));if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
   u.hash='';u.pathname=u.pathname.replace(/\/$/,'')||'/';
   for(const name of [...u.searchParams.keys()])if(/^utm_|^tag$|^s-id$|^scid$/i.test(name))u.searchParams.delete(name);
   u.searchParams.sort();return u.href;
  }catch{return '';}
 }
 let articles=[],blogPromise=null;
 function loadBlog(){
  if(!blogPromise)blogPromise=fetch('./data/today-blog-articles.json',{cache:'no-cache',signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null).then(d=>{
   articles=Array.isArray(d?.articles)?d.articles.filter(a=>urlKey(a.url)?.startsWith('https://sanrio-fan.site/')&&typeof a.title==='string'&&Array.isArray(a.sources)&&Array.isArray(a.codes)):[];
   if(articles.length)document.dispatchEvent(new Event('sph-today-blog'));
  }).catch(()=>{});
  return blogPromise;
 }
 function blog(item){
  const raw=[item.sourceUrl,item.productUrl,item.amazon,item.rakuten,item.affiliateUrl,item.blogUrl,item.text,item.replyText].filter(v=>typeof v==='string').join('\n');
  const sourceKeys=new Set((raw.match(/https?:\/\/[^\s<>"'「」]+/g)||[]).map(urlKey).filter(Boolean));
  const tokens=new Set(ids(item));
  for(const v of [item.jan,item.productInfo?.jan,...(Array.isArray(item.productIds)?item.productIds.filter(v=>String(v).startsWith('jan:')).map(v=>String(v).slice(4)):[])])if(/^\d{13}$/.test(String(v||'')))tokens.add('jan:'+v);
  // Exact URL or structured identifier only; never guess from article titles.
  const matches=articles.filter(a=>sourceKeys.has(urlKey(a.url))||a.sources.some(u=>sourceKeys.has(urlKey(u)))||a.codes.some(c=>tokens.has((/^\d{13}$/.test(c)?'jan:':'asin:')+c)));
  return matches.length===1?matches[0]:null;
 }
 function blogCopy(article){
  const title=article.title.split('｜')[0].slice(0,65);
  return '🎀💖【サンリオグッズ情報】💖🎀\n'+title+'をご紹介✨\n\n商品情報・購入先はブログでまとめました🛍️\n'+article.url+'\n\n#サンリオ #pr';
 }
 return {observation,save,expiredSale,oldPromo,checkStatus,autoCheck,checkRakuten,blog,loadBlog,blogCopy};
})();
