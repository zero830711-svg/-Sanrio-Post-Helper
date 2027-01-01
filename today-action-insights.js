/* Private, read-only evidence -> existing Today preparation actions.
 * No new accounts, outbound posts, URL rewriting, or analytics uploads. */
(()=>{
'use strict';
const D=86400000,DOMAIN='https://sanrio-fan.site',MAX_BONUS=12;
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const norm=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
const generic=new Set(['サンリオ','サンリオグッズ','サンリオ商品','ハローキティ','マイメロディ','ポムポムプリン','シナモロール','サンリオ新作','ハンギョドン','マイスウィートピアノ','リトルツインスターズ']);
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
 const site=data?.sites?.sanrio,p=site?.periods?.['7']||{},terms=[],aff=new Map(),search=new Map(),xPosts=new Map(),life=new Map();
 if(healthy(site,'gsc_query',now)&&p.search?.queryObserved>=5){
  for(const q of p.search.queries||[]){
   const text=norm(q.key);
   // Don't let generic brand words or short fragments boost unrelated products.
   if(text.length>=5&&!generic.has(text)&&number(q.impressions)>=20)terms.push({text,raw:q.key,source:'Google検索',period:7,impressions:q.impressions});
  }
 }
 const search28=site?.periods?.['28']?.search;
 if(healthy(site,'gsc_query',now)&&search28?.queryObserved>=20){
  for(const q of search28.queries||[]){
   const t=norm(q.key);if(t.length>=5&&!generic.has(t)&&number(q.impressions)>=50&&!terms.some(v=>v.text===t&&v.source==='Google検索'))terms.push({text:t,raw:q.key,source:'Google検索',period:28,impressions:q.impressions});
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
   if(days.size>=5)for(const [k,n] of by)if(n>=20&&!generic.has(k))terms.push({text:k,raw:labels.get(k),source:'Bing検索',period:7,impressions:n})
  }
 }
 const xs=data?.xSearch,posts=xs?.profiles?.sanrio_fan_jp?.posts;
 if(xs?.profiles?.sanrio_fan_jp?.verified&&posts?.state==='ok'&&!posts.limited&&recent(xs.at,3,now)&&validDay(xs.end)&&recent(xs.end,5,now)){
  const start=dayStart(xs.end,7),days=new Set();
  for(const r of posts.rows||[]){if(!Array.isArray(r)||r.length!==4||!validDay(r[0])||r[0]<start||r[0]>xs.end||number(r[3])===null)continue;const id=postId(r[1]);if(!id)continue;days.add(r[0]);addToMap(xPosts,id,r[3]);}
  if(days.size<3)xPosts.clear();
 }
 if(site?.lifecycle?.state==='ok'&&recent(site.lifecycle.at,3,now)){
 for(const r of site.lifecycle.learning||[]){
  const u=exactUrl(r.url,DOMAIN);if(!u)continue;const g=r.search||{},f=r.affiliate||{};
  const imp=healthy(site,'gsc_page',now)&&g.observed===7&&g.matched>=5&&number(g.impressions)>=20?g.impressions:null;
  const clicks=healthy(site,'ga4_affclick',now)&&f.observed>=5&&f.matched>=3?[number(f.amazon),number(f.rakuten)].filter(v=>v!==null).reduce((a,b)=>a+b,0):null;
  if(imp!==null||clicks>=3)life.set(u,{imp,clicks});
 }
 }
 return {terms,aff,search,xPosts,life};
}
function score(item,s,url){
 const title=norm([item?.title,item?.name,item?.productName,item?.text].filter(Boolean).join(' ').replace(/https?:\/\/\S+/g,' '));
 const reasons=[];let total=0;
 const query=s.terms.filter(q=>title.includes(q.text)).sort((a,b)=>b.impressions-a.impressions)[0];
 if(query){total+=Math.min(4,2+Math.floor(query.impressions/50));reasons.push(query.source+'「'+String(query.raw).slice(0,40)+'」'+query.impressions+'表示（'+(query.period||7)+'日）')}
 const exact=exactUrl(url,DOMAIN),click=exact?s.aff.get(exact):null,imps=exact?s.search.get(exact):null;
 const history=exact?s.life?.get(exact):null;
 // Compare the publication week's observed evidence with the rolling evidence.
 // The two time ranges may overlap, so take the stronger signal only.
 const clickScore=v=>v>=3?Math.min(5,2+Math.floor(v/4)):0;
 if(clickScore(click)||clickScore(history?.clicks)){
  total+=Math.max(clickScore(click),clickScore(history?.clicks));
  reasons.push(clickScore(history?.clicks)>clickScore(click)?'公開後7日間の購入先クリック '+history.clicks+'回（観測分）':'一致する記事の直近購入先クリック '+click+'回');
 }
 if(imps>=20||history?.imp>=20){total+=2;reasons.push(imps>=20?'一致する記事のGoogle検索 '+imps+'表示':'公開後7日間のGoogle検索 '+history.imp+'表示（観測分）')}

 const n=s.xPosts.get(itemPostId(item));
 if(n>=20){total+=Math.min(3,1+Math.floor(n/50));reasons.push('元X投稿のGoogle検索 '+n+'表示')}
 return {bonus:Math.min(MAX_BONUS,total),reasons,query:!!query,article:click>=3||history?.clicks>=3};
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
const pilotUrls=new Set(["https://sanrio-fan.site/sanrio-nui-bags/", "https://sanrio-fan.site/sanrio-towels/", "https://sanrio-fan.site/sanrio-stationery/", "https://sanrio-fan.site/ts-factory-sanrio-acrylic-mini-mirror-keychain/", "https://sanrio-fan.site/dolly-mix-petit-usahana-marshmallow-nyanko/", "https://sanrio-fan.site/gourmandise-cinnamoroll-25th-goods/", "https://sanrio-fan.site/shobido-mymelody-lady-red/", "https://sanrio-fan.site/sanrio-gacha-not-found-guide/", "https://sanrio-fan.site/sanrio-gacha-character-lineup-guide-b04/", "https://sanrio-fan.site/nakajima-dolly-mix-white-macaron-prince/", "https://sanrio-fan.site/bandai-oshaberi-pochacco/", "https://sanrio-fan.site/gourmandise-charmmy-kitty-my-sweet-piano-smartphone-goods/", "https://sanrio-fan.site/sanrio-smaroid-ng-box/", "https://sanrio-fan.site/sanrio-dream-tales-ts-factory/", "https://sanrio-fan.site/toptoy-hello-kitty-little-family/", "https://sanrio-fan.site/sf-daily-product-f056fe85aabb2f30dfb0/", "https://sanrio-fan.site/hatakeyama-sanrio-corduroy-bags/", "https://sanrio-fan.site/marushin-sanrio-icing-cookie-towel-handkerchief/", "https://sanrio-fan.site/sugarbunnies-mini-sticker-book-keychain/", "https://sanrio-fan.site/sun-art-usahana-die-cut-mug-san5084/", "https://sanrio-fan.site/sf-daily-product-18c997d2be9a1542a8f7/", "https://sanrio-fan.site/cardcaptor-sakura-my-sweet-piano-bag-charm/"]);

function seoQueue(data,now=Date.now()){
 const out=[],hold=[],dedupe=new Map();
 for(const [key,s] of Object.entries(data?.sites||{})){
  if(!['sanrio','smart'].includes(key)||s?.status!=='ok')continue;
  const waiting=new Set(s.lifecycle?.state==='ok'&&recent(s.lifecycle.at,3,now)?s.lifecycle.recentUpdates||[]:[]);
  const protectedUrl=url=>waiting.has(url)||(now<Date.parse('2027-01-15T00:00:00+09:00')&&pilotUrls.has(url));
  const put=(url,reason,weight,type)=>{
    if(!url)return;const old=dedupe.get(url);
    if(old){if(!old.reasons.includes(reason))old.reasons.push(reason);if(weight>old.weight){old.weight=weight;old.type=type;}return;}
    dedupe.set(url,{key,url,reason,weight,type,reasons:[reason],hold:protectedUrl(url)});
  };
  for(const a of comparisons(s,'7',now).filter(x=>x.opportunity))put(a.url,'Bing検索 '+a.bingImpressions+'表示 ／ Google '+a.google+'（検査 '+a.scan+'）',30+Math.min(a.bingImpressions,50),'検索差の確認');
  for(const a of s.index?.entries||[]){
   const url=exactUrl(a.url,s.domain),age=validDay(a.published)?Math.floor((now-Date.parse(a.published))/D):null;
   if(!url||age===null||age<30||!recent(a.scan,14,now)||!['FAIL','NEUTRAL'].includes(a.verdict)||!/unknown to google|認識されていません|検出.*未登録|discovered.*not indexed/i.test(a.coverage||''))continue;
   let reason='公開'+age+'日・'+a.coverage+'（検査 '+a.scan+'）';
   if(a.sitemapReported===false)reason+=' ／ 検査でサイトマップ情報なし';
   if(a.referringReported===false)reason+=' ／ 検査で参照元情報なし';
   put(url,reason,25+Math.min(age,120)/8,'発見・内部リンク確認');
  }
  if(!healthy(s,'gsc_page',now))continue;
  const g=s.periods?.['28']?.search||{},g7=s.periods?.['7']?.search||{};
  const seen=new Set();
  for(const [p,n] of [[g,28],[g7,7]]){
   if(!(p.pageObserved>=(n===28?20:5)))continue;
   for(const a of [...(p.improve||[]),...(p.pages||[])]){
    const url=exactUrl(a.key,s.domain);if(!url||seen.has(url)||number(a.impressions)===null||number(a.position)===null)continue;
    if(a.position>=4&&a.position<=20&&a.impressions>=20){put(url,'Google平均 '+a.position+'位・'+a.impressions+'表示（直近'+n+'日）',15+Math.min(a.impressions,30)/2,'検索意図・内容の確認');seen.add(url);}
    if(a.position<=20&&a.impressions>=100&&number(a.ctr)!==null&&a.ctr<1){put(url,'Google '+a.impressions+'表示・CTR '+a.ctr+'%・平均 '+a.position+'位（直近'+n+'日）',32+Math.min(a.impressions,400)/20,'タイトル・説明の確認');seen.add(url);}
   }
  }
 }
 for(const a of dedupe.values()){a.reason=a.reasons.join(' ／ ');(a.hold?hold:out).push(a);}
 const sort=(a,b)=>b.weight-a.weight;
 return {ready:out.sort(sort).slice(0,15),hold:hold.sort(sort).slice(0,15)};
}
function seoCandidates(data,now=Date.now()){return seoQueue(data,now).ready;}
let data=null,snapshot=signals(null),archive=[],daily=[],commerce=[],panel=null,loader=null,ownerKey='',loading=false,lastLoad=0,loadedAt=0,signature='',cache=new WeakMap();
const keyNow=()=>{try{return localStorage.getItem('sanrioCloudSyncKey')?.trim()||''}catch{return ''}};
const active=()=>!!data&&!!ownerKey&&ownerKey===keyNow()&&Date.now()-loadedAt<2*D;
function setData(value,key){
 if(key!==keyNow())return;
 data=value?.ok===true&&value.schema===1?value:null;ownerKey=key||'';loadedAt=lastLoad=Date.now();snapshot=signals(data);cache=new WeakMap();
 const sig=JSON.stringify([snapshot.terms,[...snapshot.aff],[...snapshot.search],[...snapshot.xPosts],[...snapshot.life]]);
 const changed=sig!==signature;signature=sig;draw();if(changed&&typeof Event==='function')document.dispatchEvent?.(new Event('sph-action-evidence'));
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
 if(!active()||!item||typeof item!=='object'||(!snapshot.terms.length&&!snapshot.aff.size&&!snapshot.search.size&&!snapshot.xPosts.size&&!snapshot.life.size))return {bonus:0,reasons:[],query:false,article:false};
 const old=cache.get(item);if(old)return old;
 const v=score(item,snapshot,snapshot.aff.size||snapshot.search.size||snapshot.life.size?itemUrl(item):null);cache.set(item,v);return v;
}
function setArchive(rows){archive=Array.isArray(rows)?rows.map(r=>{const a=itemUrl(r.item);return {...r,productKeys:[...(r.productKeys||[]),...(a?['article:'+a]:[])]}}):[];draw()}
function demandThemes(rows,terms,now=Date.now()){
 const groups=new Map();
 for(const q of terms||[]){
  if(generic.has(q.text)||q.text.length<5)continue;
  const products=new Set(),chosen=[];
  for(const r of rows||[]){
   const keys=(r.productKeys||[]).filter(k=>!String(k).startsWith('article:'));
   if(!r.available||!r.photos||!r.hasLink||r.done||(r.expires&&r.expires<=now)||!keys.length)continue;
   const t=norm([r.title,r.item?.title,r.item?.name].filter(Boolean).join(' '));
   if(!t.includes(q.text)||keys.some(k=>products.has(k)))continue;
   keys.forEach(k=>products.add(k));chosen.push(r);if(chosen.length>=4)break;
  }
  if(!chosen.length)continue;
  const old=groups.get(q.text);if(!old||q.impressions>old.impressions)groups.set(q.text,{...q,products:chosen});
 }
 return [...groups.values()].sort((a,b)=>Number(b.products.length>=2)-Number(a.products.length>=2)||b.impressions-a.impressions).slice(0,3);
}
function drawThemes(body){
 if(!body)return;body.replaceChildren();if(!active()){body.append(node('p','検索実績の取得待ち','tai-status'));return;}
 const groups=demandThemes([...daily,...archive,...commerce],snapshot.terms);
 if(!groups.length){body.append(node('p','購入可能・リンク・商品照合を満たす検索需要候補はありません。','tai-status'));return;}
 for(const group of groups){
  const box=node('section',null,'tai-theme');box.append(node('strong',group.raw),node('small',group.source+' '+group.impressions+'表示（'+(group.period||7)+'日） ／ '+group.products.length+'商品候補（取得時購入可）','tai-reason'));
  for(const r of group.products){const line=node('div',null,'tai-row'),main=node('div');main.append(node('strong',r.title),node('small',r.reason,'tai-reason'));const b=node('button','投稿準備','small-btn');b.type='button';b.onclick=r.open;line.append(main,b);box.append(line);}
  body.append(box);
 }
}
function setCommerce(rows){commerce=Array.isArray(rows)?rows:[];draw();}
function setDaily(rows){daily=Array.isArray(rows)?rows.map(r=>({...r,productKeys:[...(r.productKeys||[]),'article:'+r.id.slice(5)]})):[];draw()}
const node=(tag,t,cls)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;if(cls)n.className=cls;return n};
function renderOperations(selected){
 const root=document.getElementById('operationsPanel');
 if(!root||root.hidden)return;
 const target=root.querySelector('.opsContent');
 const live=active()&&!loading;
 const add=(tag,t,c)=>{const e=node(tag,t,c);target.append(e);return e};
 target.replaceChildren();
 const go=(label,id)=>{
  const b=add('button',label,'small-btn');b.type='button';
  b.onclick=()=>{if(id!=='todayPriorityActions')document.getElementById('homeTodayTab').click();
   const dest=document.getElementById(id);if(!dest)return;
   if(dest.tagName==='DETAILS')dest.open=true;for(let p=dest.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
   dest.scrollIntoView({block:'start'})};
 };
 add('h3','今日の優先行動');
 const todo=live?selected:selected.filter(x=>!x.url&&['再投稿','ブログ誘導','販売状況を確認','再入荷確認'].includes(x.label));
 for(const x of todo){const row=add('article');row.append(node('small',x.label),node('strong',x.title),node('span',x.reason))}
 if(!todo.length)add('p','候補の読み込み中、または該当なし');
 go('優先行動を開く','todayPriorityActions');
 go('ブログ候補を確認','todayDailyPipeline');
 add('h3','ブログと購入先へのクリック');
 add('p',!keyNow()?'管理でロリポップ同期を設定してください':loading?'分析を更新中…':!live?'分析データ未取得。更新をお試しください。':'直近7日分の集計 · GA4は日本時間、検索は米国太平洋時間');
 if(!live)return;
 const fmt=n=>Number.isFinite(n)?n.toLocaleString('ja-JP'):'—';
 const period=m=>m?.end?m.end+'まで · '+fmt(m.observed)+'/7日'+(m.observed<7?'（一部欠測）':''):'期間未取得';
 for(const [k,name] of [['sanrio','サンリオ'],['smart','Smart Work Lab']]){
  const site=data.sites?.[k], w=site?.periods?.['7'],card=add('article');
  card.append(node('strong',name));
  if(site?.status!=='ok'||!w){card.append(node('span','集計未取得'));continue}
  const g=w.ga,q=w.search,a=g?.affiliate;
  card.append(node('span','閲覧 '+fmt(g?.end?g.pv:null)+' PV'),node('small',period(g)),
   node('span','検索 '+fmt(q?.end?q.clicks:null)+' クリック ／ '+fmt(q?.end?q.impressions:null)+' 表示'),node('small',period(q)),
   node('span','Amazon '+fmt(a?.observed?a.amazon:null)+' ／ 楽天 '+fmt(a?.observed?a.rakuten:null)+' クリック'),
   node('small','購入先イベント記録 '+fmt(a?.observed)+'日'));
  if(site.index?.latest)card.append(node('small','登録済み '+fmt(site.index.indexed)+' / 検査 '+fmt(site.index.sample)+'件 · '+site.index.latest));
 }
 add('p','— は未確認。購入先クリックは報酬に含めません。確定額は成果レポートで確認してください。');
 const queue=seoQueue(data);
 add('h3','記事改善候補 '+queue.ready.length+'件 ／ 保留 '+queue.hold.length+'件');
 add('small','各最大15件。優先順に上位3件を表示');
 for(const x of queue.ready.slice(0,3)){
  const row=add('article'),link=node('a',(x.key==='smart'?'Smart Work Lab':'サンリオ')+' · '+new URL(x.url).pathname);
  link.href=x.url;link.target='_blank';link.rel='noopener noreferrer';row.append(link,node('span',x.reason));
 }
}
document.addEventListener('sph-operations',()=>{draw();window.sphActionInsights.loadIfNeeded()});
document.addEventListener('DOMContentLoaded',()=>{const b=document.getElementById('opsRefresh');if(b)b.onclick=refresh});
window.addEventListener?.('storage',e=>{if(!e.key||e.key==='sanrioCloudSyncKey')draw()});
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
 renderOperations(selected);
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
 if(!selected.length)body.append(node('p','条件を満たす優先候補はありません。通常の発売・速報・再投稿から確認できます。','tai-status'));drawThemes(panel.querySelector('.tai-themes'));
}
function refresh(){
 if(loading||!loader)return;lastLoad=Date.now();
 if(!keyNow()){data=null;snapshot=signals(null);ownerKey='';draw();return}
 loading=true;draw();
 Promise.resolve(loader()).catch(()=>{}).finally(()=>{loading=false;draw()});
}
function mount(){
 const p=document.querySelector('#operationsPanel .opsContent');if(!p||panel)return;
 panel=node('details',null,'tai-panel');panel.id='todayPriorityActions';
 const summary=node('summary');summary.append(node('strong','今日の優先行動（0件）','tai-count'));
 const inside=node('div',null,'tai-inside'),status=node('p','確認中','tai-status'),button=node('button','分析を更新','small-btn');
 button.type='button';button.onclick=refresh;const themes=node('details',null,'tai-theme-box');themes.append(node('summary','検索需要から商品・特集を探す'),node('div',null,'tai-themes'));themes.addEventListener('toggle',()=>{if(themes.open)drawThemes(themes.querySelector('.tai-themes'))});inside.append(status,button,node('div',null,'tai-rows'),themes);panel.append(summary,inside);p.after(panel);
 panel.addEventListener('toggle',()=>{if(panel.open&&!active()&&!loading&&Date.now()-lastLoad>60000)refresh()});draw();
}
window.sphActionInsights={mount,setData,setArchive,setDaily,setCommerce,demandThemes,bonus,comparisons,seoCandidates,seoQueue,signals,score,attachLoader(fn){loader=fn},loadIfNeeded(){if(keyNow()&&!loading&&(!active()||Date.now()-lastLoad>3600000)&&Date.now()-lastLoad>60000)refresh()}};
document.addEventListener('DOMContentLoaded',mount);
document.addEventListener('sph-today-blog',()=>{cache=new WeakMap()});
})();
