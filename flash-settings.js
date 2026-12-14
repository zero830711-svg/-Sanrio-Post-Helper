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
