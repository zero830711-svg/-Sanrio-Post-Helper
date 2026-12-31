/* Private, read-only evidence -> existing Today preparation actions.
 * No new accounts, outbound posts, URL rewriting, or analytics uploads. */
(()=>{
'use strict';
const D=86400000,DOMAIN='https://sanrio-fan.site',MAX_BONUS=12;
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const norm=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
const recent=(value,days,now=Date.now())=>{const t=Date.parse(value||'');return Number.isFinite(t)&&t<=now+D&&now-t<=days*D};
const dayStart=(end,days)=>new Date(Date.parse(end)-(days-1)*D).toISOString().slice(0,10);
const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d));
function exactUrl(v,domain){
 try{const u=new URL(v),d=new URL(domain);return u.protocol==='https:'&&u.origin===d.origin&&!u.username&&!u.password&&!u.search&&!u.hash&&!u.port&&u.pathname!=='/'?u.href:null}catch{return null}
}
function postId(v){
 try{const u=new URL(v);if(!['x.com','twitter.com','www.x.com','www.twitter.com'].includes(u.hostname)||u.protocol!=='https:'||u.username||u.password||u.port)return '';return u.pathname.match(/^\/(?:[\w]+|i\/web)\/status\/(\d+)\/?$/)?.[1]||''}catch{return ''}
}
function itemPostId(item){return /^\d{10,25}$/.test(String(item?.postId||''))?String(item.postId):postId(item?.xUrl||item?.tweetUrl||item?.url)}
const healthy=(site,key,now)=>site?.status==='ok'&&recent(site.healthAt,2,now)&&site.sources?.[key]?.status==='ok'&&!site.sources[key].thresholded&&recent(site.sources[key].latest,key.startsWith('gsc')?7:4,now);
function addToMap(map,key,v){map.set(key,(map.get(key)||0)+v)}
function signals(data,now=Date.now()){
 const site=data?.sites?.sanrio,p=site?.periods?.['7']||{},terms=[],aff=new Map(),search=new Map(),xPosts=new Map();
 if(healthy(site,'gsc_query',now)&&p.search?.queryObserved>=5){
  for(const q of p.search.queries||[]){
   const text=norm(q.key);
   // Don't let generic brand words or short fragments boost unrelated products.
   if(text.length>=5&&!['サンリオグッズ','サンリオ商品','ハローキティ','マイメロディ','ポムポムプリン','シナモロール','サンリオ新作'].includes(text)&&number(q.impressions)>=20)terms.push({text,raw:q.key,source:'Google検索',impressions:q.impressions});
  }
 }
 if(healthy(site,'gsc_page',now)&&p.search?.pageObserved>=5){
  for(const q of p.search.pages||[]){const url=exactUrl(q.key,DOMAIN);if(url&&number(q.impressions)>=20)search.set(url,q.impressions);}
 }
 if(healthy(site,'ga4_affclick',now)&&p.ga?.affiliate?.observed>=3){
  for(const q of p.ga.affiliate.pages||[]){const url=exactUrl(q.url,DOMAIN),values=[number(q.amazon),number(q.rakuten)].filter(v=>v!==null);const n=values.reduce((a,b)=>a+b,0);if(url&&n>=3)aff.set(url,n);}
 }
 const ext=site?.ext_search;
 if(recent(ext?.day,3,now)&&recent(ext.data?.at,3,now)){
  const q=ext.data?.GetQueryStats;
  const dates=(q?.rows||[]).map(r=>r.day).filter(validDay).sort();
  const end=dates.at(-1);
  if(q?.state==='ok'&&end&&recent(end,7,now)){
   const start=dayStart(end,7),by=new Map(),labels=new Map(),days=new Set();
   for(const r of q.rows||[]){if(!validDay(r.day)||r.day<start||r.day>end||number(r.Impressions)===null)continue;const k=norm(r.Query);if(k.length<5)continue;days.add(r.day);labels.set(k,r.Query);addToMap(by,k,r.Impressions)}
   if(days.size>=5)for(const [k,n] of by)if(n>=20&&!['サンリオグッズ','サンリオ商品','ハローキティ','マイメロディ','ポムポムプリン','シナモロール','サンリオ新作'].includes(k))terms.push({text:k,raw:labels.get(k),source:'Bing検索',impressions:n})
  }
 }
 const xs=data?.xSearch,posts=xs?.profiles?.sanrio_fan_jp?.posts;
 if(xs?.profiles?.sanrio_fan_jp?.verified&&posts?.state==='ok'&&!posts.limited&&recent(xs.at,3,now)&&validDay(xs.end)&&recent(xs.end,5,now)){
  const start=dayStart(xs.end,7),days=new Set();
  for(const r of posts.rows||[]){if(!Array.isArray(r)||r.length!==4||!validDay(r[0])||r[0]<start||r[0]>xs.end||number(r[3])===null)continue;const id=postId(r[1]);if(!id)continue;days.add(r[0]);addToMap(xPosts,id,r[3]);}
  if(days.size<3)xPosts.clear();
 }
 return {terms,aff,search,xPosts};
}
function score(item,s,url){
 const title=norm([item?.title,item?.name,item?.productName,item?.text].filter(Boolean).join(' ').replace(/https?:\/\/\S+/g,' '));
 const reasons=[];let total=0;
 const query=s.terms.filter(q=>title.includes(q.text)).sort((a,b)=>b.impressions-a.impressions)[0];
 if(query){total+=Math.min(4,2+Math.floor(query.impressions/50));reasons.push(query.source+'「'+String(query.raw).slice(0,40)+'」'+query.impressions+'表示')}
 const exact=exactUrl(url,DOMAIN),click=exact?s.aff.get(exact):null,imps=exact?s.search.get(exact):null;
 if(click>=3){total+=Math.min(5,2+Math.floor(click/4));reasons.push('一致する記事の購入先クリック '+click+'回')}
 if(imps>=20){total+=2;reasons.push('一致する記事のGoogle検索 '+imps+'表示')}
 const n=s.xPosts.get(itemPostId(item));
 if(n>=20){total+=Math.min(3,1+Math.floor(n/50));reasons.push('元X投稿のGoogle検索 '+n+'表示')}
 return {bonus:Math.min(MAX_BONUS,total),reasons,query:!!query,article:click>=3};
}
function comparisons(site,period='7',now=Date.now()){
 if(site?.status!=='ok')return [];
 const domain=site.domain,p=site.periods?.[period]?.search||{},info=site.bing_url_info,ext=site.ext_search;
 const bing=new Map(),records=new Map(),search=new Map();
 if(recent(info?.day,4,now)&&recent(info.data?.at,4,now))for(const r of info.data?.rows||[]){const u=exactUrl(r.url,domain);if(u)records.set(u,r);}
 const rows=ext?.data?.GetPageStats;
 if(rows?.state==='ok'&&recent(ext.day,4,now)){
  const last=rows.rows?.map(v=>v.day).filter(validDay).sort().at(-1);
  if(last&&recent(last,9,now)){const begin=dayStart(last,Number(period));for(const r of rows.rows||[]){const u=exactUrl(r.Page,domain);if(u&&r.day>=begin&&r.day<=last&&number(r.Impressions)!==null)addToMap(bing,u,r.Impressions)}}
 }
 if(healthy(site,'gsc_page',now)&&p.pageObserved>=5)for(const r of p.pages||[]){const u=exactUrl(r.key,domain);if(u&&number(r.impressions)!==null)search.set(u,r.impressions)}
 const entries=[];
 for(const a of site.index?.entries||[]){
  const u=exactUrl(a.url,domain);if(!u||!validDay(a.scan)||!recent(a.scan,14,now))continue;
  const r=records.get(u),bi=bing.has(u)?bing.get(u):null,gi=search.has(u)?search.get(u):null;
  const unindexed=a.verdict==='FAIL'||a.verdict==='NEUTRAL';
  // Positive search impressions show historical exposure, not current index status.
  const opportunity=unindexed&&bi>0;
  entries.push({url:u,scan:a.scan,google:a.verdict==='PASS'?'登録済み':unindexed?(a.coverage||'未登録'):'状態未確認',googleCrawl:validDay(String(a.crawl||'').slice(0,10))?String(a.crawl).slice(0,10):null,googleImpressions:gi,bingImpressions:bi,bingState:r?.state||'unavailable',bingCrawl:r?.state==='ok'&&validDay(String(r.crawl||'').slice(0,10))?String(r.crawl).slice(0,10):null,opportunity});
 }
 return entries.sort((a,b)=>Number(b.opportunity)-Number(a.opportunity)||Number(b.bingCrawl!=null)-Number(a.bingCrawl!=null)||(b.bingImpressions??-1)-(a.bingImpressions??-1)||b.scan.localeCompare(a.scan)).slice(0,20);
}
function seoCandidates(data,now=Date.now()){
 const out=[];
 for(const [key,s] of Object.entries(data?.sites||{})){
  if(!['sanrio','smart'].includes(key)||s?.status!=='ok')continue;
  for(const a of comparisons(s,'7',now).filter(x=>x.opportunity))out.push({key,url:a.url,reason:'Bing検索 '+a.bingImpressions+'表示 ／ Google '+a.google+'（検査 '+a.scan+'）',weight:30+Math.min(a.bingImpressions,50)});
  if(!healthy(s,'gsc_page',now)||!(s.periods?.['7']?.search?.pageObserved>=5))continue;
  for(const a of s.periods?.['7']?.search?.improve||[]){const url=exactUrl(a.key,s.domain);if(url&&number(a.impressions)>=20&&number(a.position)>=4&&a.position<=20)out.push({key,url,reason:'Google平均 '+a.position+'位・'+a.impressions+'表示（直近7日）',weight:15+Math.min(a.impressions,30)/2})}
 }
 return [...new Map(out.sort((a,b)=>b.weight-a.weight).map(x=>[x.url,x]).reverse()).values()].sort((a,b)=>b.weight-a.weight);
}
let data=null,snapshot=signals(null),archive=[],daily=[],panel=null,loader=null,ownerKey='',loading=false,lastLoad=0,loadedAt=0,signature='',cache=new WeakMap();
const keyNow=()=>{try{return localStorage.getItem('sanrioCloudSyncKey')?.trim()||''}catch{return ''}};
const active=()=>!!data&&!!ownerKey&&ownerKey===keyNow()&&Date.now()-loadedAt<2*D;
function setData(value,key){
 if(key!==keyNow())return;
 data=value?.ok===true&&value.schema===1?value:null;ownerKey=key||'';loadedAt=lastLoad=Date.now();snapshot=signals(data);cache=new WeakMap();
 const sig=JSON.stringify([snapshot.terms,[...snapshot.aff],[...snapshot.search],[...snapshot.xPosts]]);
 const changed=sig!==signature;signature=sig;draw();
 if(changed&&typeof renderToday==='function'&&document.getElementById('todayHomePanel')?.dataset.feed!=='reuse')renderToday().catch(()=>{});
}
function itemUrl(item){
 // Existing exact product-to-article binding; explicit canonical blog URL only.
 try{
  const links=[item.blogUrl,...(String(item.text||'').match(/https?:\/\/[^\s<>"'「」【】、。]+/gu)||[]),typeof todayOps==='undefined'?null:todayOps.blog(item)?.url];
  const urls=[...new Set(links.map(u=>exactUrl(u,DOMAIN)).filter(Boolean))];return urls.length===1?urls[0]:null;
 }catch{return null}
}
function bonus(item){
 if(!active()||!item||typeof item!=='object'||(!snapshot.terms.length&&!snapshot.aff.size&&!snapshot.search.size&&!snapshot.xPosts.size))return {bonus:0,reasons:[],query:false,article:false};
 const old=cache.get(item);if(old)return old;
 const v=score(item,snapshot,snapshot.aff.size||snapshot.search.size?itemUrl(item):null);cache.set(item,v);return v;
}
function setArchive(rows){archive=Array.isArray(rows)?rows.map(r=>{const a=itemUrl(r.item);return {...r,productKeys:[...(r.productKeys||[]),...(a?['article:'+a]:[])]}}):[];draw()}
function setDaily(rows){daily=Array.isArray(rows)?rows.map(r=>({...r,productKeys:[...(r.productKeys||[]),'article:'+r.id.slice(5)]})):[];draw()}
const node=(tag,t,cls)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;if(cls)n.className=cls;return n};
function draw(){
 if(!panel)return;
 const body=panel.querySelector('.tai-rows');if(!body)return;
 const selected=[],seen=new Set(),chars=new Map(),products=new Set();
 function pick(row,label,reason){
  if(!row||seen.has(row.id)||selected.length>=5||(row.productKeys||[]).some(k=>products.has(k)))return false;
  if(row.character&&(chars.get(row.character)||0)>=2)return false;
  seen.add(row.id);for(const k of row.productKeys||[])products.add(k);if(row.character)chars.set(row.character,(chars.get(row.character)||0)+1);selected.push({...row,label,reason});return true;
 }
 const ready=archive.filter(r=>r.available&&r.photos&&r.hasLink&&!r.done);
 const urgent=ready.find(r=>r.urgent);if(urgent)pick(urgent,'再入荷確認',urgent.reason);
 const morning=daily[0];if(morning)pick(morning,'ブログ誘導',morning.reason);
 let reuse=0;for(const r of ready){if(reuse>=2||selected.length>=3)break;if(pick(r,'再投稿',r.reason||'販売確認済み・写真と紹介リンクあり'))reuse++}
 if(!selected.length){const review=archive.find(r=>!r.available&&r.photos&&r.hasLink&&!r.done&&r.review);if(review)pick(review,'販売状況を確認',review.reason||'販売状況未確認（投稿前に確認）')}
 if(active()){
  for(const demand of ready.filter(r=>!seen.has(r.id)&&bonus(r.item).query).sort((a,b)=>bonus(b.item).bonus-bonus(a.item).bonus)){if(pick(demand,'検索需要',bonus(demand.item).reasons.join(' ／ ')))break}
  if(!morning&&selected.length<4)for(const link of ready.filter(r=>!seen.has(r.id)&&bonus(r.item).article).sort((a,b)=>bonus(b.item).bonus-bonus(a.item).bonus)){if(pick(link,'ブログ誘導',bonus(link.item).reasons.join(' ／ ')))break}
  const seo=seoCandidates(data)[0];if(seo&&selected.length<5)selected.push({id:seo.url,label:'SEO確認',title:(seo.key==='smart'?'Smart Work Lab':'サンリオ')+' '+new URL(seo.url).pathname,reason:seo.reason,url:seo.url});
 }
 body.replaceChildren();
 for(const r of selected){
  const row=node('article',null,'tai-row'),main=node('div'),label=node('small',r.label,'tai-label');
  main.append(label,node('strong',r.title),node('small',r.reason,'tai-reason'));
  let b;if(r.open){b=node('button',r.label==='販売状況を確認'?'確認・準備':'投稿準備','small-btn');b.type='button';b.onclick=r.open}
  else {b=node('a','記事を確認','small-btn');b.href=r.url;b.target='_blank';b.rel='noopener noreferrer'}
  row.append(main,b);body.append(row);
 }
 panel.querySelector('.tai-count').textContent='今日の優先行動（'+selected.length+'件）';
 const status=panel.querySelector('.tai-status');
 status.textContent=active()&&data?'発売・速報は下の専用枠を優先。購入先クリックは成果報酬ではありません。':loading?'分析を取得中…':'在庫確認済みの候補を表示。分析データ未取得時は検索加点なし。';
 if(!selected.length)body.append(node('p','条件を満たす優先候補はありません。通常の発売・速報・再投稿から確認できます。','tai-status'));
}
function refresh(){
 if(loading||!loader)return;lastLoad=Date.now();
 if(!keyNow()){data=null;snapshot=signals(null);ownerKey='';draw();return}
 loading=true;draw();
 Promise.resolve(loader()).catch(()=>{}).finally(()=>{loading=false;draw()});
}
function mount(){
 const p=document.querySelector('#todayHomePanel #workQuick');if(!p||panel)return;
 panel=node('details',null,'tai-panel');panel.id='todayPriorityActions';
 const summary=node('summary');summary.append(node('strong','今日の優先行動（0件）','tai-count'));
 const inside=node('div',null,'tai-inside'),status=node('p','確認中','tai-status'),button=node('button','分析を更新','small-btn');
 button.type='button';button.onclick=refresh;inside.append(status,button,node('div',null,'tai-rows'));panel.append(summary,inside);p.after(panel);
 panel.addEventListener('toggle',()=>{if(panel.open&&!active()&&!loading&&Date.now()-lastLoad>60000)refresh()});draw();
}
window.sphActionInsights={mount,setData,setArchive,setDaily,bonus,comparisons,seoCandidates,signals,score,attachLoader(fn){loader=fn},loadIfNeeded(){if(keyNow()&&!loading&&(!active()||Date.now()-lastLoad>3600000)&&Date.now()-lastLoad>60000)refresh()}};
document.addEventListener('DOMContentLoaded',mount);
document.addEventListener('sph-today-blog',()=>{cache=new WeakMap()});
})();
