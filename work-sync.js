/* Sanrio only. Per-key changes, including explicit clears. */
window.sphDiagnostic=(()=>{
 const key='sphOperationLog1',box=document.getElementById('operationRows'),copy=document.getElementById('operationCopy');
 let rows=[];
 try{rows=JSON.parse(localStorage.getItem(key)||'[]').filter(s=>typeof s==='string'&&/^[-0-9TZ:.]+ (写真|AI) (成功|失敗|簡易生成)$/.test(s)).slice(0,30)}catch{}
 function draw(){if(box)box.textContent=rows.join('\n')||'まだ記録がありません'}
 draw();
 if(copy)copy.onclick=async()=>{try{await navigator.clipboard.writeText(box.textContent);copy.textContent='コピーしました'}catch{copy.textContent='上の記録を選択してコピーしてください'}};
 return (kind,state)=>{
  if(!['写真','AI'].includes(kind)||!['成功','失敗','簡易生成'].includes(state))return;
  rows.unshift(new Date().toISOString()+' '+kind+' '+state);rows.length=Math.min(rows.length,30);
  try{localStorage.setItem(key,JSON.stringify(rows))}catch{}
  draw();
 };
})();
window.sphWork=(()=>{
 const records=new Map(),dirty=new Set(),adapters={},cache=new Map();
 const stores={grouping:'sphGroupChoices1',queue:'sphQueueDeferredV1',stock:'sphTodayAvailabilityV1',links:'sphShortTargetsV1',watch:'sphArchiveWatchByPost1',flow:'sphRakutenFlowShortLinksV1'};
 let db,active=false,timer,booted=false,applied=false;
 const code=(s,k)=>s+'|'+k;
 const read=k=>{try{return JSON.parse(localStorage.getItem(k)||'{}')||{}}catch{return {}}};
 function status(s){const n=document.getElementById('workState');if(n)n.textContent=s}
 const stamp=v=>Number(v?.time||v?.draftSavedAt||v?.at)||Date.parse(v?.at)||1;
 const equal=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
 function values(s){
  const rows=Object.create(null);
  for(const r of records.values())if(r.s===s&&r.v!==null)rows[r.k]=r.v;
  return rows;
 }
 function merge(s,obj){
  const result={...obj};for(const r of records.values())if(r.s===s&&r.k!=='__proto__'){if(r.v===null)delete result[r.k];else result[r.k]=r.v}
  return result;
 }
 function disk(rows){
  if(!db||!rows.length)return;
  try{const tx=db.transaction('rows','readwrite');for(const r of rows)tx.objectStore('rows').put(r,code(r.s,r.k));tx.onabort=()=>status('端末保存失敗・同期を確認してください')}catch{}
 }
 function put(s,k,v,t=Date.now()){
  if(!k||typeof k!=='string'||k==='__proto__'||v===undefined)return;
  const id=code(s,k),prev=records.get(id);
  if(prev&&equal(prev.v,v))return;
  const r={s,k,t:Math.max(t,(prev?.t||0)+1),v:structuredClone(v)};
  records.set(id,r);dirty.add(id);disk([r]);
  if(booted){clearTimeout(timer);timer=setTimeout(sync,650);status('ロリポップ保存待ち '+dirty.size+'件')}
 }
 function seed(s,o){for(const [k,v] of Object.entries(o||{}))if(!records.has(code(s,k))||stamp(v)>records.get(code(s,k)).t)put(s,k,v,stamp(v))}
 function map(s,next){
  const before=cache.get(s)||{};
  for(const k of new Set([...Object.keys(before),...Object.keys(next)])){
   if(!equal(before[k],next[k]))put(s,k,next[k]??null);
  }
  cache.set(s,structuredClone(next));
 }
 function capture(s){map(s,read(stores[s]))}
 function saveMap(s,obj){
  try{localStorage.setItem(stores[s],JSON.stringify(obj))}catch(e){if(!db&&!cloudConfigured())throw e}
  map(s,obj);
 }
 function loadMap(s){return merge(s,read(stores[s]))}
 function draw(){
  const root=document.getElementById('workProgress');if(!root)return;
  const now=Date.now(),today=new Date(now+32400000).toISOString().slice(0,10);
  const list=[...records.values()].filter(r=>r.s==='posted'&&r.v&&new Date(r.t+32400000).toISOString().startsWith(today));
  for(const r of records.values())if(r.s==='daily'&&r.v&&new Date(r.t+32400000).toISOString().startsWith(today)&&!list.some(m=>m.v.keys?.includes('rakuten:'+r.k)))list.push({v:{done:['used','done','posted'].includes(r.v.reason)}});
  root.textContent='本日の記録　投稿済み '+list.filter(r=>r.v.done).length+'件 ／ 見送り '+list.filter(r=>!r.v.done).length+'件';
 }
 function keys(x){
  if(String(x?.identity||'').startsWith('series:'))return ['series-group:'+x.identity];
  if(!x)return [];
  const out=new Set();
  const title=String(x.title||x.productName||'').normalize('NFKC').toLowerCase().replace(/https?:\/\/\S+/g,'').replace(/[^\p{L}\p{N}]/gu,'');
  const url=x.url||x.link||x.itemUrl||x.productUrl;
  try{
   const u=new URL(url);u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^ref$|^tag$/.test(k))u.searchParams.delete(k);
   if(u.pathname.length>1&&!/^(?:a\.r10\.to|amzn\.to|link\.amazon|search\.rakuten\.co\.jp)$/.test(u.hostname)&&!/^\/s\/?$/.test(u.pathname))out.add('url:'+u.href.replace(/\/$/,''));
  }catch{}
  const ids=new Set([...(Array.isArray(x.productIds)?x.productIds:[]),...revenueProductIds({...x,productUrl:url})].filter(v=>/^(asin|rakuten|jan):/.test(v)));
  if(/^[\w-]+:[\w-]+$/.test(x.code||''))ids.add('rakuten:'+x.code);
  if(/^\d{8}$|^\d{13}$/.test(x.jan||''))ids.add('jan:'+x.jan);
  for(const m of String(x.text||x.title||'').normalize('NFKC').matchAll(/JAN(?:コード)?[ ：:]*(\d{13})(?!\d)/gi))ids.add('jan:'+m[1]);
  if(![...ids].some(v=>[...ids].some(w=>v!==w&&v.split(':')[0]===w.split(':')[0])))for(const id of ids)out.add(id);
  if(title.length>=10){
   const photo=x.image||x.images?.[0];
   if(typeof photo==='string'&&/^https:/.test(photo))out.add('photo:'+title+':'+photo.replace(/\/media\/\d+\//,'/media/').split('?')[0]);
   if(x.maker||x.manufacturer)out.add('maker:'+(x.maker||x.manufacturer)+':'+title);
  }
  if(x.postId)out.add('post:'+x.postId);
  return [...out];
 }
 const phase=x=>(x.phase&&x.kind?x.phase+'|'+String(x.kind).replace(/^(登場|展開開始)$/,'発売'):x.phase)||String(x.title||'').match(/再入荷|再販|予約開始|予約再開|発売開始|販売再開/)?.[0]||'';
 let index=new Map();
 function rebuild(){
  index=new Map();for(const r of records.values())if(r.s==='posted'&&r.v)for(const k of r.v.keys||[])if(!index.has(k)||index.get(k).t<r.t)index.set(k,r);
  draw();
 }
 function mark(x,kind,origin){
  if(!x)return;
  const ids=keys(x),key=origin+'|'+(x.postId||x.identity||x.url||x.link||x.id||ids[0]||'');
  if(!ids.length&&key===origin+'|')return;
  put('posted',key,kind?{keys:ids,done:['done','used','posted'].includes(kind),phase:phase(x),date:String(x.date||'').slice(0,10)}:null);
  rebuild();document.dispatchEvent(new Event('sph-work-change'));
 }
 function match(x,since=0){
  if(!index.size||!x)return '';
  const ids=keys(x);
  for(const k of ids){
   const r=index.get(k);if(!r||r.t<=since||Date.now()-r.t>(r.v.done?30:7)*86400000)continue;
   if(ids.some(i=>/^(jan|asin|rakuten):/.test(i)&&r.v.keys.some(j=>j.split(':')[0]===i.split(':')[0]&&i!==j)))continue;
   if(phase(x)&&(phase(x)!==r.v.phase||(x.date&&String(x.date).slice(0,10)>r.v.date)))continue;
   return r.v.done?'done':'skip';
  }return '';
 }
 async function request(rows){
  const {url,key}=cloudSettings();
  const res=await fetch(new URL('daily-pipeline.php?action=workspace',url),{method:rows?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+key},body:rows?JSON.stringify(rows):undefined,signal:AbortSignal.timeout(25000)});
  if(!res.ok)throw Error(String(res.status));
  const d=await res.json();if(!d.ok||(!rows&&!Array.isArray(d.rows)))throw Error('同期応答');return d;
 }
 async function sync(){
  if(!booted||active)return;
  if(!cloudConfigured()){status('端末保存・同期キー未設定');return}
  active=true;let changed=!applied;
  try{
   const remote=(await request()).rows;
   const incoming=[];
   for(const r of remote){
    const id=code(r.s,r.k),old=records.get(id);
    if(!old||r.t>old.t||(r.t===old.t&&!equal(r.v,old.v))){records.set(id,r);incoming.push(r);changed=true}
    if(r.t>=(old?.t||0))dirty.delete(id);
   }
   disk(incoming);
   if(changed){
    for(const [s,key] of Object.entries(stores)){
     const next=merge(s,read(key));
     if(!equal(read(key),next))try{localStorage.setItem(key,JSON.stringify(next))}catch{status('端末の空き容量を確認してください')}
     cache.set(s,next);
    }
    rebuild();
    for(const fn of Object.values(adapters))await fn();
    applied=true;
    document.dispatchEvent(new Event('sph-work-sync'));
   }
   let batch=[],size=0;
   async function send(){
    if(!batch.length)return;
    await request(batch);
    for(const r of batch)if(records.get(code(r.s,r.k))===r)dirty.delete(code(r.s,r.k));
    batch=[];size=0;
   }
   for(const id of [...dirty]){
    const r=records.get(id),n=new Blob([JSON.stringify(r)]).size;
    if(batch.length>=80||size+n>1200000)await send();
    batch.push(r);size+=n;
   }
   await send();
   const button=document.getElementById('workState');if(button)button.title='同期対象 '+records.size+'件（解除記録を含む）';
   status(dirty.size?'保存待ち '+dirty.size+'件':'ロリポップ同期済み '+new Date().toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'}));
  }catch(e){status('同期未完了・再試行 '+(e.message||'').slice(0,28))}
  finally{active=false}
 }
 async function init(){
  try{
   db=await new Promise((ok,no)=>{const q=indexedDB.open('sphWorkCache1',1);q.onupgradeneeded=()=>q.result.createObjectStore('rows');q.onsuccess=()=>ok(q.result);q.onerror=no});
   const rows=await new Promise((ok,no)=>{const q=db.transaction('rows').objectStore('rows').getAll();q.onsuccess=()=>ok(q.result);q.onerror=no});
   for(const r of rows){const id=code(r.s,r.k);if(!records.has(id)||records.get(id).t<r.t){records.set(id,r);dirty.add(id)}}
  }catch{}
  for(const [s,k] of Object.entries(stores)){const o=read(k);seed(s,o);cache.set(s,o)}
  try{await dailyPostStorage.exportWork()}catch{}
  seed('news',read('sanrioNewsMarks'));seed('used',read('sphLovelyDiscoveryV1').hidden);
  booted=true;rebuild();await sync();
 }
 for(const [s,k] of Object.entries(stores))cache.set(s,read(k));
 document.addEventListener('DOMContentLoaded',init);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden||dirty.size)sync()});
 setInterval(()=>{if(!document.hidden)sync()},90000);
 function row(box,title,detail,fn){
  const article=document.createElement('div'),name=document.createElement('span'),meta=document.createElement('small'),button=document.createElement('button');
  article.className='workRow';name.textContent=title;meta.textContent=detail;name.append(meta);button.className='small-btn';button.type='button';button.textContent='投稿準備';button.onclick=fn;article.append(name,button);box.append(article);
 }
 let repaint;
 function refresh(){clearTimeout(repaint);repaint=setTimeout(()=>{document.dispatchEvent(new Event('sph-work-refresh'))},240)}
 document.addEventListener('sph-work-change',refresh);document.addEventListener('sph-work-sync',refresh);
 document.getElementById('workState')?.addEventListener('click',sync);
 document.getElementById('workQuick')?.addEventListener('click',e=>{
  const key=e.target.dataset.workGo;if(!key)return;const dest=document.getElementById(key);if(!dest)return;
  const section=dest.closest('details');if(section){if(section.hidden){e.target.textContent='該当なし';return}section.open=true}
  (section||dest).scrollIntoView({block:'center'});
 });
 return {saveMap,loadMap,row,sync,put,seed,map,merge,values,match,mark,capture,keys,adapters};
})();
