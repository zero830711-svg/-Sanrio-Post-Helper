(()=>{
 const panel=$('pushSettings'),hint=$('pushHint'),toggle=$('pushToggle'),test=$('pushTest');
 let registration,key,subscription,enabled=false;
 function showFlash(){
  setHomeView('today');$('flashRefresh').click();$('flashBox').scrollIntoView({block:'center'});
 }
 if(new URLSearchParams(location.search).has('flash'))setTimeout(showFlash,500);
 navigator.serviceWorker?.addEventListener('message',e=>{if(e.data==='show-flash')showFlash()});
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
 if(ios&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches){
  hint.textContent='Safariの共有から「ホーム画面に追加」し、追加したアイコンから開いてください。';return;
 }
 if(!navigator.serviceWorker||!window.PushManager||!window.Notification){
  hint.textContent='このブラウザでは通知を利用できません。';return;
 }
 async function api(action,sub){
  const token=cloudSettings().key;
  if(!token)throw Error('管理で同期キーを設定してから、ここを開き直してください。');
  const res=await fetch(new URL('flash-push.php?action='+action,DEFAULT_CLOUD_API_URL),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(sub||{}),signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error(res.status===401?'同期キーを確認してください。':'通知サーバーに接続できません。開き直して再試行してください。');
  return res.json();
 }
 function display(){
  toggle.hidden=false;test.hidden=!enabled;
  toggle.textContent=enabled?'通知をオフ':'通知をオン';
  hint.textContent=enabled?'速報通知はオンです。':'この端末で新しい速報を受け取ります。';
 }
 async function work(fn){
  toggle.disabled=test.disabled=true;
  try{await fn()}catch(e){hint.textContent=Notification.permission==='denied'?'端末の設定で通知を許可してください。':e.message}
  finally{toggle.disabled=test.disabled=false}
 }
 panel.ontoggle=()=>{
  if(!panel.open||toggle.disabled)return;
  work(async()=>{
   toggle.hidden=test.hidden=true;hint.textContent='通知設定を確認中…';
   key=(await api('key')).key;
   await navigator.serviceWorker.register('./flash-worker.js');
   registration=await navigator.serviceWorker.ready;
   subscription=await registration.pushManager.getSubscription();
   enabled=!!subscription&&(await api('status',subscription)).registered;
   display();
  });
 };
 toggle.onclick=()=>work(async()=>{
  if(enabled){
   await api('remove',subscription);enabled=false;display();
   await subscription.unsubscribe();subscription=null;
  }else{
   if(await Notification.requestPermission()!=='granted')throw Error('通知が許可されませんでした。');
   const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
   subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
   await api('subscribe',subscription);enabled=true;display();
  }
 });
 test.onclick=()=>work(async()=>{await api('test',subscription);hint.textContent='テスト送信を受け付けました。端末で通知を確認してください。'});
})();

// Private observation feed: price candidates are based on same product and offer,
// not on old X post prices. No notifications are sent for price-only changes.
window.sphPriceMonitor=(()=>{
 let events=[],renderRun=0,renderedSignature=null,activeRows=new Map();
 const valid=(e,now=Date.now())=>e&&typeof e.id==='string'&&/^(?:asin:[A-Z0-9]{10}|rakuten:[\w-]+:[\w.-]{2,80})$/.test(e.key||'')&&Number.isInteger(e.price)&&e.price>0&&Number.isInteger(e.oldPrice)&&e.oldPrice>e.price&&Number.isInteger(e.at)&&Number.isInteger(e.checkedAt)&&e.at<=e.checkedAt&&e.checkedAt*1000<=now+5000&&now-e.checkedAt*1000<6*3600000&&now-e.at*1000<86400000;
 const yen=n=>Number(n).toLocaleString('ja-JP')+'円';
 const store=e=>e.key.startsWith('asin:')?'Amazon':'楽天';
 const checked=e=>new Date(e.checkedAt*1000).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
 function rows(all,now=Date.now()){
  const byId=new Map((all||[]).map(x=>[String(x.id),x])),out=[],seen=new Set();
  for(const event of events){
   if(!valid(event,now)||seen.has(event.key)||seen.has(event.id))continue;
   const item=byId.get(event.id);
   if(!item||isCandidateExcluded(item)||todayOps.expiredSale(item)||['ended','waiting'].includes(todayOps.checkStatus(item).kind)||Date.parse(item.lastRepostedAt||'')>=event.at*1000||globalThis.sphWork?.match(item,event.at*1000))continue;
   const link=todayOps.exactPriceLink(item,event.key);
   if(!link)continue;
   seen.add(event.key);seen.add(event.id);
   out.push({item,event,link,label:store(event)+' '+yen(event.oldPrice)+' → '+yen(event.price)+'（'+checked(event)+'確認）'});
  }
  return out.slice(0,5);
 }
 function set(data){
  events=(Array.isArray(data?.priceDrops)?data.priceDrops:[]).filter(e=>valid(e)).sort((a,b)=>b.at-a.at||(b.oldPrice-b.price)-(a.oldPrice-a.price));
  void render();
 }
 function priceCopy(row){
  // The latest check time is explicit; readers still verify availability/price.
  let name=Array.from(todayOps.title(row.item).replace(/価格|セール|値下げ|[0-9,]+円|再入荷|新発売|大人気|好評|完売|限定|発売中/gu,'').trim().slice(0,48)||'サンリオグッズ');
  const draft=()=>['🎀💖 【サンリオグッズ 値下げ情報】 💖🎀',name.join(''),'🛍️ '+store(row.event)+'確認価格 '+yen(row.event.oldPrice)+' → '+yen(row.event.price),'🗓️ '+checked(row.event)+'確認・価格や在庫は変動します',row.link,'#サンリオ #pr'].join('\n\n');
  while(name.length>8&&todayOps.weighted(draft())>280)name.pop();
  return draft();
 }
 async function render(){
  const token=++renderRun;
  let box=document.getElementById('workPriceDrops');
  if(!box){const target=document.getElementById('workRestocks');if(!target)return;box=document.createElement('div');box.id='workPriceDrops';target.after(box);renderedSignature=null;}
  if(!events.length){activeRows.clear();if(renderedSignature!=='[]'||box.childElementCount){box.replaceChildren();box.hidden=true;renderedSignature='[]';document.getElementById('todayActionTop')?.reflow?.();}return;}
  const all=await dbGetAll().catch(()=>[]);
  if(token!==renderRun)return;
  const list=rows(all);
  activeRows=new Map(list.map(row=>[row.event.key,row]));
  // Routine sync and Today paints can overlap. Do not detach a copy button
  // if the actual offer, title, link and checked time did not change.
  const signature=JSON.stringify(list.map(row=>[row.item.id,todayOps.title(row.item),row.event,row.link,priceCopy(row)]));
  if(renderedSignature===signature)return;
  renderedSignature=signature;box.replaceChildren();box.hidden=!list.length;
  if(list.length){
   const heading=document.createElement('strong');heading.textContent='値下げ確認 '+list.length+'件';box.append(heading);
   for(const row of list){
    sphWork.row(box,todayOps.title(row.item),row.label+'・送料や条件は購入先で確認',()=>{const current=activeRows.get(row.event.key);if(current&&valid(current.event))showTodayDetail(current.item);});
    const card=box.lastElementChild;
    if(!card)continue;
    const copy=document.createElement('button');copy.type='button';copy.className='small-btn';copy.textContent='値下げ案をコピー';
    copy.onclick=e=>{
     const current=activeRows.get(row.event.key);
     if(!current||!valid(current.event)||globalThis.sphWork?.match(current.item,current.event.at*1000)||!events.some(x=>x.key===current.event.key&&x.price===current.event.price&&x.checkedAt===current.event.checkedAt)||todayOps.exactPriceLink(current.item,current.event.key)!==current.link){copy.textContent='情報を再確認してください';return;}
     copyTextFromClick(priceCopy(current),e.currentTarget,'値下げ案をコピーしました');
    };
    card.append(copy);
    globalThis.sphTodayBoard?.track(card,row.item,'price',{group:[row.item]});
   }
  }
  document.getElementById('todayActionTop')?.reflow?.();
 }
 document.addEventListener('sph-work-change',render);document.addEventListener('sph-work-sync',render);
 document.addEventListener('sph-today',render);
 return {set,rows,render};
})();
(()=>{
 let last=0;
 async function monitor(retry=false){
  const el=$('restockMonitor');
  if(!el||document.hidden||Date.now()-last<30000)return;
  if(!cloudConfigured()){el.textContent='再入荷監視にはクラウド同期が必要です';return}
  last=Date.now();
  try{
   const r=await fetch(new URL('restock.php',DEFAULT_CLOUD_API_URL),{method:retry===true?'POST':'GET',headers:{Authorization:'Bearer '+cloudSettings().key},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(85000)});
   const d=await r.json();
   if(!r.ok||!d.ok||!d.checked)throw Error();
   if(retry!==true&&Date.now()-d.checked*1000>2700000){
    sphPriceMonitor.set(null);todayOps.setMonitorChecks(null);el.textContent='監視の更新遅延を検知・再確認中';last=0;return monitor(true);
   }
   sphPriceMonitor.set(d);todayOps.setMonitorChecks(d);
   const rows=$('monitorChecks');rows.replaceChildren();
   for(const [key,c] of Object.entries(d.checks||{})){
    const p=document.createElement('p');
    p.textContent=(c.title||key)+' ｜ '+(key.startsWith('asin:')?'Amazon':'楽天')+' ｜ '+c.result+(c.at?' ・ '+new Date(c.at*1000).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'');
    rows.append(p);
   }
   $('monitorDetails').hidden=!rows.childElementCount;
   const t=new Date(d.checked*1000).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
   el.textContent='再入荷監視 '+(Date.now()-d.checked*1000>2700000?'更新遅延・':'')+t+' 確認時点｜自動候補 '+(d.auto||0)+'件・待ち '+d.waiting+'件・価格監視 '+(d.priceWatch||0)+'件'+(d.manual?'（商品ID・リンク要確認 '+d.manual+'件）':'')+(d.errors?'・確認または通知エラー '+d.errors+'件':'')+(!d.waiting?'｜「在庫切れ → 再入荷待ち」で登録':'')+(!d.devices?'｜通知未登録':'');
  }catch{sphPriceMonitor.set(null);todayOps.setMonitorChecks(null);el.textContent='再入荷監視の状態を取得できませんでした'}
 }
 async function openRestock(){
  if($('accountSanrio')?.getAttribute('aria-pressed')==='false')$('accountSanrio').click();
  setHomeView('today');
  const focus=[...$('todayModes').querySelectorAll('button')].find(b=>b.textContent==='今日のおすすめ');
  if(focus&&focus.getAttribute('aria-pressed')!=='true')focus.click();
  await globalThis.sphWork?.sync();
  await renderToday();
  $('restockMonitor')?.scrollIntoView({block:'center'});
 }
 document.addEventListener('sph-today',monitor);
 document.addEventListener('visibilitychange',monitor);
 setInterval(monitor,300000);
 setTimeout(monitor,1200);
 if(new URLSearchParams(location.search).has('restock'))setTimeout(openRestock,1200);
 navigator.serviceWorker?.addEventListener('message',e=>{if(e.data==='show-restock')openRestock()});
})();
