// Sanrio only. Public official snapshot; manual posting and exact-identity drafts.
(() => {
'use strict';
const $=id=>document.getElementById(id),panel=$('sanrioOverseasPanel');
if(!panel)return;
const REGION={TW:'台湾',KR:'韓国',CN:'中国',HK:'香港'};
const HOME={
 tw_sanrio:['TW','www.instagram.com'],tw711:['TW','www.7-11.com.tw'],family:['TW','www.family.com.tw'],easycard:['TW','www.easycard.com.tw'],huashan:['TW','www.huashan1914.com'],vision:['TW','vision-toy.com'],shiern:['TW','www.shiern-chiu.com'],
 kr_sanrio:['KR','www.instagram.com'],cj:['KR','cjnews.cj.net'],tmoney:['KR','www.tmoney.co.kr'],daiso:['KR','www.daisomall.co.kr'],daewon:['KR','www.daewonshop.com'],gs25:['KR','gs25.gsretail.com'],cu:['KR','cu.bgfretail.com'],
 cn_sanrio:['CN','www.sanrio.com.cn'],cn_weibo:['CN','www.sina.cn'],miniso:['CN','www.sina.cn'],toptoy:['CN','gotoptoy.com'],popmart:['CN','www.popmart.com'],
 hk_sanrio:['HK','www.sanrio.com.hk'],giftgate:['HK','www.sanriogiftgate.com.hk'],hk711:['HK','www.7-eleven.com.hk'],octopus:['HK','www.octopus.com.hk'],kmb:['HK','www.kmb.hk']
};
const PHOTO_HOSTS=new Set(['www.easycard.com.tw','files.huashan1914.com','www.huashan1914.com','www.7-11.com.tw','www.7-eleven.com.hk','shoplineimg.com','gotoptoy.com','cdn.shopify.com','img.cjnews.cj.net','www.tmoney.co.kr','tmoney.co.kr']);
const MATCH=/三麗鷗|三丽鸥|sanrio|hello\s*kitty|美樂蒂|美乐蒂|酷洛米|庫洛米|大耳狗|布丁狗|帕恰狗|彼安諾|人魚漢頓|산리오|헬로키티|쿠로미|시나모롤|폼폼푸린|포차코|한교동|pochacco|kuromi|cinnamoroll|pompompurin|my melody|usahana|hangyodon|tuxedosam|keroppi|little twin stars/i;
const FEED='https://raw.githubusercontent.com/zero830711-svg/-Sanrio-Post-Helper/sanrio-overseas/overseas.json';
const STATE='sphSanrioOverseasV1',MAX=20,MAX_BYTES=20*1024*1024;
const isDay=v=>typeof v==='string'&&/^20\d\d-\d\d-\d\d$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const dayDiff=(a,b=today())=>isDay(a)?Math.round((Date.parse(a)-Date.parse(b))/86400000):Infinity;
const text=(v,max=200)=>typeof v==='string'?v.trim().slice(0,max):'';
function https(value,host){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&(!host||u.hostname===host)&&!/(?:\.\.|%2e|%2f|%5c|\\)/i.test(u.pathname)?u.href:'';}catch{return '';}}
function photo(value){
 const safe=https(value);if(!safe)return '';const u=new URL(safe);
 if(!(PHOTO_HOSTS.has(u.hostname)||/^wx[1-4]\.sinaimg\.cn$/.test(u.hostname))||! /\.(?:jpe?g|png|webp)$/i.test(u.pathname))return '';
 if(u.hostname==='cdn.shopify.com'&&!u.pathname.startsWith('/s/files/1/0657/8064/6038/'))return '';
 if(u.hostname==='shoplineimg.com'&&!u.pathname.startsWith('/5cc813ba527c4b0001a31e32/'))return '';
 return safe;
}
function candidate(r){
 const pub=HOME[r?.sourceId],url=pub&&https(r.url,pub[1]);
 if(!url||r.region!==pub[0]||r.verification!=='official'||!['goods','event'].includes(r.kind)||!MATCH.test(r.originalTitle||'')||!text(r.title,170)||!new RegExp('^'+r.sourceId+':[a-f0-9]{24}$').test(r.identity||''))return null;
 if(['cn_weibo','miniso'].includes(r.sourceId)&&!/^\/news\/detail\/\d+\.html$/.test(new URL(url).pathname))return null;
 const dateFacts={};for(const k of ['release','reservation','booking_deadline','pickup','event_start','event_end'])if(isDay(r.dateFacts?.[k]))dateFacts[k]=r.dateFacts[k];
 return {...r,url,title:text(r.title,170),originalTitle:text(r.originalTitle,240),source:text(r.source,60),date:isDay(r.date)?r.date:'',firstSeen:isDay(r.firstSeen)?r.firstSeen:'',dateFacts,details:(Array.isArray(r.details)?r.details:[]).filter(v=>typeof v==='string'&&!/[<>\x00-\x1f]|https?:\/\//u.test(v)).map(v=>text(v,160)).slice(0,8),images:[...new Set((Array.isArray(r.images)?r.images:[]).map(photo).filter(Boolean))].slice(0,40)};
}
function snapshot(d){
 if(d?.schema!==1||!Array.isArray(d.items)||!Array.isArray(d.sources)||!Number.isFinite(Date.parse(d.fetchedAt))||Date.parse(d.fetchedAt)>Date.now()+300000)throw Error('公式データ形式を確認できませんでした');
 return {...d,items:[...new Map(d.items.map(candidate).filter(Boolean).map(x=>[x.identity,x])).values()],sources:d.sources.filter(s=>HOME[s.id]&&HOME[s.id][0]===s.region&&https(s.url,HOME[s.id][1])).map(s=>({...s,name:text(s.name,60),state:['ok','manual','failed','stale'].includes(s.state)?s.state:'failed'}))};
}
const el=(tag,str='',cls='')=>{const e=document.createElement(tag);if(str)e.textContent=str;if(cls)e.className=cls;return e;};
function button(label,fn,cls='small-btn'){let b=el('button',label,cls);b.type='button';b.onclick=fn;return b;}
function anchor(label,url){let a=el('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
let data=null,loading=false,lastFetch=0,fallback=false,failed=false,selected=null,region='all',kind='all',stateFilter='unseen',sort='recommend',limit=10,ready=false;
let dbState={drafts:{},marks:{},updatedAt:0},saveQueue=Promise.resolve(),lastUndo=null,renderedY=0;
try{const s=JSON.parse(localStorage.getItem(STATE)||'null');if(s&&s.drafts&&s.marks)dbState=s;}catch{}
function idb(write){return new Promise((resolve,reject)=>{
 let req;try{req=indexedDB.open('sphSanrioOverseas',1);}catch(e){reject(e);return;}
 req.onupgradeneeded=()=>req.result.createObjectStore('state');req.onerror=req.onblocked=()=>reject(req.error||Error('保存領域を開けません'));
 req.onsuccess=()=>{const db=req.result;try{const tx=db.transaction('state',write?'readwrite':'readonly'),store=tx.objectStore('state'),r=write?store.put(write,'current'):store.get('current');tx.oncomplete=()=>{db.close();resolve(r.result);};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||Error('保存できません'));};}catch(e){db.close();reject(e);}};
});}
const boot=idb().then(s=>{if(s?.drafts&&s?.marks&&(s.updatedAt||0)>(dbState.updatedAt||0))dbState=s;}).catch(()=>{}).then(()=>{ready=true;render();});
function save(){
 dbState.updatedAt=Date.now();const value=JSON.parse(JSON.stringify(dbState));let localOk=false;
 try{localStorage.setItem(STATE,JSON.stringify(value));localOk=true;}catch{}
 if(localOk){$('soSaveStatus').textContent='端末に保存済み';return Promise.resolve(true);}
 $('soSaveStatus').textContent='予備領域に保存中…';
 saveQueue=saveQueue.catch(()=>{}).then(()=>idb(value)).then(()=>{$('soSaveStatus').textContent='予備領域に保存済み';return true;}).catch(()=>{$('soSaveStatus').textContent='保存できません。本文をコピーしてから画面を離れてください。';return false;});return saveQueue;
}
function directIdentity(item){const pool=data?.items||Object.values(dbState.drafts).map(d=>d.item).filter(Boolean);return !item.manualVerified&&item.sourceId!=='easycard'&&item.sourceId!=='tw711'&&item.sourceId!=='hk711'&&pool.filter(x=>x.url===item.url).length===1;}
function externalMark(i){try{return directIdentity(i)&&typeof newsState!=='undefined'?newsState.marks[i.url]?.kind||'':'';}catch{return '';}}
function status(i){return dbState.marks[i.identity]?.kind||externalMark(i);}
function statusForUrl(url){const i=(data?.items||Object.values(dbState.drafts).map(d=>d.item).filter(Boolean)).find(x=>x.url===url);return i&&directIdentity(i)?dbState.marks[i.identity]||null:null;}
function affiliateLink(value,market){
 const url=https(value);if(!url)return '';let u=new URL(url);
 if(market==='amazon'){
  if(['amzn.to','amzn.asia','link.amazon','a.co'].includes(u.hostname))return url;
  if(['www.amazon.co.jp','amazon.co.jp'].includes(u.hostname)&&u.searchParams.get('tag')&&/\/(?:dp|gp\/product)\/[A-Z0-9]{10}(?:\/|$)/i.test(u.pathname))return url;
 }else if(['a.r10.to','hb.afl.rakuten.co.jp'].includes(u.hostname))return url;
 return '';
}
function revenue(i){const d=dbState.drafts[i.identity];return i.kind==='goods'&&!!d?.matched&&!!(affiliateLink(d.amazon,'amazon')||affiliateLink(d.rakuten,'rakuten'));}
const FACT_NAMES={release:'発売・発行',reservation:'予約開始',booking_deadline:'予約締切',pickup:'受取開始',event_start:'開催開始',event_end:'開催終了'};
function schedule(i){
 const f=i.dateFacts;
 if(f.event_start&&f.event_end)return '開催期間：'+f.event_start+'〜'+f.event_end;
 return Object.entries(f).map(([k,v])=>FACT_NAMES[k]+'：'+v).join(' ／ ');
}
function metadata(i){return [REGION[i.region],i.kind==='event'?'イベント':'グッズ',i.source,i.manualVerified?'公式確認済（手動）':'公式情報',i.previous||data?.sources.find(s=>s.id===i.sourceId)?.state==='stale'?'前回分':'',i.needsTranslation?'原文・翻訳要確認':''].filter(Boolean).join(' ・ ');}
function activeTiming(i){return Object.entries(i.dateFacts).filter(([,v])=>v>=today()).sort((a,b)=>a[1].localeCompare(b[1]))[0];}
function flags(i){let out=[];if(i.date===today()&&!i.listing)out.push('本日発表');if(i.dateFacts.event_start&&i.dateFacts.event_end&&i.dateFacts.event_start<=today()&&i.dateFacts.event_end>=today())out.push('開催期間中');const t=activeTiming(i);if(t&&dayDiff(t[1])<=7)out.push(FACT_NAMES[t[0]]+' '+t[1].slice(5).replace('-','/'));if(i.listing)out.push('公式掲載（発売日未確認）');if(revenue(i))out.push('収益化候補');if(status(i))out.push(status(i)==='done'?'投稿済み':'見送り');return out;}
function ranking(i){const t=activeTiming(i),d=t?dayDiff(t[1]):999,fresh=dayDiff(i.date);
 if(sort==='new')return -(Date.parse(i.date||i.dateFacts.release||i.firstSeen||'2000-01-01')||0);
 if(sort==='schedule')return d;
 return (d<=1?100:d<=7?75:d<999?40:0)+(fresh<=0&&fresh>=-2&&!i.listing?60:0)+(i.images.length?15:0)+(i.needsTranslation?-15:0)+(i.listing?-35:0)+(i.previous?-30:0);
}
function row(i){
 const card=el('article','','so-row'),image=el('div','','so-thumb'),info=el('div','','so-row-info');
 if(i.images[0]){let im=el('img');im.src=i.images[0];im.alt='';im.loading='lazy';im.referrerPolicy='no-referrer';im.onerror=()=>{image.replaceChildren(el('span','写真要確認'));};image.append(im);}else image.append(el('span','画像なし'));
 info.append(el('small',metadata(i),'backup-note'),el('strong',i.title));let tags=flags(i);if(tags.length)info.append(el('span',tags.join(' ・ '),'so-badge'));
 const when=schedule(i)|| (i.date?(i.listing?'掲載日：':'発表日：')+i.date:'発売・開催日未確認');info.append(el('small',when,'backup-note'));
 if(i.details[0])info.append(el('small',i.details[0],'so-detail'));
 card.append(image,info,button(dbState.drafts[i.identity]?'続きから':'投稿準備',()=>open(i)));
 return card;
}
function render(){
 if(!ready||!panel||selected)return;
 let items=data?.items||[],sources=data?.sources||[];
 const eligible=items.filter(i=>(kind==='all'||kind===i.kind||kind==='booking'&&(!!i.dateFacts.reservation||!!i.dateFacts.booking_deadline||/予約|再入荷|预售|預售|补货|補貨|예약|재입고/u.test(i.title+' '+i.details.join(' ')))||kind==='revenue'&&revenue(i))&&(stateFilter==='all'||!status(i)&&(!i.dateFacts.event_end||i.dateFacts.event_end>=today())));
 const filtered=eligible.filter(i=>region==='all'||i.region===region).sort((a,b)=>sort==='schedule'||sort==='new'?ranking(a)-ranking(b):ranking(b)-ranking(a)||String(b.date).localeCompare(a.date));
 for(const b of panel.querySelectorAll('[data-so-region]')){const k=b.dataset.soRegion;b.setAttribute('aria-pressed',String(k===region));b.textContent=(REGION[k]||'すべて')+(data?' ('+(k==='all'?eligible.length:eligible.filter(i=>i.region===k).length)+')':'');}
 for(const [key,val] of [['kind',kind],['state',stateFilter],['sort',sort]])for(const b of panel.querySelectorAll('[data-so-'+key+']'))b.setAttribute('aria-pressed',String(b.getAttribute('data-so-'+key)===val));
 const stamp=data?new Date(data.fetchedAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
 $('soStatus').textContent=(loading?'更新確認中… ':'')+(data?filtered.length+'件 ・ 取得 '+stamp+(fallback?' ・ 初回・前回取得分':' ・ 自動収集結果')+(failed?'（最新取得失敗）':'')+(Date.now()-Date.parse(data.fetchedAt)>8*3600000?' ・ 8時間以上前、公式確認':''):'公式データ確認中');
 $('soRefresh').disabled=loading;
 const subset=sources.filter(s=>region==='all'||s.region===region),counts=['ok','manual','failed','stale'].map(k=>subset.filter(s=>s.state===k).length);
 $('soSourceSummary').textContent='情報元 '+subset.length+'元｜取得 '+counts[0]+' ・ 手動 '+counts[1]+' ・ 要確認 '+(counts[2]+counts[3]);
 $('soSources').replaceChildren(...subset.map(s=>{const e=el('div','','so-source-row');e.append(anchor(s.name,s.url),el('small',REGION[s.region]+' ・ '+({ok:'自動取得 '+s.count+'件',manual:'公式ページで手動確認',failed:'取得失敗・要確認',stale:'前回分を表示'}[s.state])));return e;}));
 $('soList').replaceChildren(...filtered.slice(0,limit).map(row));if(!filtered.length&&!loading)$('soList').append(el('p','この条件に合う公式候補はありません。情報元をご確認ください。','backup-note'));
 $('soMore').hidden=filtered.length<=limit;$('soMore').textContent='もっと見る（あと'+Math.max(0,filtered.length-limit)+'件）';
 const drafts=Object.entries(dbState.drafts).filter(([id,d])=>d.item&&!dbState.marks[id]).sort((a,b)=>b[1].updated-a[1].updated);
 $('soShelf').hidden=!drafts.length;$('soShelfSummary').textContent='下書きの続き（'+drafts.length+'件）';
 $('soShelfList').replaceChildren(...drafts.map(([id,d])=>{const i=items.find(x=>x.identity===id)||candidate(d.item);if(!i)return el('div','情報要確認');return row(i);}));
}
async function refresh(force=false){
 await boot;if(loading||!force&&data&&Date.now()-lastFetch<300000)return;
 loading=true;failed=false;render();
 async function read(url){const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('取得失敗');return snapshot(await r.json());}
 const seed=data?Promise.resolve():read('./data/sanrio-overseas.json').then(d=>{if(!data||Date.parse(d.fetchedAt)>Date.parse(data.fetchedAt)){data=d;fallback=true;render();}}).catch(()=>{});
 try{const remote=await read(FEED);if(!data||Date.parse(remote.fetchedAt)>=Date.parse(data.fetchedAt)){data=remote;fallback=false;}}catch{failed=true;}finally{await seed;loading=false;lastFetch=Date.now();render();}
}
function xCount(s){return String(s).replace(/https?:\/\/[^\s]+/g,'x'.repeat(23)).split('').reduce((n,c)=>n+(c.charCodeAt(0)>0x10ff?2:1),0);}
function draftText(i,variant='detail'){
 const lines=['🌏【海外'+(i.kind==='event'?'イベント':'グッズ')+'情報｜'+REGION[i.region]+'】','🎀 '+i.title];
 if(i.needsTranslation)lines.push('原文：'+i.originalTitle);
 const when=schedule(i);if(when)lines.push('🗓️ '+when);
 if(variant==='cute')lines.push('海外のサンリオ情報も気になりますね💗');
 if(variant!=='flash')i.details.slice(0,3).forEach(d=>lines.push('💖 '+d));
 if(!when&&i.date&&!i.listing)lines.push('🗓️ 公式発表：'+i.date);
 if(i.listing)lines.push('🛍️ 公式ショップ掲載（発売日未確認）');
 lines.push('🔎 '+i.url,'#サンリオ');
 return lines.join('\n');
}
let choices=[],files=new Map(),pending=new Set(),errors=new Set(),prepared=[],prepareSeq=0,editorSeq=0,manualFiles=[],layout=0;
function currentDraft(){return selected&&dbState.drafts[selected.identity];}
function persist(){
 if(!selected)return Promise.resolve(true);
 const d=currentDraft();Object.assign(d,{text:$('soText').value,amazon:$('soAmazon').value.trim(),rakuten:$('soRakuten').value.trim(),matched:$('soMatched').checked,permission:$('soPermission').checked,photos:choices.slice(),layout,updated:Date.now(),item:selected});
 $('soCount').textContent='本文：'+xCount(d.text)+' / 280（X換算目安）';
 return save();
}
function open(i){
 if(!ready)return;
 if(selected)persist();
 renderedY=window.scrollY;selected=i;editorSeq++;prepareSeq++;files.clear();pending.clear();errors.clear();prepared=[];manualFiles=[];
 let d=dbState.drafts[i.identity];if(!d)d=dbState.drafts[i.identity]={item:i,text:draftText(i),amazon:'',rakuten:'',matched:false,permission:false,photos:[],layout:0,updated:Date.now()};
 // Preserve selection by exact image URL, not index. Keep previous evidenced photos for an existing draft.
 const old=(d.item?.images||[]).map(photo).filter(Boolean);selected={...i,images:[...new Set([...i.images,...old])].slice(0,40)};
 choices=(d.photos||[]).filter(u=>selected.images.includes(u)).slice(0,MAX);layout=[0,2,4,6].includes(d.layout)?d.layout:0;
 $('soBrowse').hidden=true;$('soEditor').hidden=false;$('soTitle').textContent=i.title;$('soMeta').textContent=metadata(i);
 $('soOfficial').href=i.url;$('soFacts').textContent=[i.originalTitle,schedule(i),...i.details].filter(Boolean).join('\n');
 $('soText').value=d.text;$('soAmazon').value=d.amazon||'';$('soRakuten').value=d.rakuten||'';$('soMatched').checked=!!d.matched;$('soPermission').checked=!!d.permission;
 $('soAffiliate').hidden=i.kind==='event';$('soAffiliate').open=false;
 $('soAmazonSearch').href='https://www.amazon.co.jp/s?k='+encodeURIComponent(i.title);$('soRakutenSearch').href='https://search.rakuten.co.jp/search/mall/'+encodeURIComponent(i.title)+'/';
 $('soUpload').value='';$('soEditorStatus').textContent=i.needsTranslation?'原文を確認し、翻訳・商品名を整えてください。':'公式情報と画像の利用可否を確認してから共有してください。';
 $('soTranslation').hidden=!i.needsTranslation;$('soMarkDone').textContent=status(i)==='done'?'投稿済み（記録解除可）':'投稿済みにする';
 $('soClearMark').hidden=!dbState.marks[i.identity];$('soEditor').scrollIntoView({block:'start'});renderPhotos();persist();prepare();
}
function back(){if(selected)persist();selected=null;editorSeq++;prepareSeq++;$('soEditor').hidden=true;$('soBrowse').hidden=false;render();window.scrollTo({top:renderedY,behavior:'instant'});}
function renderPhotos(){
 if(!selected)return;
 const area=$('soPhotos');area.replaceChildren();
 $('soPhotoTotal').textContent='掲載写真 '+selected.images.length+'枚 ／ 選択 '+(choices.length+manualFiles.length)+'枚（最大20枚）';
 for(const u of selected.images){
  const card=el('div','','so-photo'),im=el('img');im.alt='公式掲載写真';im.src=u;im.loading='lazy';im.referrerPolicy='no-referrer';
  im.onerror=()=>{im.replaceWith(anchor('写真を公式ページで確認',selected.url));};
  const check=el('input');check.type='checkbox';check.checked=choices.includes(u);
  check.setAttribute('aria-label','写真'+(selected.images.indexOf(u)+1)+'を選択');
  check.onchange=()=>{if(check.checked&&choices.length+manualFiles.length>=MAX){check.checked=false;return;}choices=check.checked?[...choices,u]:choices.filter(x=>x!==u);errors.delete(u);persist();renderPhotos();prepare();};
  im.onclick=()=>check.click();
  const label=el('label');label.append(check,document.createTextNode(check.checked?' '+(choices.indexOf(u)+1)+'枚目':' 選択'));card.append(im,label);
  if(check.checked){const ctrl=el('div','','so-inline');for(const [label,delta] of [['前へ',-1],['後へ',1]]){const b=button(label,()=>{let k=choices.indexOf(u),n=k+delta;if(n<0||n>=choices.length)return;[choices[k],choices[n]]=[choices[n],choices[k]];persist();renderPhotos();prepare();});b.disabled=choices.indexOf(u)+delta<0||choices.indexOf(u)+delta>=choices.length;ctrl.append(b);}card.append(ctrl);}
  if(errors.has(u))card.append(el('small','取得失敗。公式写真の再取得または手動追加','backup-note'));area.append(card);
 }
 $('soUploadCount').textContent=manualFiles.length?'手動追加 '+manualFiles.length+'枚（この画面のみ保持）':'';
 for(const b of panel.querySelectorAll('[data-so-layout]'))b.setAttribute('aria-pressed',String(Number(b.dataset.soLayout)===layout));
}
async function imageFile(owner,u){
 const responseFile=async r=>{if(!r.ok)throw Error('取得失敗');const b=await r.blob();if(!['image/jpeg','image/png','image/webp'].includes(b.type)||!b.size||b.size>6000000)throw Error('画像形式・容量を確認');return new File([b],'sanrio-overseas-'+(owner.images.indexOf(u)+1)+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[b.type]),{type:b.type});};
 try{return await responseFile(await fetch(u,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)}));}catch{
  const cfg=cloudSettings();if(!cfg.key)throw Error('同期キー未設定');
  const api=new URL((cfg.url||DEFAULT_CLOUD_API_URL).replace(/\/api\d*\.php(?:\?.*)?$/,'/sanrio-overseas-photo.php'));api.search=new URLSearchParams({id:owner.identity,image:u});
  return responseFile(await fetch(api,{headers:{Authorization:'Bearer '+cfg.key},cache:'no-store',signal:AbortSignal.timeout(32000)}));
 }
}
function readyShare(){const total=choices.length+manualFiles.length;return !!selected&&total>0&&prepared.length>0&&!pending.size&&!errors.size&&$('soPermission').checked;}
async function prepare(){
 const seq=++prepareSeq,owner=selected,edit=editorSeq;if(!owner)return;
 prepared=[];$('soShare').disabled=true;$('soSavePhotos').disabled=true;
 const missing=choices.filter(u=>!files.has(u));pending=new Set(missing);errors.clear();
 $('soPhotoStatus').textContent=choices.length+manualFiles.length?'写真を準備中…':'写真を選ぶか手動追加してください。本文コピーはすぐ使えます。';
 const queue=missing.slice();const workers=Array.from({length:Math.min(3,queue.length)},async()=>{while(queue.length){const u=queue.shift();try{const f=await imageFile(owner,u);if(editorSeq!==edit||seq!==prepareSeq)return;files.set(u,f);}catch{if(editorSeq===edit&&seq===prepareSeq)errors.add(u);}finally{if(editorSeq===edit&&seq===prepareSeq)pending.delete(u);}}});
 await Promise.all(workers);if(editorSeq!==edit||seq!==prepareSeq)return;
 const raw=[...choices.map(u=>files.get(u)).filter(Boolean),...manualFiles];
 if(errors.size){$('soPhotoStatus').textContent='取得できない写真があります。選択解除・再取得・手動追加ができます。';renderPhotos();return;}
 if(!raw.length){$('soPhotoStatus').textContent='写真を選んでください。';return;}
 try{const output=layout?await newsCollageFiles(raw,layout):raw;if(seq!==prepareSeq||editorSeq!==edit)return;if(output.length>20||output.reduce((n,f)=>n+f.size,0)>MAX_BYTES)throw Error('共有画像は合計20MB以内にしてください。');prepared=output;$('soPhotoStatus').textContent=raw.length+'枚準備済み'+(layout?' ／ まとめ写真 '+output.length+'枚':'');$('soShare').disabled=!readyShare();$('soSavePhotos').disabled=!readyShare();}catch(e){$('soPhotoStatus').textContent=e.message;}
}
function insertLinks(){
 const d=currentDraft();if(!d||!$('soMatched').checked){$('soEditorStatus').textContent='日本で購入できる同一商品と紹介リンクを確認してください。';return;}
 const a=affiliateLink($('soAmazon').value.trim(),'amazon'),r=affiliateLink($('soRakuten').value.trim(),'rakuten');
 if(!a&&!r){$('soEditorStatus').textContent='自分の紹介リンクを入力してください。';return;}
 let body=$('soText').value.replace(/(?:\n|^)🛍️ (?:Amazon|楽天)\s*\nhttps?:\/\/\S+/g,'').replace(/(?:^|\s)#pr\b/gi,'').trim();
 let tags='';body=body.replace(/(?:\n|^)((?:#[^\s#]+\s*)+)$/u,(_,s)=>{tags=s.trim();return '';}).trim();
 $('soText').value=[body,a?'🛍️ Amazon\n'+a:'',r?'🛍️ 楽天\n'+r:'',(tags||'#サンリオ')+' #pr'].filter(Boolean).join('\n\n');persist();
}
async function mark(kind){
 if(!selected)return;const i=selected,prior=dbState.marks[i.identity];if(kind&&status(i)&&!prior){$('soEditorStatus').textContent='既存ニュースの投稿記録があります。';return;}
 if(kind)dbState.marks[i.identity]={kind,at:new Date().toISOString()};else delete dbState.marks[i.identity];
 const ok=await persist();if(!ok){if(prior)dbState.marks[i.identity]=prior;else delete dbState.marks[i.identity];return;}
 lastUndo={id:i.identity,prior};back();$('soUndo').hidden=false;$('soNotice').textContent=kind==='done'?'投稿済みとして記録しました。':kind==='skip'?'見送りとして記録しました。':'記録を解除しました。';
 if(typeof newsRender==='function')newsRender();
}
panel.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;for(const [attr,set] of [['region',v=>region=v],['kind',v=>kind=v],['state',v=>stateFilter=v],['sort',v=>sort=v]]){if(b.hasAttribute('data-so-'+attr)){set(b.getAttribute('data-so-'+attr));limit=10;render();return;}}if(b.hasAttribute('data-so-layout')){layout=Number(b.dataset.soLayout);persist();renderPhotos();prepare();}});
$('soRefresh').onclick=()=>refresh(true);$('soMore').onclick=()=>{limit+=10;render();};
$('soBack').onclick=back;$('soText').oninput=persist;$('soAmazon').oninput=persist;$('soRakuten').oninput=persist;$('soMatched').onchange=persist;
$('soPermission').onchange=()=>{persist();$('soShare').disabled=!readyShare();$('soSavePhotos').disabled=!readyShare();};
$('soLinkInsert').onclick=insertLinks;
$('soVariants').addEventListener('click',e=>{const b=e.target.closest('[data-so-variant]');if(!b||!selected)return;if($('soText').value!==draftText(selected)&&!confirm('編集済み本文を新しい案で置き換えますか？'))return;$('soText').value=draftText(selected,b.dataset.soVariant);persist();});
$('soCopy').onclick=()=>copyTextFromClick($('soText').value,$('soCopy'),'コピー済み');
$('soUpload').onchange=e=>{const room=Math.max(0,MAX-choices.length);manualFiles=Array.from(e.target.files||[]).filter(f=>/^image\/(jpeg|png|webp)$/.test(f.type)&&f.size<=6000000).slice(0,room);renderPhotos();prepare();};
$('soRetryPhotos').onclick=()=>prepare();$('soChooseAll').onclick=()=>{choices=selected.images.slice(0,MAX-manualFiles.length);persist();renderPhotos();prepare();};$('soChooseNone').onclick=()=>{choices=[];manualFiles=[];$('soUpload').value='';persist();renderPhotos();prepare();};
$('soShare').onclick=()=>{
 if(!readyShare())return;const payload={text:$('soText').value,files:prepared};persist();
 if(navigator.canShare?.(payload)&&navigator.share)navigator.share(payload).then(()=>$('soEditorStatus').textContent='共有先でXを選び、内容を確認してください。').catch(()=>{});
 else $('soEditorStatus').textContent='このブラウザは写真付き共有に未対応です。本文コピー・写真保存を使ってください。';
};
$('soSavePhotos').onclick=()=>{if(!readyShare())return;if(navigator.canShare?.({files:prepared})&&navigator.share)navigator.share({files:prepared}).catch(()=>{});else for(const f of prepared){const url=URL.createObjectURL(f),a=el('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}};
$('soMarkDone').onclick=()=>mark('done');$('soMarkSkip').onclick=()=>mark('skip');$('soClearMark').onclick=()=>mark(null);
$('soUndo').onclick=async()=>{if(!lastUndo)return;const {id,prior}=lastUndo;if(prior)dbState.marks[id]=prior;else delete dbState.marks[id];lastUndo=null;await save();$('soUndo').hidden=true;$('soNotice').textContent='直前の記録を戻しました。';render();if(typeof newsRender==='function')newsRender();};
document.addEventListener('sph-sanrio-overseas-tab',()=>refresh());
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!panel.hidden&&!$('accountApp').classList.contains('ota-active')&&!selected)refresh();});
setInterval(()=>{if(!document.hidden&&!panel.hidden&&!$('accountApp').classList.contains('ota-active')&&!selected)refresh();},300000);
// Exact URL only, no title guessing; independent of Chiikawa and domestic draft storage.
window.sanrioOverseas={statusForUrl};
})();
