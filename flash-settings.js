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
    el.textContent='監視の更新遅延を検知・再確認中';last=0;return monitor(true);
   }
   const rows=$('monitorChecks');rows.replaceChildren();
   for(const [key,c] of Object.entries(d.checks||{})){
    const p=document.createElement('p');
    p.textContent=(c.title||key)+' ｜ '+(key.startsWith('asin:')?'Amazon':'楽天')+' ｜ '+c.result+(c.at?' ・ '+new Date(c.at*1000).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'');
    rows.append(p);
   }
   $('monitorDetails').hidden=!rows.childElementCount;
   const t=new Date(d.checked*1000).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
   el.textContent='再入荷監視 '+(Date.now()-d.checked*1000>2700000?'更新遅延・':'')+t+' 確認時点｜自動候補 '+(d.auto||0)+'件・待ち '+d.waiting+'件'+(d.manual?'（商品ID・リンク要確認 '+d.manual+'件）':'')+(d.errors?'・確認または通知エラー '+d.errors+'件':'')+(!d.waiting?'｜「在庫切れ → 再入荷待ち」で登録':'')+(!d.devices?'｜通知未登録':'');
  }catch{el.textContent='再入荷監視の状態を取得できませんでした'}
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
