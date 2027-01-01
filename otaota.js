(()=>{
 const $=id=>document.getElementById(id), storage='otaotaNewsV1', choice='otaotaAccountV1';
 let saved={};try{saved=JSON.parse(localStorage.getItem(storage)||'{}')||{}}catch(_){} const sourceLabels={market:'ちいかわマーケット',list:'PR TIMES',bandai:'バンダイ',takara:'タカラトミーアーツ',info:'ちいかわインフォ',kitan:'キタンクラブ',amiami:'あみあみ',ensky:'エンスカイ',seven:'セブン‐イレブン',movie:'映画ちいかわ公式',chiikawapark:'ちいかわパーク',mogumogu:'ちいかわもぐもぐ本舗',namco:'ナムコ',taito:'タイトー',lawson:'ローソン',family:'ファミリーマート',bakery:'ちいかわベーカリー',ccp:'シー・シー・ピー',talking_odm:'Talking ODM',anymy:'エニマイくじ',furyu:'フリュープライズ',gourmandise:'グルマンディーズ',gashaonline:'ガシャポンオンライン',stale:'STALE（ガチャ予約）',shindaikin:'シンダイキン（ガチャ卸）',bandai_capsule:'バンダイ公式ガチャ',parade_caps:'パレード公式ガチャ',parade_prize:'パレード公式プライズ',chiikawaland:'ちいかわらんど',marui_events:'マルイ催事',tokyo_bangai:'東京駅一番街',abema_market:'ちいかわクリスマスマーケット',yz_goods:'YZ STORE（9090）',gigo:'GiGO',sega:'セガプラザ',takashimaya_kyoto:'京都高島屋',sogo_omiya:'そごう大宮店',shobido:'粧美堂',sunstar:'サンスター文具',lec:'レック',yamaka:'山加商店',morishita:'モリシタ',ckrestaurant:'ちいかわレストラン',ramenbuta:'ちいかわラーメン豚',suizokukan:'ちいかわ水族館',marimo:'マリモクラフト',kamio:'カミオジャパン',smallplanet:'スモール・プラネット',marushin:'丸眞',osk:'オーエスケー',beverly:'ビバリー',tamadenco:'多摩電子工業',sunarrow:'サン・アロー',skater:'スケーター',bushiroad:'ブシロード',agatsuma:'アガツマ',epoch:'エポック社',maxfactory:'マックスファクトリー',heart:'ハート',marumiya:'丸美屋',dreams:'ドリームズ'}, extraActions=['info','kitan','amiami','ensky','seven','movie','chiikawapark','mogumogu','namco','taito','lawson','family','bakery','ccp','talking_odm','anymy','furyu','gourmandise','gashaonline','stale','shindaikin','bandai_capsule','parade_caps','parade_prize','chiikawaland','marui_events','tokyo_bangai','abema_market','yz_goods','gigo','sega','takashimaya_kyoto','sogo_omiya','shobido','sunstar','lec','yamaka','morishita','ckrestaurant','ramenbuta','suizokukan','marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco','sunarrow','skater','bushiroad','agatsuma','epoch','maxfactory','heart','marumiya','dreams'], sourceActions=Object.keys(sourceLabels);let daily=[],weekly=[],dailyPending=false,dailyFailed=false,dailyChecked=0,dailyAsOf='',sourceCache={},sourceStatus={},sourcePending={},extraPending=null,started=false,selected=null,filter='all',sourceFilter='any',limit=3,detailSeq=0,photoUrls=[],photoOrder=[],photoFiles={},photoErrors={},collageFiles=[],collageKey="",collagePending="",collageFailed="",collageSize=0,collageCompact=false,previewUrls=[],remotePhotoIndex=[],photoWaiting=false;
 const officialCapsule=item=>['bandai_capsule','parade_caps'].includes(item.extraSource);
 const capsuleTiming=item=>officialCapsule(item)?(item.dateFacts?.release||item.dateFacts?.appearance):item.expectedArrival;
 const advanceSources=['bandai_capsule','parade_caps','gashaonline','stale','shindaikin'];let advanceLimit=3;
 let photoSelectionUnresolved=false,savedMarkIndex=null,journalIndex=null,seriesPhotoExcluded=new Set(),photoReviewOnly=false;
 const rescueKey=storage+'Rescue',initialRaw=(()=>{try{return localStorage.getItem(storage)}catch{return null}})();
 let draftRevision=0,rescueActive=false,durableData=initialRaw,pendingData=null,saveState=initialRaw?'local':'none',rescueQueue=Promise.resolve(),pendingDraftSave=Promise.resolve(true),warnOnDraftFailure=false;
 const saveLabels={none:'下書き未作成',local:'保存済み（端末）',idb:'保存済み（予備領域）',pending:'保存中…',temporary:'一時保存のみ（要コピー）',failed:'未保存（要コピー）'};
 function draftNotice(state,detail=''){
  saveState=state;const message=saveLabels[state]+(detail?' ・ '+detail:'');
  for(const id of ['otaSaveNotice','otaDraftSaveBadge','otaBrowseSaveState','otaReadySave']){
   const box=$(id);if(!box)continue;box.textContent=message;box.dataset.state=state;
  }
  if(['local','idb'].includes(state)){
   warnOnDraftFailure=false;
   if($('otaPostingStatus')?.hasAttribute('data-save-warning'))postingNotice('');
  }else if(['temporary','failed'].includes(state)&&warnOnDraftFailure&&!selected){
   postingNotice('下書きはまだ端末に確実に保存できていません。「下書きの続き」から本文・返信・リンクをコピーしてください。',null,true);
  }
 }
 const rescueDb=new Promise(resolve=>{
  try{const req=indexedDB.open('chiikawaDraftRescue',1);
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('drafts'))req.result.createObjectStore('drafts')};
   req.onsuccess=()=>resolve(req.result);req.onerror=req.onblocked=()=>resolve(null);
  }catch{resolve(null)}
 });
 const deadline=(promise,ms)=>new Promise(resolve=>{
  const timer=setTimeout(()=>resolve(null),ms);Promise.resolve(promise).then(v=>{clearTimeout(timer);resolve(v)},()=>{clearTimeout(timer);resolve(null)});
 });
 function validRescue(record){
  if(!record||record.base!==initialRaw||typeof record.data!=='string')return false;
  try{const obj=JSON.parse(record.data);return obj&&typeof obj==='object'&&!Array.isArray(obj)}catch{return false}
 }
 let sessionRecord;
 try{sessionRecord=JSON.parse(sessionStorage.getItem(rescueKey)||'null')}catch{}
 const rescueReady=(async()=>{
  const dbRecord=await deadline(rescueDb.then(db=>db?new Promise(resolve=>{
   const read=db.transaction('drafts').objectStore('drafts').get(storage);
   read.onsuccess=()=>resolve(read.result);read.onerror=()=>resolve(null);
  }):null),2500);
  if(draftRevision||selected)return;
  const dbValid=validRescue(dbRecord),sessionValid=validRescue(sessionRecord);
  const fromDb=dbValid&&(!sessionValid||(dbRecord.at||0)>=(sessionRecord.at||0)),record=fromDb?dbRecord:sessionValid?sessionRecord:null;
  if(record){
   saved=JSON.parse(record.data);rescueActive=true;savedMarkIndex=null;
   if(fromDb){durableData=record.data;draftNotice('idb','退避した下書きを復元しました。');}
   else{draftNotice('temporary','退避した下書きを復元しました。');persist();}
  }else draftNotice(initialRaw?'local':'none');
 })();
 function finishDraftWrite(rev,data,state,temporary=false){
  if(rev!==draftRevision)return false;pendingData=null;
  if(state==='idb'){
   durableData=data;rescueActive=true;
   try{sessionStorage.removeItem(rescueKey)}catch{}
   draftNotice('idb');
   return true;
  }
  draftNotice(temporary?'temporary':'failed','本文・返信・リンクをコピーしてください。');
  return false;
 }
 const persist=()=>{
  savedMarkIndex=null;let data;try{data=JSON.stringify(saved)}catch{draftNotice('failed','本文・返信・リンクをコピーしてください。');return false}
  if(data===durableData&&!pendingData&&['local','idb'].includes(saveState))return true;
  if(data===pendingData&&saveState==='pending')return false;
  const rev=++draftRevision;
  // Do not delete any previously saved drafts or unrelated storage to make room.
  try{
   localStorage.setItem(storage,data);durableData=data;pendingData=null;
   if(rescueActive){rescueActive=false;try{sessionStorage.removeItem(rescueKey)}catch{}
    // Serialize deletion after older writes; never delete a newer backup.
    rescueQueue=rescueQueue.catch(()=>{}).then(async()=>{const db=await deadline(rescueDb,2500);if(db&&rev===draftRevision&&saveState==='local')await new Promise(resolve=>{
     const tx=db.transaction('drafts','readwrite');tx.oncomplete=tx.onabort=tx.onerror=()=>resolve();tx.objectStore('drafts').delete(storage);
    });});
   }
   draftNotice('local');pendingDraftSave=Promise.resolve(true);return true;
  }catch{}
  rescueActive=true;pendingData=data;
  let base=null;try{base=localStorage.getItem(storage)}catch{}
  const record={base,data,at:Date.now()};let temporary=false;
  try{sessionStorage.setItem(rescueKey,JSON.stringify(record));temporary=true}catch{}
  draftNotice('pending');
  const write=rescueQueue.catch(()=>{}).then(async()=>{
   if(rev!==draftRevision)return false;
   const db=await deadline(rescueDb,2500);if(!db)return finishDraftWrite(rev,data,'failed',temporary);
   if(rev!==draftRevision)return false;
   const committed=await new Promise(resolve=>{
    try{const tx=db.transaction('drafts','readwrite');const timer=setTimeout(()=>{try{tx.abort()}catch{}resolve(false)},3500);const done=ok=>{clearTimeout(timer);resolve(ok)};tx.onabort=tx.onerror=()=>done(false);tx.oncomplete=()=>done(true);tx.objectStore('drafts').put(record,storage)}catch{resolve(false)}
   });
   return finishDraftWrite(rev,data,committed?'idb':'failed',temporary);
  }).catch(()=>finishDraftWrite(rev,data,'failed',temporary));
  rescueQueue=write;pendingDraftSave=write;return false;
 };
 async function ensureDraftSaved(){
  if(selected)save();
  else if(saveState==='temporary'||saveState==='failed')persist();
  if(saveState==='pending')await deadline(pendingDraftSave,3500);
  return ['local','idb','none'].includes(saveState);
 }
 window.chiikawaBeforeUpdate=async()=>{
  await rescueReady;
  if(await ensureDraftSaved())return true;
  const message='下書きの保存がまだ確認できません。更新せず、本文・返信・リンクをコピーしてください。';
  if(!$('otaPanel').hidden){
   $('otaEditorStatus').textContent=message;warnOnDraftFailure=true;
   postingNotice(message,null,true);
  }else window.alert(message);
  return false;
 };
 // Save posting status separately: a full draft, including all of its photos, is not needed.
 const postingStorage='otaotaPostingV1';
 let posting=Object.create(null),postingReady=false,postingLocked=false,postingDbPromise,postingNoticeTimer;
 function postingArray(value){
  try{const a=JSON.parse(value||'[]');return Array.isArray(a)?a:[];}catch(_){return [];}
 }
 function mergePosting(entries){
  for(const e of entries||[]){
   if(!e||typeof e.id!=='string'||!e.id.startsWith('https://')||!Array.isArray(e.keys)||!['done','skip','clear'].includes(e.state)||!Number.isFinite(e.time))continue;
   if(!posting[e.id]||posting[e.id].time<=e.time){posting[e.id]=e;journalIndex=null;}
  }
 }
 function importLocalPosting(){try{mergePosting(postingArray(localStorage.getItem(postingStorage)));}catch(_){}}
 function postingDb(){
  if(!postingDbPromise)postingDbPromise=new Promise((resolve,reject)=>{
   const request=indexedDB.open('otaotaPostingJournal',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('marks',{keyPath:'id'});
   request.onsuccess=()=>resolve(request.result);
   request.onerror=request.onblocked=()=>reject(request.error||Error('Posting store unavailable'));
  });
  return postingDbPromise;
 }
 async function readPostingDb(){
  const db=await postingDb();
  return new Promise((resolve,reject)=>{
   const request=db.transaction('marks').objectStore('marks').getAll();
   request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
 }
 async function writePostingDb(entries){
  const db=await postingDb();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('marks','readwrite'),store=tx.objectStore('marks');
   for(const entry of entries){
    const req=store.get(entry.id);
    req.onsuccess=()=>{if(!req.result||req.result.time<=entry.time)store.put(entry);};
   }
   tx.oncomplete=()=>resolve(true);tx.onabort=tx.onerror=()=>reject(tx.error);
  });
 }
 const postingWithin=(promise,ms)=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Posting store timed out')),ms);
  Promise.resolve(promise).then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)});
 });
 let historyQueue=Promise.resolve(),historyRemoteLoaded=false;
 async function remoteHistory(entries=null){
  const a=api('list'),u=new URL(a.url);u.pathname=u.pathname.replace(/\/otaota\.php$/,'/chiikawa-collect.php');u.search='?source=history';
  const r=await fetch(u,{method:entries?'POST':'GET',headers:{Authorization:'Bearer '+a.key,...(entries?{'Content-Type':'application/json'}:{})},...(entries?{body:JSON.stringify(entries)}:{}),cache:'no-store',signal:AbortSignal.timeout(8000)});
  const d=await r.json();if(!r.ok||!d.ok)throw Error('history unavailable');return d;
 }
 function backupPosting(entries){
  if(!cloudSettings().key||!entries.length)return Promise.resolve(false);
  historyQueue=historyQueue.catch(()=>{}).then(async()=>{
   for(let offset=0;offset<entries.length;offset+=50)await remoteHistory(entries.slice(offset,offset+50));
   return true;
  }).catch(()=>false);return historyQueue;
 }
 async function loadRemoteHistory(){
  if(!cloudSettings().key)return;
  try{const d=await remoteHistory();if(!Array.isArray(d.entries))return;
   mergePosting(d.entries);writePostingDb(d.entries).catch(()=>{});historyRemoteLoaded=true;
   if(postingReady)render();
   // Back up old local marks only; server merge uses timestamps to preserve newer changes.
   backupPosting(Object.values(posting));
  }catch{}
 }
 function postingNotice(message,undo,saveWarning=false){
  const box=$('otaPostingStatus');clearTimeout(postingNoticeTimer);
  box.replaceChildren(document.createTextNode(message));box.hidden=!message;
  box.classList.toggle('ota-posting-toast',!!undo||saveWarning);
  box.toggleAttribute('data-save-warning',saveWarning);
  if(undo){
   const button=element('button','直前の記録を戻す');button.type='button';button.className='small-btn ota-posting-undo';
   button.onclick=async()=>{
    if(button.disabled||box.hidden||postingLocked||!$('otaBrowse').matches(':not([hidden])'))return;
    button.disabled=true;postingLocked=true;$('forceLatest').disabled=true;
    try{
     importLocalPosting();
     const isLatest=undo.entries.every(entry=>{
      const current=posting[entry.id];
      return current?.time===entry.time&&current.state===entry.state&&
       !journalMatches(current.item).some(other=>other.time>entry.time&&!undo.entries.some(x=>x.id===other.id&&x.time===other.time&&x.state===other.state));
     });
     if(!isLatest){postingNotice('投稿状況が変わったため、戻していません。');return;}
     if(!await savePosting(undo.members,'clear')){
      box.firstChild.textContent='戻せませんでした。もう一度お試しください。';button.disabled=false;return;
     }
     for(const key of undo.draftKeys)if(saved[key]?.state===undo.state)delete saved[key].state;
     persist();const stored=await ensureDraftSaved();for(const m of undo.members)if(m.dotResearch)await window.sphDotResearch.reviewCandidate(m.dotResearch.id,'new','chiikawa').catch(()=>{});render();
     postingNotice('未投稿に戻しました。'+(stored?'本文と選んだ写真はそのままです。':'下書きの保存は確認できませんでした。')+'Xの投稿は変更していません。');
    }finally{postingLocked=false;$('forceLatest').disabled=false;}
   };
   box.append(' ',button);
  }
  if(undo||saveWarning){
   const dismiss=element('button','閉じる');dismiss.type='button';dismiss.className='small-btn ota-posting-dismiss';
   dismiss.onclick=()=>postingNotice('');box.append(' ',dismiss);
  }
  if(message&&!saveWarning)postingNoticeTimer=setTimeout(()=>{box.hidden=true;},undo?20000:6500);
 }
 importLocalPosting();
 window.addEventListener('storage',e=>{if(e.key===postingStorage){mergePosting(postingArray(e.newValue));if(postingReady)render();}});
 function switchAccount(ota){$('accountApp').classList.toggle('ota-active',ota);$('otaPanel').hidden=!ota;$('otaHeader').hidden=!ota;$('otaTabs').hidden=!ota;$('accountSanrio').setAttribute('aria-pressed',String(!ota));$('accountOta').setAttribute('aria-pressed',String(ota));try{localStorage.setItem(choice,ota?'ota':'sanrio')}catch(_){} }
 $('accountSanrio').onclick=()=>switchAccount(false);$('accountOta').onclick=()=>{switchAccount(true);startNews()};try{switchAccount(localStorage.getItem(choice)==='ota')}catch(_){}
 function api(action){const s=cloudSettings();if(!s.key)throw Error('Sanrio画面の「データ・更新情報」で同期キーを設定してください。');const u=new URL((s.url||DEFAULT_CLOUD_API_URL).replace(/\/api[0-9]*\.php(?:\?.*)?$/,'/otaota.php'));u.searchParams.set('action',action);return {url:u.toString(),key:s.key};}
 async function request(action,body){const a=api(action),r=await fetch(a.url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+a.key,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',signal:AbortSignal.timeout(body?.shop?125000:body?80000:30000)}),d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'取得できませんでした。');return d;}
 function element(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
 function dateLabel(value){if(!value)return '日付未取得';const d=new Date(value);return Number.isNaN(d.getTime())?value:'発表 '+new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric'}).format(d);}
 function otaRelevant(item){if(item?.extraSource==='overseas')return !!(item.overseasRegion&&item.overseasIdentity&&item.otaTopic==='chiikawa');let title=String(item.title||'').normalize('NFKC');if(['namco','taito','gigo','sega'].includes(item.extraSource))title=title.replace(/ゲームセンター/gu,'');return (/ちいかわ|chiikawa/i.test(title)||item.otaTopic==='chiikawa')&&!/サンリオ|sanrio|ハローキティ|hello\s*kitty|マイメロ|クロミ|kuromi|シナモロール|シナモンロール|cinnamoroll|ポムポムプリン|ポチャッコ|ハンギョドン|けろけろけろっぴ|タキシードサム|バッドばつ丸|リトルツインスターズ|キキララ|ウサハナ|こぎみゅん|ぐでたま|あひるのペックル|チャーミーキティ|マロンクリーム|マイスウィートピアノ|ぼんぼんりぼん|ジュエルペット|リトルフォレストフェロォ|シナモン|リルリルフェアリル|シュガーバニーズ|ウィッシュミーメル|まるもふびより|ゴロピカドン|マイスウィートピアノ/i.test(title)&&!/ゲーム|game|ゲーミング|eスポーツ|esports|playstation|プレイステーション|nintendo\s*switch|ニンテンドースイッチ|steam|アプリゲーム|スマホゲーム|ソーシャルゲーム|ソシャゲ|tekken|鉄拳|仮面ライダー|kamen\s*rider|ノーゲーム[・\s]*ノーライフ/i.test(title);}
 function similarTitle(a,b){const norm=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');a=norm(a);b=norm(b);if(a.length<10||b.length<10)return false;if(a===b)return true;if(Math.min(a.length,b.length)/Math.max(a.length,b.length)<0.7)return false;const grams=t=>new Set(Array.from({length:t.length-2},(_,i)=>t.slice(i,i+3)));const x=grams(a),y=grams(b);let common=0;for(const g of x)if(y.has(g))common++;return common/Math.max(x.size,y.size)>=0.8;}
 function marketImage(u){return /^https:\/\/cdn\.shopify\.com\/s\/files\/1\/0626\/7142\/1681\/(?:files|products)\/[A-Za-z0-9_.%-]+\.(?:png|jpe?g|webp)(?:\?v=[0-9]+)?$/i.test(u||'')?u:''}
 function marketCollectionDay(item){
  const date=exactDay(item?.dateFacts?.release);
  return item?.market&&marketProductUrl.test(item.url||'')&&date&&item.releaseCollection==='https://chiikawamarket.jp/collections/'+date.replace(/-/g,'')?date:'';
 }
 function marketFacts(item){
  const raw=String(item.title||'').normalize('NFKC').replace(/〖/g,'【').replace(/〗/g,'】');
  let reservation='',release='';
  const blocks=[...raw.matchAll(/【([^】]+)】/gu)];
  for(const block of blocks){
   for(const m of block[1].matchAll(/(20[0-9]{2})年([0-9]{1,2})月([0-9]{1,2})日\s*(先行予約|予約開始|発売予定|発売)(?=$|[・、。\s])/gu)){
    const y=+m[1],mo=+m[2],d=+m[3],t=new Date(Date.UTC(y,mo-1,d));
    if(t.getUTCFullYear()!==y||t.getUTCMonth()!==mo-1||t.getUTCDate()!==d)continue;
    const date=y+'年'+mo+'月'+d+'日';
    if(m[4].includes('予約'))reservation=reservation||m[4]+'：'+date;
    else release=release||(m[4]==='発売予定'?'発売予定':'発売日')+'：'+date;
   }
  }
  const collectionDay=marketCollectionDay(item);
  if(collectionDay&&!release)release='発売予定：'+Number(collectionDay.slice(0,4))+'年'+Number(collectionDay.slice(5,7))+'月'+Number(collectionDay.slice(8,10))+'日';
  const name=raw.replace(/^【(?:予約(?:・数量限定)?|受注生産)】\s*/u,'').replace(/【[^】]*20[0-9]{2}年[^】]*(?:先行予約|予約開始|発売)[^】]*】/gu,'').trim();
  return {name,reservation,release,price:/^[0-9]{1,3}(?:,[0-9]{3})*円$/.test(item.price||'')?'公式掲載価格：'+item.price:''};
 }
 async function marketPhoto(url,index){
  if(!marketImage(url))throw Error('公式写真を確認できませんでした。');
  const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok||Number(response.headers.get('Content-Length'))>6000000)throw Error('写真を取得できませんでした。');
  const blob=await response.blob();const format={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[blob.type];
  if(!format||!blob.size||blob.size>6000000)throw Error('写真形式または容量を確認してください。');
  return new File([blob],'chiikawa-photo-'+(index+1)+'.'+format,{type:blob.type});
 }
 function itemMeta(item){const date=item.market?'公式掲載 '+(dateLabel(item.date).replace(/^発表 /,'')):dateLabel(item.date);return [item.source||'PR TIMES',item.market?date:item.schedule||date,item.market?item.schedule:'',item.price].filter(Boolean).join(' ・ ');}
 const marketProductUrl=/^https:\/\/chiikawamarket\.jp\/products\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
 const seriesChars='ちいかわ|ハチワレ|うさぎ|モモンガ|くりまんじゅう|ラッコ|シーサー|古本屋|トリオ|DAILY LIFE';
 const seriesSimple=new RegExp('^ちいかわ ((?:ラバーストラップキーホルダー|ホイップデコミラー|ふわふわヘアバンド|アニメ『ちいかわ』 ウエットティシュケース|アニメ『ちいかわ』 ウエットティシュのフタ))\\(('+seriesChars+')\\)$','u');
 const seriesClothes=new RegExp('^ちいかわ (Tシャツ|ハーフジップスウェット|ミニリュック) ('+seriesChars+') \\(([^()]+シリーズ)\\) (.+)$','u');
 const seriesCycle=new RegExp('^ちいかわ ちいプラ ('+seriesChars+')と自転車$','u');
 function seriesMatch(item){
  if(!item?.market||item.source!=='ちいかわマーケット'||!marketProductUrl.test(item.url||''))return null;
  const day=(item.date||'').slice(0,10);if(!/^20\d{2}-\d{2}-\d{2}$/.test(day))return null;
  const info=marketFacts(item),raw=info.name.replace(/\s+/gu,' ').trim();
  let title='',member='',m;
  if((m=seriesSimple.exec(raw.replace(/ \(/g,'(')))){title='ちいかわ '+m[1];member=m[2];}
  else if((m=seriesClothes.exec(raw.replace(/\s*\(/g,' (').replace(/\)\s*/g,') ')))){title='ちいかわ '+m[1]+'（'+m[3]+'）';member=m[2]+'・'+m[4];}
  else if((m=seriesCycle.exec(raw))){title='ちいかわ ちいプラ 自転車';member=m[1];}
  else return null;
  return {id:'series:'+day+':'+title+':'+info.reservation+':'+info.release,title,member};
 }
 const seriesKey=item=>item?.dotResearch?.id?'dot-research:'+item.dotResearch.id:item?.chiReminder||item?.shopRound||item?.seriesId||item?.url;
 function validJan(item){
  const s=String(item?.verifiedJan||(item?.market?item.officialProductCode:'')||'');
  if(!/^\d{13}$/.test(s)||s==='0000000000000')return '';
  let sum=0;for(let i=0;i<12;i++)sum+=Number(s[i])*(i%2?3:1);
  return (10-sum%10)%10===Number(s[12])?s:'';
 }
 function candidateUrl(item){
  try{
   const u=new URL(item?.url||'');
   if(u.protocol!=='https:'||u.username||u.password)return '';
   if(!(item?.dotResearch&&/^#sph-dot-[a-f0-9]{64}$/.test(u.hash))&&!(item?.extraSource==='movie'&&u.origin==='https://chiikawa.toho-movie.jp'&&u.pathname==='/specialitem.html'&&/^#item(?:0[1-9]|[1-9][0-9])$/.test(u.hash)))u.hash='';for(const key of Array.from(u.searchParams.keys()))if(/^utm_/i.test(key))u.searchParams.delete(key);
   return u.href;
  }catch(_){return '';}
 }
 const gummyBrandUrl='https://www.bandai.co.jp/candy/products/2026/4570117933547000.html';
 const gummyRetailUrl='https://www.family.co.jp/goods/charakuji/4754152.html';
 // Same official product, independently cross-checked on each listed
 // retailer page by item name, design/variants and product imagery.
 const verifiedPrizes=[
  ['confirmed:parade-p261207','ちいかわ おかおBIGシリコンポーチ',[
   ['namco','P15716'],['taito','0480548310'],['gigo','k0g305130'],['parade_prize','p261207']]],
  ['confirmed:parade-namco-p15702','ちいかわ シーサー超BIGぬいぐるみ',[
   ['namco','P15702'],['taito','0480548110'],['gigo','k0u313256'],['parade_prize','p261205']]],
  ['confirmed:parade-namco-p15708','ちいかわ ふわふわクッション',[
   ['namco','P15708'],['taito','0480548010'],['gigo','k0w316057'],['parade_prize','p261204']]],
  ['confirmed:sega-d123541','ちいかわ プレミアムドームクッション‐ラッコ&古本屋‐',[
   ['sega','D123541'],['gigo','k0w316139']]]
 ];
 const officialPrizeOrigins={
  namco:['https://bandainamco-am.co.jp/game_center/prize/detail.html?prize='],
  taito:['https://www.taito.co.jp/prize/','https://taito.co.jp/prize/'],
  gigo:['https://www.gigo.co.jp/prizes/'],
  sega:['https://segaplaza.jp/prize/'],
  parade_prize:['https://www.parade-inc.net/products/']
 };
 const prizeTitle=s=>String(s||'').normalize('NFKC').replace(/\s+/gu,'').replace(/[‐‑–−]/gu,'-');
 const officialPrizeListings=new Map(verifiedPrizes.flatMap(([key,title,members])=>
  members.flatMap(([site,id])=>officialPrizeOrigins[site].map(origin=>[
   origin+id+(site==='sega'?'/':''),{key,title:prizeTitle(title),source:sourceLabels[site]}
  ]))
 ));
 function prizeIdentity(item){
  const match=officialPrizeListings.get(candidateUrl(item));
  return match&&item.source===match.source&&prizeTitle(item.title)===match.title?match.key:'';
 }
 function verifiedProductIdentity(item){
  const prize=prizeIdentity(item);if(prize)return prize;
  const jan=validJan(item);if(jan)return 'jan:'+jan;
  const url=candidateUrl(item);
  if(url===gummyBrandUrl||(url===gummyRetailUrl&&item.title==='アニメちいかわ ヤーッ!!グミ'))return 'confirmed:gummy-20261221';
  if(['https://www.sogo-seibu.jp/omiya/topics/chiikawa-2612', 'https://prtimes.jp/main/html/rd/p/000002578.000031382.html', 'https://chiikawa-info.jp/p26/pus_sgom/index.html'].includes(url))return 'confirmed:sogo-omiya-popup-202612';
  if(['https://www.0101.co.jp/078/event/detail.html?article_seq=146259&article_type=sto','https://chiikawa-info.jp/p26/pus_mfmg/index.html'].includes(url))return 'confirmed:marui-mizonokuchi-popup-202612';
  if(['https://www.takashimaya.co.jp/kyoto/departmentstore/topics/13_1_20261210113307/?category=event-campaign', 'https://chiikawa-info.jp/p26/pus_ktsc/index.html'].includes(url))return 'confirmed:takashimaya-kyoto-popup-202612';
  return '';
 }
 function candidateKeys(item){
  if(item?.extraSource==='overseas'&&item.overseasIdentity)return ['overseas:'+item.overseasRegion+':'+item.overseasIdentity];
  const keys=[],url=candidateUrl(item),identity=verifiedProductIdentity(item);
  if(item?.dotResearch?.id)keys.push('dot-research:'+item.dotResearch.id);
  if(url)keys.push('url:'+url);
  if(identity)keys.push(identity);
  // Market product URL suffixes can differ for a reservation listing. Restrict this alias
  // to the same official shop and a checksum-valid product handle; it is never a cross-site JAN.
  const marketId=item?.market&&url.match(/^https:\/\/chiikawamarket\.jp\/products\/(\d{13})(?:-\d+)?$/)?.[1];
  if(marketId&&validJan({verifiedJan:marketId}))keys.push('market:'+marketId);
  if(typeof item?.dailyKey==='string'&&/^[a-z0-9:_-]{1,100}$/i.test(item.dailyKey))keys.push('daily:'+item.dailyKey);
  return keys;
 }
 function sameIdentity(a,b){
  if(!a||!b)return false;
  const keys=candidateKeys(a);return candidateKeys(b).some(key=>keys.includes(key));
 }
 // Index by the same trusted keys used previously. Rebuild only when the
 // saved posting state changes, rather than scanning the history per candidate.
 function getJournalIndex(){
  if(journalIndex)return journalIndex;
  const byKey=new Map(),order=new Map();
  for(const entry of Object.values(posting)){
   order.set(entry,order.size);
   const keys=new Set(entry.keys),prize=prizeIdentity(entry.item);if(prize)keys.add(prize);
   for(const key of keys){
    if(!byKey.has(key))byKey.set(key,[]);
    byKey.get(key).push(entry);
   }
  }
  return journalIndex={byKey,order};
 }
 function journalMatches(item,keys=candidateKeys(item)){
  const {byKey,order}=getJournalIndex(),matches=new Set();
  for(const key of keys)for(const entry of byKey.get(key)||[])matches.add(entry);
  return Array.from(matches).sort((a,b)=>order.get(a)-order.get(b));
 }
 function getSavedMarkIndex(){
  if(savedMarkIndex)return savedMarkIndex;
  const individual=new Map(),series=new Map();
  const add=(map,item,record)=>{
   for(const key of candidateKeys(item))if(!map.has(key))map.set(key,record);
  };
  Object.values(saved).forEach((v,i)=>{
   if(!v?.item||v.item.chiReminder||v.item.seriesSummary||!['done','skip'].includes(v.state))return;
   const record={state:v.state,i};
   if(!v.item.seriesId)add(individual,v.item,record);
   else for(const m of v.item.seriesMembers||[])if(!saved[m?.url])add(series,m,record);
  });
  return savedMarkIndex={individual,series};
 }
 function earliestSavedMark(index,keys){
  let found;
  for(const key of keys){
   const record=index.get(key);
   if(record&&(!found||record.i<found.i))found=record;
  }
  return found?.state||'';
 }
 function statusOf(item){
  const keys=candidateKeys(item);
  // Match the prior ordering: latest journal entry wins, then exact legacy
  // draft, then the first compatible legacy mark; a clear defeats old marks.
  const newest=journalMatches(item,keys).reduce((best,entry)=>!best||entry.time>best.time?entry:best,null);
  if(newest)return newest.state==='clear'?'':newest.state;
  const exact=saved[item?.dotResearch?seriesKey(item):item?.url];
  if(['done','skip'].includes(exact?.state))return exact.state;
  const index=getSavedMarkIndex(),marked=earliestSavedMark(index.individual,keys);
  if(marked||exact)return marked;
  return earliestSavedMark(index.series,keys);
 }
 async function savePosting(items,state,meta={}){
  importLocalPosting();const batch=Date.now()+'-'+Math.random().toString(36).slice(2,10);
  const entries=items.flatMap(item=>{
   const id=candidateUrl(item);if(!id)return [];
   const matches=journalMatches(item);
   const keys=[...new Set([...candidateKeys(item),...matches.flatMap(e=>e.keys)])];
   const minimal=Object.fromEntries(['url','title','source','otaTopic','market','manufacturer','manual','extraSource','date','schedule','price','image','thumbnail','dailyKey','verifiedJan','officialProductCode','releaseCollection','dateFacts','offerAvailable','seriesSummary','overseasRegion','overseasIdentity','overseasSource','overseasKind'].filter(k=>item[k]!==undefined).map(k=>[k,item[k]]));
   if(item.evergreen)minimal.evergreen={maker:item.evergreen.maker};if(item.ideaShop)minimal.ideaShop=true;if(item.shopRestock)minimal.shopRestock=true;
   return [{id,item:minimal,keys,state,time:Math.max(Date.now(),...matches.map(e=>e.time+1)),...(state==='done'?{batch,postType:meta.postType||'other',affiliate:meta.affiliate===true}:{})}];
  });
  return storePostingEntries(entries);
 }
 async function storePostingEntries(entries){
  if(!entries.length)return false;
  let local=false;
  try{
   localStorage.setItem(postingStorage,JSON.stringify(Object.values({...posting,...Object.fromEntries(entries.map(e=>[e.id,e]))})));
   local=true;
  }catch(_){}
  if(local){
   mergePosting(entries);writePostingDb(entries).catch(()=>{});backupPosting(entries);
   return entries;
  }
  try{await postingWithin(writePostingDb(entries),2500);mergePosting(entries);backupPosting(entries);return entries;}catch(_){if(await backupPosting(entries)){mergePosting(entries);return entries}return false;}
 }
 function altSources(item,others=[]){
  const primary=item.url,all=[...(item.relatedSources||[]),...others];
  return [...new Map(all.filter(x=>x?.url!==primary&&Object.values(sourceLabels).includes(x?.source)&&/^https:\/\//.test(x?.url||'')).map(x=>{
   const ref={source:x.source,url:x.url,schedule:String(x.schedule||'').slice(0,110)};
   if(officialPrizeListings.has(candidateUrl(x)))ref.appearance=prizeAppearance(x);
   return [x.url,ref];
  })).values()].slice(0,5);
 }
 function withSources(item,peers){return {...item,relatedSources:altSources(item,peers)};}
 function prizePeers(item,pool){
  const key=prizeIdentity(item);
  return key?pool.filter(x=>prizeIdentity(x)===key):[];
 }
 function prizeStores(item){
  const key=prizeIdentity(item);if(!key)return [];
  return [...new Map([item,...altSources(item)].filter(x=>{
   const official=officialPrizeListings.get(candidateUrl(x));return official?.key===key&&official.source===x.source;
  })
   .map(x=>[x.source,x])).values()];
 }
 const openedPrizeStoreLinks=new Set();
 function prizeStoreLinks(item){
  const stores=prizeStores(item);if(stores.length<2)return null;
  const maker=stores.find(s=>s.source===sourceLabels.parade_prize);
  const retailers=stores.filter(s=>s!==maker);
  const detail=element('details','');detail.className='backup-note';
  const key=prizeIdentity(item);if(key){detail.open=openedPrizeStoreLinks.has(key);detail.addEventListener('toggle',()=>{if(!detail.isConnected)return;if(detail.open){openedPrizeStoreLinks.add(key);if(openedPrizeStoreLinks.size>100)openedPrizeStoreLinks.delete(openedPrizeStoreLinks.values().next().value);}else openedPrizeStoreLinks.delete(key);});}
  detail.append(element('summary','取扱店・登場日（'+retailers.length+'社）'+(maker?'＋メーカー公式':'')));
  const links=element('ul','');
  for(const store of [...retailers,...(maker?[maker]:[])]){
   const li=element('li',''),a=element('a',store===maker?'パレードの商品情報':store.source+'の取扱店');a.href=store.url;a.target='_blank';a.rel='noopener noreferrer';
   li.append(a,document.createTextNode('：'+(store.schedule||'登場日は公式ページで確認')));
   links.append(li);
  }
  detail.append(links);return detail;
 }
 function prizeAppearance(item){
  const value=item?.dateFacts?.appearance??item?.appearance??'';
  if(exactDay(value))return value;
  const month=/^(20[0-9]{2})-(0[1-9]|1[0-2])\/(上旬|中旬|下旬)$/.exec(value);
  return month&&item.source===sourceLabels.parade_prize?month[0]:'';
 }
 function prizeReplyDate(item){
  const value=prizeAppearance(item),maker=item.source===sourceLabels.parade_prize;
  if(exactDay(value))return displayDay(value)+(maker?' 展開予定':' 登場案内');
  if(value&&maker)return Number(value.slice(5,7))+'月'+value.slice(8)+(String(item.schedule||'').includes('順次')?' 順次展開予定':' 展開予定');
  return '';
 }
 function defaultReply(item){if(item.dotResearch)return '🔎 掲載元はこちら\n'+item.dotResearch.saleEvidenceUrl;if(item.ideaShop)return '';
  if(item.extraSource==='abema_market')return '🔎 主催者の案内（一般受注）\n'+item.url+'\n🛍️ 受付予定の公式ストア\nhttps://chiikawa-pocket-goods-store.com/';
  const stores=prizeStores(item);
  if(stores.length>1){
   const first='🔎 '+(stores.some(x=>x.source===sourceLabels.parade_prize)?'取扱店・メーカー公式情報':'各社の取扱店・登場日');
   const plain=[first,...stores.map(x=>x.source+'：'+x.url)].join('\n');
   const dated=[first,...stores.map(x=>{
    const date=prizeReplyDate(x);return x.source+(date?'（'+date+'）':'')+'：'+x.url;
   })].join('\n');
   return weighted(dated)<=280?dated:plain;
  }
  return item.seriesId?seriesReply(item):'🔎 詳細はこちら\n'+item.url;
 }
 function cleanChiikawaTitle(value,item={}){
  let t=String(value||'').replace(/https?:\/\/\S+/gu,'').replace(/[♡♥☆★✦]/gu,'').replace(/\s+/gu,' ').trim();
  // Preserve the actual status, variant, model and character names; remove shop decoration only.
  t=t.replace(/^[\\＼]\s*(再入荷|再販|予約受付中)\s*[/／]\s*/u,'【$1】');
  if(item.extraSource==='shobido'||/粧美堂\s*$/u.test(t))t=t.replace(/\s+chiikawa\s+shobido\s+粧美堂\s*$/iu,'').trim();
  return t;
 }
 function naturalProductHook(item){
  const title=String(item.title||'').normalize('NFKC');
  if(routineAdmission(item)||/(?:入店|整理券|抽選受付|開催|営業|休業|延期|中止|お知らせ)/u.test(title)&&!/(?:マスコット|ぬいぐるみ|フィギュア|シール)/u.test(title))return '';
  if(/チャーム|キーホルダー|ストラップ/u.test(title))return 'お出かけのお供にしたくなる可愛さ💗';
  if(/ぬいぐるみ|マスコット|ぬいポーチ/u.test(title))return '推しの子を見つけたくなる可愛さ💗';
  if(/フィギュア|ドール|ちいプラ/u.test(title))return '並べて眺めたくなるコレクション✨';
  if(/シール|ステッカー/u.test(title))return '手帳や小物に使いたくなる可愛さ💗';
  if(/ヘアバンド|シュシュ/u.test(title))return '推しの子と毎日を楽しみたい💗';
  if(/ポーチ|バッグ|ケース/u.test(title))return 'お出かけのお供にしたくなる💗';
  if(/ガチャ|ガシャポン|カプセルトイ/u.test(title))return 'どれが気になる？✨';
  if(/グミ|チョコ|クッキー|菓子/u.test(title))return '見かけたらチェックしたいですね💗';
  return '';
 }
 function enhanceFreeDraft(body,item){
  const hook=naturalProductHook(item);if(!body||!hook||body.includes(hook))return body;
  const lines=body.split('\n');if(lines.length<2)return body;
  const rich=[lines[0],'',hook,'',...lines.slice(1)].join('\n');
  return weighted(rich)<=280?rich:body;
 }
 function sourceDraft(item){
  if(item.dotResearch)return window.sphDotResearch?.buildDraft(item.dotResearch)||'';
  if(item.extraSource==='overseas')return overseasDraft(item);
  const schedule=typeof item.schedule==='string'&&item.schedule.length<=90?item.schedule.trim():'';
  const price=/^[0-9,]+円$/.test(item.price||'')?'🛍️ 掲載価格：'+item.price:'';
  const title=cleanChiikawaTitle(item.title,item);
  const body=['🎀【'+title+'】🎀',schedule?'🗓️ '+schedule:'',price,'#ちいかわ'].filter(Boolean).join('\n');
  return weighted(body)<=280?enhanceFreeDraft(body,item):'';
 }
 const seriesOpenState=v=>!!(v?.text?.trim()||v?.photos?.length||v?.rakuten||v?.amazon);
 function marked(item){return !!statusOf(item);}
 function seriesAvailable(){
  const map=new Map();
  for(const item of [...daily.map(v=>v.item),...(sourceCache.market||[])].filter(x=>x?.market&&marketProductUrl.test(x.url||''))){const prior=map.get(item.url);if(!prior||marketCollectionDay(item)||!marketCollectionDay(prior))map.set(item.url,item);}
  return [...map.values()];
 }
 function seriesPool(id,items){return items.filter(x=>seriesMatch(x)?.id===id);}
 function currentSeriesDraft(id){return Object.values(saved).find(v=>v?.item?.seriesRoot===id&&!['done','skip'].includes(v.state));}
 function seriesButton(group,members){const b=element('button',seriesOpenState(currentSeriesDraft(group.id))?'シリーズの続きから':'まとめて投稿準備');b.type='button';b.className='small-btn';b.onclick=()=>openSeries(group,members);return b;}
 function seriesDetails(members){
  const box=element('details',''),summary=element('summary','商品を個別に見る（'+members.length+'件）');box.append(summary);
  for(const item of members){
   const label=(seriesMatch(item)?.member||item.title)+(item.price?' ・ '+item.price:'');
   const b=element('button',label);b.className='small-btn';b.type='button';b.onclick=()=>edit(item);box.append(b);
  }
  return box;
 }
 // Exact manufacturer + family + variant names. Editions, reissues with a
 // different name, and boxed offers must not be folded by fuzzy similarity.
 function makerSeriesMatch(item){
  const url=candidateUrl(item),title=String(item.title||'').normalize('NFKC').replace(/\s+/gu,' ').trim();
  if(item.extraSource==='maxfactory'&&item.source==='マックスファクトリー'&&/^https:\/\/www\.goodsmile\.com\/ja\/product\/\d{3,9}$/.test(url)){
   const m=/^(?:ちいかわ )?ねんどろいど (ちいかわ|ハチワレ|うさぎ|モモンガ|くりまんじゅう|ラッコ|シーサー|古本屋)$/u.exec(title);
   if(m)return {id:'maker-series:maxfactory:chiikawa-nendoroid',title:'ちいかわ ねんどろいど',member:m[1],maker:'maxfactory'};
  }
  if(item.extraSource==='dreams'&&item.source==='ドリームズ'&&/^https:\/\/www\.dreams6-shop\.com\/SHOP\/VRT\d+\.html$/.test(url)){
   const m=/^ふんばるず ちいかわ *[-‐–] *(ちいかわ|ハチワレ|うさぎ|モモンガ|くりまんじゅう|ラッコ|シーサー|古本屋) *[-‐–]$/u.exec(title);
   if(m)return {id:'maker-series:dreams:chiikawa-funbarus',title:'ふんばるず ちいかわ',member:m[1],maker:'dreams'};
  }
  return null;
 }
 function seriesLabel(item){return makerSeriesMatch(item)?.member||seriesMatch(item)?.member||marketFacts(item).name;}
 function seriesFacts(item,isMaker){
  if(!isMaker)return marketFacts(item);
  const release=makerPeriod(item.dateFacts?.release,'発売時期')?.label||'';
  const reservation=exactDay(item.dateFacts?.reservation);
  const price=/^[0-9,]+円$/.test(item.price||'')?'公式掲載価格：'+item.price:'';
  return {release,reservation:reservation?'予約開始：'+makerDayText(reservation):'',price};
 }
 function collectionMark(item){
  return {url:item.summaryCollection,title:item.title,source:'ちいかわマーケット',otaTopic:'chiikawa',manual:true,market:true,seriesSummary:true};
 }
 function collectionText(item){
  const members=item.seriesMembers||[],head='🎀【'+displayDay(item.summaryDay)+'発売予定｜ちいかわマーケット新作まとめ】🎀',foot='#ちいかわ';
  const output=[head];let added=0;
  for(const m of members){
   const name=marketFacts(m).name.replace(/^ちいかわ\s+/u,'').replace(/[♡♥☆★✦]/gu,'').trim();
   const price=/^[0-9,]+円$/.test(m.price||'')?' '+m.price:'',line='💖 '+name+price;
   const rest=members.length-added-1;
   if(weighted([...output,line,rest?'ほか'+rest+'点もチェック✨':'',foot].filter(Boolean).join('\n'))>280)break;
   output.push(line);added++;
  }
  if(members.length-added)output.push('ほか'+(members.length-added)+'点もチェック✨');
  output.push(foot);return output.join('\n');
 }
 function openCollection(day,members){
  const collection='https://chiikawamarket.jp/collections/'+day.replace(/-/g,''),root='release-summary:'+day;
  const v=currentSeriesDraft(root);
  const universe=[...new Map([...members,...(v?.item?.seriesOptions||[])].filter(m=>marketCollectionDay(m)===day).map(m=>[m.url,m])).values()].slice(0,12);
  if(universe.length<2)return;
  const prior=new Set((v?.item?.seriesMembers||[]).map(m=>m.url));
  const chosen=v?universe.filter(m=>prior.has(m.url)):universe;
  if(!chosen.length)return;
  const item={...collectionMark({summaryCollection:collection,title:'ちいかわ '+displayDay(day)+'発売予定まとめ'}),summaryDay:day,summaryCollection:collection,seriesSummary:true,seriesRoot:root,seriesId:v?.item?.seriesId||root,seriesOptions:universe,seriesMembers:chosen};
  edit(item,collectionText(item));
 }
 function renderReleaseCollections(today){
  const host=$('otaTodayCollections'),rows=$('otaTodayCollectionRows');rows.replaceChildren();
  const dates=new Map();
  for(const m of seriesAvailable()){const day=marketCollectionDay(m);if(!day||day<today||day>dayOffset(today,21))continue;if(!dates.has(day))dates.set(day,[]);dates.get(day).push(m);}
  const batches=[...dates].filter(([,members])=>members.length>=2).sort((a,b)=>a[0].localeCompare(b[0])).slice(0,3);
  host.hidden=todayRevenueOnly||!batches.length;
  for(const [day,members] of batches){
   const collection='https://chiikawamarket.jp/collections/'+day.replace(/-/g,''),root='release-summary:'+day,done=statusOf(collectionMark({summaryCollection:collection,title:'ちいかわ発売まとめ'}));
   const row=element('div','');row.className='ota-release-summary';
   const text=element('div','');text.append(element('strong',displayDay(day)+'発売予定まとめ'),element('span','公式掲載 '+members.length+'点'+(done==='done'?' ・ 投稿記録済み':done==='skip'?' ・ 見送り':'')));
   const b=element('button',done?'記録を戻す':seriesOpenState(currentSeriesDraft(root))?'続きから':'まとめて投稿準備');b.type='button';b.className='small-btn';
   b.onclick=async()=>{if(!done){openCollection(day,members);return;}if(postingLocked)return;postingLocked=true;b.disabled=true;
    try{const mark=collectionMark({summaryCollection:collection,title:'ちいかわ '+displayDay(day)+'発売予定まとめ'});if(!await savePosting([mark],'clear')){postingNotice('まとめの記録を戻せませんでした。');return;}
     for(const v of Object.values(saved))if(v.item?.seriesRoot===root)delete v.state;persist();render();postingNotice('まとめのみ未投稿に戻しました。個別商品の記録はそのままです。');
    }finally{postingLocked=false;b.disabled=false;}
   };row.append(text,b);rows.append(row);
  }
 }
 function seriesText(item){if(item.ideaTheme)return ideaSummary(item);
  if(item.seriesSummary)return collectionText(item);
  const members=item.seriesMembers||[];const facts=members.map(m=>seriesFacts(m,!!item.seriesMaker));
  const uniform=k=>facts.length&&facts[0][k]&&facts.every(f=>f[k]===facts[0][k])?facts[0][k]:'';
  const date1=uniform('reservation'),date2=uniform('release'),price=uniform('price');
  const variants=members.map(x=>seriesLabel(x).replace(/[♡♥☆★✦]/gu,'')+(!price&&/^[0-9,]+円$/.test(x.price||'')?' '+x.price:''));
  const head='🎀【'+item.title+'】🎀';
  const terms=[date1?'🗓️ '+date1:'',date2?'📅 '+date2:'',price?'🛍️ '+price.replace('公式掲載価格：','公式掲載価格：各'):''].filter(Boolean);
  const full=[head,variants.join('／'),...terms,'#ちいかわ'].join('\n');if(weighted(full)<=245)return full;
  return [head,'🛍️ 選んだ'+members.length+'点の詳細は公式ページへ',...terms,'#ちいかわ'].join('\n');
 }
 function seriesReply(item){if(item.ideaTheme)return ['🔎 商品の掲載ページ',...item.seriesMembers.map(m=>m.url)].join('\n');
  if(item.seriesSummary)return '🔎 発売予定商品の公式一覧\n'+item.summaryCollection;
  const urls=(item.seriesMembers||[]).map(m=>m.url);
  const text=['🔎 各商品の公式ページ',...urls].join('\n');
  return weighted(text)<=280?text:['🔎 公式商品ページ（一部）',...urls.slice(0,8)].join('\n');
 }
 function seriesGallery(item,member){
  return item.seriesMaker?itemPhotos(member):[member.image,...(Array.isArray(member.images)?member.images:[])].map(marketImage).filter(Boolean);
 }
 function seriesPhotos(item){
  const galleries=(item.seriesMembers||[]).map(m=>seriesGallery(item,m));
  return [...new Set([...galleries.map(g=>g[0]),...galleries.flat()])].filter(Boolean).slice(0,24);
 }
 // Shared catalogue covers, including versioned copies, do not identify one character.
 const seriesPhotoKey=url=>url.split(/[?#]/,1)[0];
 function seriesPhotoOwners(item){
  const owners=new Map();
  for(const member of item.seriesOptions||item.seriesMembers||[]){
   for(const url of seriesGallery(item,member)){
    const key=seriesPhotoKey(url),prior=owners.get(key);
    if(prior===undefined)owners.set(key,member.url);
    else if(prior!==member.url)owners.set(key,'');
   }
  }
  return owners;
 }
 function seriesPhotoPlan(item){
  const owners=seriesPhotoOwners(item);
  const covered=new Set(photoOrder.map(i=>owners.get(seriesPhotoKey(photoUrls[i]))));
  const wanted=[];
  for(const member of item.seriesMembers||[]){
   if(covered.has(member.url)||seriesPhotoExcluded.has(member.url))continue;
   const index=seriesGallery(item,member).map(url=>photoUrls.indexOf(url)).find(i=>i>=0&&owners.get(seriesPhotoKey(photoUrls[i]))===member.url);
   if(index!==undefined)wanted.push(index);
  }
  return wanted.slice(0,Math.max(0,collageLimit()-photoOrder.length));
 }
 function manualSeriesPhotoChoice(index,checked){
  if(!selected?.seriesId)return;
  const owner=seriesPhotoOwners(selected).get(seriesPhotoKey(photoUrls[index]));
  if(owner){if(checked)seriesPhotoExcluded.delete(owner);else seriesPhotoExcluded.add(owner);}
  $('otaSeriesPhotoResult').textContent='';
 }
 function syncSeriesPhotoQuick(){
  const series=!!selected?.seriesId;
  $('otaSeriesPhotoQuick').hidden=!series||!photoUrls.length;
  if(!series||!photoUrls.length)return;
  const plan=collageSize?[]:seriesPhotoPlan(selected);
  $('otaSeriesPhotoAdd').disabled=!plan.length;
  $('otaSeriesPhotoHelp').textContent=collageSize?
   '個別写真モードで使えます。写真のまとめ方は自動で変えません。':
   '利用が許可されていることを確認してから押してください。選択済みの写真や並び順はそのままです。共通画像や、手動で外した商品には追加しません。';
 }
 $('otaSeriesPhotoAdd').onclick=()=>{
  if(!selected?.seriesId||collageSize)return;
  const plan=seriesPhotoPlan(selected);if(!plan.length)return;
  photoOrder.push(...plan);for(const i of plan)delete photoErrors[i];
  const kept=save();
  renderPhotos();loadPhotos();
  $('otaSeriesPhotoResult').textContent=plan.length+'枚を追加しました。'+(kept?'':'下書きは保存できませんでした。');
 };
 function openSeries(group,members){
  const v=currentSeriesDraft(group.id);
  const candidates=group.maker?members:[...members,...(v?.item?.seriesOptions||[])];
  const universe=[...new Map(candidates.filter(x=>x&&!marked(x)&&(group.maker?makerSeriesMatch(x)?.id===group.id:x.market&&marketProductUrl.test(x.url||''))).map(x=>[x.url,x])).values()].slice(0,12);
  const prior=new Set((v?.item?.seriesMembers||[]).map(x=>x.url)),chosen=v?universe.filter(x=>prior.has(x.url)):universe;
  const selectedMembers=chosen.length?chosen:universe;if(!selectedMembers.length)return;
  const item={...selectedMembers[0],title:group.title,seriesMaker:group.maker||'',seriesRoot:group.id,seriesId:v?.item?.seriesId||(saved[group.id]?group.id+'#'+Date.now():group.id),seriesOptions:universe,seriesMembers:selectedMembers};
  if(group.maker&&v?.item?.seriesId&&prior.size&&([...prior].some(url=>!selectedMembers.some(m=>m.url===url))||selectedMembers.some(m=>!prior.has(m.url)))){
   if(v.text===seriesText(v.item))v.text=seriesText(item);
   if(v.reply===seriesReply(v.item))v.reply=seriesReply(item);
  }
  edit(item,seriesText(item));
 }
 function seriesPanel(){
  const item=selected,box=$('otaSeriesMembers'),options=$('otaSeriesOptions');box.replaceChildren();options.replaceChildren();
  if(!item?.seriesId)return;
  const chosen=new Set(item.seriesMembers.map(x=>x.url));
  const label=m=>item.seriesSummary?marketFacts(m).name:seriesLabel(m);
  const priceLine=m=>[label(m),m.price].filter(Boolean).join(' ・ ');
  for(const member of item.seriesOptions){
   const row=element('div','');row.className='ota-series-member';
   const check=element('input','');check.type='checkbox';check.checked=chosen.has(member.url);check.setAttribute('aria-label',label(member)+'を投稿に含める');check.disabled=check.checked&&chosen.size===1;
   check.onchange=()=>{const before=item.seriesMembers;if(check.checked)item.seriesMembers=[...before,member];else item.seriesMembers=before.filter(x=>x.url!==member.url);updateSeries(item,before);};
   const link=element('a','公式ページ');link.href=member.url;link.target='_blank';link.rel='noopener noreferrer';
   row.append(check,element('span',priceLine(member)),link);box.append(row);
  }
  const query=$('otaSeriesQuery').value.normalize('NFKC').trim().toLowerCase();if(item.seriesMaker||item.seriesSummary||!query)return;
  for(const candidate of seriesAvailable().filter(x=>!marked(x)&&!item.seriesOptions.some(m=>m.url===x.url)&&x.title.normalize('NFKC').toLowerCase().includes(query)).slice(0,6)){
   const b=element('button',seriesLabel(candidate)+'を追加');b.className='small-btn';b.type='button';b.disabled=item.seriesOptions.length>=12;
   b.onclick=()=>{const before=item.seriesMembers;item.seriesOptions.push(candidate);item.seriesMembers=[...before,candidate];$('otaSeriesQuery').value='';updateSeries(item,before);};options.append(b);
  }
 }
 function updateSeries(item,before){
  const previous={...item,seriesMembers:before};const kept=photoOrder.map(i=>photoUrls[i]);
  item.url=item.seriesSummary?item.summaryCollection:item.seriesMembers[0].url;$('otaSource').href=item.url;
  if($('otaText').value===seriesText(previous))$('otaText').value=seriesText(item);
  if($('otaReply').value===seriesReply(previous))$('otaReply').value=seriesReply(item);
  stopAffWarm();affReset();++detailSeq;photoFiles={};photoErrors={};collageFiles=[];collageKey='';collagePending='';collageFailed='';clearPreview();
  photoUrls=seriesPhotos(item);photoOrder=kept.map(u=>photoUrls.indexOf(u)).filter(i=>i>=0);
  $('otaMeta').textContent=(item.seriesMaker?item.source:'ちいかわマーケット')+' ・ '+item.seriesMembers.length+'点を選択中';
  $('otaEditorStatus').textContent='選んだ商品・写真・編集済みの本文を確認してください。';
  seriesPanel();renderPhotos();loadPhotos();updateCounts();save();renderListingUpdate();
 }
 $('otaSeriesQuery').oninput=seriesPanel;
 const todayLabels={admission_today:'今日から整理券受付',admission_soon:'整理券受付開始',first_sale_today:'今日から初売り（店舗別）',first_sale_soon:'初売り間近（店舗別）',release_today:'今日発売',reservation_today:'今日予約開始',release_soon:'発売間近',reservation_soon:'予約開始間近',appearance_today:'今日から登場',appearance_soon:'登場間近',event_start_today:'今日から開催',event_start_soon:'開催間近',event_end_today:'今日まで',event_end_soon:'まもなく終了',listing_found:'予約掲載を確認',listed:'公式の新着',announced:'新しい発表'};
 function todayJst(){const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(({type,value})=>[type,value]));return parts.year+'-'+parts.month+'-'+parts.day;}
 const isStamp=item=>item?.url==='https://www.sej.co.jp/cmp/ck2612/stamp/';
 const isMovie=item=>item?.extraSource==='movie';
 const scheduleFields={admission:'整理券受付開始',booking_deadline:'抽選締切',first_sale:'初売り開始（店舗別）',reservation:'予約開始',release:'発売',appearance:'景品登場',event_start:'開催開始',event_end:'開催終了'};
 function exactDay(value){
  if(typeof value!=='string'||!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(value))return '';
  const d=new Date(value+'T00:00:00Z');
  return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===value?value:'';
 }
 function dayOffset(day,n){
  const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);
 }
 const displayDay=day=>Number(day.slice(5,7))+'/'+Number(day.slice(8,10));
 function bookingCutoff(facts){
  const value=facts?.bookingDeadlineAt||'';
  const match=/^(20[0-9]{2}-[0-9]{2}-[0-9]{2})T((?:[01][0-9]|2[0-3]):[0-5][0-9]):00\+09:00$/.exec(value);
  if(!match||!exactDay(match[1])||facts.booking_deadline!==match[1])return null;
  return {day:match[1],time:match[2],stamp:Date.parse(value)};
 }
 function upcoming(entry,today,till){
  const facts=entry?.facts||{},cutoff=bookingCutoff(facts);
  if(cutoff&&Date.now()>=cutoff.stamp)return [];
  const values=Object.entries(scheduleFields).map(([kind,label])=>({kind,label,day:exactDay(facts[kind])}));
  const release=values.find(v=>v.kind==='release');if(release?.day&&/発売予定/u.test(entry.item.title||''))release.label='発売予定';
  if(admissionVisitDates(entry.item)){
   values.find(v=>v.kind==='event_start').label='入店予約の対象開始日';
   values.find(v=>v.kind==='event_end').label='入店予約の対象最終日';
  }
  if(isMovie(entry.item)){values.find(v=>v.kind==='event_start').label='入場者特典配布開始';values.find(v=>v.kind==='event_end').label='配布予定最終日';}
  if(isStamp(entry.item)){values.find(v=>v.kind==='event_start').label='おみくじ券開封開始';values.find(v=>v.kind==='event_end').label='おみくじ券開封締切';}
  if(entry.item?.extraSource==='abema_market')values.find(v=>v.kind==='reservation').label='一般受注開始';
  if(cutoff){
   values.find(v=>v.kind==='booking_deadline').label='抽選締切 '+cutoff.time;
   values.find(v=>v.kind==='admission').label='入店抽選受付開始';
  }
  return values.filter(x=>(x.kind!=='booking_deadline'||cutoff)&&x.day>=today&&x.day<=till).sort((a,b)=>a.day.localeCompare(b.day));
 }
 const venueEndSources=new Set(['tokyo_bangai','chiikawapark','marui_events','takashimaya_kyoto','sogo_omiya']);
 function admissionVisitDates(item){
  return /^入店予約対象日/u.test(item?.schedule||'');
 }
 function venueLastDay(entry,today){
  const item=entry?.item;
  return (venueEndSources.has(item?.extraSource)||isStamp(item)||isMovie(item))&&!admissionVisitDates(item)&&
   exactDay(entry.facts?.event_end)===today&&entry.reason==='event_end_today'&&
   !/(?:中止|延期|休止|見合わせ)/u.test(item.title||'');
 }
 const capsuleClosed=item=>item.preorderStatus==='closed'||/(?:受付終了|販売終了|予約終了|配布終了)(?!日|予定|時刻|日時|まで|：|:)|販売停止|発売中止|開催中止/u.test([item.title,item.schedule].filter(Boolean).join(' '));
 // Only explicitly published/listed dates qualify; never turn observed or estimated arrival dates into news dates.
 function freshNewsDate(item,today){
  if(!item||admissionVisitDates(item)||capsuleClosed(item)||/(?:発売|販売|予約|開催)(?:日|開始|受付)?(?:の|を)?(?:延期|中止|停止|見合わせ)/u.test(item.title||''))return '';
  if(item.dateFacts?.event_end&&item.dateFacts.event_end<today)return '';
  const source=item.market?'market':item.extraSource||({'PR TIMES':'list','バンダイ':'bandai','タカラトミーアーツ':'takara'}[item.source]||'');
  if(sourceStatus[source]?.stale||sourceStatus[source]?.failed&&!sourceStatus[source]?.partial)return '';
  let date=exactDay(item.dateFacts?.announced)||exactDay(item.dateFacts?.listed);
  if(!date&&(source==='market'||source==='list')&&item.date){const d=new Date(item.date);if(!Number.isNaN(d.getTime()))date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(d);}
  // A sold-out listing is not a new actionable offer; direct announcements may precede sale.
  if(source==='market'&&item.offerAvailable===false&&!(marketCollectionDay(item)>today&&marketCollectionDay(item)<=dayOffset(today,21)))return '';
  if(source==='market'&&!itemPhotos(item).length)return '';
  return date&&date>=dayOffset(today,-3)&&date<=today?date:'';
 }
 function attentionScore(item,today){
  const date=freshNewsDate(item,today);if(!date)return -1;
  const title=String(item.title||'');
  const visual=/(?:マスコット|ぬいぐるみ|シール|ライト|コラボ|限定|ノベルティ|プレゼント|新商品|新発売|新登場|誕生日|受注|先行予約|ガチャ|カプセル|くじ)/u.test(title);
  return (date===today?6:date===dayOffset(today,-1)?4:2)+(itemPhotos(item).length?4:0)+(visual?5:0)+(item.extraSource&&item.dateFacts?.announced?2:0);
 }
 function todaySignal(entry,today){
  const item=entry.item,tomorrow=dayOffset(today,1),till=dayOffset(today,14),facts=entry.facts||{};
  if(capsuleClosed(item)||/(?:発売|販売|予約|開催)(?:日|開始|受付)?(?:の|を)?(?:延期|中止|停止|見合わせ)/u.test(item.title||''))return null;
  if(exactDay(facts.event_end)&&facts.event_end<today)return null;
  if(entry.reason==='advance_capsule'){
   const date=capsuleTiming(item);
   const month=advanceMonth(item);
   if(exactDay(date)&&date<today)return null;
   if(!month||month.key.slice(0,7)<today.slice(0,7)||month.key.slice(0,7)>dayOffset(today,125).slice(0,7))return null;
   return {tier:3,key:month.key,kind:'advance',label:officialCapsule(item)?(item.dateFacts?.appearance?'メーカー公式のガチャ展開予定':'メーカー公式のガチャ発売予定'):'ガチャ先行情報'};
  }
  const endsToday=venueLastDay(entry,today);
  const known=upcoming(entry,today,till).filter(x=>x.kind!=='event_end'||endsToday);
  const cutoff=bookingCutoff(facts),deadline=known.find(x=>x.kind==='booking_deadline');
  if(cutoff&&deadline&&deadline.day<=tomorrow)return {tier:deadline.day===today?-1:0,key:deadline.day,day:deadline.day,kind:'booking_deadline',label:(deadline.day===today?'今日':'明日')+cutoff.time+' 抽選締切'};
  const ticket=known.find(x=>['reservation','admission'].includes(x.kind)&&x.day<=tomorrow);
  const first=ticket||known[0];
  if(first){
   const admissionTarget=first.kind==='event_start'&&admissionVisitDates(item);
   const orderLabel=item.extraSource==='abema_market'&&first.kind==='reservation'?(first.day===today?'今日':first.day===tomorrow?'明日':'')+'一般受注開始':'';
   const phaseLabel=(isStamp(item)||isMovie(item))&&['event_start','event_end'].includes(first.kind)?(first.day===today?'今日：':first.day===tomorrow?'明日：':'')+first.label:'';
    const label=phaseLabel||orderLabel|| (admissionTarget?'入店予約の対象日':first.kind==='event_end'?'今日が開催最終日':cutoff&&first.kind==='admission'?(first.day===today?'今日':first.day===tomorrow?'明日':'')+first.label:first.kind==='booking_deadline'?first.label:first.day===today?(first.label==='発売予定'?'今日発売予定':todayLabels[first.kind+'_today']||first.label):first.day===tomorrow&&['reservation','admission'].includes(first.kind)?'明日'+first.label:
    ({release:'発売間近',appearance:'登場間近',event_start:'開催間近',admission:'整理券受付開始',first_sale:'初売り間近（店舗別）',reservation:'予約開始間近'}[first.kind]||first.label));
   return {tier:ticket?0:first.day===today?1:2,key:first.day,day:first.day,kind:admissionTarget?'admission':first.kind,label};
  }
  // A newly published official notice is useful but never outranks a dated or advance candidate.
  const fresh=freshNewsDate(item,today);
  const collectionDay=marketCollectionDay(item);
  const futureMarket=collectionDay>today&&collectionDay<=dayOffset(today,21);
  if(fresh&&(facts.offerAvailable!==false||futureMarket))return {tier:4,key:fresh,day:futureMarket?collectionDay:fresh,kind:'news',label:futureMarket?'発売予定・公式掲載':item.market?'公式掲載':'新発表'};
  if(futureMarket&&entry.reason==='listed'&&entry.date>=dayOffset(today,-3)&&entry.date<=today&&itemPhotos(item).length)return {tier:4,key:entry.date,day:collectionDay,kind:'news',label:'発売予定・公式掲載'};
  if((entry.reason==='listed'||entry.reason==='announced')&&entry.date===today&&facts.offerAvailable!==false&&!Object.keys(scheduleFields).some(k=>facts[k]))return {tier:4,key:today,day:today,kind:'news',label:todayLabels[entry.reason]};
  return null;
 }
 const weekPickStorage='otaotaWeekEventChoicesV1',weekPickLimit=4;
 let weekPickDay='',weekSelectedKeys=null,weekPickPlan=null,weekPickerSignature='',weekPickMessage='';
 function readWeekPicks(today){
  if(weekPickDay===today)return;
  weekPickDay=today;weekSelectedKeys=null;weekPickMessage='';
  try{
   const v=JSON.parse(localStorage.getItem(weekPickStorage)||'{}');
   if(v.day===today&&Array.isArray(v.keys))weekSelectedKeys=v.keys.filter(k=>typeof k==='string'&&k.length<=550).slice(0,weekPickLimit);
  }catch(_){}
 }
 function rememberWeekPicks(){
  try{localStorage.setItem(weekPickStorage,JSON.stringify({day:weekPickDay,keys:weekSelectedKeys}));}
  catch(_){weekPickMessage='この端末に保存できないため、今開いている画面だけに反映します。';}
 }
 function weeklyPlan(today){
  readWeekPicks(today);
  const till=dayOffset(today,6),events=new Map();
  if(dailyAsOf!==today)return {till,rows:[],options:[]};
  for(const entry of [...weekly,...daily]){
   const item=entry?.item;if(!item||!otaRelevant(item)||!Object.values(sourceLabels).includes(item.source)||!candidateUrl(item)||/(?:発売|販売|予約|開催)(?:日|開始|受付)?(?:の|を)?(?:延期|中止|停止|見合わせ)/u.test(item.title||''))continue;
   const group=seriesMatch(item);
   const name=(group?.title||(item.market?marketFacts(item).name:item.title)||'').replace(/[♡♥☆★✦]/gu,'').replace(/^ちいかわ[ 　]+/u,'').replace(/\s+/gu,' ').trim();
   if(!name)continue;
   for(const event of upcoming(entry,today,till)){
    const key=[event.day,event.kind,group?.id||verifiedProductIdentity(item)||item.dailyKey||candidateUrl(item)].join('|');
    if(!events.has(key))events.set(key,{...event,key,name,refs:new Map(),items:new Map()});
    const row=events.get(key);
    row.refs.set(candidateUrl(item),item.source);row.items.set(candidateUrl(item),item);
    for(const ref of altSources(item))row.refs.set(ref.url,ref.source);
   }
  }
  const footer='\n🔖 保存して後でチェック\n🔎 公式情報はリプへ\n#ちいかわ';
  const head='📅 これから7日のちいかわ（'+displayDay(today)+'〜'+displayDay(till)+'）';
  const rows=[];let body=head;
  const options=Array.from(events.values()).sort((a,b)=>a.day.localeCompare(b.day)).slice(0,16);
  for(const row of options){
   if(weekSelectedKeys&&!weekSelectedKeys.includes(row.key))continue;
   const chars=[...row.name];const display=chars.length>36?chars.slice(0,35).join('')+'…':row.name;
   const line='\n'+displayDay(row.day)+' '+row.label+'｜'+display;
   if(!weekSelectedKeys&&weighted(body+line+footer)>280)continue;
   rows.push(row);body+=line;if(rows.length===weekPickLimit)break;
  }
  const urls=Array.from(new Map(rows.flatMap(row=>Array.from(row.refs))).keys()).slice(0,8);
  return {till,rows,options,body:rows.length?body+footer:'',reply:urls.length?'🔎 公式・掲載元の詳細\n'+urls.join('\n'):''};
 }
 function renderWeekPicker(plan){
  weekPickPlan=plan;
  const pane=$('otaWeekPicker'),list=$('otaWeekPickerList'),status=$('otaWeekPickerStatus');
  pane.hidden=!plan.options.length;$('otaWeekAutoPick').hidden=!weekSelectedKeys;
  const keys=plan.rows.map(row=>row.key);
  const disappeared=weekSelectedKeys&&weekSelectedKeys.some(key=>!plan.options.some(row=>row.key===key));
  status.textContent=weekPickMessage||(weekSelectedKeys?(disappeared?'選んだ予定の一部が更新されました。必要な予定を選び直してください。':'選択中 '+keys.length+'件 / 最大4件'):'おすすめの予定を選択中（'+keys.length+'件）');
  const sig=JSON.stringify([keys,plan.options.map(row=>[row.key,row.name,row.label])]);
  if(sig===weekPickerSignature)return;
  weekPickerSignature=sig;const focused=list.contains(document.activeElement)?document.activeElement.dataset.weekEvent:null;
  list.replaceChildren();
  for(const row of plan.options){
   const label=element('label',''),input=element('input','');input.type='checkbox';input.dataset.weekEvent=row.key;input.checked=keys.includes(row.key);
   label.append(input,document.createTextNode(displayDay(row.day)+' '+row.label+'｜'+row.name));
   input.onchange=()=>{
    weekPickMessage='';
    const now=weekPickPlan?.rows.map(x=>x.key)||[];
    if(input.checked&&now.length>=weekPickLimit){
     input.checked=false;status.textContent='先に1件外すと、別の予定を追加できます。';return;
    }
    weekSelectedKeys=input.checked?[...now,row.key]:now.filter(key=>key!==row.key);
    rememberWeekPicks();renderWeek(weekPickDay);
   };
   list.append(label);if(focused===row.key)input.focus({preventScroll:true});
  }
 }
 $('otaWeekAutoPick').onclick=()=>{
  weekPickMessage='おすすめの予定に戻しました。';weekSelectedKeys=null;rememberWeekPicks();renderWeek(weekPickDay);
  $('otaWeekPicker').querySelector('summary').focus({preventScroll:true});
 };
 const weekChoiceStorage='otaotaWeekPhotoChoicesV1',weekTextStorage='otaotaWeekTextEditsV1';
 const weekFields={body:'otaWeekText',reply:'otaWeekReply'};
 let weekTextDay='',weekOriginal={body:'',reply:''},weekEdits={},weekEditSaved=true;
 function readWeekText(day){
  if(weekTextDay===day)return;
  weekTextDay=day;weekEdits={};weekEditSaved=true;
  try{
   const saved=JSON.parse(localStorage.getItem(weekTextStorage)||'{}');
   if(saved.day!==day)return;
   for(const k of Object.keys(weekFields)){
    const e=saved.edits?.[k];
    if(e&&typeof e.value==='string'&&typeof e.base==='string')weekEdits[k]={value:e.value.slice(0,2000),base:e.base.slice(0,2000)};
   }
  }catch(_){}
 }
 function rememberWeekText(){
  try{localStorage.setItem(weekTextStorage,JSON.stringify({day:weekTextDay,edits:weekEdits}));weekEditSaved=true;}
  catch(_){weekEditSaved=false;}
 }
 function weekTextCounts(){
  for(const id of Object.values(weekFields)){
   const n=weighted($(id).value.trim());$(id+'Count').textContent=n+' / 280'+(n>280?' ・ Xの文字数を超えています':'');
  }
  const keys=Object.keys(weekEdits),hint=$('otaWeekEditStatus');
  $('otaWeekResetText').hidden=!keys.length;
  hint.hidden=!keys.length&&weekEditSaved;
  hint.textContent=!weekEditSaved?'この端末に保存できません。本文と返信をコピーして残してください。':keys.some(k=>weekEdits[k].base!==weekOriginal[k])?'まとめの予定が変わりました。手入力は残しています。':'手入力を本日分としてこの端末に保存しています。';
  weekPhotoStatus();
 }
 function useWeekText(plan,day){
  readWeekText(day);
  weekOriginal={body:plan.body||'',reply:plan.reply||''};
  for(const [k,id] of Object.entries(weekFields)){
   const value=weekEdits[k]?.value??weekOriginal[k];if($(id).value!==value)$(id).value=value;
  }
  weekTextCounts();
 }
 for(const [key,id] of Object.entries(weekFields)){
  $(id).addEventListener('input',()=>{
   const value=$(id).value;
   if(value===weekOriginal[key])delete weekEdits[key];
   else weekEdits[key]={value,base:weekOriginal[key]};
   rememberWeekText();weekTextCounts();$('otaWeekCopyStatus').textContent='';
  });
 }
 $('otaWeekResetText').onclick=()=>{
  weekEdits={};rememberWeekText();
  for(const [k,id] of Object.entries(weekFields))$(id).value=weekOriginal[k];
  $('otaWeekCopyStatus').textContent='本日の自動文案に戻しました。';
  $('otaWeekText').focus({preventScroll:true});weekTextCounts();
 };

 let weekPhotos=[],weekPhotoSignature='',weekPhotoGeneration=0,weekRenderSignature='',weekSelectionDay='';
 let weekExcluded=new Set(),weekIncluded=new Set();
 const weekPhotoShareLimit=4,weekPhotoPreviewLimit=6;
 const weeklyOfficialExtraSources=new Set(['movie','seven','mogumogu','chiikawapark','marui_events','tokyo_bangai','parade_prize','bandai_capsule']);
 function readWeekChoices(day){
  if(weekSelectionDay===day)return;
  weekSelectionDay=day;weekExcluded=new Set();weekIncluded=new Set();
  try{
   const v=JSON.parse(localStorage.getItem(weekChoiceStorage)||'{}');
   if(v.day===day&&Array.isArray(v.excluded))weekExcluded=new Set(v.excluded.filter(key=>typeof key==='string'&&key.length<=1024).slice(0,32));
   if(v.day===day&&Array.isArray(v.included))weekIncluded=new Set(v.included.filter(key=>typeof key==='string'&&key.length<=1024).slice(0,32));
  }catch(_){}
 }
 function rememberWeekChoice(photo){
  if(photo.type==='official-extra'){
   if(photo.selected)weekIncluded.add(photo.key);else weekIncluded.delete(photo.key);
  }else if(photo.selected)weekExcluded.delete(photo.key);else weekExcluded.add(photo.key);
  try{localStorage.setItem(weekChoiceStorage,JSON.stringify({day:weekSelectionDay,excluded:[...weekExcluded].slice(-32),included:[...weekIncluded].slice(-32)}));}catch(_){}
 }
 function weeklyPhotoSource(item){
  const url=candidateUrl(item);
  if(item?.market&&marketProductUrl.test(url)){
   const image=[item.image,...(Array.isArray(item.images)?item.images:[])].map(marketImage).find(Boolean);
   if(image)return {key:image,type:'market',url:image,item};
  }
  if(item?.manufacturer&&((item.source==='バンダイ'&&/^https:\/\/(?:www\.bandai\.co\.jp\/candy\/products\/20[0-9]{2}\/[a-zA-Z0-9_-]+\.html|toy\.bandai\.co\.jp\/ja\/item\/[a-zA-Z0-9_-]+\/?)$/.test(url))||
    (item.source==='タカラトミーアーツ'&&/^https:\/\/www\.takaratomy-arts\.co\.jp\/items\/item\.html\?n=Y[0-9]{6}$/.test(url))))return {key:url,type:'manufacturer',url,item};
  if(url&&weeklyOfficialExtraSources.has(item?.extraSource)){
   const photo=itemPhotos(item)[0];
   if(photo)return {key:url+' '+photo,type:'official-extra',url:photo,item};
  }
  return null;
 }
 function weeklyPhotoCandidates(plan){
  const all=plan.rows.map(row=>Array.from(row.items.values()).flatMap(item=>{
   const first=weeklyPhotoSource(item);if(!first)return [];
   if(first.type!=='official-extra')return [first];
   const photos=itemPhotos(item).slice(0,2);
   return photos.map((url,i)=>({...first,key:candidateUrl(item)+' '+url,url,variant:photos.length>1?i+1:0}));
  }));
  const picks=new Map(),seenPhotos=new Set();
  function addRoundRobin(queues,limit){
   while(picks.size<limit&&queues.some(q=>q.length)){
    for(const queue of queues){
     const next=queue.shift();
     if(next&&!picks.has(next.key)&&!seenPhotos.has(next.url)&&picks.size<limit){picks.set(next.key,next);seenPhotos.add(next.url);}
    }
   }
  }
  addRoundRobin(all.map(q=>q.filter(p=>p.type!=='official-extra')),weekPhotoShareLimit);
  addRoundRobin(all.map(q=>q.filter(p=>p.type==='official-extra')),weekPhotoPreviewLimit);
  return Array.from(picks.values());
 }
 function weekPhotoStatus(){
  const chosen=weekPhotos.filter(p=>p.file&&p.selected).length;
  const optional=weekPhotos.filter(p=>p.file&&p.type==='official-extra'&&!p.selected).length;
  const pending=weekPhotos.filter(p=>p.state==='idle'||p.state==='loading').length;
  const pendingChosen=weekPhotos.some(p=>p.selected&&(p.state==='idle'||p.state==='loading'));
  const failed=weekPhotos.filter(p=>p.state==='failed').length;
  const failedChosen=weekPhotos.some(p=>p.selected&&p.state==='failed');
  const body=$('otaWeekText').value.trim();
  $('otaWeekShare').disabled=pendingChosen||failedChosen||!chosen||!body||weighted(body)>280;
  $('otaWeekDropFailed').hidden=!failedChosen;
  $('otaWeekRetryPhotos').hidden=!failed;
  $('otaWeekPhotoStatus').textContent=!weekPhotos.length?'このまとめに共有用の写真はありません。掲載元をご確認ください。':pending?'公式写真を準備中…':failedChosen?'選んだ写真を取得できませんでした。再取得するか、その写真を外してください。':failed?'選択中 '+chosen+'枚 ・ '+failed+'枚を取得できませんでした。':'公式写真 '+chosen+'枚を選択中'+(optional?' ・ 追加候補 '+optional+'枚':'');
 }
 function renderWeekPhotoControls(){
  const list=$('otaWeekPhotos'),active=document.activeElement,focused=list.contains(active)?active.dataset.weekPhotoKey:null;
  list.replaceChildren();
  for(const p of weekPhotos.filter(p=>p.file)){
   const b=element('button','');b.type='button';b.className='ota-week-photo';
   b.dataset.weekPhotoKey=p.key;
   b.setAttribute('aria-pressed',String(p.selected));
   b.setAttribute('aria-label',p.item.title+'の写真'+(p.variant?' '+p.variant:''));
   const img=element('img','');img.src=p.preview;img.alt='';
   const caption=element('span',(p.item.market?marketFacts(p.item).name:p.item.title)||p.item.source);caption.className='ota-week-photo-title';
   const option=p.type==='official-extra'?'タップで選ぶ':'使わない';
   const label=element('small',p.selected?'写真を使用':option);
   b.append(img,caption,label);b.onclick=()=>{
    if(!p.selected&&weekPhotos.filter(q=>q.selected).length>=weekPhotoShareLimit){$('otaWeekPhotoStatus').textContent='共有できる写真は4枚までです。先に1枚外してください。';return;}
    p.selected=!p.selected;rememberWeekChoice(p);b.setAttribute('aria-pressed',String(p.selected));label.textContent=p.selected?'写真を使用':option;
    weekPhotoStatus();
   };list.append(b);
   if(focused===p.key)b.focus({preventScroll:true});
  }
  weekPhotoStatus();
 }
 function setWeekPhotoPlan(plan,day){
  const targets=weeklyPhotoCandidates(plan);
  const signature=JSON.stringify([day,targets.map(p=>[p.type,p.key,p.item.title])]);
  readWeekChoices(day);
  if(signature!==weekPhotoSignature){
   weekPhotoGeneration++;weekPhotoSignature=signature;
   const keep=new Map(targets.map(p=>[p.key,p.type]));
   const prev=new Map(weekPhotos.filter(p=>keep.get(p.key)===p.type).map(p=>[p.key,p]));
   weekPhotos.forEach(p=>{if(p.preview&&!prev.has(p.key))URL.revokeObjectURL(p.preview);});
   const pickedExtras=new Set(targets.filter(p=>p.type==='official-extra'&&weekIncluded.has(p.key)).slice(0,weekPhotoShareLimit).map(p=>p.key));
   let defaultSlots=weekPhotoShareLimit-pickedExtras.size;
   weekPhotos=targets.map(p=>{
    const before=prev.get(p.key),carried=before?.state==='ready'||before?.state==='failed';
    const optional=p.type==='official-extra';
    const chosen=optional?pickedExtras.has(p.key):!weekExcluded.has(p.key)&&defaultSlots>0;
    if(chosen&&!optional)defaultSlots--;
    return {...(carried?before:{}),...p,state:carried?before.state:'idle',selected:chosen};
   });
   renderWeekPhotoControls();
  }
  if($('otaWeek').open)prepareWeekPhotos();
 }
 function prepareWeekPhotos(retry=false){
  const generation=weekPhotoGeneration;
  let started=false;
  for(const [i,p] of weekPhotos.entries()){
   if(p.state!=='idle'&&!(retry&&p.state==='failed'))continue;
   started=true;p.state='loading';
   const task=p.type==='market'?marketPhoto(p.url,i):p.type==='official-extra'?extraFile(p.item,p.url,i):manufacturerImage(p.url,0);
   task.then(file=>{
    if(generation!==weekPhotoGeneration)return;
    const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
    p.file=new File([file],'chiikawa-week-'+(i+1)+'.'+ext,{type:file.type});p.preview=URL.createObjectURL(p.file);p.state='ready';
   }).catch(()=>{if(generation===weekPhotoGeneration)p.state='failed';}).finally(()=>{if(generation===weekPhotoGeneration)renderWeekPhotoControls();});
  }
  if(started)renderWeekPhotoControls();
 }
 $('otaWeek').addEventListener('toggle',()=>{if($('otaWeek').open)prepareWeekPhotos();});
 $('otaWeekRetryPhotos').onclick=()=>prepareWeekPhotos(true);
 $('otaWeekDropFailed').onclick=()=>{
  for(const p of weekPhotos)if(p.selected&&p.state==='failed'){p.selected=false;rememberWeekChoice(p);}
  renderWeekPhotoControls();
 };
 $('otaWeekShare').onclick=async()=>{
  if($('otaWeekShare').disabled)return;
  const text=$('otaWeekText').value.trim(),files=weekPhotos.flatMap((p,i)=>{
   if(!p.selected||!p.file)return [];
   const ext=p.file.type==='image/png'?'png':p.file.type==='image/webp'?'webp':'jpg';
   const name='chiikawa-week-'+(i+1)+'.'+ext;
   return [p.file.name===name?p.file:new File([p.file],name,{type:p.file.type})];
  });
  if(!text||!files.length||files.length>weekPhotoShareLimit||weighted(text)>280)return;
  if(!navigator.share||!navigator.canShare?.({text,files})){
   $('otaWeekCopyStatus').textContent='この端末では写真をまとめて共有できません。本文をコピーして、写真は掲載元から添付してください。';return;
  }
  try{await navigator.share({text,files});$('otaWeekCopyStatus').textContent='共有先で本文と写真をご確認ください。';}
  catch(e){if(e.name!=='AbortError')$('otaWeekCopyStatus').textContent='共有できませんでした。本文をコピーして掲載元をご確認ください。';}
 };
 function renderWeek(today){
  const plan=weeklyPlan(today),button=$('otaWeekToggle'),list=$('otaWeekLinks');
  button.textContent='これから7日のちいかわ'+(plan.rows.length?'（'+plan.rows.length+'件）':'');
  const help=plan.rows.length?displayDay(today)+'〜'+displayDay(plan.till)+'に日付が確認できた予定。掲載元で変更・受付状況をご確認ください。':dailyPending?'予定を確認中…':dailyFailed?'予定を取得できませんでした。':'日付を確認できた予定はありません。';
  $('otaWeekStatus').textContent=plan.options.length&&!plan.rows.length?'候補から予定を1件以上選ぶと、まとめ文案が表示されます。':help+(plan.rows.length&&dailyFailed?' 今日は前回取得分を表示中。':'');
  renderWeekPicker(plan);
  $('otaWeekDraft').hidden=!plan.rows.length;
  setWeekPhotoPlan(plan,today);
  if(plan.rows.length)useWeekText(plan,today);
  const signature=JSON.stringify([plan.body,plan.reply,plan.rows.map(row=>[row.day,row.label,row.name,[...row.refs]])]);
  if(signature===weekRenderSignature)return;
  weekRenderSignature=signature;list.replaceChildren();
  for(const row of plan.rows){
   const li=element('li',displayDay(row.day)+' '+row.label+'｜'+row.name+' ');
   const groups=new Map();for(const source of row.refs.values())groups.set(source,(groups.get(source)||0)+1);
   const seen=new Map();
   for(const [url,source] of row.refs){
    const number=(seen.get(source)||0)+1;seen.set(source,number);
    const actual=row.items.get(url),variant=actual?(seriesMatch(actual)?.member||makerSeriesMatch(actual)?.member):'';
    const label=groups.get(source)>1?source+'（'+(variant||number)+'）':source;
    const a=element('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';li.append(a,' ');
   }
   list.append(li);
  }
 }
 async function copyWeek(id){
  const field=$(id);if(!field.value)return;
  try{await navigator.clipboard.writeText(field.value);$('otaWeekCopyStatus').textContent='コピーしました。';}
  catch(_){field.focus();field.select();$('otaWeekCopyStatus').textContent='文章を選んでコピーしてください。';}
 }
 $('otaWeekCopyText').onclick=()=>copyWeek('otaWeekText');$('otaWeekCopyReply').onclick=()=>copyWeek('otaWeekReply');
 function draftForToday(entry){
  const item=entry.item,sourceFacts=entry.facts||{},m=item.market?marketFacts(item):null;
  if(item.extraSource){
   const standard=sourceDraft(item);
   if(!standard||!venueLastDay(entry,todayJst()))return standard;
   const candidate=standard.replace('\n#ちいかわ','\n🗓️ '+displayDay(sourceFacts.event_end)+'が公式案内の最終日。時間・入場条件は公式へ。\n#ちいかわ');
   return weighted(candidate)<=280?candidate:standard;
  }
  const title=(m?.name||item.title||'').replace(/[♡♥☆★✦]/gu,'').trim();
  const date=k=>exactDay(sourceFacts[k])?sourceFacts[k].replace(/-/g,'/').replace(/\/0/g,'/'):'';
  const price=m?.price||(/^[0-9,]+円$/.test(sourceFacts.price||'')?'掲載価格：'+sourceFacts.price:'');
  const body=['🎀【'+title+'】🎀',m?.reservation?'🗓️ '+m.reservation:date('reservation')?'🗓️ 予約開始：'+date('reservation'):'',m?.release?'📅 '+m.release:date('release')?'📅 発売情報：'+date('release'):'',price?'🛍️ '+price:'','#ちいかわ'].filter(Boolean).join('\n');
  const retail=altSources(item).find(ref=>ref.url===gummyRetailUrl&&ref.schedule.startsWith('発売日：'));
  const richer=retail?body.replace('\n#ちいかわ','\n🏪 ファミマ：'+retail.schedule.replace(/^発売日：/,'')+'\n#ちいかわ'):body;
  return enhanceFreeDraft(weighted(richer)<=280?richer:weighted(body)<=280?body:'',item);
 }
 function todayCategory(title){
  const name=String(title).normalize('NFKC');
  if(/ポップアップ|POP[ -]?UP|コラボカフェ|展覧会|フェア|イベント|催事|開催|入場者特典|スタンプラリー|ノベルティ|抽選|映画ちいかわ/iu.test(name))return 'event';
  if(/Tシャツ|スウェット|パーカー|ルームウェア|トレーナー|靴下|ソックス|アパレル|半袖|長袖/iu.test(name))return 'apparel';
  if(/ヒートカーラー|コスメ|ネイル|リップ|化粧|美容|目元/iu.test(name))return 'beauty';
  if(/ちいプラ|フィギュア|プラモデル|カプセルトイ|ガシャポン|ガチャ/iu.test(name))return 'toy';
  if(/ぬいぐるみ|ぬいマスコット|ぬいポーチ/u.test(name))return 'plush';
  if(/キーホルダー|チャーム|ストラップ|ポーチ|ケース|ミラー|手鏡|リュック|バッグ|缶バッジ|雑貨/u.test(name))return 'goods';
  if(/グミ|チョコ|クッキー|菓子|ドリンク/u.test(name))return 'food';
  if(/書籍|ムック|コミック|絵本|雑誌/u.test(name))return 'book';
  return '';
 }
 // A search candidate is not a confirmed affiliate offer. Never mark exclusive
 // stores, admission, events, or amusement prizes as Amazon/Rakuten stock.
 const todayRetailSources=new Set(['amiami','seven','lawson','family','bakery','chiikawaland','abema_market','yz_goods','anymy','gashaonline','stale','shindaikin']);
 const todayPrizeSources=new Set(['namco','gigo','taito','sega','furyu','parade_prize']);
 function routineAdmission(item){
  return admissionVisitDates(item)||/(?:事前)?入店予約(?:のスケジュール|実施|対象|[^。]{0,30}スケジュール)/u.test(item.title||'');
 }
 function todayPrice(pick){
  const price=item=>String(item?.price||'').normalize('NFKC').trim();
  const exact=v=>/^(?:税込[:：]\s*)?[0-9][0-9,]{0,9}円(?:\s*\(税込\))?$/u.test(v);
  if(pick.group){
   const prices=[...new Set(pick.members.map(price))];
   return prices.length===1&&exact(prices[0])?'各'+prices[0]:'';
  }
  const value=price(pick.entry.item)||String(pick.entry.facts?.price||'').normalize('NFKC').trim();
  return exact(value)?value:'';
 }
 function confirmedTodayLinks(item){
  const value=saved[seriesKey(item)];if(!value)return [];
  return [...new Set(['affiliateApplied','bodyAffiliateApplied'].flatMap(prop=>Object.entries(value[prop]||{}).filter(([k,v])=>['jan','user'].includes(v?.match)&&affTagged(k,v.url)&&[value.text,value.reply].some(t=>(String(t||'').match(/https?:\/\/[^\s<>]+/gu)||[]).includes(v.url))).map(([k])=>k)))];
 }
 function todayPurchaseRoute(pick){
  const item=pick.entry.item,source=item.extraSource||'',name=String(pick.group?.title||item.title||'');
  if(routineAdmission(item)||['admission','booking_deadline','event_start','event_end','first_sale','appearance'].includes(pick.signal.kind)||pick.category==='event'||todayPrizeSources.has(source)||prizeIdentity(item))return '';
  if(/(?:公式(?:オンライン)?ショップ|ちいかわマーケット|ちいかわらんど|会場|店舗)(?:限定|のみ|でのみ)|(?:限定販売|専売)(?:[^。]{0,12})?(?:公式ショップ|会場)/u.test([name,item.schedule].filter(Boolean).join(' ')))return 'exclusive';
  if(item.market||todayRetailSources.has(source))return 'official';
  const physical=!!(pick.category||/(?:マスコット|ぬいぐるみ|グッズ|シール|カード|文具|タオル|食器|カイロ|ライト|ボトル|玩具|ドール|シュシュ|ヘアバンド)/u.test(name));
  const searchable=!!validJan(item)||!!todayPrice(pick)||physical;
  return searchable&&(item.manufacturer||makerKeys.includes(source)||['バンダイ','タカラトミーアーツ'].includes(item.source)||item.source==='PR TIMES'&&physical&&!!todayPrice(pick))?'affiliate':'';
 }
 function todayHasPhoto(pick){return !!(itemPhotos(pick.entry.item).length||pick.members?.some(x=>itemPhotos(x).length));}
 function todayFresh(pick,today){
  const item=pick.entry.item,source=item.market?'market':item.extraSource||({'バンダイ':'bandai','タカラトミーアーツ':'takara'}[item.source]||'list'),status=sourceStatus[source];
  const date=freshNewsDate(item,today);
  if(date)return date;
  if(status?.stale||status?.failed&&!status?.partial)return '';
  return ['announced','listed'].includes(pick.entry.reason)&&exactDay(pick.entry.date)===today&&!routineAdmission(item)?today:'';
 }
 function todayRestock(pick,today){return !!todayFresh(pick,today)&&/再入荷|再販|販売再開/u.test(pick.entry.item.title||'');}
 function todayBreaking(pick,today){
  return pick.signal.tier>0&&!routineAdmission(pick.entry.item)&&todayHasPhoto(pick)&&todayFresh(pick,today)===today&&(pick.signal.kind==='news'||pick.signal.day>today||todayRestock(pick,today));
 }
 function shoppingWeight(pick){
  if(todayPurchaseRoute(pick)!=='affiliate')return 0;
  const item=pick.entry.item;
  return confirmedTodayLinks(item).length?25:affJan(item)?15:7;
 }
 function todayRank(pick,today){
  const {signal:s,entry:{item}}=pick,photo=todayHasPhoto(pick),routine=routineAdmission(item),fresh=todayFresh(pick,today);
  const timing=s.tier===1?52:s.tier===2?(s.day===dayOffset(today,1)?31:18):s.tier===3?15:28;
  const visual=!routine&&photo?36:0;
  const news=photo&&!routine?(fresh===today?39:fresh===dayOffset(today,-1)?18:fresh?9:0):(fresh===today?6:fresh?3:0);
  const route=(todayRevenueOnly?shoppingWeight(pick):Math.min(4,shoppingWeight(pick)))+Math.min(12,Math.max(0,(pick.recentSources||0)-1)*6);
  const topical=photo&&!routine&&/入場者特典|スタンプラリー|ノベルティ|コラボ|抽選|限定|ガチャ/u.test(item.title||'')&&(fresh||s.day===today||s.day===dayOffset(today,1))?30:0;
  return chiBoost(item)+timing+visual+news+route+topical+(todayRestock(pick,today)?12:0)- (routine?75:0);
 }
 function sortTodayPicks(eligible){
  const today=todayJst();
  return [...eligible].sort((a,b)=>{
   const urgentA=a.signal.tier<=0,urgentB=b.signal.tier<=0;
   if(urgentA!==urgentB)return urgentA?-1:1;
   if(urgentA&&urgentB)return a.signal.tier-b.signal.tier||a.signal.key.localeCompare(b.signal.key);
   return todayRank(b,today)-todayRank(a,today)||a.signal.tier-b.signal.tier||a.signal.key.localeCompare(b.signal.key);
  });
 }
 function dailyGrowthPicks(eligible){
  const ranked=sortTodayPicks(eligible),today=todayJst(),picks=[];
  const visits=p=>routineAdmission(p.entry.item);
  // Start with the most relevant three, with at most one routine visit.
  // Then expand up to five for retained urgent or new photo-backed notices.
  // Unselected items remain available below; never auto-post.
  while(picks.length<3){
   const remaining=ranked.filter(p=>!picks.includes(p)&&!(p.signal.tier>0&&visits(p)&&picks.some(visits)));
   if(!remaining.length)break;
   let pick=remaining[0];
   // Only break equal non-urgent ties for a different topic; no date or score override.
   const used=new Set(picks.map(p=>p.category).filter(Boolean));
   if(pick.signal.tier>0&&used.has(pick.category)){
    const other=remaining.find(p=>p.signal.tier===pick.signal.tier&&p.signal.key===pick.signal.key&&todayRank(p,today)===todayRank(pick,today)&&p.category&&!used.has(p.category));
    if(other)pick=other;
   }
   picks.push(pick);
  }
  for(const pick of ranked){
   if(picks.length>=5)break;
   if(!picks.includes(pick)&&(pick.signal.tier<=0||todayBreaking(pick,today)))picks.push(pick);
  }
  const shop=todayRevenueOnly?ranked.find(p=>shoppingWeight(p)>=15&&todayHasPhoto(p)):null;
  if(shop&&!picks.includes(shop)&&picks.length<5&&!picks.some(p=>shoppingWeight(p)>=15))picks.push(shop);
  return sortTodayPicks(picks);
 }
 function todaySlot(pick){
  const today=todayJst(),s=pick.signal;
  if(s.tier<=0)return '優先：締切・予約';
  if(todayRestock(pick,today))return '再入荷・再販情報';
  if(todayBreaking(pick,today))return '速報・新発表';
  if(s.day===today&&/release|sale|launch/.test(s.kind))return '今日：注目情報';
  if(shoppingWeight(pick)>=15)return confirmedTodayLinks(pick.entry.item).length?'収益化・商品一致確認済み':'収益化・JANで照合可能';
  if(s.kind==='news')return todayFresh(pick,today)?'新発表・注目情報':'公式掲載・注目情報';
  if(s.day===today)return '今日：注目情報';
  if(s.day===dayOffset(today,1))return '明日：発売・予定';
  return '今後の予定・注目情報';
 }
 function todayCheckLine({entry,draft,body,group,members,signal,lead=false}){
  const stored=group?currentSeriesDraft(group.id):draft?.[1];
  const savedBody=stored?.text?.trim();
  const prepared=typeof stored?.text==='string'?savedBody:(group?seriesText({...entry.item,title:group.title,seriesMembers:members}):body);
  const measuredBody=(prepared||'')+(stored?.includeLink&&!prepared?.includes(entry.item.url)?'\n\n出典：'+entry.item.source+'\n'+entry.item.url:'');
  const textLabel=!prepared?'本文なし':weighted(measuredBody)>280?'本文を短く':savedBody?'本文あり':'本文案あり';
  const knownDate=group?members.every(m=>{const f=marketFacts(m);return f.release||f.reservation}):!!(Object.keys(scheduleFields).some(k=>exactDay(entry.facts?.[k]))||(entry.item.market&&(marketFacts(entry.item).release||marketFacts(entry.item).reservation)));
  const line=element('span',[textLabel,lead?'':'写真は要確認',signal.tier===3?(officialCapsule(entry.item)?'発売時期のみ':'店頭発売日は未確認'):knownDate?'':'日付は要確認'].filter(Boolean).join(' ・ '));
  line.className='backup-note ota-today-check';return line;
 }
 const extraPhotoHosts={info:['chiikawa-info.jp'],kitan:['kitan.jp'],amiami:['img.amiami.jp','www.amiami.jp','img.amiami.com'],ensky:['www.enskyshop.com','www.ensky.co.jp'],seven:['www.sej.co.jp'],movie:['chiikawa.toho-movie.jp'],chiikawapark:['chiikawapark-tokyo.jp'],mogumogu:['www.chiikawamogumogu.jp','prcdn.freetls.fastly.net'],namco:['bandainamco-am.co.jp'],taito:['www.taito.co.jp'],lawson:['www.lawson.co.jp'],family:['www.family.co.jp'],bakery:['chiikawabakery.jp'],ccp:['www.atpress.ne.jp'],talking_odm:['cdn.shopify.com'],anymy:['anymy.jp', 's3.ap-northeast-1.amazonaws.com'],furyu:['furyuprize.com'],gourmandise:['www.gourmandise.jp', 'makeshop-multi-images.akamaized.net'],gashaonline:['parks2.bandainamco-am.co.jp'],stale:['www.stale.jp'],shindaikin:['shindaikin.jp'],bandai_capsule:['www.bandai.co.jp', 'bandai-a.akamaihd.net'],parade_caps:['www.parade-inc.net'],parade_prize:['www.parade-inc.net'],marui_events:['www.0101.co.jp'],gigo:['assets.gigo.co.jp'],sega:['segaplaza.jp'],takashimaya_kyoto:['www.takashimaya.co.jp'],sogo_omiya:['static.wixstatic.com'],shobido:['cocobeaumo.itembox.cloud'],sunstar:['www.sun-star-st.jp'],lec:['lecinc.itembox.cloud'],yamaka:['baseec-img-mng.akamaized.net'],morishita:['cdn.shopify.com'],ckrestaurant:['cdn.shopify.com','chiikawamarket.jp'],ramenbuta:['cdn.shopify.com','chiikawamarket.jp'],suizokukan:['cdn.shopify.com','chiikawamarket.jp'],marimo:['cdn.shopify.com','chiikawamarket.jp'],kamio:['cdn.shopify.com','chiikawamarket.jp'],smallplanet:['cdn.shopify.com','chiikawamarket.jp'],marushin:['cdn.shopify.com','chiikawamarket.jp'],osk:['cdn.shopify.com','chiikawamarket.jp'],beverly:['cdn.shopify.com','chiikawamarket.jp'],tamadenco:['cdn.shopify.com','chiikawamarket.jp'],bushiroad:['cdn.shopify.com'],sunarrow:['www.sun-arrow.com'],skater:['thumbnail.image.rakuten.co.jp','tshop.r10s.jp','shop.r10s.jp','image.rakuten.co.jp'],agatsuma:['agatsuma.co.jp', 'www.agatsuma.co.jp'],epoch:['epoch.jp'],maxfactory:['www.goodsmile.com'],heart:['heart-ltd.jp'],marumiya:['static.marumiya.co.jp'],dreams:['image1.shopserve.jp']};
 const primaryPhoto=/^https:\/\/(?:prtimes\.jp|prcdn\.freetls\.fastly\.net|www\.bandai\.co\.jp|toy\.bandai\.co\.jp|bandai-a\.akamaihd\.net|assets-toy\.bandai\.co\.jp|www\.takaratomy-arts\.co\.jp)\//;
 function extraPhotoUrl(item,u){
  if(item.dotResearch&&item.extraSource==='dot')return window.sphDotResearch?.photos(item.dotResearch).includes(window.sphDotResearch.photoUrl(u))?window.sphDotResearch.photoUrl(u):'';
  if(item.extraSource==='overseas')return overseasPhoto(u);
  try{const v=new URL(u);return v.protocol==='https:'&&!v.username&&!v.password&&!v.port&&extraPhotoHosts[item.extraSource]?.includes(v.host)&&(item.extraSource!=='ccp'||/^\/releases\/[0-9]{5,8}\/(?:LL_)?img_[0-9]+_[0-9]+\.(?:jpe?g|png|webp)$/i.test(v.pathname))&&(item.extraSource!=='talking_odm'||/^\/s\/files\/1\/0786\/0538\/6009\/files\/[A-Za-z0-9_.%-]+\.(?:jpe?g|png|webp)$/i.test(v.pathname))?v.href:'';}catch(_){return '';}
 }
 function galleryClean(urls){
  const seen=new Set();
  return urls.filter(u=>{
   if(!u||/(?:^|\/)(?:logo|banner|favicon|sprite|related|sns[-_]icon)(?:[._-]|\/)/i.test(u.split('?')[0]))return false;
   const key=u.replace(/[?&](?:width|height|w|h|quality)=\d+(?=&|$)/g,'');
   if(seen.has(key))return false;seen.add(key);return true;
  });
 }
 function itemPhotos(item){
  return galleryClean([...(Array.isArray(item.images)?item.images:[]),item.image,item.thumbnail].map(u=>item.extraSource?extraPhotoUrl(item,u):item.market?marketImage(u):primaryPhoto.test(u||'')?u:'').filter(Boolean)).slice(0,item.extraSource==='gourmandise'?undefined:24);
 }
 function fillPhoto(img,url,fallback,unavailable){
  let active=true;
  img.addEventListener('error',async()=>{
   if(!active)return;active=false;
   if(fallback)try{
    const imgFile=await fallback();
    if(!img.isConnected)return;
    const object=URL.createObjectURL(imgFile),revoke=()=>URL.revokeObjectURL(object);
    img.addEventListener('load',revoke,{once:true});img.addEventListener('error',()=>{revoke();unavailable();},{once:true});
    img.src=object;return;
   }catch(_){}
   if(img.isConnected)unavailable();
  });
  img.src=url;
 }
 // Store the in-flight preview/file per exact image; avoids duplicate loads during row renders.
 const extraMediaCache=new Map();
 async function extraFile(item,url,index){
  if(item.dotResearch&&item.extraSource==='dot'){if(!extraPhotoUrl(item,url))throw Error('確認済みのDot商品画像を選んでください。');return window.sphDotResearch.fetchPhoto(url,index);}
  if(item.extraSource==='overseas'){
   if(!overseasPhoto(url)||!itemPhotos(item).includes(url))throw Error('掲載元の写真を確認してください。');
   const key='overseas\n'+item.url+'\n'+url;
   if(!extraMediaCache.has(key)){
    const task=(async()=>{
     async function checked(r){
      if(!r.ok||Number(r.headers.get('Content-Length'))>6000000)throw Error('写真を取得できません。');
      const b=await r.blob();if(!['image/jpeg','image/png','image/webp'].includes(b.type)||!b.size||b.size>6000000)throw Error('写真形式を確認してください。');
      return b;
     }
     try{return await checked(await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5000)}));}
     catch{
      const a=api('list'),u=new URL(a.url);u.pathname=u.pathname.replace(/\/otaota\.php$/,'/chiikawa-collect.php');
      u.search=new URLSearchParams({source:'photo',feed:'overseas',url:item.url,image:url});
      return checked(await fetch(u,{headers:{Authorization:'Bearer '+a.key},cache:'no-store',signal:AbortSignal.timeout(32000)}));
     }
    })();
    extraMediaCache.set(key,task);task.catch(()=>{if(extraMediaCache.get(key)===task)extraMediaCache.delete(key);});
    if(extraMediaCache.size>24)extraMediaCache.delete(extraMediaCache.keys().next().value);
   }
   const b=await extraMediaCache.get(key);return new File([b],'chiikawa-overseas-'+(index+1)+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[b.type]),{type:b.type});
  }
  if(!extraPhotoUrl(item,url))throw Error('写真の掲載元を確認できませんでした。');
  const key=item.extraSource+'\n'+item.url+'\n'+url;
  if(!extraMediaCache.has(key)){
   const task=(async()=>{
    const a=api('list'),u=new URL(a.url);u.pathname=u.pathname.replace(/\/otaota\.php$/,'/chiikawa-collect.php');
    u.search=new URLSearchParams({source:'photo',feed:item.extraSource,url:item.url,image:url});
    const r=await fetch(u,{headers:{Authorization:'Bearer '+a.key},cache:'no-store',signal:AbortSignal.timeout(19000)});
    if(!r.ok||Number(r.headers.get('Content-Length'))>6000000)throw Error('写真を取得できませんでした。');
    const b=await r.blob(),ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[b.type];
    if(!ext||!b.size||b.size>6000000)throw Error('画像形式または容量を確認してください。');
    return b;
   })();
   extraMediaCache.set(key,task);task.catch(()=>{if(extraMediaCache.get(key)===task)extraMediaCache.delete(key);});
   if(extraMediaCache.size>16)extraMediaCache.delete(extraMediaCache.keys().next().value);
  }
  const b=await extraMediaCache.get(key);
  return new File([b],'chiikawa-photo-'+(index+1)+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[b.type]),{type:b.type});
 }
 function overseasThumbnail(item,onPhotoState,openPhoto){
  const wrap=element('div','');wrap.className='ota-overseas-row-photo';
  const box=element(typeof openPhoto==='function'?'button':'div','');box.className='ota-thumb-slot';
  if(typeof openPhoto==='function'){box.type='button';box.setAttribute('aria-label','おすすめ候補の写真欄を開く');box.onclick=openPhoto;box.disabled=true;}
  const urls=overseasTopPhotoIndexes(item,itemPhotos(item)).map(i=>itemPhotos(item)[i]);
  const note=element('span',urls.length?'写真確認中…':item.overseasPhotoState==='failed'?'写真取得失敗':'画像なし');note.className='ota-thumb-empty';box.append(note);
  const retry=element('button','写真再取得');retry.type='button';retry.className='small-btn ota-photo-row-retry';retry.hidden=true;wrap.append(box,retry);
  let run=0,started=false;
  function loading(){note.textContent='写真確認中…';note.hidden=false;retry.hidden=true;if(typeof openPhoto==='function')box.disabled=true;}
  function attempt(url,blob,seq){return new Promise(resolve=>{
   if(seq!==run||!wrap.isConnected){if(blob)URL.revokeObjectURL(url);return resolve(false);}
   const img=element('img','');img.className='ota-thumb';img.alt='';img.referrerPolicy='no-referrer';img.hidden=true;
   let done=false;const timer=setTimeout(()=>finish(false),blob?5000:3500);
   const finish=ok=>{if(done)return;done=true;clearTimeout(timer);if(blob)URL.revokeObjectURL(url);if(ok&&seq===run&&wrap.isConnected){box.querySelectorAll('img').forEach(i=>{if(i!==img)i.remove();});img.hidden=false;note.hidden=true;if(typeof openPhoto==='function')box.disabled=false;onPhotoState?.('ready');resolve(true);}else{img.remove();resolve(false);}};
   img.onload=()=>finish(true);img.onerror=()=>finish(false);box.append(img);img.src=url;
  });}
  async function load(all=false){
   const seq=++run,limit=all?urls.length:Math.min(4,urls.length);loading();
   if(!urls.length){note.textContent=item.overseasPhotoState==='failed'?'写真取得失敗':'画像なし';retry.hidden=true;onPhotoState?.(item.overseasPhotoState==='failed'?'error':'missing');return;}
   for(const u of urls.slice(0,limit)){if(await attempt(u,false,seq))return;if(seq!==run||!wrap.isConnected)return;}
   for(const u of urls.slice(0,all?Math.min(4,urls.length):1)){
    try{const file=await extraFile(item,u,0);if(seq!==run||!wrap.isConnected)return;if(await attempt(URL.createObjectURL(file),true,seq))return;}catch(_){}
    if(seq!==run||!wrap.isConnected)return;
   }
   note.textContent='写真取得失敗';retry.hidden=false;onPhotoState?.('error');
  }
  retry.onclick=()=>load(true);
  if(urls.length){
   if(typeof IntersectionObserver==='function'){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();if(!started){started=true;load();}}},{rootMargin:'160px'});observer.observe(wrap);}
   else setTimeout(()=>{if(wrap.isConnected)load();},0);
  }else onPhotoState?.(item.overseasPhotoState==='failed'?'error':'missing');
  return wrap;
 }
 function thumbnail(item,onPhotoState,openPhoto){
  if(item.extraSource==='overseas')return overseasThumbnail(item,onPhotoState,openPhoto);
  const checked=galleryClean([...itemPhotos(item),item.image,item.thumbnail].map(u=>item.extraSource?extraPhotoUrl(item,u):item.market?marketImage(u):primaryPhoto.test(u||'')?u:'').filter(Boolean));
  const clickable=typeof openPhoto==='function'&&checked.length>0,box=element(clickable?'button':'div','');
  box.className='ota-thumb-slot'+(clickable?' ota-today-thumb-jump':'');
  if(clickable){
   box.type='button';box.disabled=true;box.setAttribute('aria-label','おすすめ候補の写真欄を開く');box.title='写真欄を開く';box.onclick=openPhoto;
  }
  const note=element('span','画像なし');note.className='ota-thumb-empty';box.append(note);
  function show(pos){
   const src=checked[pos];if(!src){note.hidden=false;note.textContent=checked.length?'画像を取得できません':'画像なし';if(clickable)box.disabled=true;onPhotoState?.(checked.length?'error':'missing');return;}
   const img=element('img','');img.className='ota-thumb';img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';
   img.onload=()=>{note.hidden=true;if(clickable)box.disabled=false;onPhotoState?.('ready');};box.append(img);
   fillPhoto(img,src,item.extraSource?()=>extraFile(item,src,0):null,()=>{img.remove();show(pos+1);});
  }
  if(checked.length)note.hidden=true;
  show(0);if(!checked.length)note.hidden=false;
  if(checked.length){
   const tag=element('span',checked.length+'枚');tag.className='chi-photo-count';box.append(tag);
   if(!clickable){
    box.tabIndex=0;box.setAttribute('aria-label','掲載写真を拡大');
    const expand=()=>{if(typeof showImages==='function')showImages(checked)};
    box.onclick=e=>{e.stopPropagation();expand()};
    box.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();expand()}};
   }
  }
  return box;
 }
 let bookingDeadlineTimer;
 function armBookingDeadline(){
  clearTimeout(bookingDeadlineTimer);
  const now=Date.now(),delays=[...daily,...weekly].map(entry=>bookingCutoff(entry.facts)?.stamp-now).filter(ms=>ms>0&&ms<=86400000);
  if(delays.length)bookingDeadlineTimer=setTimeout(renderToday,Math.min(...delays)+50);
 }
 let todayRevenueOnly=false;
 function renderPostingStats(eligible,today){
  const groups=new Map();let last=0;
  for(const e of Object.values(posting)){
   if(e.state!=='done')continue;last=Math.max(last,e.time);
   const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date(e.time));
   if(day!==today)continue;
   const id=e.batch||'legacy:'+e.time;
   const prev=groups.get(id)||{type:e.postType||(/再入荷|再販/u.test(e.item?.title||'')?'restock':'other'),affiliate:false};
   prev.affiliate=prev.affiliate||e.affiliate===true;groups.set(id,prev);
  }
  const entries=[...groups.values()],num=k=>entries.filter(e=>e.type===k).length;
  $('otaTodayPostedCount').textContent='投稿済み '+entries.length+'件';
  $('otaTodayUnpostedCount').textContent='未投稿候補 '+eligible.length+'件';
  $('otaTodayLastPost').textContent='前回 '+(last?new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(last)):'記録なし');
  $('otaTodayPostMix').textContent='新着・速報 '+num('news')+' ・ 再入荷 '+num('restock')+' ・ まとめ '+num('summary')+' ・ その他 '+num('other')+' ・ 紹介リンク付 '+entries.filter(e=>e.affiliate).length;
 }
 for(const b of document.querySelectorAll('[data-ota-today-mode]'))b.onclick=()=>{
  todayRevenueOnly=b.dataset.otaTodayMode==='affiliate';
  for(const x of document.querySelectorAll('[data-ota-today-mode]'))x.setAttribute('aria-pressed',String(x===b));
  todayMoreKind='all';todayMoreLimit=5;renderToday();
 };
 // The server prepares a small private morning cache. It is only a draft
 // suggestion: current candidates and posting journal always decide eligibility.
 let morningDeck=null,morningRequest=false,morningLast=0,morningDisplayed=new Set(),morningCount=0,morningStockMatches=[],morningCheckedItems=new Map(),morningGroupKeys=new Set();
 async function refreshMorning(force=false){
  if(morningRequest||!cloudSettings().key||(!force&&Date.now()-morningLast<5*60*1000))return;
  morningRequest=true;morningLast=Date.now();
  try{
   const a=api('list'),u=new URL('chiikawa-morning.php',a.url);
   const res=await fetch(u,{headers:{Authorization:'Bearer '+a.key},cache:'no-store',signal:AbortSignal.timeout(10000)});
   const d=await res.json();
   if(!res.ok||!d.ok||d.asOf!==todayJst()||!Array.isArray(d.items)||d.items.length>5)throw Error('morning unavailable');
   morningDeck=d;
   // Rotating shop search can omit a previously prepared item. Recheck the
   // exact Rakuten product without inferring stock from search absence.
   await Promise.all(d.items.filter(r=>r?.kind==='stock'&&r.provider==='rakuten'&&typeof r.url==='string').slice(0,oldStockUsedToday()?0:1).map(async r=>{
    if(evergreenRows.some(x=>x.url===r.url&&x.evergreen.checkedAt>Date.now()-1800000))return;
    const old=morningCheckedItems.get(r.url);if(old&&Date.now()-old.at<30*60*1000)return;
    morningCheckedItems.set(r.url,{at:Date.now(),item:null});
    const result=await checkEvergreenStock({url:r.url,evergreen:{provider:'rakuten',code:r.code||''}});
    if(result?.status==='in_stock')morningCheckedItems.set(r.url,{at:Date.now(),item:result.item});
   }));
  }catch(_){if(morningDeck?.asOf!==todayJst())morningDeck=null;}
  finally{morningRequest=false;if(postingReady&&!selected&&!$('otaPanel').hidden&&makerTab==='today')renderToday();}
 }
 function morningValidBody(text,item){
  return typeof text==='string'&&text.includes('#ちいかわ')&&!/https?:\/\/|#pr\b|[<>]/iu.test(text)&&shopVisible(text)<=145&&weighted(text)<=280&&otaRelevant({title:text,otaTopic:'chiikawa'})&&(!item.ideaShop||shopVisible(morningStockText(text,item))<=145&&weighted(morningStockText(text,item))<=280);
 }
 function morningStockText(text,item){
  const e=item.evergreen;
  if(!e||!affTagged(e.provider,e.affiliate))return '';
  const core=String(text).replace(/\s*#ちいかわ\s*$/u,'').trim();
  return [core,'🛍️ '+item.source+(e.linkMode==='search'?'で検索':''),e.affiliate,'#ちいかわ #pr'].join('\n\n');
 }
 function morningFactsEqual(r,pick){
  const old=r.facts||{},now=pick.entry.facts||{};
  for(const k of ['reservation','admission','booking_deadline','release','appearance','first_sale','event_start','event_end']){
   if((old.dates?.[k]||'')!==(exactDay(now[k])?now[k]:''))return false;
  }
  return String(old.price||'')===String(now.price||pick.entry.item.price||'');
 }
 async function openMorning(item,r){
  const key=seriesKey(item);if(saved[key]||item.shopRound){if(item.ideaShop)openEvergreen(item);else edit(item);return;}
  const variants=r.drafts.filter(t=>morningValidBody(t,item)).map(t=>item.ideaShop?morningStockText(t,item):t);
  if(!variants.length)return;
  await edit(item,variants[0]);
  if(selected?.url!==item.url)return;
  // The existing editor keeps the final copy and sharing workflow; a later
  // edit or affiliate change invalidates the pre-generated variants.
  chiAiVariants=variants;
  currentAiSelection=shopAiSignature(listingAiPayload(selected),selected);
  $('otaOfficialAiText').value=variants[0];$('otaOfficialAiPreview').hidden=false;
  $('otaAiChoices').hidden=variants.length!==3;
  $('otaAiChoices').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===0)));
  $('otaOfficialAiStatus').textContent=r.generation==='ai'?'朝にAIで準備済み。':r.generation==='mixed'?'朝のAI案・確認済み情報の簡易案。':'朝の確認済み情報から準備した無料案。';
 }
 function oldStockUsedToday(){
  const today=todayJst(),isOld=(item,type)=>!!(item?.evergreen||item?.ideaShop)&&!item?.shopRestock&&type!=='restock';
  const at=t=>Number.isFinite(t)&&t>0&&t<Date.now()+600000&&new Date(t+32400000).toISOString().slice(0,10)===today;
  return Object.values(posting).some(e=>e.state==='done'&&isOld(e.item,e.postType)&&at(e.time))||
   Object.values(saved).some(v=>v.state==='done'&&isOld(v.item)&&at(v.finishedAt||v.touchedAt));
 }
 function renderMorningDeck(previous,ranked,eligible){
  morningDisplayed=new Set();morningCount=0;morningStockMatches=[];morningGroupKeys=new Set();
  const data=morningDeck;if(!data||data.asOf!==todayJst()||!Number.isFinite(data.preparedAt))return;
  const matches=[];
  for(const r of data.items){
   if(!r||typeof r.url!=='string'||!Array.isArray(r.drafts)||!Number.isInteger(r.width)||!Number.isInteger(r.height)||Math.max(r.width,r.height)<640)continue;
   let item=null,pick=null;
   if(r.kind==='official'){
    pick=ranked.find(p=>p.entry.item.url===r.url||p.members?.some(m=>m.url===r.url));
    if(!pick)continue;
    // A grouped series retains its own editor; claim readiness only when this
    // exact single product is still a current, unposted candidate.
    if(pick.group){if(morningGroupKeys.has(pick.group.id))continue;item=pick.members.find(m=>m.url===r.url);}
    else item=pick.entry.item;
    const exact=pick.group?daily.find(v=>v.item?.url===r.url):pick.entry;
    if(!item||!exact||!morningFactsEqual(r,{entry:exact})||!itemPhotos(item).includes(r.image))continue;
   }else if(r.kind==='stock'){
    const exact=morningCheckedItems.get(r.url)?.item;
    const live=[...evergreenRows,...(exact?[exact]:[])].find(x=>x.url===r.url&&x.title===r.title&&x.evergreen.image===r.image&&x.evergreen.affiliate===r.affiliate&&x.evergreen.price===r.price);
    if(!live)continue;
    item=evergreenEligible(live,eligible.map(p=>p.entry.item));
    if(!item||item.shopRound)continue;
    const family=evergreenFamily(item);if(family&&evergreenRows.some(x=>x.url!==item.url&&evergreenFamily(x)===family&&evergreenEligible(x,eligible.map(p=>p.entry.item))))continue;
    if(oldStockUsedToday()||matches.some(m=>m.item.ideaShop))continue;
   }
   if(!item||saved[seriesKey(item)]||marked(item)||morningDisplayed.has(item.url)||!r.drafts.some(t=>morningValidBody(t,item)))continue;
   morningDisplayed.add(item.url);if(pick?.group)morningGroupKeys.add(pick.group.id);matches.push({item,r,pick});if(item.ideaShop)morningStockMatches.push(item);
  }
  if(!matches.length)return;
  morningCount=matches.length;
  for(const {item,r} of matches)if(item.ideaShop)rememberEvergreenPhoto(item,item.evergreen.image,{originalWidth:r.width,originalHeight:r.height});
  matches.sort((a,b)=>Number(a.item.ideaShop)-Number(b.item.ideaShop)||(a.item.ideaShop&&b.item.ideaShop?evergreenSignal(b.item).points-evergreenSignal(a.item).points:0));
  const panels=[];
  for(const [stock,subset] of [[false,matches.filter(m=>!m.item.ideaShop)],[true,matches.filter(m=>m.item.ideaShop)]]){
   if(!subset.length)continue;
   const id=stock&&panels.length?'chiMorningStockDeck':'chiMorningDeck';
   const panel=stableTodayNode(previous,'morning:'+id,[stock,subset,subset.map(({item})=>item.ideaShop?evergreenSignal(item).reasons:[])],()=>{
   const panel=element('section','');panel.className='chi-morning-deck';panel.id=id;
   panel.dataset.type=stock?'stock':'official';
   const heading=element('strong',(stock?'本日の通販紹介（最大1件）':'公式情報の準備済み（'+subset.length+'件）'));panel.append(heading);
   const label=element('p',stock?'発売日は未確認。通販商品は補助枠です。':'写真・本文を準備済み。共有前に掲載元を確認できます。');label.className='backup-note';panel.append(label);
   for(const {item,r,pick} of subset){
   const row=element('article','');row.className='ota-row chi-morning-row';const pic=element('div','');pic.className='ota-thumb-slot';
   const img=element('img','');img.alt='掲載元写真';img.className='ota-thumb';img.loading='lazy';pic.append(img);
   fillPhoto(img,r.image,item.ideaShop?()=>shopPhotoFile(item,r.image,0):item.extraSource?()=>extraFile(item,r.image,0):null,()=>{panel.dataset.photoState='error';img.remove();pic.append(element('small','写真再確認'));});
   const info=element('div','');info.className='ota-row-info';info.append(element('strong',item.ideaShop?evergreenBodyTitle(item):item.title),element('small',(r.generation==='ai'?'AI本文':r.generation==='mixed'?'AI・簡易本文':'無料本文')+' ・ 写真 '+r.width+'×'+r.height+'px'));
   if(item.ideaShop){info.append(element('small',(item.evergreen.price>0?item.evergreen.price.toLocaleString('ja-JP')+'円 ・ ':'')+'在庫確認済み（取得時点）'));info.append(element('small','おすすめ理由：'+evergreenSignal(item).reasons.join(' ／ ')));}
   const actions=element('div','');actions.className='ota-row-actions';
   const b=element('button','準備済み');b.type='button';b.className='small-btn';b.onclick=()=>openMorning(item,r);actions.append(b);if(pick?.group){const group=element('button','シリーズ');group.type='button';group.className='small-btn';group.onclick=()=>openSeries(pick.group,pick.members);actions.append(group);}row.append(pic,info,actions);panel.append(row);
   }
   return panel;});
   panels.push(panel);
  }
  return panels;
 }
 // Individual feed/stock/morning requests often finish on different frames.
 // Keep unchanged, already-loaded photo nodes mounted during these paints.
 // A complete candidate (including source URLs, draft, date and visible
 // labels) is the signature, not a title or list position.
 const todayNodeState=new WeakMap();
 let todayPhotoRetryVersion=0;
 function previousTodayNodes(list){
  return new Map([...list.children].map(node=>[todayNodeState.get(node)?.key,node]).filter(([key])=>key));
 }
 function stableTodayNode(previous,key,data,build){
  const signature=JSON.stringify(data),old=previous.get(key),state=old&&todayNodeState.get(old);
  if(state?.signature===signature&&!(old.dataset.photoState==='error'&&state.retry!==todayPhotoRetryVersion))return old;
  const node=build();
  todayNodeState.set(node,{key,signature,retry:todayPhotoRetryVersion});
  return node;
 }
 function reconcileTodayNodes(list,nodes){
  const keep=new Set(nodes);
  for(const node of [...list.children])if(!keep.has(node))node.remove();
  // Do not use replaceChildren or append every node: moving an existing
  // image unnecessarily can cause a fresh lazy decode on mobile Safari.
  let next=list.firstElementChild;
  for(const node of nodes){
   if(node===next)next=next.nextElementSibling;
   else list.insertBefore(node,next);
  }
 }
 function stableTodayCard(previous,pick,lead=false,slot=''){
  const item=pick.entry.item;
  const signature=[pick,lead,slot,todayJst(),freshNewsDate(item,todayJst()),chiBoost(item,true),todayPurchaseRoute(pick),todayPrice(pick),confirmedTodayLinks(item),todayCheckLine({...pick,lead}).textContent,pick.group?currentSeriesDraft(pick.group.id):null];
  return stableTodayNode(previous,'official:'+JSON.stringify([item.url,pick.group?.id||'']),signature,()=>todayCard(pick,lead,slot));
 }
 function renderToday(){queueIdeas();
  armBookingDeadline();renderTodayOverseas();
  const list=$('otaTodayList'),previous=previousTodayNodes(list),nodes=[];morningDisplayed=new Set();morningCount=0;morningStockMatches=[];morningGroupKeys=new Set();$('otaTodayRetry').hidden=!postingReady||!dailyFailed||dailyPending;
  if(!postingReady){reconcileTodayNodes(list,[]);$('otaTodayCount').textContent='確認中';$('otaTodayStatus').textContent='保存した投稿状況を確認中…';renderTodayMore([]);return;}
  const states=Object.entries(saved).filter(([,v])=>!v?.item?.seriesId&&!v?.item?.chiReminder),seen=new Set(),seenSeries=new Set(),eligible=[],available=seriesAvailable();
  const today=todayJst(),warn=dailyAsOf!==today;renderWeek(today);
  const advance=advanceSources.flatMap(key=>{
   const state=sourceStatus[key];if(!state||state.stale||state.failed&&!state.partial)return [];
   return (sourceCache[key]||[]).map(item=>({item,reason:'advance_capsule',facts:item.dateFacts||{}}));
  });
  const officialNew=Object.entries(sourceCache).flatMap(([source,items])=>{const state=sourceStatus[source];if(!state||state.stale||state.failed&&!state.partial)return [];return items.filter(item=>freshNewsDate(item,today)).map(item=>({item,reason:item.market?'listed':'announced',date:freshNewsDate(item,today),facts:{...(item.dateFacts||{}),offerAvailable:item.offerAvailable}}));});
  const scheduledMarket=(sourceStatus.market&&!sourceStatus.market.stale&&(!sourceStatus.market.failed||sourceStatus.market.partial)?sourceCache.market||[]:[]).filter(item=>{const day=marketCollectionDay(item);return day&&day>=today&&day<=dayOffset(today,21);}).map(item=>({item,reason:'release_soon',date:marketCollectionDay(item),facts:{...item.dateFacts,offerAvailable:item.offerAvailable}}));
  const pool=[...(!warn?daily:[]),...scheduledMarket,...officialNew,...advance].map(entry=>({entry,signal:entry?.item?todaySignal(entry,today):null})).filter(x=>x.signal);
  pool.sort((a,b)=>a.signal.tier-b.signal.tier||a.signal.key.localeCompare(b.signal.key));
  chiReminders([...(!warn?daily:[]),...pool.map(p=>p.entry),...Object.entries(sourceCache).filter(([k])=>!sourceStatus[k]?.stale&&!sourceStatus[k]?.failed).flatMap(([,rows])=>(rows||[]).map(item=>({item})))],today);
  const sourcePool=[...Object.values(sourceCache).flat(),...pool.map(x=>x.entry.item)];
  const coverage=new Map();
  for(const sourceItem of sourcePool){
   const jan=validJan(sourceItem);
   if(!jan||!sourceItem.source||!candidateUrl(sourceItem)||!otaRelevant(sourceItem))continue;
   if(!coverage.has(jan))coverage.set(jan,new Map());
   const bucket=coverage.get(jan),old=bucket.get(sourceItem.url);
   if(!old||!freshNewsDate(old,today))bucket.set(sourceItem.url,sourceItem);
  }
  for(let {entry,signal} of pool){
   let item=entry.item;if(!otaRelevant(item)||!candidateUrl(item))continue;
   if(marked(item))continue;
   const key=verifiedProductIdentity(item)||item.dailyKey||candidateUrl(item);if(seen.has(key))continue;seen.add(key);
   const related=coverage.get(validJan(item));
   if(related?.size>1&&!prizeIdentity(item)){
    const equivalent=pool.find(p=>p.signal.tier===signal.tier&&p.signal.key===signal.key&&validJan(p.entry.item)===validJan(item)&&itemPhotos(p.entry.item).length&&otaRelevant(p.entry.item)&&!marked(p.entry.item));
    if(!itemPhotos(item).length&&equivalent)entry=equivalent.entry;
    item=withSources(entry.item,[...related.values()]);entry={...entry,item};
   }
   if(prizeIdentity(item)) {
    // On the same date prefer a result with a photo, keeping its own source and media.
    const photoEntry=pool.find(p=>p.signal.tier===signal.tier&&p.signal.key===signal.key&&
     prizeIdentity(p.entry.item)===key&&itemPhotos(p.entry.item).length);
    if(!itemPhotos(item).length&&photoEntry)entry=photoEntry.entry;
    item=withSources(entry.item,prizePeers(entry.item,sourcePool));entry={...entry,item};
   }
   const records=states.filter(([url,v])=>url===item.url||sameIdentity(item,v?.item));
   const group=seriesMatch(item),members=group?seriesPool(group.id,available).filter(x=>!marked(x)):[];
   if(members.length>1){if(seenSeries.has(group.id))continue;seenSeries.add(group.id);eligible.push({entry,signal,group,members,category:todayCategory(group.title)});continue;}
   const draft=records.find(([,v])=>seriesOpenState(v));
   const body=entry.reason==='advance_capsule'?advanceDraft(item):draftForToday(entry);if(!draft&&!body)continue;
   eligible.push({entry,signal,draft,body,category:todayCategory(item.title)});
  }
  for(const pick of eligible){
   if(pick.group)continue;
   const rows=coverage.get(validJan(pick.entry.item));
   if(!rows)continue;
   pick.recentSources=new Set([...rows.values()].filter(x=>{const day=freshNewsDate(x,today);return day&&day>=dayOffset(today,-2)}).map(x=>x.source)).size;
  }
  renderPostingStats(eligible,today);renderReleaseCollections(today);
  const allRanked=sortTodayPicks(eligible.filter(p=>!todayRevenueOnly||todayPurchaseRoute(p)==='affiliate'||confirmedTodayLinks(p.entry.item).length));
  const prepPanels=renderMorningDeck(previous,allRanked,eligible)||[];
  const ranked=allRanked.filter(p=>!morningDisplayed.has(p.entry.item.url)&&!(p.group&&morningGroupKeys.has(p.group.id))),picks=dailyGrowthPicks(ranked);
  $('otaTodayCount').textContent=picks.length?'（'+picks.length+'件）':dailyPending?'確認中':dailyFailed?'要再取得':dailyChecked?'（0件）':'確認中';
  $('otaTodayStatus').textContent=picks.length?'未投稿 '+picks.length+'件。確認して下書きへ'+(dailyFailed?'（一部更新できなかったため、表示できる候補のみ）':''):dailyPending?'候補を確認中…':dailyFailed?'投稿候補を取得できませんでした。':dailyChecked?(todayRevenueOnly?'収益化候補は見つかりませんでした。':'今すぐ投稿できる未投稿候補はありません。'):'候補を確認中…';
  picks.forEach((pick,index)=>nodes.push(stableTodayCard(previous,pick,index===0,todaySlot(pick))));
  for(const pane of prepPanels.filter(p=>p.dataset.type==='official'))nodes.push(pane);
  const top=new Set(picks);renderTodayMore(ranked.filter(p=>!top.has(p)),picks.length);
  for(const pane of prepPanels.filter(p=>p.dataset.type==='stock'))nodes.push(pane);
  renderEvergreen({append:(...children)=>nodes.push(...children)},picks,eligible,previous);
  reconcileTodayNodes(list,nodes);
  if(!dailyPending&&dailyChecked&&!$('otaPanel').hidden&&makerTab==='today'){refreshEvergreen();refreshMorning();}
  if(morningCount){const current=Number($('otaTodayCount').textContent.match(/（(\d+)件）/)?.[1]||0);$('otaTodayCount').textContent='（'+(current+morningCount)+'件）';$('otaTodayStatus').textContent='公式準備済み '+(morningCount-morningStockMatches.length)+'件'+(picks.length?' ／ 公式候補 '+picks.length+'件':'')+(morningStockMatches.length?' ／ 通販補助 1件':'')+'（共有前に確認）';}
 }
 function todayCard(pick,lead=false,slot=''){
   const {entry,signal,draft,body,group,members}=pick;
   const item=entry.item,row=element('article','');row.className='ota-row'+(lead?' ota-today-lead':'');
   const info=element('div','');info.className='ota-row-info';
   const photoState=lead?element('span','掲載元の写真を確認中…'):null;
   if(photoState){photoState.id='otaTodayLeadPhoto';photoState.className='backup-note ota-today-lead-photo';}
   const preview=group?(members.find(x=>itemPhotos(x).length)||item):item;
   const check=todayCheckLine({entry,signal,draft,body,group,members,lead}),originalCheck=check.textContent;
   row.append(thumbnail(preview,status=>{
    row.dataset.photoState=status;
    if(photoState)photoState.textContent={ready:'掲載元の写真あり・利用可否は要確認（タップで写真欄へ）',error:'写真を取得できませんでした',missing:'一覧で確認できる写真なし'}[status];
    else check.textContent=originalCheck.replace('写真は要確認',status==='ready'?'写真あり（利用要確認）':status==='error'?'写真取得失敗':'写真は要確認');
   },lead?()=>{b.click();jumpChiikawaEditor('otaPhotosTitle');}:null));
   if(lead){const label=element('span','今日のおすすめ');label.className='ota-today-lead-label';info.append(label);}
   if(slot){const label=element('span',slot);label.className='ota-today-slot';info.append(label);}
   const fresh=freshNewsDate(item,todayJst());const meta=element('span',[fresh&&signal.kind!=='news'?'発表 '+displayDay(fresh):null,signal.label,signal.day?displayDay(signal.day):null,item.source].filter(Boolean).join(' ・ '));meta.className='backup-note';
   info.append(meta,element('strong',group?group.title:item.title));
   const reason=chiBoost(item,true);if(reason)info.append(element('span',reason));
   if(pick.recentSources>=2)info.append(element('span','掲載急増・3日間で'+pick.recentSources+'媒体（JAN一致）'));
   const route=todayPurchaseRoute(pick),price=todayPrice(pick),confirmed=confirmedTodayLinks(item);
   if(route||price||confirmed.length){const badges=element('div','');badges.className='ota-today-badges';
    if(price){const tag=element('span',price);tag.className='ota-today-price';tag.title='公式掲載価格（販売店の実売価格は未確認）';badges.append(tag);}
    if(route){const tag=element('span',{affiliate:'収益化候補',exclusive:'公式・店舗限定',official:'公式・掲載店'}[route]);tag.className='ota-today-route';tag.dataset.route=route;tag.title=route==='affiliate'?'Amazon・楽天の購入先を検索できる候補。販売・アフィリエイト可否は未確認。':'公式・掲載店の情報を確認してください。';badges.append(tag);}
    if(confirmed.length){const tag=element('span','一致確認済リンク：'+confirmed.map(affStore).join('・'));tag.className='ota-today-route';tag.dataset.route='confirmed';tag.title='JAN一致または手動で商品一致を確認した下書きのリンク。現在の在庫は未確認。';badges.append(tag);}
    info.append(badges);
   }
   info.append(check);if(photoState)info.append(photoState);if(group)info.append(seriesDetails(members));else {const stores=prizeStoreLinks(item);if(stores)info.append(stores);}row.append(info);
   const actions=element('div','');actions.className='ota-row-actions';
   const b=group?seriesButton(group,members):element('button',draft?'続きから':'投稿準備');b.type='button';b.className='small-btn';if(!group&&!draft&&route==='affiliate')trackOffers(b,item);
   if(lead)b.setAttribute('aria-describedby','otaTodayLeadPhoto');
   if(!group)b.onclick=()=>{if(draft&&draft[0]!==item.url){edit(withSources({...draft[1].item,dailyKey:item.dailyKey},[item,...(item.relatedSources||[])]));}else edit(item,body);};
   actions.append(b);row.append(actions);return row;
 }
 let todayMoreKind='all',todayMoreLimit=5,todayMoreRows=[],todayMoreDay='',todayTopCount=0;
 const todayKindButtons=Array.from(document.querySelectorAll('[data-ota-today-kind]'));
 function todayKind(pick){
  const kind=pick.signal.kind;
  if(['admission','reservation','booking_deadline'].includes(kind))return 'booking';
  if(['event_start','event_end'].includes(kind))return 'event';
  if(kind==='advance')return 'advance';
  if(['release','appearance','first_sale'].includes(kind))return 'product';
  return pick.category==='event'?'event':(todayPurchaseRoute(pick)||pick.category)?'product':'news';
 }
 function renderTodayMore(rows=todayMoreRows,topCount=todayTopCount){
  const day=todayJst(),pane=$('otaTodayMore'),list=$('otaTodayMoreList');
  if(todayMoreDay!==day){todayMoreDay=day;todayMoreKind='all';todayMoreLimit=5;pane.open=false;}
  todayMoreRows=rows;todayTopCount=topCount;pane.hidden=!rows.length;
  $('otaTodayMoreTitle').textContent='ほかの投稿候補（'+rows.length+'件）';
  let extra=$('chiMorePreview');
  if(!extra){extra=element('div','');extra.id='chiMorePreview';pane.before(extra)}
  extra.replaceChildren();extra.hidden=pane.open||!rows.length||topCount>=5;
  if(!extra.hidden){
   extra.append(element('strong','💡 あわせてチェック'));
   for(const pick of rows.slice(0,Math.max(0,5-topCount))){
    const item=pick.entry.item;
    const btn=ideaBtn((pick.group?.title||item.title)+'　›',()=>{
     if(pick.group)openSeries(pick.group,pick.members);
     else if(pick.draft&&pick.draft[0]!==item.url)edit(withSources({...pick.draft[1].item,dailyKey:item.dailyKey},[item,...(item.relatedSources||[])]));
     else edit(item,pick.body)
    });
    btn.style.cssText='display:block;width:100%;text-align:left;white-space:normal;overflow-wrap:anywhere;height:auto;min-height:42px;margin:6px 0;padding:9px';
    extra.append(btn)
   }
  }
  if(!pane.open||!rows.length)return;
  for(const b of todayKindButtons)b.setAttribute('aria-pressed',String(b.dataset.otaTodayKind===todayMoreKind));
  const filtered=todayMoreKind==='all'?rows:rows.filter(p=>todayMoreKind==='affiliate'?(todayPurchaseRoute(p)==='affiliate'||confirmedTodayLinks(p.entry.item).length):todayKind(p)===todayMoreKind);
  $('otaTodayMoreStatus').textContent=filtered.length?filtered.length+'件 ・ 上のおすすめ'+todayTopCount+'件を除く':'この種類の追加候補はありません。';
  const previous=previousTodayNodes(list);
  reconcileTodayNodes(list,filtered.slice(0,todayMoreLimit).map(pick=>stableTodayCard(previous,pick)));
  $('otaTodayNext').hidden=filtered.length<=todayMoreLimit;
  $('otaTodayNext').textContent='もっと見る（あと'+Math.max(0,filtered.length-todayMoreLimit)+'件）';
 }
 $('otaTodayMore').addEventListener('toggle',()=>{renderTodayMore();});
 for(const b of todayKindButtons)b.onclick=()=>{todayMoreKind=b.dataset.otaTodayKind;todayMoreLimit=5;renderTodayMore();};
 $('otaTodayNext').onclick=()=>{todayMoreLimit+=5;renderTodayMore();};
 async function refreshToday(force=false){
  if(dailyPending||(!force&&dailyAsOf===todayJst()&&Date.now()-dailyChecked<120000))return;
  const requestedDay=todayJst();
  dailyPending=true;dailyFailed=false;todayPhotoRetryVersion++;renderToday();
  try{
   const a=api('list'),u=new URL(a.url);u.pathname=u.pathname.replace(/\/otaota\.php$/,'/chiikawa-collect.php');u.search='?source=today';
   const r=await fetch(u,{headers:{Authorization:'Bearer '+a.key},cache:'no-store',signal:AbortSignal.timeout(12000)});
   const d=await r.json();
   if(!r.ok||!d.ok||!Array.isArray(d.candidates)||d.asOf!==todayJst())throw Error('daily data unavailable');
   daily=d.candidates;weekly=Array.isArray(d.weekly)?d.weekly:[];dailyAsOf=d.asOf;
  }catch(_){dailyFailed=true;}
  finally{
   dailyChecked=Date.now();dailyPending=false;
   if(requestedDay!==todayJst()&&dailyAsOf!==todayJst()&&newsBrowseVisible())refreshToday(true);
   else renderToday();
  }
 }
 // An installed app may be left open all night without a visibility event.
 let todayRolloverTimer, todayRolloverDay='',todayRolloverSlot='',lastTodayFeedRefresh=0;
 const todayPollMs=5*60*1000;
 function newsBrowseVisible(){return !document.hidden&&!$('otaPanel').hidden&&!$('otaBrowse').hidden&&['today','news'].includes(makerTab);}
 function maintainToday(atResume=false){
  clearTimeout(todayRolloverTimer);
  if(!newsBrowseVisible())return;
  const day=todayJst(), changed=!!todayRolloverDay&&todayRolloverDay!==day;
  const now=Date.now(),bounds=['08:00','12:00','18:00'].map(time=>Date.parse(day+'T'+time+':00+09:00'));
  const slot=day+':'+bounds.filter(t=>t<=now).length,slotChanged=!!todayRolloverSlot&&todayRolloverSlot!==slot;
  todayRolloverDay=day;todayRolloverSlot=slot;
  const boundary=bounds.find(t=>t>now)||Date.parse(dayOffset(day,1)+'T00:00:00+09:00');
  const poll=makerTab==='today'&&started&&now-lastTodayFeedRefresh>=todayPollMs;
  const next=makerTab==='today'?Math.min(boundary,now+todayPollMs):boundary;
  todayRolloverTimer=setTimeout(()=>maintainToday(true),Math.max(50,next-now+50));
  if(changed||slotChanged||poll||atResume)refreshToday(changed||slotChanged||poll);
  if(makerTab==='today'&&(changed||poll||atResume))refreshOverseas();
  if((slotChanged||poll)&&started){lastTodayFeedRefresh=now;sourceActions.forEach(action=>refreshOne(action,true));}

 }
 function snapshotTime(value){
  const t=Date.parse(value||'');if(!Number.isFinite(t)||t>Date.now()+60000)return '';
  return new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t);
 }
 function advanceMonth(item){
  const m=/^(20[0-9]{2})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12][0-9]|3[01])|\/(上旬|中旬|下旬))?$/.exec((capsuleTiming(item))||'');
  return m?{prefix:m[1]+'年'+Number(m[2])+'月',key:m[1]+'-'+m[2]+'-'+(m[3]||({上旬:'01',中旬:'11',下旬:'21'}[m[4]])||'00'),suffix:m[3]?Number(m[3])+'日':m[4]||''}:null;
 }
 function advanceStatus(item){
  if(officialCapsule(item))return sourceStatus[item.extraSource]?.stale?'前回取得したメーカー情報':item.dateFacts?.appearance?'メーカー公式の展開情報':'メーカー公式の発売情報';
  if(sourceStatus[item.extraSource]?.stale)return '前回取得分・受付状況は要確認';
  return {open:'予約受付中',closed:'予約受付終了',upcoming:'受付開始前',unknown:'予約状況は掲載元で確認'}[item.preorderStatus]||'予約状況は掲載元で確認';
 }
 function advanceDraft(item){
  const official=officialCapsule(item);
  const body=['🔎 ちいかわガチャ'+(official?(item.dateFacts?.appearance?'展開情報':'発売情報'):'先行情報'),item.title,item.schedule,advanceStatus(item),official?'※取扱店舗・在庫は未確認です。':'※店頭発売日・在庫は未確認です。','#ちいかわ'].filter(Boolean).join('\n');
  return weighted(body)<=280?body:sourceDraft(item);
 }
 let advanceShowHistory=false;
 function renderAdvance(){
  const list=$('otaAdvanceList'),status=$('otaAdvanceStatus'),toggle=$('otaAdvanceToggle'),more=$('otaAdvanceMore');
  list.replaceChildren();
  if(!postingReady){status.textContent='保存した投稿状況を確認中…';return;}
  const today=todayJst();
  const pool=advanceSources.flatMap(source=>sourceCache[source]||[]).filter(item=>!marked(item)&&candidateUrl(item));
  const score=item=>advanceMonth(item)?.key||'9999-99-99';
  const older=item=>{
   if(capsuleClosed(item)||/(?:発売|販売|予約)(?:日|開始|受付)?(?:の|を)?(?:延期|中止|停止|見合わせ)/u.test(item.title||''))return true;
   const raw=capsuleTiming(item),day=exactDay(raw);
   return day?day<today:!!advanceMonth(item)&&score(item).slice(0,7)<today.slice(0,7);
  };
  pool.sort((a,b)=>score(a).localeCompare(score(b))||Number(older(a))-Number(older(b))||a.title.localeCompare(b.title,'ja'));
  const unique=new Map();
  for(const item of pool){
   const id=verifiedProductIdentity(item)||candidateUrl(item),before=unique.get(id);
   if(!before||older(before)&&!older(item))unique.set(id,item);
  }
  const all=[...unique.values()].sort((a,b)=>score(a).localeCompare(score(b))||Number(older(a))-Number(older(b))||a.title.localeCompare(b.title,'ja'));
  const current=all.filter(item=>!older(item)),history=all.length-current.length,rows=advanceShowHistory?all:current;
  toggle.textContent='先行発見：ガチャ'+(all.length?'（'+all.length+'件）':'');
  const historyButton=$('otaAdvanceHistory');
  historyButton.hidden=!history;
  historyButton.textContent=advanceShowHistory?'終了分を隠す':'終了・日程経過分も表示（'+history+'件）';
  historyButton.setAttribute('aria-pressed',String(advanceShowHistory&&!!history));
  const snapshots=advanceSources.filter(key=>sourceStatus[key]?.stale);
  const failed=advanceSources.filter(key=>sourceStatus[key]?.failed&&!sourceStatus[key]?.stale);
  const pending=advanceSources.some(key=>sourcePending[key]||!sourceStatus[key]);
  status.textContent=[pending?'掲載状況を確認中…':rows.length?'発売・入荷・お届けが近い順／日程不明は後ろ':history?'現在チェックできる候補はありません。終了分は表示を切り替えて確認できます。':'現在、未投稿の先行候補はありません。',history&&!advanceShowHistory&&rows.length?'終了・日程経過 '+history+'件は非表示':'',snapshots.length?'前回の取得：'+snapshots.map(x=>sourceLabels[x]).join('、'):'',failed.length?'取得できなかった情報元：'+failed.map(x=>sourceLabels[x]).join('、'):''].filter(Boolean).join(' ・ ');
  for(const item of rows.slice(0,advanceLimit)){
   const row=element('article','');row.className='ota-row';
   const thumb=thumbnail(item);
   const info=element('div','');info.className='ota-row-info';const meta=element('span',[item.source,advanceStatus(item),older(item)&&!capsuleClosed(item)?'掲載日程を経過':''].filter(Boolean).join(' ・ '));meta.className='backup-note';
   const title=element('strong',item.title),when=element('div',String(item.schedule||'日程は掲載元で確認'));when.className='backup-note';
   info.append(meta,title,when);
   const button=element('button','下書き');button.className='small-btn';button.type='button';
   button.onclick=()=>edit(item,advanceDraft(item));
   row.append(thumb,info,button);list.append(row);
  }
  more.hidden=rows.length<=advanceLimit;
 }
 const makers={
  bandai:{label:'バンダイ',keys:['bandai','bandai_capsule']},
  takara:{label:'タカラトミーアーツ',keys:['takara']},
  ensky:{label:'エンスカイ',keys:['ensky']},
  kitan:{label:'キタンクラブ',keys:['kitan']},
  gourmandise:{label:'グルマンディーズ',keys:['gourmandise']},
  furyu:{label:'フリュー',keys:['furyu']},sega:{label:'セガ',keys:['sega']},
  shobido:{label:'粧美堂',keys:['shobido']},
  sunstar:{label:'サンスター文具',keys:['sunstar']},
  lec:{label:'レック',keys:['lec']},yamaka:{label:'山加商店',keys:['yamaka']},morishita:{label:'モリシタ',keys:['morishita']},
  ckrestaurant:{label:'ちいかわレストラン',keys:['ckrestaurant']},ramenbuta:{label:'ちいかわラーメン豚',keys:['ramenbuta']},suizokukan:{label:'ちいかわ水族館',keys:['suizokukan']},marimo:{label:'マリモクラフト',keys:['marimo']},kamio:{label:'カミオジャパン',keys:['kamio']},smallplanet:{label:'スモール・プラネット',keys:['smallplanet']},marushin:{label:'丸眞',keys:['marushin']},osk:{label:'オーエスケー',keys:['osk']},beverly:{label:'ビバリー',keys:['beverly']},tamadenco:{label:'多摩電子工業',keys:['tamadenco']},sunarrow:{label:'サン・アロー',keys:['sunarrow']},skater:{label:'スケーター',keys:['skater']},bushiroad:{label:'ブシロード',keys:['bushiroad']},
  agatsuma:{label:'アガツマ',keys:['agatsuma']},
  epoch:{label:'エポック社',keys:['epoch']},
  maxfactory:{label:'マックスファクトリー',keys:['maxfactory']},
  heart:{label:'ハート',keys:['heart']},marumiya:{label:'丸美屋',keys:['marumiya']},
  dreams:{label:'ドリームズ',keys:['dreams']},
  parade:{label:'パレード',keys:['parade_caps','parade_prize']},
  capsule_reserve:{label:'ガチャ予約・卸',keys:['gashaonline','stale','shindaikin']},
  hobby_reserve:{label:'ホビー予約',keys:['amiami']}
 };
 const makerKeys=Object.values(makers).flatMap(v=>v.keys);
 const makerStateKey='chiikawaMakerViewV1';
 let makerTab='news',makerFilter='all',makerVisibility='unseen',makerSort='new',makerLimit=12;
 try{
  const saved=JSON.parse(localStorage.getItem(makerStateKey)||'{}')||{};
  if(['today','news','makers','overseas'].includes(saved.tab))makerTab=saved.tab;
  if(Object.hasOwn(makers,saved.maker))makerFilter=saved.maker;
  if(['unseen','all','soon'].includes(saved.visibility))makerVisibility=saved.visibility;
  if(['new','release','recommend'].includes(saved.sort))makerSort=saved.sort;
 }catch(_){}
 // Overseas news is a separate, public-source-only feed; never merge it into Japanese news.
 const overseasRegions={TW:'台湾',KR:'韓国',CN:'中国',HK:'香港'};
 const overseasPublishers={tw0:['TW','event.abigart.app'],huashan:['TW','www.huashan1914.com'],skm:['TW','www.skm.com.tw'],yz_tw:['TW','yz-store.com'],popcon:['KR','www.popcondplay.com'],daewon:['KR','www.daewonshop.com'],olive:['KR','www.oliveyoung.co.kr'],everland:['KR','web.everland.com'],cn_official:['CN','www.sina.cn'],miniso:['CN','www.sina.cn'],alifish:['CN','www.sina.cn'],calbee:['CN','www.sina.cn'],hk_shop:['HK','www.instagram.com'],yz_hk:['HK','yz-store.com'],moko:['HK','www.moko.com.hk'],hk711:['HK','www.7-eleven.com.hk'],octopus:['HK','www.octopus.com.hk']};
 const overseasSourceHomes={tw0:'linktr.ee'};
 let overseasData=null,overseasLoading=false,overseasLoadError=false,overseasFallback=false,overseasRegion='all',overseasKind='all',overseasState='unseen',overseasSort='recommend',overseasLimit=10,overseasLastFetch=0;
 function overseasLink(raw,host){
  try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.hostname===host?u.href:'';}catch{return '';}
 }
 function overseasPhoto(raw){
  try{const u=new URL(raw),hosts=['cdn.popcondplay.com','files.huashan1914.com','yz-store.com','web.everland.com','www.moko.com.hk','img.skmbuy.com.tw'];
   return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&(hosts.includes(u.hostname)||/^wx[1-4]\.sinaimg\.cn$/.test(u.hostname))&&/\.(?:jpe?g|png|webp)$/i.test(u.pathname)?u.href:'';
  }catch{return '';}
 }
 function overseasCandidate(row){
  const p=overseasPublishers[row?.sourceId],url=p&&overseasLink(row.url,p[1]);
  if(!url||p[0]!==row.region||row.verification!=='official'||!['goods','event'].includes(row.kind)||typeof row.title!=='string'||!row.title.trim()||row.title.length>180||!(/chiikawa|吉伊卡哇|吉伊卡娃|ちいかわ|치이카와|먼작귀/i.test(row.originalTitle||'')))return null;
  if(['cn_official','miniso','alifish','calbee'].includes(row.sourceId)&&!/^\/news\/detail\/\d+\.html$/.test(new URL(url).pathname))return null;
  if(row.sourceId==='popcon'&&!/^\/ip\/news\/view\/\d+$/.test(new URL(url).pathname))return null;
  const dateFacts={};for(const k of ['event_start','event_end','release','reservation','booking_deadline']){const date=exactDay(row.dateFacts?.[k]);if(date)dateFacts[k]=date;}
  const identity=String(row.identity||url).slice(0,240);
  const images=[...new Set((Array.isArray(row.images)?row.images:[]).map(overseasPhoto).filter(Boolean))].slice(0,20);
  const details=(Array.isArray(row.details)?row.details:[]).filter(d=>d&&['contents','price','store','availability','entry','limit','hours','date','location','notice'].includes(d.kind)&&typeof d.text==='string'&&d.text.trim().length>0&&d.text.length<=110&&!/[<>\x00-\x1f]|https?:\/\//u.test(d.text)).map(d=>({kind:d.kind,text:d.text.trim()})).slice(0,10);
  const photoRoles={};for(const image of images){const role=row.photoRoles?.[image];if(['character','product','hero','guide'].includes(role))photoRoles[image]=role;}
  return {url,title:row.title,source:String(row.source||'公式').slice(0,60),otaTopic:'chiikawa',extraSource:'overseas',overseasRegion:row.region,overseasSource:row.sourceId,overseasKind:row.kind,overseasIdentity:identity,overseasOriginal:String(row.originalTitle||'').slice(0,160),overseasTranslation:row.needsTranslation===true,date:exactDay(row.date)||'',dateFacts,schedule:String(row.schedule||'').slice(0,100),images,overseasDetails:details,overseasPhotoRoles:photoRoles,overseasPhotoState:['listed','none','failed','stale'].includes(row.photoState)?row.photoState:images.length?'listed':'none'};
 }
 const overseasFactIcons={contents:'💖',price:'💰',store:'🛍️',availability:'🛍️',entry:'🎟️',limit:'📌',hours:'⏰',date:'🗓️',location:'📍',notice:'📌'};
 function overseasFactLines(item,kind='detail'){
  const rows=Array.isArray(item.overseasDetails)?item.overseasDetails:[];
  const order=kind==='flash'?['date','entry','contents','store','price','location','availability','limit','hours']:['contents','price','entry','store','date','availability','location','limit','hours'];
  const selected=order.flatMap(k=>rows.filter(x=>x.kind===k));
  // Keep regional conditions and product names together. Do not turn an announcement into a release.
  const schedule=item.schedule?'🗓️ '+item.schedule:'';
  return {schedule,details:selected};
 }
 function overseasDraft(item,kind='detail',budget=280){
  const head='🌏【海外'+(item.overseasKind==='event'?'イベント':'グッズ')+'情報｜'+overseasRegions[item.overseasRegion]+'】';
  const name='🎀 '+cleanChiikawaTitle(item.title,item),end='#ちいかわ',lines=[head,name];
  const {schedule,details}=overseasFactLines(item,kind);
  const add=(line)=>{if(line&&!lines.includes(line)&&weighted([...lines,line,end].join('\n'))<=budget){lines.push(line);return true;}return false;};
  if(weighted([...lines,end].join('\n'))>budget)lines[1]='🎀 '+[...cleanChiikawaTitle(item.title,item)].slice(0,60).join('');
  // Event periods are indispensable. A product's publication date is lower priority than its actual contents.
  const vitalSchedule=item.overseasKind==='event'||item.dateFacts?.release||item.dateFacts?.reservation||kind==='flash';
  if(vitalSchedule)add(schedule);
  if(kind==='cute')add(item.overseasKind==='event'?'海外のちいかわイベントも気になりますね💗':'気になる海外のちいかわグッズ💗');
  // A confirmed sales channel matters alongside product contents. Place it before a low-value publication date.
  const priority=kind==='flash'?details:details.filter(d=>d.kind==='contents').slice(0,2).concat(details.filter(d=>d.kind!=='contents'),details.filter(d=>d.kind==='contents').slice(2));
  for(const fact of priority)add((overseasFactIcons[fact.kind]||'📌')+' '+fact.text);
  if(!vitalSchedule)add(schedule);
  return [...lines,end].join('\n');
 }
 function overseasDays(day,today){return exactDay(day)?Math.round((Date.parse(day+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000):Infinity;}
 function overseasTiming(item,today){
  const f=item.dateFacts||{},future=['booking_deadline','reservation','release','event_start','event_end'].map(k=>({key:k,day:exactDay(f[k])})).filter(x=>x.day&&x.day>=today).sort((a,b)=>a.day.localeCompare(b.day));
  return future[0]||null;
 }
 function overseasRank(item,today,sort=overseasSort){
  const f=item.dateFacts||{},days=overseasDays(item.date,today),upcoming=overseasTiming(item,today);
  const diff=upcoming?overseasDays(upcoming.day,today):Infinity;
  if(sort==='new')return [Number.isFinite(days)&&days<=0?0:1,-(Date.parse(item.date||'')||0)];
  if(sort==='schedule')return [upcoming?0:1,diff,-(Date.parse(item.date||'')||0)];
  const urgent=['booking_deadline','reservation','release','event_start','event_end'].some(k=>{const d=overseasDays(f[k],today);return d>=0&&d<=1;});
  const fresh=Number.isFinite(days)&&days<=0&&days>=-2;
  const tier=urgent?0:fresh?1:diff<=7?2:days>=-7&&days<=0?3:upcoming?4:5;
  return [tier,tier===0||tier===2||tier===4?diff:0,-(Date.parse(item.date||'')||0),item.images?.length?-1:0];
 }
 function overseasCompare(a,b,today){const x=overseasRank(a,today),y=overseasRank(b,today);for(let n=0;n<Math.max(x.length,y.length);n++){const l=x[n]??0,r=y[n]??0;if(l!==r)return l<r?-1:1;}return a.title.localeCompare(b.title,'ja');}
 function overseasPhotoRank(item,url){return {character:0,product:1,hero:2,guide:4}[item.overseasPhotoRoles?.[url]]??3;}
 function overseasTopPhotoIndexes(item,urls){return urls.map((u,i)=>({i,rank:overseasPhotoRank(item,u)})).sort((a,b)=>a.rank-b.rank||a.i-b.i).map(x=>x.i);}
 function overseasFlags(item,today){
  const f=item.dateFacts||{},flags=[];
  const add=(type,label,day='')=>flags.push({type,label:label+(day?' '+displayDay(day):'')});
  if(item.date===today)add('urgent','本日発表');
  else if(item.date===dayOffset(today,-1))add('fresh','昨日発表');
  if(exactDay(f.booking_deadline)&&f.booking_deadline>=today&&f.booking_deadline<=dayOffset(today,7))add(f.booking_deadline<=dayOffset(today,1)?'urgent':'soon','予約締切',f.booking_deadline);
  if(exactDay(f.reservation)&&f.reservation>=today&&f.reservation<=dayOffset(today,7))add(f.reservation===today?'urgent':'soon',f.reservation===today?'本日予約開始予定':'予約開始予定',f.reservation);
  if(exactDay(f.release)&&f.release>=today&&f.release<=dayOffset(today,7))add(f.release===today?'urgent':'soon',f.release===today?'本日販売・掲載予定':'近日発売予定',f.release);
  if(exactDay(f.event_start)&&f.event_start>today&&f.event_start<=dayOffset(today,7))add('soon','近日開催',f.event_start);
  if(exactDay(f.event_start)&&exactDay(f.event_end)&&f.event_start<=today&&f.event_end>=today)add(f.event_end===today?'urgent':'active',f.event_end===today?'本日終了予定':'開催期間中');
  else if(f.event_start===today)add('urgent','本日開催開始予定');
  return flags;
 }
 function overseasRow(item,today,sources){
  const row=element('article','');row.className='ota-row';const info=element('div','');info.className='ota-row-info';
  const flags=[overseasRegions[item.overseasRegion],item.overseasKind==='event'?'イベント':'グッズ',item.source,item.overseasTranslation?'原文・翻訳要確認':'公式情報',sources.find(s=>s.id===item.overseasSource)?.state==='stale'?'前回取得分':'',item.overseasPhotoState==='stale'?'写真は前回取得分':'',statusOf(item)==='done'?'投稿済み':statusOf(item)==='skip'?'見送り':''];
  const meta=element('span',flags.filter(Boolean).join(' ・ '));meta.className='backup-note';
  const when=element('span',item.schedule||'日程は公式ページで確認');when.className='backup-note';
  const detail=(item.overseasDetails||[]).find(d=>d.kind==='contents')||(item.overseasDetails||[]).find(d=>d.kind==='price'||d.kind==='entry');
  const extra=detail?element('span',detail.text):null;if(extra)extra.className='backup-note ota-overseas-card-detail';
  const open=element('button',saved[seriesKey(item)]?.text?'続きから':'投稿準備');open.className='small-btn';open.type='button';open.onclick=()=>edit(item);
  const labels=overseasFlags(item,today);
  row.append(thumbnail(item),info,open);info.append(meta,element('strong',item.title));
  if(labels.length){const badges=element('div','');badges.className='ota-overseas-flags';for(const f of labels){const b=element('span',f.label);b.className='ota-overseas-flag';b.dataset.type=f.type;badges.append(b);}info.append(badges);}
  info.append(when);if(extra)info.append(extra);return row;
 }
 function renderTodayOverseas(){
  const pane=$('otaTodayOverseas'),list=$('otaTodayOverseasList');
  if(!pane||makerTab!=='today')return;
  const today=todayJst(),sources=overseasData?.sources||[],age=Date.now()-Date.parse(overseasData?.fetchedAt||'');
  const ready=!!(postingReady&&!todayRevenueOnly&&Number.isFinite(age)&&age<=8*3600000);
  const pool=ready?(overseasData?.items||[]).filter(i=>{
   if(marked(i)||i.overseasTranslation||sources.find(s=>s.id===i.overseasSource)?.state!=='ok'||(i.dateFacts.event_end&&i.dateFacts.event_end<today))return false;
   const diff=overseasDays(i.date,today),near=overseasTiming(i,today),urgent=near&&overseasDays(near.day,today)<=1;
   return !!(urgent||itemPhotos(i).length&&i.overseasDetails?.length&&(diff<=0&&diff>=-2||near&&overseasDays(near.day,today)<=14));
  }):[];
  const picks=pool.sort((a,b)=>{
   const ua=overseasTiming(a,today),ub=overseasTiming(b,today);
   const sa=(ua&&overseasDays(ua.day,today)<=1?100:0)+(itemPhotos(a).length?40:0)+(a.date===today?20:0)+Math.min(10,a.overseasDetails.length);
   const sb=(ub&&overseasDays(ub.day,today)<=1?100:0)+(itemPhotos(b).length?40:0)+(b.date===today?20:0)+Math.min(10,b.overseasDetails.length);
   return sb-sa||overseasCompare(a,b,today);
  }).slice(0,2);
  pane.hidden=!picks.length;list.replaceChildren(...picks.map(i=>overseasRow(i,today,sources)));$('otaTodayOverseasTitle').textContent='海外のおすすめ（'+picks.length+'件）';
 }
 $('otaTodayOverseasOpen').onclick=()=>changeMakerTab('overseas');
 function renderOverseas(){
  const pane=$('otaOverseasView');if(!pane||makerTab!=='overseas')return;
  for(const b of pane.querySelectorAll('[data-overseas-region],[data-overseas-kind],[data-overseas-state],[data-overseas-sort]')){
   b.setAttribute('aria-pressed',String(b.dataset.overseasRegion===overseasRegion||b.dataset.overseasKind===overseasKind||b.dataset.overseasState===overseasState||b.dataset.overseasSort===overseasSort));
  }
  const list=$('otaOverseasList'),sourceBox=$('otaOverseasSources'),updated=$('otaOverseasStatus');list.replaceChildren();sourceBox.replaceChildren();
  $('otaOverseasRefresh').disabled=overseasLoading;
  const all=overseasData?.items||[],sources=overseasData?.sources||[],today=todayJst();
  $('chiRegionNews').textContent=overseasData?'直近3日の未投稿 ・ '+Object.entries(overseasRegions).map(([k,label])=>label+all.filter(i=>i.overseasRegion===k&&exactDay(i.date)>=dayOffset(today,-2)&&i.date<=today&&!statusOf(i)&&(!i.dateFacts?.event_end||i.dateFacts.event_end>=today)&&!sources.some(s=>s.id===i.overseasSource&&s.state==='stale')).length+'件').join(' ／ '):'';
  const eligible=all.filter(i=>(overseasKind==='all'||i.overseasKind===overseasKind)&&(overseasState==='all'||(!statusOf(i)&&(!i.dateFacts.event_end||i.dateFacts.event_end>=today))));
  const filtered=eligible.filter(i=>overseasRegion==='all'||i.overseasRegion===overseasRegion).sort((a,b)=>overseasCompare(a,b,today));
  for(const b of pane.querySelectorAll('[data-overseas-region]')){
   const key=b.dataset.overseasRegion,label=key==='all'?'すべて':overseasRegions[key];
   b.textContent=label+(overseasData?' ('+(key==='all'?eligible.length:eligible.filter(i=>i.overseasRegion===key).length)+')':'');
  }
  const summary=overseasData?[filtered.length+'件','取得 '+(snapshotTime(overseasData.fetchedAt)||'日時不明'),overseasFallback?'初回・前回取得分':'自動収集結果',overseasLoadError?'更新できなかったため前回分を表示':''].filter(Boolean).join(' ・ '):overseasLoading?'公式データを確認中…':'公式データを取得できませんでした。再取得してください。';
  updated.textContent=(overseasLoading?'更新確認中… ': '')+summary;
  const age=overseasData?Date.now()-Date.parse(overseasData.fetchedAt):0;if(age>8*3600000)updated.textContent+=' ・ 8時間以上前の情報。公式ページを確認';
  const visibleSources=sources.filter(s=>overseasRegion==='all'||s.region===overseasRegion);
  const ok=visibleSources.filter(s=>s.state==='ok').length,bad=visibleSources.filter(s=>['failed','stale'].includes(s.state)).length,manual=visibleSources.filter(s=>s.state==='manual').length;
  $('otaOverseasSourceSummary').textContent=visibleSources.length?'情報元 '+visibleSources.length+'元｜取得 '+ok+'・要確認 '+bad+'・手動 '+manual:'情報元・取得状況';

  for(const s of sources.filter(s=>overseasRegion==='all'||s.region===overseasRegion)){
   const pub=overseasPublishers[s.id],u=pub&&overseasLink(s.url,overseasSourceHomes[s.id]||pub[1]);if(!u||pub[0]!==s.region)continue;
   const row=element('div','');row.className='ota-overseas-source';
   const a=element('a',String(s.name||s.id));a.href=u;a.target='_blank';a.rel='noopener noreferrer';
   const label={ok:Number(s.count||0)?'自動取得 '+Number(s.count||0)+'件':'取得成功・対象なし',manual:'公式ページで確認（未自動化）',failed:'取得失敗・要確認',stale:'取得失敗・前回分を表示'}[s.state]||'確認中';
   row.append(a,element('small',overseasRegions[s.region]+' ・ '+label));sourceBox.append(row);
  }
  if(!postingReady){list.append(element('p','保存した投稿状況を確認中…'));return;}
  if(!filtered.length&&!overseasLoading)list.append(element('p',overseasRegion==='all'?'この条件の公式候補はありません。':'この地域の条件に合う候補はありません。公式確認先もご利用ください。'));
  for(const item of filtered.slice(0,overseasLimit))list.append(overseasRow(item,today,sources));
  $('otaOverseasMore').hidden=filtered.length<=overseasLimit;$('otaOverseasMore').textContent='もっと見る（あと'+Math.max(0,filtered.length-overseasLimit)+'件）';
 }
 async function refreshOverseas(force=false){
  if(overseasLoading||(!force&&overseasData&&Date.now()-overseasLastFetch<300000))return;
  overseasLoading=true;overseasLoadError=false;renderOverseas();
  async function read(url){
   const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(9000),credentials:'omit'});if(!r.ok)throw Error('feed unavailable');
   const d=await r.json();if(d.schema!==1||!Array.isArray(d.items)||!Array.isArray(d.sources)||!Number.isFinite(Date.parse(d.fetchedAt))||Date.parse(d.fetchedAt)>Date.now()+300000)throw Error('invalid feed');
   return {...d,items:[...new Map(d.items.map(overseasCandidate).filter(Boolean).map(i=>[i.overseasIdentity,i])).values()]};
  }
  const seed=overseasData?Promise.resolve():read('./data/chiikawa-overseas.json').then(d=>{if(!overseasData||Date.parse(d.fetchedAt)>Date.parse(overseasData.fetchedAt)){overseasData=d;overseasFallback=true;renderOverseas();renderTodayOverseas();}}).catch(()=>{});
  try{
   const remote=await read('https://raw.githubusercontent.com/zero830711-svg/-Sanrio-Post-Helper/chiikawa-overseas/overseas.json');
   if(!overseasData||Date.parse(remote.fetchedAt)>=Date.parse(overseasData.fetchedAt)){overseasData=remote;overseasFallback=false;}
  }catch{overseasLoadError=true;}
  finally{await seed;overseasLastFetch=Date.now();overseasLoading=false;renderOverseas();renderTodayOverseas();}
 }
 $('otaOverseasRefresh').onclick=()=>refreshOverseas(true);
 $('otaOverseasMore').onclick=()=>{overseasLimit+=10;renderOverseas();};
 for(const b of document.querySelectorAll('[data-overseas-region],[data-overseas-kind],[data-overseas-state],[data-overseas-sort]'))b.onclick=()=>{
  if(b.dataset.overseasRegion)overseasRegion=b.dataset.overseasRegion;
  if(b.dataset.overseasKind)overseasKind=b.dataset.overseasKind;
  if(b.dataset.overseasState)overseasState=b.dataset.overseasState;
  if(b.dataset.overseasSort)overseasSort=b.dataset.overseasSort;
  overseasLimit=10;renderOverseas();
 };
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&makerTab==='overseas'&&!$('otaPanel').hidden&&!$('otaBrowse').hidden)refreshOverseas();});

 function saveMakerView(){
  try{localStorage.setItem(makerStateKey,JSON.stringify({tab:makerTab,maker:makerFilter,visibility:makerVisibility,sort:makerSort}));}catch(_){}
 }
 function makerSources(){return makerFilter==='all'?makerKeys:makers[makerFilter].keys;}
 function applyMakerView(){
  const active=makerTab==='makers';
  $('otaBrowse').dataset.tab=makerTab;
  $('otaToday').hidden=makerTab!=='today';$('otaNewsView').hidden=makerTab!=='news';$('otaMakerView').hidden=!active;$('otaOverseasView').hidden=makerTab!=='overseas';
  for(const [id,on] of [['otaTodayTab',makerTab==='today'],['otaNewsTab',makerTab==='news'],['otaMakerTab',active],['otaOverseasTab',makerTab==='overseas']]){
   $(id).setAttribute('aria-pressed',String(on));$(id).setAttribute('aria-selected',String(on));
  }
  for(const [kind,value] of [['maker',makerFilter],['maker-view',makerVisibility],['maker-sort',makerSort]])for(const b of document.querySelectorAll('[data-ota-'+kind+']'))b.setAttribute('aria-pressed',String(b.getAttribute('data-ota-'+kind)===value));
  const picked=document.querySelector('[data-ota-maker][aria-pressed="true"]');$('otaMakerPickerSummary').textContent='情報元：'+(picked?.textContent||'すべて');
 }
 function changeMakerTab(tab){
  if(postingLocked)return;
  if(!$('otaEditor').hidden)backToBrowse(tab===makerTab);
  const changed=makerTab!==tab;makerTab=tab;saveMakerView();applyMakerView();render();startNews();if(changed)window.scrollTo(0,0);
 }
 function makerDayText(day){return day.slice(0,4)+'/'+Number(day.slice(5,7))+'/'+Number(day.slice(8,10));}
 function makerPeriod(value,kind){
  const m=/^(20\d{2})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12][0-9]|3[01])|\/(上旬|中旬|下旬))?$/u.exec(value||'');if(!m)return null;
  const month=m[1]+'-'+m[2],last=new Date(Date.UTC(+m[1],+m[2],0)).getUTCDate();
  if(m[3]&&Number(m[3])>last)return null;
  const span={上旬:[1,10],中旬:[11,20],下旬:[21,last]}[m[4]]||(m[3]?[+m[3],+m[3]]:[1,last]);
  const iso=n=>month+'-'+String(n).padStart(2,'0');
  const display=m[3]?makerDayText(iso(span[0])):m[1]+'年'+Number(m[2])+'月'+(m[4]||'');
  return {start:iso(span[0]),end:iso(span[1]),label:kind+'：'+display,exact:!!m[3]};
 }
 function makerTiming(item){
  const facts=item.dateFacts||{};
  if(['gashaonline','stale','shindaikin'].includes(item.extraSource)){
   const timing=makerPeriod(capsuleTiming(item),'入荷予定');if(timing)return timing;
  }
  for(const [k,label] of [['release','発売時期'],['appearance','登場時期']]){
   const named=k==='release'&&item.extraSource==='maxfactory'?/^メーカー公式の(販売|初回販売|(?:[一二三四五六七八九十0-9]{1,3}次)?再販)時期：/u.exec(item.schedule||'')?.[1]:null;
   const timing=makerPeriod(facts[k],named?named+'時期':label);if(timing)return timing;
  }
  const m=/^発売時期：\s*(20\d{2})年\s*(\d{1,2})月\s*(?:(\d{1,2})日|(上旬|中旬|下旬))?\s*(?:発売予定|発売|予定)?$/u.exec(String(item.schedule||'').normalize('NFKC'));
  return m?makerPeriod(m[1]+'-'+m[2].padStart(2,'0')+(m[3]?'-'+m[3].padStart(2,'0'):m[4]?'/'+m[4]:''),'発売時期'):null;
 }
 function makerFreshness(item,today){
  const published=exactDay(item.dateFacts?.announced)||exactDay(item.dateFacts?.listed);
  if(published&&published<=today)return {t:Date.parse(published+'T00:00:00+09:00'),label:'公式掲載 '+makerDayText(published)};
  const date=String(item.date||'');
  if(/^20\d{2}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d\d:\d\d))?$/.test(date)){
   const t=Date.parse(date);if(Number.isFinite(t)&&t<=Date.now())return {t,label:'公式掲載 '+snapshotTime(date)};
  }
  if(item.catalogOnly)return {t:0,label:'公式カタログ掲載'};
  const first=item.firstCollectedAt,t=Date.parse(first||'');
  return Number.isFinite(t)&&t<=Date.now()?{t,label:'初回取得 '+snapshotTime(first)}:{t:0,label:''};
 }
 function makerRecommendation(entry,today){
  const {item,timing,known,key}=entry;
  const state=sourceStatus[key]||{},reasons=[];
  let score=0;
  if(marked(item))score-=1000;
  if(state.stale||state.snapshot||state.failed||state.partial)score-=30;
  const age=known.t?Math.max(0,(Date.now()-known.t)/86400000):Infinity;
  if(age<=1){score+=30;reasons.push('新着');}else if(age<=3)score+=20;else if(age<=7)score+=10;
  if(timing&&timing.end>=today){
   if(timing.start<=dayOffset(today,3)){score+=35;reasons.push('発売・登場間近');}
   else if(timing.start<=dayOffset(today,14)){score+=25;reasons.push('近日予定');}
   else score+=5;
  }
  const futureAdvance=advanceSources.includes(key)&&!capsuleClosed(item)&&timing&&timing.start>=today;
  if(futureAdvance){score+=25;reasons.push('先行掲載');}
  if(/再入荷|再販/u.test(item.title||'')&&age<=3){score+=20;reasons.push('再入荷・再販掲載');}
  if(/予約受付|予約開始|予約販売/u.test(item.title||'')&&age<=7){score+=15;reasons.push('予約掲載');}
  if(affJan(item))score+=5;
  return {score,reasons};
 }
 function makerOpen(item){
  const found=Object.values(saved).find(v=>!v?.item?.seriesId&&!['done','skip'].includes(v?.state)&&sameIdentity(item,v?.item)&&seriesOpenState(v));
  if(found)return edit(withSources(found.item,[item,...(item.relatedSources||[])]));
  return edit(item,advanceSources.includes(item.extraSource)&&!officialCapsule(item)?advanceDraft(item):sourceDraft(item)||(draftForToday({item,facts:item.dateFacts||{}})));
 }
 const makerSeriesExpanded=new Set();
 function makerSeriesRows(rows){
  const list=[],families=new Map();
  for(const entry of rows){
   const match=makerSeriesMatch(entry.item);
   if(!match){list.push({entries:[entry]});continue;}
   let batch=families.get(match.id);
   if(!batch){batch={match,entries:[]};families.set(match.id,batch);list.push(batch);}
   batch.entries.push(entry);
  }
  // A repeated character can represent separate editions; never group that family
  // if its distinct products would have the same variant label.
  return list.flatMap(batch=>batch.match&&batch.entries.length>1&&new Set(batch.entries.map(x=>makerSeriesMatch(x.item).member)).size===batch.entries.length?[batch]:batch.entries.map(entry=>({entries:[entry]})));
 }
 function renderMakerSeries(batch){
  const {match,entries}=batch,members=entries.map(x=>x.item),pending=members.filter(x=>!marked(x));
  const row=element('article','');row.className='ota-row ota-maker-series';
  const lead=members.find(x=>itemPhotos(x).length)||members[0];
  const text=element('div','');text.className='ota-row-info';
  const meta=element('span',lead.source+' ・ '+members.length+'点');meta.className='backup-note';
  const names=element('span',members.map(seriesLabel).join('／'));names.className='backup-note ota-maker-series-names';
  text.append(meta,element('strong',match.title),names);
  const action=element('div','');action.className='ota-row-actions';
  if(pending.length>1)action.append(seriesButton(match,pending));
  else if(pending.length){const b=element('button','未紹介1点を準備');b.type='button';b.className='small-btn';b.onclick=()=>makerOpen(pending[0]);action.append(b);}
  row.append(thumbnail(lead),text,action);
  const box=element('details','');box.className='ota-maker-variants';box.open=makerSeriesExpanded.has(match.id);
  box.addEventListener('toggle',()=>{if(box.open)makerSeriesExpanded.add(match.id);else makerSeriesExpanded.delete(match.id);});
  box.append(element('summary','商品を個別に見る（'+members.length+'件）'));
  for(const entry of entries){
   const m=entry.item,variant=element('div','');variant.className='ota-maker-variant';
   const label=element('div','');label.append(element('strong',seriesLabel(m)));
   const meta=element('span',[m.price,entry.timing?.label,{done:'投稿済み',skip:'見送り'}[statusOf(m)]].filter(Boolean).join(' ・ '));meta.className='backup-note';label.append(meta);
   const a=element('a','公式ページ');a.href=candidateUrl(m);a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label',seriesLabel(m)+'の公式ページ');
   const b=element('button','個別に投稿準備');b.type='button';b.className='small-btn';b.setAttribute('aria-label',seriesLabel(m)+'を個別に投稿準備');b.onclick=()=>makerOpen(m);
   variant.append(label,a,b);box.append(variant);
  }
  row.append(box);return row;
 }
 function renderMaker(){
  if(makerTab!=='makers')return;
  const list=$('otaMakerList'),status=$('otaMakerStatus');list.replaceChildren();
  const search=$('otaMakerSearch').value.normalize('NFKC').trim(),terms=search.split(/\s+/u).map(productSearchText).filter(Boolean);
  $('otaMakerSearchClear').hidden=!search;
  if(!postingReady){status.textContent='保存した投稿状況を確認中…';return;}
  const sources=makerSources(),active=sources.some(k=>sourcePending[k]);
  const failed=sources.filter(k=>sourceStatus[k]?.failed&&!sourceStatus[k]?.stale&&!sourceStatus[k]?.partial);
  const partial=sources.filter(k=>sourceStatus[k]?.partial);
  const stale=sources.filter(k=>sourceStatus[k]?.stale&&sourceCache[k]?.length);
  const today=todayJst(),until=dayOffset(today,13),unique=new Map();
  for(const key of sources)for(const item of sourceCache[key]||[]){
   if(!otaRelevant(item)||!candidateUrl(item))continue;
   if(['gashaonline','stale','shindaikin'].includes(key)&&capsuleClosed(item)&&makerVisibility!=='all')continue;
   const identity=verifiedProductIdentity(item)||candidateUrl(item),previous=unique.get(identity);
   if(previous){previous.item=withSources(previous.item,[item]);continue;}
   unique.set(identity,{key,item,timing:makerTiming(item),known:makerFreshness(item,today)});
  }
  const rows=[...unique.values()].filter(({item,timing})=>makerVisibility==='all'||!marked(item)&&(makerVisibility!=='soon'||!capsuleClosed(item)&&timing&&timing.end>=today&&timing.start<=until));
  if(makerSort==='recommend')rows.sort((a,b)=>makerRecommendation(b,today).score-makerRecommendation(a,today).score||b.known.t-a.known.t);
  else if(makerSort==='release')rows.sort((a,b)=>{
   const rank=x=>x.timing&&x.timing.end>=today?(x.timing.start>=today?x.timing.start:today):'9999-99-99';
   return rank(a).localeCompare(rank(b))||Number(!!b.timing?.exact)-Number(!!a.timing?.exact)||b.known.t-a.known.t;
  });
  else rows.sort((a,b)=>{
   const upcoming=x=>x.timing&&x.timing.end>=today?(x.timing.start>=today?x.timing.start:today):'9999-99-99';
   return b.known.t-a.known.t||upcoming(a).localeCompare(upcoming(b))||(a.item.catalogRank||999)-(b.item.catalogRank||999);
  });
  const groups=makerSeriesRows(rows);
  const matchesName=name=>terms.every(term=>productSearchText(name).includes(term));
  const cards=terms.length?groups.filter(batch=>[batch.match?.title,...batch.entries.flatMap(({item})=>productSearchLabels(item))].some(matchesName)):groups;
  const displayCount=terms.length?cards.reduce((n,b)=>n+b.entries.length,0):rows.length;
  $('otaMakerRefresh').disabled=active;
  $('otaMakerMore').hidden=cards.length<=makerLimit;
  $('otaMakerMore').textContent='もっと見る（あと'+Math.max(0,cards.length-makerLimit)+'枠）';
  const staleText=stale.map(k=>sourceLabels[k]+(snapshotTime(sourceStatus[k]?.fetchedAt)?' '+snapshotTime(sourceStatus[k]?.fetchedAt):''));
  status.textContent=[active?'商品を確認中…':'','取得 '+unique.size+'件・'+(terms.length?'検索結果 ':'表示 ')+displayCount+'件'+(cards.length<displayCount?'（'+cards.length+'枠）':''),!active&&!cards.length&&(terms.length||!failed.length)?terms.length?'一致する商品がありません。別の商品名やメーカー・表示条件をお試しください。':'この条件に合う商品はありません。':'',failed.length?'取得できなかった情報元：'+failed.map(k=>sourceLabels[k]).join('、'):'',partial.length?'一部のみ取得：'+partial.map(k=>sourceLabels[k]).join('、'):'',stale.length?'前回取得分：'+staleText.join('、'):'',makerSort==='recommend'?'新着・確認済みの日程・先行掲載・再入荷表記を優先。':makerSort==='new'?'公式掲載日・初回取得順。不明なものは後ろ。':'今後の発売・登場が近い順。過去・未確認は後ろ。'].filter(Boolean).join(' ・ ');
  for(const batch of cards.slice(0,makerLimit)){
   if(batch.match){list.append(renderMakerSeries(batch));continue;}
   const {item,timing,known,key}=batch.entries[0];
   const row=element('article','');row.className='ota-row';
   const img=thumbnail(item);
   const text=element('div','');text.className='ota-row-info';
   const statusLabel={done:'投稿済み',skip:'見送り'}[statusOf(item)]||'';
   const recommended=makerSort==='recommend'?makerRecommendation(batch.entries[0],today).reasons[0]:'';
   const meta=element('span',[sourceLabels[key],statusLabel,recommended,known.label].filter(Boolean).join(' ・ '));meta.className='backup-note';
   const rawTiming=!timing&&/^メーカー掲載の発売時期：/.test(item.schedule||'')?item.schedule+'（確認できた表記）':'';
   const period=/^メーカー掲載の販売期間（予定）：/.test(item.schedule||'')?item.schedule:'';
   const facts=element('span',[timing?.label||rawTiming||period,item.price,!(timing||known.label||rawTiming||period)?'日付未確認':''].filter(Boolean).join(' ・ '));facts.className='backup-note';
   text.append(meta,element('strong',item.title),facts);
   const b=element('button','投稿準備');b.type='button';b.className='small-btn';b.onclick=()=>makerOpen(item);trackOffers(b,item);
   row.append(img,text,b);list.append(row);
  }
 }
 async function refreshMaker(force=false){const jobs=makerSources().map(k=>refreshOne(k,force));renderMaker();await Promise.all(jobs);}
 let draftShelfLimit=3,draftShelfSignature='';
 function shelfEligible(draft){
  const item=draft?.item;if(!item||!otaRelevant(item)||!candidateUrl(item)||['done','skip'].includes(draft.state))return false;
  if(item.evergreen&&stockWaitFor(item)&&!evergreenRows.some(x=>x.url===item.url&&x.evergreen.checkedAt>stockWaitFor(item).time))return false;
  if(item.seriesId&&(!Array.isArray(item.seriesMembers)||!item.seriesMembers.length||!item.seriesMembers.every(m=>m&&candidateUrl(m)&&(item.seriesSummary||!marked(m)))))return false;
  const content=String(draft.text||'').trim()||draft.photos?.length||draft.rakuten||draft.amazon;
  if(!content&&!(String(draft.reply||'').trim()&&draft.reply!==defaultReply(item)))return false;
  return !!item.chiReminder||!!item.shopRound||item.seriesId||!marked(item);
 }
 function reminderWarning(item){
  if(!item.chiReminder)return '';
  try{
   const [,phase,day]=JSON.parse(item.chiReminder.slice('chi-reminder:'.length));
   const due=dayOffset(day,phase==='soon'?-3:phase==='deadline'?-1:0);
   return due===todayJst()?'':'日付要確認 ・ ';
  }catch{return '日付要確認 ・ '}
 }
 function resumeShelfDraft(key){
  const draft=saved[key];if(postingLocked||!shelfEligible(draft))return;
  const item=draft.item;
  if(item.dotResearch){window.sphDotResearch?.openReady('chiikawa',item.dotResearch).catch(e=>postingNotice(e.message+'。下書きはそのままです。'));return;}
  if(reminderWarning(item)&&!window.confirm('再告知の予定日が変わりました。「本日」「明日」などの日付表現を確認してください。下書きを開きますか？'))return;
  if(!item.seriesId){edit(item);return;}
  const options=[...new Map([...(Array.isArray(item.seriesOptions)?item.seriesOptions:[]),...item.seriesMembers].filter(m=>m&&candidateUrl(m)&&(item.seriesSummary||!marked(m))).map(m=>[m.url,m])).values()];
  edit({...item,seriesOptions:options});
 }
 function renderDraftShelf(){
  const box=$('otaDraftShelf'),list=$('otaDraftShelfList');
  if(!postingReady){box.hidden=true;return;}
  const drafts=Object.entries(saved).reverse().filter(([,v])=>shelfEligible(v))
   .sort(([,a],[,b])=>(Number(b.touchedAt)||0)-(Number(a.touchedAt)||0));
  box.hidden=!drafts.length;
  const rows=drafts.slice(0,draftShelfLimit);
  const signature=JSON.stringify([drafts.length,...rows.map(([key,v])=>[key,v.item.title,v.item.source,reminderWarning(v.item)])]);
  if(signature===draftShelfSignature)return;
  draftShelfSignature=signature;
  $('otaDraftShelfSummary').textContent='下書きの続き（'+drafts.length+'件）';
  $('otaDraftShelfMore').hidden=drafts.length<=draftShelfLimit;
  list.replaceChildren();
  for(const [key,v] of rows){
   const li=element('li',''),b=element('button',reminderWarning(v.item)+(v.item.chiReminder?'再告知 ・ ':'')+v.item.title);
   const source=element('span',v.item.source||'PR TIMES');source.className='backup-note';
   b.type='button';b.className='small-btn';b.setAttribute('aria-label',b.textContent+'の下書きを開く');
   b.onclick=()=>resumeShelfDraft(key);li.append(b,source);list.append(li);
  }
 }
 $('otaDraftShelfMore').onclick=()=>{draftShelfLimit+=5;renderDraftShelf();};
 function render(){renderDraftShelf();if(makerTab==='overseas'){renderOverseas();return;}renderMaker();if(makerTab==='makers')return;renderToday();renderAdvance();renderNewsList();}
 function productSearchText(value){
  return String(value||'').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/gu,c=>String.fromCharCode(c.charCodeAt(0)-0x60)).replace(/[\s・･]/gu,'');
 }
 const productSearchLabels=item=>[item?.title||'',validJan(item)];
 let feedHealthFilter='',feedHealthKeys=[];
 function showFeedHealth(errors,partials,snapshots,snapshotNotes){
  const box=$('otaFeedHealth');
  if(feedHealthFilter!==sourceFilter){feedHealthFilter=sourceFilter;box.open=false;}
  feedHealthKeys=[...new Set([...errors,...partials,...snapshots])];
  box.hidden=!feedHealthKeys.length;
  $('otaFeedHealthSummary').textContent='取得状況（要確認 '+feedHealthKeys.length+'元）';
  $('otaFeedHealthDetails').textContent=[
   errors.length?'取得できなかった情報元：'+errors.map(x=>sourceLabels[x]).join('、'):'',
   errors.some(x=>sourceStatus[x].stale)?'取得済みの前回データも表示中':'',
   partials.length?'一部のみ取得：'+partials.map(x=>sourceLabels[x]).join('、'):'',
   ...snapshotNotes
  ].filter(Boolean).join(' ・ ');
  $('otaRetryProblemSources').disabled=feedHealthKeys.some(x=>sourcePending[x]);
 }
 $('otaRetryProblemSources').onclick=()=>{
  const retry=feedHealthKeys.filter(x=>!sourcePending[x]);if(!retry.length)return;
  $('otaRetryProblemSources').disabled=true;for(const key of retry)refreshOne(key,true);
 };
 function renderNewsList(){const list=$('otaList');list.replaceChildren();
 const search=$('otaProductSearch').value.normalize('NFKC').trim(),terms=search.split(/\s+/u).map(productSearchText).filter(Boolean);
 const searchHint=$('otaProductSearchStatus');searchHint.hidden=!terms.length;$('otaProductSearchClear').hidden=!search;
 if(terms.length)searchHint.textContent='商品名を確認中…';
 if(!postingReady){$('otaStatusText').textContent='保存した投稿状況を確認中…';$('otaFeedHealth').hidden=true;return;}
 const actions=sourceFilter==='any'?sourceActions:[sourceFilter];
 const rows=actions.flatMap(a=>sourceCache[a]||[]);
 const combined=new Map(rows.map(x=>[x.url,x]));
 Object.entries(saved).forEach(([url,v])=>{if(!combined.has(url)&&v.item&&!v.item.seriesId&&(sourceFilter==='any'||(v.item.source||'PR TIMES')===sourceLabels[sourceFilter]))combined.set(url,v.item)});
 for(const e of Object.values(posting)){
  const item=e.item;if(item&&!item.seriesSummary&&statusOf(item)&&!combined.has(item.url)&&(sourceFilter==='any'||item.source===sourceLabels[sourceFilter]))combined.set(item.url,item);
 }
 const shown=[...combined.values()].filter(otaRelevant).filter(x=>filter==='everything'?true:filter==='all'?!marked(x):filter==='draft'?!!saved[x.url]&&!marked(x):statusOf(x)===filter);
 if(sourceFilter==='any'){
  const lower=dayOffset(todayJst(),-7),upper=dayOffset(todayJst(),7);
  const newsWhen=item=>{
   const dates=item.dateFacts||{};
   const datesInRange=Object.values(dates).filter(d=>exactDay(d)&&d>=lower&&d<=upper);
   return Date.parse(item.date||dates.announced||datesInRange.sort().at(-1)||'')||0;
  };
  const today=todayJst();
  shown.sort((a,b)=>(filter==='all'?attentionScore(b,today)-attentionScore(a,today):0)||newsWhen(b)-newsWhen(a));
 }
 const loading=actions.some(a=>sourcePending[a]);const errors=actions.filter(a=>sourceStatus[a]?.failed&&!sourceStatus[a]?.snapshot&&!sourceStatus[a]?.partial);
 const partials=actions.filter(a=>sourceStatus[a]?.partial);
 const snapshots=actions.filter(a=>sourceStatus[a]?.snapshot&&sourceCache[a]?.length);
 const snapshotNotes=snapshots.map(a=>{const t=snapshotTime(sourceStatus[a].fetchedAt);return sourceLabels[a]+'：'+(t?'前回取得 '+t:'前回の公式データ')+'を表示中';});
 const finished=actions.every(a=>sourceStatus[a]);const fetched=new Set(rows.map(x=>x.url)).size;
 $('otaRefresh').disabled=loading;
 const sourceStatusLine=$('otaStatusText');
 sourceStatusLine.textContent=[loading?'候補を確認中…':'',finished||fetched?'取得 '+fetched+'件':'',terms.length?'':'現在の条件：'+shown.length+'件'].filter(Boolean).join(' ・ ');
 showFeedHealth(errors,partials,snapshots,snapshotNotes);
 const externalHomes={yz_goods:'https://yz-store.com/pages/9090-chiikawa',tokyo_bangai:'https://www.tokyoeki-1bangai.co.jp/event/',marui_events:'https://www.0101.co.jp/event/',chiikawaland:'https://chiikawa-info.jp/ck_land.html',heart:'https://heart-ltd.jp/category/product/character/'+encodeURIComponent('ちいかわ')+'/',marumiya:'https://www.marumiya.co.jp/product/series/character/chiikawa/',dreams:'https://www.dreams6-shop.com/SHOP/list.php?Search='+encodeURIComponent('ちいかわ'),info:'https://chiikawa-info.jp/',kitan:'https://kitan.jp/products/',amiami:'https://slist.amiami.jp/top/search/list?s_originaltitle_id=28475&s_preorderitem=1&s_st_list_preorder_available=1',ensky:'https://www.ensky.co.jp/character/1135_3.html',seven:'https://www.sej.co.jp/cmp/',chiikawapark:'https://chiikawapark-tokyo.jp/news/',mogumogu:'https://www.chiikawamogumogu.jp/news/',namco:'https://bandainamco-am.co.jp/game_center/prize/',taito:'https://www.taito.co.jp/prize',lawson:'https://www.lawson.co.jp/lab/entertainment/',family:'https://www.family.co.jp/goods/newgoods.html',bakery:'https://chiikawabakery.jp/topics/',ccp:'https://www.atpress.ne.jp/news/company/34454',talking_odm:'https://odm-shop.talking.design/blogs/news',anymy:'https://anymy.jp/kuji',furyu:'https://furyuprize.com/special/Chiikawa',gourmandise:'https://www.gourmandise.jp/view/category/ct4773?sort=order',gashaonline:'https://parks2.bandainamco-am.co.jp/category/GASHAPON_NEW_PREORDE/',stale:'https://www.stale.jp/',shindaikin:'https://shindaikin.jp/b2b-products/',bandai_capsule:'https://www.bandai.co.jp/catalog/search.php?freeword=%E3%81%A1%E3%81%84%E3%81%8B%E3%82%8F',parade_prize:'https://www.parade-inc.net/products/title-category/chiikawa',parade_caps:'https://www.parade-inc.net/products/products-category/capsule-toy',gigo:'https://www.gigo.co.jp/prizes',sega:'https://segaplaza.jp/calendar/',takashimaya_kyoto:'https://www.takashimaya.co.jp/kyoto/departmentstore/topics/event-campaign.html',sogo_omiya:'https://www.sogo-seibu.jp/omiya/topics/chiikawa-2612',shobido:'https://www.sho-bionlinestore.jp/c/character/charaChiikawa?sort=latest',lec:'https://www.lec-online.com/p/search?keyword='+encodeURIComponent('ちいかわ')+'&sort=latest',yamaka:'https://yamakashoten.official.ec/categories/6499552',morishita:'https://chiikawamarket.jp/collections/vendors?q='+encodeURIComponent('モリシタ'),ckrestaurant:'https://chiikawamarket.jp/collections/chiikawarestaurant',ramenbuta:'https://chiikawamarket.jp/collections/ramenbuta',suizokukan:'https://chiikawamarket.jp/collections/suizokukan',marimo:'https://chiikawamarket.jp/collections/vendors?q='+encodeURIComponent('マリモクラフト')+'&sort_by=created-descending',kamio:'https://chiikawamarket.jp/collections/vendors?q='+encodeURIComponent('カミオジャパン')+'&sort_by=created-descending',smallplanet:'https://chiikawamarket.jp/collections/vendors?q='+encodeURIComponent('スモール・プラネット')+'&sort_by=created-descending',marushin:'https://chiikawamarket.jp/collections/vendors?q='+encodeURIComponent('丸眞')+'&sort_by=created-descending',osk:'https://chiikawamarket.jp/collections/vendors?q='+encodeURIComponent('オーエスケー')+'&sort_by=created-descending',beverly:'https://chiikawamarket.jp/collections/vendors?q='+encodeURIComponent('ビバリー')+'&sort_by=created-descending',tamadenco:'https://chiikawamarket.jp/collections/vendors?q='+encodeURIComponent('多摩電子工業')+'&sort_by=created-descending',bushiroad:'https://bushiroad-store.com/search?q='+encodeURIComponent('ちいかわ')+'&type=product',sunarrow:'https://www.sun-arrow.com/?s='+encodeURIComponent('ちいかわ'),skater:'https://search.rakuten.co.jp/search/mall/'+encodeURIComponent('ちいかわ')+'/?sid=206803&s=4',sunstar:'https://www.sun-star-st.jp/items_tag/%E3%81%A1%E3%81%84%E3%81%8B%E3%82%8F/',agatsuma:'https://www.agatsuma.co.jp/product/chiikawa/list',epoch:'https://epoch.jp/ty/whip/catalog.php',maxfactory:'https://www.goodsmile.com/ja/search?search_title=2687'};
 if(externalHomes[sourceFilter]){
  const link=element('a','掲載元を開く');link.href=externalHomes[sourceFilter];link.target='_blank';link.rel='noopener noreferrer';
  sourceStatusLine.append(document.createTextNode(' ・ '),link);
 }

 document.querySelectorAll('[data-ota-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.otaFilter===filter)));
 if(!terms.length&&!shown.length&&!loading&&!(filter==='draft'&&(sourceFilter==='any'||sourceFilter==='market')&&Object.values(saved).some(v=>v?.item?.seriesId&&!['done','skip'].includes(v.state)&&v.item.seriesMembers.some(m=>!marked(m))))){list.append(element('p',!finished?'「更新」で候補を確認できます。':errors.length?'候補を確認できなかった情報元があります。「更新」で再試行できます。':fetched?'この表示条件に合う候補はありません。':'取得した情報元に候補はありません。'));if(fetched&&filter!=='everything'){const all=element('button','すべての投稿状況を見る');all.type='button';all.className='small-btn';all.onclick=()=>{filter='everything';limit=3;render()};list.append(all)}}
 const others=[...Object.values(sourceCache).flat(),...Object.values(saved).map(v=>v.item).filter(Boolean)];
 const peers=new Map();for(const item of [...Object.values(sourceCache).flat(),...daily.map(x=>x.item).filter(x=>prizeIdentity(x)),...shown.filter(x=>prizeIdentity(x))]){
  const id=verifiedProductIdentity(item);if(id){if(!peers.has(id))peers.set(id,[]);peers.get(id).push(item);}
 }
 const seenCodes=new Set(),seenGroups=new Set(),display=[];
 const allowedCode=(item)=>{
  const code=verifiedProductIdentity(item);if(!code||sourceFilter!=='any'||(filter!=='all'&&(!prizeIdentity(item)||filter==='draft')))return true;
  if(seenCodes.has(code))return false;seenCodes.add(code);return true;
 };

 if(filter==='draft'&&(sourceFilter==='any'||sourceFilter==='market'))for(const v of Object.values(saved)){
  if(v?.item?.seriesId&&!v.item.seriesSummary&&!['done','skip'].includes(v.state)&&v.item.seriesMembers.some(m=>!marked(m)))display.push({item:v.item.seriesMembers[0],group:{id:v.item.seriesRoot||v.item.seriesId,title:v.item.title},members:v.item.seriesOptions});
 }
 for(const original of shown){
  const group=filter==='all'?seriesMatch(original):null,members=group?seriesPool(group.id,shown):[];
  if(members.length>1&&seenGroups.has(group.id))continue;
  // Prefer the Market anchor when it is present, preserving its related series.
  const code=verifiedProductIdentity(original),equivalents=peers.get(code)||[];
  if(original.extraSource&&sourceFilter==='any'&&filter==='all'&&equivalents.some(x=>(x.market||code==='confirmed:gummy-20261221'&&x.url===gummyBrandUrl)&&shown.some(y=>y.url===x.url)))continue;
  const mergePrize=prizeIdentity(original)&&sourceFilter==='any'&&filter!=='draft';
  const anchor=mergePrize&&!itemPhotos(original).length?
   equivalents.find(x=>itemPhotos(x).length&&shown.some(y=>y.url===x.url))||original:original;
  if(!allowedCode(original))continue;
  const item=withSources(anchor,equivalents);
  if(members.length>1){seenGroups.add(group.id);for(const m of members){const c=verifiedProductIdentity(m);if(c)seenCodes.add(c);}display.push({item,group,members:members.map(m=>withSources(m,peers.get(verifiedProductIdentity(m))||[]))});}else display.push({item});
 }
 const matchesName=name=>terms.every(t=>productSearchText(name).includes(t));
 const results=terms.length?display.filter(({item,group,members})=>
  [...productSearchLabels(item),group?.title,...(members||[]).flatMap(productSearchLabels),...(sourceFilter==='any'&&filter==='all'?(peers.get(verifiedProductIdentity(item))||[]).flatMap(productSearchLabels):[])].some(matchesName)
 ):display;
 if(terms.length){
  searchHint.textContent='商品名の一致：'+results.length+'枠'+(loading?'（取得中）':'');
  if(!results.length&&!loading)list.append(element('p',errors.length?'取得済みの情報に一致する商品がありません。別の商品名を試すか、情報元・投稿状況を切り替えてください。':'一致する商品がありません。別の商品名を試すか、情報元・投稿状況を切り替えてください。'));
 }
 for(const {item,group,members} of results.slice(0,limit)){
  const row=element('article','');row.className='ota-row';row.append(thumbnail(item));const info=element('div','');info.className='ota-row-info';
  const meta=element('span',group?'ちいかわマーケット ・ シリーズ':itemMeta(item));meta.className='backup-note';info.append(meta,element('strong',group?group.title:item.title));
  const stores=prizeStoreLinks(item);
  if(group)info.append(seriesDetails(members));else if(stores)info.append(stores);else if(item.relatedSources?.length){const related=element('span','同じ商品：'+[...new Set(item.relatedSources.map(x=>x.source))].join('、'));related.className='backup-note ota-related';info.append(related);}else if(others.some(x=>!x.seriesId&&x.url!==item.url&&similarTitle(x.title,item.title))){const warning=element('p','似た候補があります。投稿前に内容をご確認ください。');warning.className='backup-note';info.append(warning);}
  row.append(info);const actions=element('div','');actions.className='ota-row-actions';
  const b=group?seriesButton(group,members):element('button','投稿準備');b.type='button';b.className='small-btn';if(!group)trackOffers(b,item);if(!group)b.onclick=()=>{
    const equivalent=Object.values(saved).find(v=>!v?.item?.seriesId&&!['done','skip'].includes(v?.state)&&sameIdentity(item,v?.item)&&seriesOpenState(v));
    edit(equivalent?withSources(equivalent.item,[item,...(item.relatedSources||[])]):item,item.extraSource?sourceDraft(item):'');
   };actions.append(b);
  if(!group){const skip=element('button',marked(item)?'戻す':'見送り');skip.type='button';skip.className='small-btn ota-row-skip';skip.onclick=async()=>{
   if(postingLocked)return;postingLocked=true;skip.disabled=true;$('forceLatest').disabled=true;
   try{
    const state=marked(item)?'clear':'skip',entries=await savePosting([item],state);
    if(!entries){postingNotice('投稿状況を保存できませんでした。再度お試しください。');return;}
    if(state==='clear'){if(saved[item.url])delete saved[item.url].state;}else saved[item.url]={...(saved[item.url]||{}),item,state};
    persist();render();
    if(state==='skip')postingNotice('見送った候補として保存しました。',{entries,members:[item],draftKeys:[item.url],state});
    else postingNotice('未投稿に戻しました。');
   }finally{postingLocked=false;skip.disabled=false;$('forceLatest').disabled=false;}
  };actions.append(skip);}
  row.append(actions);list.append(row);
 }
 $('otaMore').hidden=results.length<=limit;$('otaMore').textContent='もっと見る（あと'+Math.max(0,results.length-limit)+'枠）';}

 function save(write=true){if(!selected)return false;savedMarkIndex=null;const key=seriesKey(selected),v=saved[key]||{};saved[key]={...v,...(selected.seriesId?{seriesPhotoExcluded:[...seriesPhotoExcluded]}:{}),item:selected,...(selected.ideaShop&&photoUrls.some(u=>u===shopImageSource(selected))?{shopPhotoInitialized:true}:{}),touchedAt:v.touchedAt||Date.now(),text:$('otaText').value,reply:$('otaReply').value,rakuten:$('otaRakuten').value,amazon:$('otaAmazon').value,shopProduct:$('otaProductUrl').value,includeLink:$('otaIncludeLink').checked,collageMode:!!collageSize,collageSize,collageCompact,photos:photoSelectionUnresolved&&Array.isArray(v.photos)?v.photos:photoOrder.map(i=>photoUrls[i]).filter(u=>u&&!u.startsWith('blob:'))};const next=saved[key];if(JSON.stringify(v)!==JSON.stringify(next))next.touchedAt=Date.now();return !write||persist();}
 function postText(){return withSource($('otaText').value)}
 function addBeforeTags(value,block){
  const lines=String(value||'').trimEnd().split('\n'),tags=[];
  while(lines.length&&/^\s*#[^\s#]+(?:\s+#[^\s#]+)*\s*$/u.test(lines.at(-1)))tags.unshift(lines.pop().trim());
  return [lines.join('\n').trimEnd(),block,tags.join('\n')].filter(Boolean).join('\n\n');
 }
function withSource(value){let t=value.trim();const url=selected?.dotResearch?.saleEvidenceUrl||selected?.url;if($('otaIncludeLink').checked&&selected&&!t.includes(url))t=addBeforeTags(t,'出典：'+(selected.source||'PR TIMES')+'\n'+url);return t;}
 function weighted(text){let n=0;const rest=String(text).replace(/https?:\/\/[^\s<>]+/gu,()=>{n+=23;return ''});for(const c of rest){const p=c.codePointAt(0);n+=(p<=4351||(p>=8192&&p<=8205)||(p>=8208&&p<=8223)||(p>=8242&&p<=8247))?1:2}return n;}
 function updateCounts(){if(selected)syncOverseasUpdate();const n=weighted(postText()),r=weighted($('otaReply').value);$('otaCount').classList.toggle('over',n>280);$('otaCount').textContent='本文：'+n+' / 280（X換算）'+(n>280?'　文字数を超えています':'');$('otaReplyCount').textContent='返信：'+r+' / 280'+(r>280?'　文字数を超えています':'');refreshPostCheck();}
 function clearPreview(){for(const url of previewUrls)URL.revokeObjectURL(url);previewUrls=[];$('otaCollagePreview').replaceChildren();$('otaCollagePreview').hidden=true;}
 function collageLimit(){return collageSize?4*collageSize:X_PHOTO_LIMIT;}
 function readyKey(){return detailSeq+':'+collageSize+':'+Number(collageCompact)+':'+photoOrder.join(',');}
 function syncCollageControls(){
  $('otaCollageControls').hidden=photoUrls.length<2;
  for(const b of document.querySelectorAll('[data-ota-collage-size]'))b.setAttribute('aria-pressed',String(+b.dataset.otaCollageSize===collageSize));
  $('otaCollageCompact').setAttribute('aria-pressed',String(collageSize>0&&collageCompact));
  const help=collageSize===2?'選んだ順に2枚ずつ上下にまとめます。余った1枚は個別に共有します。':collageSize?'選んだ順に'+collageSize+'枚ずつまとめます。余りも共有できます。':'個別写真は20枚まで。「前へ／後へ」で並べ替えできます。';
  $('otaCollageNote').textContent=help+(collageSize?' 加工が許可されている写真をお使いください。':'');
 }
 function composePhotos(){
  const key=readyKey(),size=collageSize,compact=collageCompact,seq=detailSeq; if(collageKey===key||collagePending||collageFailed===key)return;
  const photos=photoOrder.map(i=>photoFiles[i]);collagePending=key;
  newsCollageFiles(photos,size,compact).then(files=>{
   if(key!==readyKey())return;
   collageFiles=files;collageKey=key;clearPreview();const box=$('otaCollagePreview');
   box.classList.toggle('news-collage-compact',size===2||compact);
   for(const [i,file] of files.entries()){
    const img=element('img',''),url=URL.createObjectURL(file);previewUrls.push(url);img.src=url;img.alt='共有する写真プレビュー '+(i+1);box.append(img);
    const pos=i*size;
    if(size===2&&pos+1<photoOrder.length){
     const swap=element('button',files.length>1?(i+1)+'組目の上下を入れ替え':'上下を入れ替え');
     swap.type='button';swap.className='small-btn';swap.onclick=()=>{if(key!==readyKey())return;[photoOrder[pos],photoOrder[pos+1]]=[photoOrder[pos+1],photoOrder[pos]];save();renderPhotos();};box.append(swap);
    }
   }
   box.hidden=false;
  }).catch(()=>{if(key===readyKey())collageFailed=key}).finally(()=>{if(collagePending===key)collagePending='';if(seq===detailSeq)photoStatus()});
 }
 let photoShareFallbackKey='';
 function photoStatus(){
  if(!selected)return;syncCollageControls();syncSeriesPhotoQuick();const count=photoOrder.length,mode=collageSize>0;
  const failed=photoOrder.some(i=>photoErrors[i]),pending=photoOrder.some(i=>!(photoFiles[i] instanceof File)&&!photoErrors[i]),invalid=count>collageLimit(),key=readyKey();
  if(collageKey&&(collageKey!==key))clearPreview();
  if(mode&&count&&!invalid&&!failed&&!pending)composePhotos();
  const combining=mode&&count&&collageKey!==key,combineFailed=!!(mode&&collageFailed===key);
  $('otaCollageRetry').hidden=!combineFailed;$('otaPhotoRetry').hidden=!failed;
  const savedCount=photoSelectionUnresolved?saved[seriesKey(selected)]?.photos?.length||0:0;
  const selectedCount=count||savedCount;
  $('otaQuick').hidden=photoUrls.length<2||photoWaiting;
  const recommended=$('otaRecommendPhotos'),isOverseas=selected.extraSource==='overseas';
  recommended.hidden=!isOverseas||photoUrls.length<2||photoWaiting;
  const max=Math.min(4,photoUrls.length,collageLimit());
  recommended.disabled=!isOverseas||photoOrder.length>=max;
  const known=photoUrls.some(u=>['character','product'].includes(selected.overseasPhotoRoles?.[u]));
  recommended.textContent=photoOrder.length?'おすすめを追加（最大'+max+'枚）':(known?'おすすめ':'掲載順の先頭')+max+'枚を選択';
  $('otaRecommendNote').hidden=recommended.hidden;
  $('otaRecommendNote').textContent=known?'商品・キャラクター写真を優先。選択済みは保持。':'写真の種類は未確認です。掲載順から選び、内容・利用可否をご確認ください。';

  $('otaBatch').textContent=photoUrls.length>collageLimit()?'先頭'+collageLimit()+'枚を選択':'全'+photoUrls.length+'枚を選択';
  $('otaClear').disabled=!count;

  $('otaJumpPhotos').textContent=selectedCount?'写真（'+selectedCount+'）':'写真へ';
  $('otaJumpPhotos').setAttribute('aria-label',selectedCount?'写真へ（'+selectedCount+'枚選択中）':'写真へ');
  $('otaShare').textContent=selectedCount?'本文＋写真を共有':'本文だけ共有';
  $('otaShare').disabled=!!savedCount||!!(selected.ideaShop&&photoWaiting)||!!count&&(pending||failed||invalid||combining);
  $('otaReview').disabled=!selected;refreshPostCheck();
  $('otaSharePhotosOnly').hidden=!(selectedCount&&!$('otaShare').disabled&&photoShareFallbackKey===key);
  // Make text-only a deliberate fallback. Never silently omit selected photos.
  $('otaShareTextOnly').hidden=!(failed||combineFailed||invalid||savedCount&&!photoWaiting);
  $('otaPhotoStatus').textContent=!photoUrls.length?(photoWaiting?'掲載元の写真を確認中…':(selected.extraSource==='overseas'&&selected.overseasPhotoState==='failed'?'写真取得に失敗しました。掲載写真を再確認してください。':'取得できる写真がありません。掲載元で確認できます。')):!count?'写真を選んでください。':failed?'写真を取得できませんでした。再取得をお試しください。':invalid?'このまとめ方では'+collageLimit()+'枚までです。':pending?'選んだ写真を準備中…':combineFailed?'まとめ画像を作れませんでした。再作成してください。':combining?'写真をまとめています…':mode?'写真 '+count+'枚から共有用 '+collageFiles.length+'枚を準備しました。':'選んだ写真 '+count+'枚を準備しました。';
  if(selected.ideaShop&&!pending&&!failed&&count){
   const sizes=photoOrder.map(i=>photoFiles[i]).filter(f=>f instanceof File&&f.originalWidth&&f.originalHeight);
   if(sizes.length)$('otaPhotoStatus').textContent+=' ／ 元画像 '+sizes.map(f=>f.originalWidth+'×'+f.originalHeight+'px').join('・')+(sizes.some(f=>Math.max(f.originalWidth,f.originalHeight)<640)?'（小さい元画像あり）':'');
  }
 }
 async function manufacturerImage(url,index){const a=api('manufacturer_image'),u=new URL(a.url);u.searchParams.set('url',url);u.searchParams.set('index',String(index));const r=await fetch(u,{headers:{Authorization:'Bearer '+a.key},cache:'no-store',signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('写真を取得できませんでした。');const b=await r.blob();if(!/^image\/(?:jpeg|png|webp)$/.test(b.type))throw Error('画像形式が違います。');return new File([b],'photo-'+(index+1)+'.'+(b.type==='image/png'?'png':b.type==='image/webp'?'webp':'jpg'),{type:b.type});}
 function photoFile(item,i){
  if(item.ideaShop){if(photoFiles[i] instanceof File)return Promise.resolve(photoFiles[i]);return shopPhotoFile(item,photoUrls[i],i);}
  if(item.seriesMaker){const member=item.seriesMembers.find(x=>itemPhotos(x).includes(photoUrls[i]));return member?member.market?marketPhoto(photoUrls[i],i):extraFile(member,photoUrls[i],i):Promise.reject(Error('写真の掲載元を確認できませんでした。'));}
  if(item.extraSource)return extraFile(item,photoUrls[i],i);
  if(item.market)return marketPhoto(photoUrls[i],i);
  return item.manufacturer?manufacturerImage(item.url,remotePhotoIndex[i]??i):newsRequest('image',item.url,remotePhotoIndex[i]??i);
 }
 function loadPhotos(){if(!selected){photoStatus();return;}const item=selected,seq=detailSeq,files=photoFiles;for(const i of photoOrder){if(photoFiles[i]||photoErrors[i])continue;photoFiles[i]='loading';photoFile(item,i).then(file=>{if(seq===detailSeq&&files===photoFiles){photoFiles[i]=file;window.sphDiagnostic?.('写真','成功');photoStatus();}}).catch(()=>{if(seq===detailSeq&&files===photoFiles){delete photoFiles[i];photoErrors[i]=true;window.sphDiagnostic?.('写真','失敗');photoStatus();}});}photoStatus();}
 const photoViewer=$('otaPhotoPreview');
 let photoViewerItems=[],photoViewerIndex=0,photoViewerOwner=null,shopPreviewObject='';
 function releaseShopPreview(){if(shopPreviewObject)URL.revokeObjectURL(shopPreviewObject);shopPreviewObject='';}
 function renderPhotoPreview(){
  releaseShopPreview();
  const item=selected,i=photoViewerItems[photoViewerIndex],url=photoUrls[i],box=$('otaPreviewImage');
  if(!url||!item){photoViewer.close();return;}
  const img=element('img','');img.alt='記事の写真 '+(i+1);img.referrerPolicy='no-referrer';box.replaceChildren(img);
  $('otaPhotoPreviewTitle').textContent='写真 '+(photoViewerIndex+1)+' / '+photoViewerItems.length;
  $('otaPreviewStatus').textContent=photoOrder.includes(i)?'選択済み・共有順 '+(photoOrder.indexOf(i)+1)+'枚目':'未選択';
  $('otaPreviewPrev').disabled=photoViewerIndex===0;
  $('otaPreviewNext').disabled=photoViewerIndex===photoViewerItems.length-1;
  const original=item.seriesId?item.seriesMembers.find(m=>itemPhotos(m).includes(url)):item;
  // Commerce previews use the exact original bytes prepared for sharing, never the list thumbnail.
  if(item.ideaShop){
   const status=$('otaPreviewStatus'),label=status.textContent,seq=detailSeq;
   const current=()=>photoViewer.open&&selected===item&&detailSeq===seq&&box.contains(img)&&photoUrls[i]===url;
   img.hidden=true;status.textContent=label+' ／ 元画像を取得中…';
   const unavailable=()=>{if(!current())return;const a=element('a','画像を取得できません。掲載元で確認');a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';box.replaceChildren(a);status.textContent=label+' ／ 取得失敗';};
   photoFile(item,i).then(file=>{
    if(!current())return;
    shopPreviewObject=URL.createObjectURL(file);
    img.classList.add('ota-shop-original');img.hidden=false;img.onerror=unavailable;
    img.onload=()=>{if(!current())return;status.textContent=label+' ／ '+img.naturalWidth+' × '+img.naturalHeight+' px'+(Math.max(img.naturalWidth,img.naturalHeight)<640?'（元画像が小さいです）':'');};
    img.src=shopPreviewObject;
   }).catch(unavailable);
   return;
  }
  const status=$('otaPreviewStatus'),label=status.textContent;
  img.classList.add('ota-shop-original');
  img.addEventListener('load',()=>{if(photoViewer.open&&selected===item&&box.contains(img))status.textContent=label+' ／ '+img.naturalWidth+' × '+img.naturalHeight+' px'+(Math.max(img.naturalWidth,img.naturalHeight)<640?'（元画像が小さいです）':'');});
  fillPhoto(img,url,()=>selected===item&&photoUrls[i]===url?photoFile(item,i):Promise.reject(Error('preview closed')),()=>{
   if(!img.isConnected)return;
   const fallback=element(original?'a':'p','画像を表示できません。'+(original?'掲載元で確認':''));
   if(original){fallback.href=original.url;fallback.target='_blank';fallback.rel='noopener noreferrer';}
   img.replaceWith(fallback);
  });
 }
 function openPhotoPreview(i,owner){
  if(!selected||!photoUrls[i])return;
  if(typeof photoViewer.showModal!=='function'){window.open(photoUrls[i],'_blank','noopener,noreferrer');return;}
  photoViewerItems=photoReviewOnly?[...photoOrder]:[...photoOrder,...photoUrls.map((_,n)=>n).filter(n=>!photoOrder.includes(n))];
  photoViewerIndex=photoViewerItems.indexOf(i);photoViewerOwner=owner;
  photoViewer.showModal();renderPhotoPreview();
 }
 function movePhotoPreview(step){
  const next=photoViewerIndex+step;
  if(!photoViewer.open||next<0||next>=photoViewerItems.length)return;
  const focus=document.activeElement;photoViewerIndex=next;renderPhotoPreview();
  if(focus?.disabled)$('otaPreviewClose').focus({preventScroll:true});
 }
 $('otaPreviewClose').onclick=()=>photoViewer.close();
 $('otaPreviewPrev').onclick=()=>movePhotoPreview(-1);
 $('otaPreviewNext').onclick=()=>movePhotoPreview(1);
 photoViewer.addEventListener('keydown',event=>{
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();movePhotoPreview(event.key==='ArrowLeft'?-1:1);}
 });
 photoViewer.addEventListener('close',()=>{
  releaseShopPreview();$('otaPreviewImage').replaceChildren();photoViewerItems=[];
  if(photoViewerOwner?.isConnected)photoViewerOwner.focus({preventScroll:true});
  photoViewerOwner=null;
 });
 function renderPhotos(){
 const box=$('otaImages'),toggle=$('otaPhotoReviewToggle'),canReview=photoOrder.length>0&&photoOrder.length<photoUrls.length;
 if(!canReview)photoReviewOnly=false;
 toggle.hidden=!canReview;toggle.setAttribute('aria-pressed',String(photoReviewOnly));
 toggle.textContent=photoReviewOnly?'すべての写真を表示':'選んだ写真だけ表示';
 box.replaceChildren();
 for(const i of photoReviewOnly?photoOrder:[...photoOrder,...photoUrls.map((_,i)=>i).filter(i=>!photoOrder.includes(i))]){const card=element('div','');card.className='news-photo';const img=element('img',''),zoom=element('button','');zoom.type='button';zoom.className='ota-photo-zoom';zoom.setAttribute('aria-label','写真'+(i+1)+'を拡大');zoom.onclick=()=>openPhotoPreview(i,zoom);zoom.append(img);img.alt='記事の写真 '+(i+1);img.loading='lazy';img.referrerPolicy='no-referrer';const active=selected;if(active.extraSource==='overseas'){img.style.visibility='hidden';const waiting=element('span','写真確認中…');waiting.className='ota-overseas-photo-error';zoom.append(waiting);img.addEventListener('load',()=>{img.style.visibility='visible';waiting.hidden=true;},{once:true});}fillPhoto(img,photoUrls[i],()=>photoFile(active,i),()=>{const note=element('a','写真を元ページで確認');note.href=(active.seriesMaker&&active.seriesMembers.find(m=>itemPhotos(m).includes(photoUrls[i]))?.url)||active.url;note.target='_blank';note.rel='noopener noreferrer';if(active.extraSource==='overseas'){const error=element('div','写真取得失敗');error.className='ota-overseas-photo-error';const retry=element('button','再取得');retry.type='button';retry.className='small-btn';retry.onclick=()=>{if(selected!==active)return;delete photoErrors[i];if(photoFiles[i]==='loading')delete photoFiles[i];renderPhotos();loadPhotos();};error.append(document.createElement('br'),retry,document.createElement('br'),note);zoom.replaceWith(error);}else zoom.replaceWith(note);});const label=element('label',''),check=element('input','');check.type='checkbox';check.checked=photoOrder.includes(i);check.setAttribute('aria-label','写真'+(i+1)+'を選択');label.append(check,document.createTextNode(check.checked?(photoOrder.indexOf(i)+1)+'枚目':'選択'));check.onchange=()=>{if(check.checked){if(photoOrder.length>=collageLimit()){check.checked=false;$('otaPhotoStatus').textContent=collageSize?'完成画像と個別写真は合計4枚まで選べます。':'個別写真は20枚まで選べます。';return}photoOrder.push(i);delete photoErrors[i];}else photoOrder=photoOrder.filter(n=>n!==i);photoSelectionUnresolved=false;manualSeriesPhotoChoice(i,check.checked);save();renderPhotos();loadPhotos()};const controls=element('div','');controls.className='news-photo-controls';const pos=photoOrder.indexOf(i);['前へ','後へ'].forEach((text,n)=>{const btn=element('button',text);btn.type='button';btn.className='small-btn';btn.setAttribute('aria-label','写真'+(i+1)+'を'+text);btn.disabled=pos<0||(n===0?pos===0:pos===photoOrder.length-1);btn.onclick=()=>{let to=pos+(n?1:-1);[photoOrder[pos],photoOrder[to]]=[photoOrder[to],photoOrder[pos]];save();renderPhotos()};controls.append(btn)});if(active.extraSource==='overseas'&&active.overseasPhotoRoles?.[photoUrls[i]]){const type=element('span',{character:'キャラクター商品',product:'商品写真',hero:'メインビジュアル',guide:'案内画像'}[active.overseasPhotoRoles[photoUrls[i]]]||'');type.className='backup-note ota-photo-role';card.append(zoom,type,label,controls);}else card.append(zoom,label,controls);box.append(card)}photoStatus();}
 $('otaPhotoReviewToggle').onclick=()=>{photoReviewOnly=!photoReviewOnly;renderPhotos();};
 // Compare only first-party listings retrieved successfully for this source this session.
 // A matching product or JAN at another seller never represents a changed listing.
 const listingHosts={
  market:['chiikawamarket.jp'],bandai:['www.bandai.co.jp','toy.bandai.co.jp'],
  bandai_capsule:['www.bandai.co.jp'],parade_caps:['www.parade-inc.net'],parade_prize:['www.parade-inc.net'],
  takara:['www.takaratomy-arts.co.jp'],kitan:['kitan.jp'],ensky:['www.ensky.co.jp','www.enskyshop.com'],
  shobido:['www.sho-bionlinestore.jp'],sunstar:['www.sun-star-st.jp'],lec:['www.lec-online.com'],yamaka:['yamakashoten.official.ec'],morishita:['chiikawamarket.jp'],ckrestaurant:['chiikawamarket.jp'],ramenbuta:['chiikawamarket.jp'],suizokukan:['chiikawamarket.jp'],marimo:['chiikawamarket.jp'],kamio:['chiikawamarket.jp'],smallplanet:['chiikawamarket.jp'],marushin:['chiikawamarket.jp'],osk:['chiikawamarket.jp'],beverly:['chiikawamarket.jp'],tamadenco:['chiikawamarket.jp'],bushiroad:['bushiroad-store.com'],sunarrow:['www.sun-arrow.com'],skater:['item.rakuten.co.jp'],agatsuma:['agatsuma.co.jp','www.agatsuma.co.jp'],
  epoch:['epoch.jp'],maxfactory:['www.goodsmile.com'],heart:['heart-ltd.jp'],marumiya:['www.marumiya.co.jp'],dreams:['www.dreams6-shop.com'],
  namco:['bandainamco-am.co.jp'],taito:['www.taito.co.jp','taito.co.jp'],gigo:['www.gigo.co.jp'],sega:['segaplaza.jp'],furyu:['furyuprize.com'],
  family:['www.family.co.jp'],seven:['www.sej.co.jp'],movie:['chiikawa.toho-movie.jp'],lawson:['www.lawson.co.jp'],
  mogumogu:['www.chiikawamogumogu.jp'],bakery:['chiikawabakery.jp'],chiikawapark:['chiikawapark-tokyo.jp'],
  chiikawaland:['chiikawa-info.jp'],marui_events:['www.0101.co.jp'],tokyo_bangai:['www.tokyoeki-1bangai.co.jp'],yz_goods:['yz-store.com']
 };
 const listingWatchFields={reservation:'予約開始日',release:'発売日',appearance:'登場日',admission:'整理券受付開始日',booking_deadline:'抽選締切日',first_sale:'初売り開始日',event_start:'開催開始日',event_end:'開催終了日',price:'掲載価格'};
 function listingSnapshot(item){
  if(!item)return null;
  const action=item.market?'market':item.extraSource||['bandai','takara'].find(key=>item.source===sourceLabels[key]);
  const url=candidateUrl(item);
  if(!url||!listingHosts[action]?.includes(new URL(url).host)||item.source!==sourceLabels[action])return null;
  const facts={};
  for(const key of Object.keys(listingWatchFields)){
   const day=exactDay(item.dateFacts?.[key]);
   if(day)facts[key]=day;
  }
  if(item.market){
   const market=marketFacts(item);
   for(const key of ['reservation','release']){
    const m=/(20\d{2})年(\d{1,2})月(\d{1,2})日$/u.exec(market[key]||'');
    if(m&&!facts[key])facts[key]=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
   }
  }
  const price=String(item.price||'').normalize('NFKC').trim();
  if(/^(?:\d{1,8}|\d{1,3}(?:,\d{3}){1,2})円$/u.test(price))facts.price=String(Number(price.replace(/[,円]/gu,'')));
  return {action,url,facts};
 }
 function listingDraftRows(item){return (item?.seriesId?item.seriesMembers||[]:[item]).map(listingSnapshot).filter(Boolean);}
 function listingEligibleRows(){
  if(!selected||$('otaEditor').hidden)return [];
  const savedDraft=saved[seriesKey(selected)];
  if(!savedDraft?.item||['done','skip'].includes(savedDraft.state))return [];
  const active=new Set(listingDraftRows(selected).map(row=>row.action+' '+row.url));
  return (savedDraft.listingBaseline||[]).filter(old=>old&&active.has(old.action+' '+old.url)&&Object.keys(old.facts||{}).length);
 }
 function liveListingMatch(old){
  const status=sourceStatus[old.action];
  if(!status||status.failed||status.stale||status.snapshot||status.partial)return null;
  const item=(sourceCache[old.action]||[]).find(row=>candidateUrl(row)===old.url),current=listingSnapshot(item);
  return current?.action===old.action?{current,title:item.title}:null;
 }
 function listingDiffs(){
  const changes=[];
  for(const old of listingEligibleRows()){
   const match=liveListingMatch(old);if(!match)continue;
   const fields=Object.keys(listingWatchFields).filter(k=>old.facts?.[k]&&match.current.facts[k]&&old.facts[k]!==match.current.facts[k]);
   if(fields.length)changes.push({old,...match,fields});
  }
  return changes;
 }
 let listingProbe={seq:-1,busy:false,text:''};
 $('otaFactCheckButton').onclick=async()=>{
  const rows=listingEligibleRows(),seq=detailSeq;
  if(!rows.length||listingProbe.seq===seq&&listingProbe.busy)return;
  listingProbe={seq,busy:true,text:'掲載元のデータを確認中…'};renderListingUpdate();
  await Promise.all([...new Set(rows.map(row=>row.action))].map(action=>refreshOne(action,true)));
  if(seq!==detailSeq||$('otaEditor').hidden)return;
  const checked=rows.map(row=>{
   const match=liveListingMatch(row);
   const keys=Object.keys(row.facts||{});
   return {known:keys.filter(k=>match?.current.facts[k]!==undefined).length,total:keys.length};
  });
  const known=checked.reduce((n,x)=>n+x.known,0),total=checked.reduce((n,x)=>n+x.total,0),diff=listingDiffs().length;
  const extra=known&&known<total?' 確認できなかった項目は掲載元をご確認ください。':'';
  const message=diff?'差分があります。下書きは変更していません。'+extra:known?'照合できた項目に差分はありません。'+extra:'同じ掲載元の最新情報と照合できませんでした。掲載元をご確認ください。';
  listingProbe={seq,busy:false,text:message};renderListingUpdate();
 };
 function listingFactLabel(key,value){
  return key==='price'?new Intl.NumberFormat('ja-JP').format(Number(value))+'円':makerDayText(value);
 }
 function renderListingUpdate(){
  const relevant=listingEligibleRows().length>0,checking=listingProbe.seq===detailSeq;
  $('otaFactCheck').hidden=!relevant;
  $('otaFactCheckButton').disabled=checking&&listingProbe.busy;
  $('otaFactCheckStatus').textContent=relevant&&checking?listingProbe.text:'';
  const panel=$('otaListingUpdate'),list=$('otaListingUpdateRows'),changes=listingDiffs();
  panel.hidden=!changes.length;
  const signature=JSON.stringify(changes);
  if(panel.dataset.changes===signature)return;
  panel.dataset.changes=signature;list.replaceChildren();
  for(const {old,current,fields,title} of changes){
   const row=element('li',''),link=element('a',title+'の公式ページ');
   link.href=current.url;link.target='_blank';link.rel='noopener noreferrer';
   row.append(link);
   for(const key of fields)row.append(element('div',listingWatchFields[key]+'：'+listingFactLabel(key,old.facts[key])+' → '+listingFactLabel(key,current.facts[key])));
   list.append(row);
  }
 }
 $('otaListingUpdateSeen').onclick=async()=>{
  const changes=listingDiffs();if(!changes.length)return;
  const draft=saved[seriesKey(selected)];
  const previous=draft.listingBaseline;
  draft.listingBaseline=previous.map(row=>{
   const change=changes.find(({old})=>old===row);
   return change?{...row,facts:{...row.facts,...Object.fromEntries(change.fields.map(k=>[k,change.current.facts[k]]))}}:row;
  });
  persist();if(!await ensureDraftSaved())draft.listingBaseline=previous;
  else if(listingProbe.seq===detailSeq)listingProbe.text='差分を確認済みにしました。下書きは変更していません。';
  renderListingUpdate();
 };
 let browseReturn=null;
 function restoreBrowseScroll(){
  const origin=browseReturn;browseReturn=null;
  if(!origin||origin.tab!==makerTab||$('otaPanel').hidden)return;
  window.scrollTo(0,origin.top);
 }
 function backToBrowse(restore=true){
  if(postingLocked)return;
  const stored=save();stopAffWarm();affReset();++detailSeq;clearPreview();clearShopPhotos();selected=null;
  $('otaEditor').hidden=true;$('otaBrowse').hidden=false;render();
  if(!stored){warnOnDraftFailure=true;if(saveState!=='pending')draftNotice(saveState);}
  else if($('otaPostingStatus').hasAttribute('data-save-warning'))postingNotice('');
  if(restore){restoreBrowseScroll();maintainToday(todayRolloverDay!==todayJst());}else browseReturn=null;
 }
 let shortDraftUndo=null;
 const shortDateLabels={reservation:'予約開始',admission:'受付開始',release:'発売',appearance:'登場',event_start:'開催開始',first_sale:'初売り'};
 function shortDraftFor(item){
  if(!item||item.seriesId||capsuleClosed(item)||/(?:発売|販売|予約|開催)(?:日|開始|受付)?(?:の|を)?(?:延期|中止|停止|見合わせ)/u.test(item.title||''))return '';
  const row=listingSnapshot(item),today=todayJst();
  if(!row)return '';
  const status=sourceStatus[row.action],previous=status?.snapshot||status?.stale;
  const checkedAt=Date.parse(status?.fetchedAt||'');
  if(previous&&(!Number.isFinite(checkedAt)||checkedAt>Date.now()||Date.now()-checkedAt>24*3600000)||!previous&&(status?.failed||status?.partial))return '';
  const facts=liveListingMatch(row)?.current.facts||row.facts;
  const key=Object.keys(shortDateLabels).find(k=>exactDay(facts[k])&&facts[k]>=today);
  if(!key)return '';
  const day=facts[key],date=(day.slice(0,4)===today.slice(0,4)?'':day.slice(0,4)+'/')+displayDay(day);
  const name=(item.market?marketFacts(item).name:item.title).replace(/[♡♥☆★✦]/gu,'').trim();
  const declared=key==='release'&&/発売予定/u.test(item.title||'')?'発売予定':shortDateLabels[key];
  let first='📅 '+date+' '+declared,extras=[];
  if(item.url==='https://www.sej.co.jp/products/ehomaki.html'&&item.extraSource==='seven'&&key==='reservation'){
   const m=/^店頭・7NOW予約開始：(20\d{2}\/\d{2}\/\d{2}) ((?:[01]\d|2[0-3]):[0-5]\d)／受取：(\d{1,2}\/\d{1,2}〜\d{1,2}\/\d{1,2})／(サラダ[1-9]\d{1,3}\.\d{2}円・海老カツ[1-9]\d{1,3}\.\d{2}円（税込）)$/u.exec(item.schedule||'');
   if(m&&m[1].replace(/\//g,'-')===day){first='📅 '+date+' '+m[2]+' 店頭・7NOWで予約開始';extras=['🛍️ '+m[4],'💖 受取：'+m[3]];}
  }
  if(!extras.length&&facts.price)extras=['🛍️ 掲載価格：'+listingFactLabel('price',facts.price)];
  const text=[first,'🎀【'+name+'】🎀',...extras,'#ちいかわ'].join('\n');
  return [...text].length<=145&&weighted(text)<=280?text:'';
 }
 function shortDraftWithLink(text){
  return $('otaIncludeLink').checked&&selected&&text&&!text.includes(selected.url)?text+'\n\n出典：'+selected.source+'\n'+selected.url:text;
 }
 function displayShortDraft(reset=false){
  const panel=$('otaShortDraft'),text=shortDraftFor(selected),same=shortDraftUndo&&shortDraftUndo.seq===detailSeq;
  if(reset){panel.open=false;shortDraftUndo=null;}
  $('otaShortUndo').hidden=reset||!same||$('otaText').value!==shortDraftUndo.after;
  panel.hidden=!text&&!same;
  if($('otaShortText').value!==text)$('otaShortText').value=text;
  const count=weighted(shortDraftWithLink(text));
  const state=sourceStatus[listingSnapshot(selected)?.action];
  $('otaShortCount').textContent=text?[...text].length+'文字 ・ 共有時の目安 '+count+' / 280'+(state?.snapshot||state?.stale?' ・ 前回取得分。最新条件は掲載元へ':''):'最新情報を照合できる短い速報案はありません。';
  $('otaShortUse').disabled=!text||count>280;$('otaShortCopy').disabled=!text||count>280;
 }
 $('otaShortCopy').onclick=()=>{if(!$('otaShortCopy').disabled)copy(shortDraftWithLink($('otaShortText').value));};
 $('otaShortUse').onclick=()=>{
  if($('otaShortUse').disabled||!selected)return;
  const target=$('otaText'),draft=$('otaShortText').value;
  if(target.value===draft)return;
  shortDraftUndo={seq:detailSeq,before:target.value,after:draft};
  target.value=draft;save();updateCounts();displayShortDraft();
 };
 $('otaShortUndo').onclick=()=>{
  if(!shortDraftUndo||shortDraftUndo.seq!==detailSeq||$('otaText').value!==shortDraftUndo.after)return;
  $('otaText').value=shortDraftUndo.before;shortDraftUndo=null;save();updateCounts();displayShortDraft();
 };
 $('otaIncludeLink').addEventListener('change',()=>displayShortDraft());
 $('otaText').addEventListener('input',()=>{if(shortDraftUndo&&$('otaText').value!==shortDraftUndo.after)shortDraftUndo=null;displayShortDraft();});
 let freeVariants={};
 function freeDraftVariants(item){
  if(item.ideaShop){const drafts=shopFallbackDrafts(item,listingAiPayload(item));return {flash:drafts[0],detail:drafts[1],cute:drafts[2]};}
  if(item.extraSource==='overseas'){
   const budget=280-($('otaIncludeLink').checked?weighted('\n\n出典：'+item.source+'\n'+item.url):0);
   return {detail:overseasDraft(item,'detail',budget),flash:overseasDraft(item,'flash',budget),cute:overseasDraft(item,'cute',budget)};
  }
  const entry=daily.find(e=>e.item?.url===item.url),facts={...(item.dateFacts||{}),...(entry?.facts||{})};
  const cute=item.seriesId?seriesText(item):draftForToday({item,facts});if(!cute)return {};
  const hook=naturalProductHook(item);
  let detail=hook?cute.replace('\n\n'+hook+'\n\n','\n'):cute;
  if(!item.seriesId){
   const factLines=$('otaFacts').textContent.split(/\n| \/ /u).map(x=>x.trim()).filter(x=>/^(?:サイズ|本体サイズ|全長|種類|ラインナップ|価格|希望小売価格|掲載価格|発売日)[:：]/u.test(x)&&x.length<=50&&!/[<>]|https?:/u.test(x));
   for(const fact of factLines.slice(0,2)){
    if(detail.includes(fact)||/価格/u.test(fact)&&/円/u.test(detail)||/発売日/u.test(fact)&&/発売/u.test(detail))continue;
    const extra=addBeforeTags(detail,'💖 '+fact);if(weighted(withSource(extra))<=280)detail=extra;
   }
  }
  let flash=shortDraftFor(item);
  // Only a verified date can become a today/tomorrow hook; never infer stock or actual arrival.
  const key=['reservation','admission','release','appearance','event_start','first_sale'].find(k=>exactDay(facts[k])&&facts[k]>=todayJst());
  if(key&&!item.seriesId&&!capsuleClosed(item)){
   const day=facts[key],label=key==='appearance'?'展開予定':key==='release'?'発売予定':key==='reservation'?'予約開始予定':key==='admission'?'受付開始予定':key==='first_sale'?'初売り予定':'開催予定';
   const when=(day===todayJst()?'本日':day===dayOffset(todayJst(),1)?'明日':'')+(day.slice(0,4)===todayJst().slice(0,4)?'':day.slice(0,4)+'/')+displayDay(day);
   const name=cleanChiikawaTitle(item.market?marketFacts(item).name:item.title,item);
   const first=['📅 '+when+' '+label,'🎀【'+name+'】🎀',item.source?'📍 '+item.source:'',/^[0-9,]+円$/.test(item.price||'')?'🛍️ '+item.price:'','#ちいかわ'].filter(Boolean).join('\n');
   if(weighted(withSource(first))<=280)flash=first;
  }
  if(!flash)flash=detail;
  return {cute,flash,detail};
 }
 function showFreeVariant(kind){
  const body=freeVariants[kind]||'';$('otaFreeText').value=body;
  for(const b of document.querySelectorAll('[data-ota-free-variant]'))b.setAttribute('aria-pressed',String(b.dataset.otaFreeVariant===kind));
  const count=weighted(withSource(body));$('otaFreeCount').textContent=body?count+' / 280（X換算）':'確認できる情報がありません';
  $('otaFreeUse').disabled=!body||count>280;
 }
 $('otaFreeMake').onclick=()=>{if(!selected)return;freeVariants=freeDraftVariants(selected);$('otaFreePreview').hidden=false;showFreeVariant('cute');};
 for(const b of document.querySelectorAll('[data-ota-free-variant]'))b.onclick=()=>showFreeVariant(b.dataset.otaFreeVariant);
 $('otaFreeUse').onclick=()=>{const body=$('otaFreeText').value;if(!selected||!body||weighted(withSource(body))>280)return;$('otaText').value=body;$('otaFreePreview').hidden=true;save();updateCounts();displayShortDraft();};
 let overseasUpdateBase='',overseasUpdateUndo=null,overseasPreviousFacts=[];
 function overseasMissing(item,body){
  if(item?.extraSource!=='overseas')return [];
  return (item.overseasDetails||[]).filter(d=>d.kind!=='notice'&&!body.includes(d.text));
 }
 function syncOverseasUpdate(){
  if(!selected)return;
  const box=$('otaOverseasUpdateBox'),body=$('otaText').value,missing=overseasMissing(selected,body);
  if(overseasUpdateUndo&&body!==overseasUpdateUndo.after)overseasUpdateUndo=null;
  box.hidden=selected.extraSource!=='overseas'||(!missing.length&&!overseasUpdateUndo);$('otaOverseasUpdate').hidden=missing.length===0;
  $('otaOverseasUpdateUndo').hidden=!overseasUpdateUndo;
  if(body!==overseasUpdateBase)$('otaOverseasUpdatePreview').hidden=true;
 }
 $('otaOverseasUpdate').onclick=()=>{
  if(selected?.extraSource!=='overseas')return;
  const body=$('otaText').value;overseasUpdateBase=body;
  const missing=overseasMissing(selected,body);let value=body,added=0,changed=0,needsCheck=0;
  for(const fact of missing){
   const prior=overseasPreviousFacts.filter(x=>x.kind===fact.kind&&value.includes(x.text)&&!(selected.overseasDetails||[]).some(y=>y.kind===x.kind&&y.text===x.text));
   const singular=['price','date','entry','availability','hours','limit','location','store'].includes(fact.kind);
   if(prior.length){
    if(singular&&prior.length===1&&(selected.overseasDetails||[]).filter(x=>x.kind===fact.kind).length===1){
     const next=value.replace(prior[0].text,fact.text);if(weighted(withSource(next))<=280){value=next;changed++;}else needsCheck++;
    }else needsCheck++;
    continue;
   }
   // A manually edited amount/date may conflict with a new fact: show it in the official details instead.
   if(singular&&fact.kind==='price'&&/(?:価格|[0-9,]+円|NT\$|CNY|[0-9]+元)/u.test(value)){needsCheck++;continue;}
   const prefix=fact.text.split(/[：:]/u)[0];if(singular&&prefix.length>=2&&prefix!==fact.text&&value.includes(prefix+'：')){needsCheck++;continue;}
   const next=addBeforeTags(value,(overseasFactIcons[fact.kind]||'📌')+' '+fact.text);if(weighted(withSource(next))<=280){value=next;added++;}
  }
  $('otaOverseasUpdateText').value=value;$('otaOverseasUpdatePreview').hidden=false;
  const total=added+changed;
  $('otaOverseasUpdateNote').textContent=total?(added?'追加 '+added+'項目。':'')+(changed?'旧公式情報の更新 '+changed+'項目。':'')+'手入力・リンク・タグは保持。'+(total<missing.length?'残り'+(missing.length-total)+'項目は未反映。公式情報をご確認ください。':''):(needsCheck?'以前の情報と内容が異なるため、公式情報を確認してください。':'追記できる文字数がありません。本文を短くするか、無料の詳細情報案をお使いください。');
  $('otaOverseasUpdateUse').disabled=!total;
 };
 $('otaOverseasUpdateCancel').onclick=()=>{$('otaOverseasUpdatePreview').hidden=true;};
 $('otaOverseasUpdateUse').onclick=()=>{
  const original=$('otaText').value,body=$('otaOverseasUpdateText').value;
  if(selected?.extraSource!=='overseas'||original!==overseasUpdateBase||body===original||weighted(withSource(body))>280)return;
  overseasUpdateUndo={before:original,after:body};$('otaText').value=body;$('otaOverseasUpdatePreview').hidden=true;save();updateCounts();syncOverseasUpdate();displayShortDraft();
 };
 $('otaOverseasUpdateUndo').onclick=()=>{if(!overseasUpdateUndo||$('otaText').value!==overseasUpdateUndo.after)return;$('otaText').value=overseasUpdateUndo.before;overseasUpdateUndo=null;save();updateCounts();syncOverseasUpdate();};
 function showOverseasFacts(item){
  $('otaSource').textContent=item.source+'の公式発表を確認';
  $('otaFacts').textContent=[overseasRegions[item.overseasRegion],item.schedule,...(item.overseasDetails||[]).map(d=>d.text),'原題：'+item.overseasOriginal,'掲載元の最新条件・写真利用可否を確認してください。'].filter(Boolean).join(' / ');
  const factsBox=$('otaOverseasFactsList');factsBox.replaceChildren();
  if(item.schedule)factsBox.append(element('li',item.schedule));
  for(const d of item.overseasDetails||[])factsBox.append(element('li',d.text));
  $('otaOverseasFacts').hidden=false;$('otaOverseasPhotoRefresh').hidden=false;syncOverseasUpdate();
  $('otaOverseasFactsSummary').textContent='確認済み公式情報（'+(item.overseasDetails||[]).length+'項目）';
  $('otaOverseasFactsNote').textContent=(item.overseasDetails||[]).length?(saved[seriesKey(item)]?.text?'下書きはそのままです。「最新情報を本文に反映」で確認・追記できます。':'確認できた情報だけを掲載。未確認の価格・在庫・発売日は推測しません。'):'商品内容・価格などは未取得。公式ページを確認してください。';
 }
 async function edit(item,prefill=''){if(!otaRelevant(item))return;
  $('otaEditor').querySelector('.dot-threads-draft')?.remove();
  if(item.extraSource==='overseas'){
   const fresh=overseasData?.items?.find(x=>x.url===item.url&&x.overseasIdentity===item.overseasIdentity);
   if(fresh){const old=saved[seriesKey(item)]||{},priorImages=(Array.isArray(old.photos)?old.photos:[]).filter(u=>overseasPhoto(u)&&itemPhotos(old.item||item).includes(u));item={...item,...fresh,images:[...new Set([...priorImages,...fresh.images])].slice(0,24)};}
  }
  if(photoViewer.open)photoViewer.close();
  clearShopPhotos();$('otaShopPhotoPanel').hidden=true;
  overseasUpdateBase='';overseasUpdateUndo=null;overseasPreviousFacts=saved[seriesKey(item)]?.item?.overseasDetails||[];$('otaOverseasUpdatePreview').hidden=true;$('otaOverseasUpdateBox').hidden=true;$('otaOverseasUpdateUndo').hidden=true;$('otaOverseasPhotoRefresh').hidden=true;$('otaOverseasPhotoRefresh').disabled=false;$('otaOverseasPhotoRefreshNote').hidden=true;
  if(!$('otaBrowse').hidden)browseReturn={tab:makerTab,top:window.scrollY};
  if(item.extraSource&&!item.seriesMaker){const latest=[...(sourceCache[item.extraSource]||[]),...daily.map(x=>x.item)].find(x=>x?.url===item.url&&x.extraSource===item.extraSource&&itemPhotos(x).length);if(latest)item={...item,image:latest.image,images:latest.images,thumbnail:latest.thumbnail};}
  stopAffWarm();affReset();$('otaAffiliateManual').open=false;$('otaReplyDetails').open=false;selected=item;chiAbroad(item);$('otaEditor').dataset.kind=item.extraSource==='overseas'?'overseas':'domestic';$('otaOverseasFacts').hidden=true;$('otaOverseasFacts').open=false;remotePhotoIndex=[];photoWaiting=false;photoSelectionUnresolved=false;photoReviewOnly=false;const seq=++detailSeq,v=saved[seriesKey(item)]||{};if(v.item&&!Array.isArray(v.listingBaseline))v.listingBaseline=listingDraftRows(v.item);seriesPhotoExcluded=new Set(Array.isArray(v.seriesPhotoExcluded)?v.seriesPhotoExcluded:[]);$('otaSeriesPhotoResult').textContent='';photoUrls=[];photoOrder=[];photoFiles={};photoErrors={};collageFiles=[];collageKey='';collagePending='';collageFailed='';clearPreview();collageSize=[0,2,4,6].includes(v.collageSize)?v.collageSize:v.collageMode?4:0;collageCompact=!!(collageSize&&v.collageCompact);$('otaHeading').open=false;$('otaTitle').textContent=item.title;$('otaMeta').textContent=itemMeta(item);$('otaSource').href=item.url;$('otaSource').textContent=(item.source||'PR TIMES')+'の記事を確認';$('otaAi').disabled=!!item.manual&&!item.manufacturer;$('otaText').value=typeof v.text==='string'?v.text:prefill||draftForToday({item,facts:item.dateFacts||{}});$('otaReply').value=v.reply??defaultReply(item);$('otaRakuten').value=v.rakuten??(item.evergreen?.provider==='rakuten'?item.evergreen.affiliate:item.shopProvider==='rakuten'?item.shopAffiliate:'');$('otaAmazon').value=v.amazon??(item.evergreen?.provider==='amazon'?item.evergreen.affiliate:item.shopProvider==='amazon'?item.shopAffiliate:'');$('otaIncludeLink').checked=!!v.includeLink;$('otaFacts').textContent='記事の情報を確認中…';$('otaEditorStatus').textContent='元記事と投稿先アカウントを確認してください。';$('otaEditor').hidden=false;$('otaBrowse').hidden=true;$('otaEditor').scrollIntoView({block:'start'});updateCounts();renderPhotos();renderListingUpdate();displayShortDraft(true);
 const related=$('otaRelatedSources');related.replaceChildren();const refs=altSources(item,item.seriesMembers?.flatMap(m=>m.relatedSources||[])||[]),stores=prizeStoreLinks(item);related.hidden=!refs.length;
 if(stores){stores.open=true;related.append(stores);}
 else for(const ref of refs){const a=element('a',ref.source+'の掲載情報');a.href=ref.url;a.rel='noopener noreferrer';a.target='_blank';related.append(a);if(ref.schedule){const t=element('div',ref.schedule);t.className='backup-note';related.append(t);}}
 const dateSource=marketCollectionDay(item)?item:item.seriesMembers?.find(m=>marketCollectionDay(m));if(dateSource){const a=element('a','発売日一覧を確認');a.href=dateSource.releaseCollection;a.target='_blank';a.rel='noopener noreferrer';related.hidden=false;related.append(a);}
 $('otaDetailRetry').hidden=true;$('otaPhotoRetry').hidden=true;$('otaSeriesEditor').hidden=!item.seriesId;$('otaSeriesAdd').open=false;$('otaSeriesAdd').hidden=!!item.seriesMaker||!!item.seriesSummary;$('otaSeriesQuery').value='';
 $('otaSourceIncludeLabel').textContent=item.seriesSummary?'本文に公式発売一覧を含める':item.seriesId?'本文に先頭商品のリンクを含める':'本文に元記事リンクを含める';$('otaDone').textContent=item.seriesSummary?'まとめを投稿済みにする':item.seriesId?'選んだ商品を投稿済みにする':'投稿済み';$('otaSkip').textContent=item.seriesSummary?'まとめを見送る':item.seriesId?'選んだ商品を見送る':'見送る';$('otaStockWait').hidden=!item.evergreen;$('otaStockWait').disabled=false;$('otaStockCheck').hidden=item.evergreen?.provider!=='rakuten';$('otaStockCheck').disabled=false;
 const isMarket=!!item.market;
 resetDirect();$('otaDirectQuery').value=affPhrase(item);shopInit(item,v);$('otaAffiliateBrowser').closest('details').open=false;
 if(!item.ideaShop)prepareAffiliateCandidates(item);
 const nativeAI=!item.seriesId&&!isMarket&&!item.extraSource&&(!item.manual||item.manufacturer);
 $('otaOfficialAi').hidden=false;
 $('otaShopAiPhotoBox').hidden=!item.ideaShop;$('otaShopAiPhoto').checked=false;
 $('otaOfficialAiMake').hidden=!!nativeAI;
 $('otaOfficialAiMake').disabled=false;
 $('otaOfficialAiPreview').hidden=true;
 $('otaOfficialAiText').value='';
 $('otaOfficialAiStatus').textContent='';
 $('otaFreePreview').hidden=true;$('otaFreeText').value='';freeVariants={};
 if(!v.item){for(const id of ['otaDraftSaveBadge','otaReadySave']){const el=$(id);el.textContent='新規下書き（未保存）';el.dataset.state='temporary';}}else{for(const id of ['otaDraftSaveBadge','otaReadySave']){const el=$(id);el.textContent=saveLabels[saveState];el.dataset.state=saveState;}}

 $('otaAi').hidden=!nativeAI;$('otaAiNote').hidden=true;
 // Only new single-item drafts: avoid duplicate requests and preserve edits or restored drafts.
$('otaMarketDraft').hidden=!isMarket||!!item.seriesSummary;$('otaMarketDraftNote').hidden=!isMarket||!!item.seriesSummary;
 $('otaGalleryNote').hidden=true;$('otaMarketRightsNote').hidden=!!item.ideaShop;$('otaPhotosTitle').textContent=isMarket||item.seriesMaker?'公式商品の写真':'記事の写真';
 if(item.seriesId){
  $('otaSource').textContent=item.seriesSummary?'公式発売一覧を確認':'先頭商品の公式ページを確認';$('otaMeta').textContent=(item.seriesMaker?item.source:'ちいかわマーケット')+' ・ '+item.seriesMembers.length+'点を選択中';
  $('otaFacts').textContent='日付や価格は選んだ各商品の公式ページで確認できます。';
  photoUrls=seriesPhotos(item);photoOrder=(v.photos||[]).map(u=>photoUrls.indexOf(u)).filter(i=>i>=0).slice(0,collageLimit());
  if(item.ideaTheme&&!v.item)photoOrder=seriesPhotoPlan(item);seriesPanel();renderPhotos();loadPhotos();$('otaEditorStatus').textContent=item.seriesSummary?'発売日まとめの下書きです。個別投稿の記録には影響しません。':'選んだ商品を1つの下書きにまとめました。';return;
 }
 if(isMarket){
  $('otaSource').textContent='ちいかわマーケットの商品ページを確認';
  const fact=marketFacts(item);
  $('otaFacts').textContent=[fact.reservation,fact.release,fact.price,'最新の受付・在庫・発送予定は公式ページで確認してください。'].filter(Boolean).join(' / ');
  photoUrls=[...new Set([...(Array.isArray(item.images)?item.images:[]),item.image].map(marketImage).filter(Boolean))].slice(0,24);
  photoOrder=(Array.isArray(v.photos)?v.photos:[]).map(u=>photoUrls.indexOf(u)).filter(i=>i>=0).slice(0,collageLimit());
  renderPhotos();loadPhotos();$('otaEditorStatus').textContent='公式情報から投稿文を下書きできます。';return;
 }
 if(item.extraSource==='overseas'){
  showOverseasFacts(item);
  photoUrls=itemPhotos(item);photoOrder=(Array.isArray(v.photos)?v.photos:[]).map(u=>photoUrls.indexOf(u)).filter(i=>i>=0).slice(0,collageLimit());
  renderPhotos();loadPhotos();
  $('otaOfficialAiMake').disabled=!!item.overseasTranslation;
  $('otaOfficialAiStatus').textContent=item.overseasTranslation?'原文を確認し、日本語に整えてから投稿してください。':'AIは任意。確認済みの掲載情報だけを送信します。';
  $('otaEditorStatus').textContent='海外公式情報です。日程・販売条件・写真利用可否は元ページをご確認ください。';
  return;
 }
 if(item.dotResearch){
  const r=item.dotResearch,helper=window.sphDotResearch;
  $('otaSource').href=r.saleEvidenceUrl;$('otaSource').textContent='Dotが確認した販売ページ';
  $('otaFacts').textContent=helper.evidence(r).join(' / ')+' / 最新の販売条件は掲載元をご確認ください。';
  photoUrls=itemPhotos(item);photoOrder=Array.isArray(v.photos)?v.photos.map(u=>photoUrls.indexOf(u)).filter(i=>i>=0).slice(0,collageLimit()):photoUrls.map((_,i)=>i).slice(0,4);
  if(Array.isArray(v.photos)&&v.photos.some(u=>!photoUrls.includes(u)))photoSelectionUnresolved=true;
  renderPhotos();loadPhotos();
  const threads=helper.mountThreads($('otaEditor'),r,()=>['amazon','rakuten'].map(k=>({kind:k,url:$(k==='amazon'?'otaAmazon':'otaRakuten').value.trim()})));$('otaReplyDetails').before(threads);
  $('otaEditorStatus').textContent='Dot確認済み情報を引き継ぎました。本文・写真・最新の販売条件を確認してください。';
  save();return;
 }
 if(item.extraSource){
  $('otaSource').textContent=item.source+(item.extraSource==='amiami'?'の予約掲載を確認':!officialCapsule(item)&&advanceSources.includes(item.extraSource)?'の掲載条件を確認':'の公式ページを確認');
  $('otaFacts').textContent=[item.schedule,item.price?'掲載価格：'+item.price:'','予約・販売・開催の最新条件は掲載元でご確認ください。'].filter(Boolean).join(' / ');
  photoUrls=itemPhotos(item);
  photoOrder=(Array.isArray(v.photos)?v.photos:[]).map(u=>photoUrls.indexOf(u)).filter(i=>i>=0).slice(0,collageLimit());
  if(['gourmandise','parade_prize','parade_caps','agatsuma','heart','shobido','lec','maxfactory','sunstar','yamaka','morishita','marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco','bushiroad','skater','marumiya'].includes(item.extraSource)&&(v.photos||[]).some(u=>!photoUrls.includes(u)))photoSelectionUnresolved=true;
  renderPhotos();loadPhotos();
  if(['gourmandise','parade_prize','parade_caps','agatsuma','heart','shobido','lec','maxfactory','sunstar','yamaka','morishita','marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco','bushiroad','skater','marumiya'].includes(item.extraSource))loadOfficialGallery(item,seq,v.photos||[]);
  $('otaEditorStatus').textContent='確認できた情報で本文案を用意しました。投稿前に掲載元をご確認ください。';return;
 }
 if(item.ideaShop){$('otaFacts').textContent=item.evergreen?'販売中の商品紹介候補（発売日は未確認）・'+item.evergreen.shop+' ／ 取得時点で在庫あり。投稿前に販売状況を確認してください。':'通販検索の候補です。価格・在庫・発売日はリンク先で確認してください。';$('otaOfficialAiMake').disabled=false;$('otaPhotosTitle').textContent='商品の写真';$('otaEditorStatus').textContent='商品・紹介リンクを確認して投稿してください。';showShopPhoto(item,seq,v);return;}if(item.manual&&!item.manufacturer){$('otaFacts').textContent='公式ページを開き、発売日や内容をご確認ください。';$('otaPhotoStatus').textContent='公式ページで画像の利用条件を確認してください。';$('otaEditorStatus').textContent='公式ページを見ながら本文を入力してください。この記事はAI生成・画像取得に対応していません。';return;}
 await loadDetail(item,seq,v.photos||[]);}
 let shopPhotoUrls=[],shopPhotoPending=new Map();
 function clearShopPhotos(){shopPhotoPending=new Map();releaseShopPreview();for(const u of shopPhotoUrls)URL.revokeObjectURL(u);shopPhotoUrls=[];$('otaShopPhotoPreview').replaceChildren();$('otaShopPhotoInput').value='';$('otaShopPhotoUploadNote').textContent='';}
 function retailerIdentity(k,raw){try{const u=new URL(raw);if(k==='amazon'&&['www.amazon.co.jp','amazon.co.jp'].includes(u.hostname)){const m=u.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i);return m?m[1].toUpperCase():'';}if(k==='rakuten'&&u.hostname==='item.rakuten.co.jp')return u.pathname.replace(/\/$/,'');}catch{}return '';}
 function shopImageSource(item){return shopImageFor(item,item.evergreen?.image)||shopImageFor(item,item.shopImage);}
 function shopImageProvider(item){return item.evergreen?.provider||item.shopProvider||(item.source==='Amazon'?'amazon':item.source==='楽天'?'rakuten':'');}
 function shopImageFor(item,raw){
  const src=affImage(raw),k=shopImageProvider(item);
  if(!src||!retailerIdentity(k,item.url))return '';
  const u=new URL(src);
  if(k==='amazon')return ['m.media-amazon.com','images-na.ssl-images-amazon.com','images-fe.ssl-images-amazon.com'].includes(u.hostname)&&/^\/images\/I\/[A-Za-z0-9_.,%+()-]+\.(?:jpe?g|png|webp)$/i.test(u.pathname)&&!u.search&&!u.hash?src:'';
  return k==='rakuten'&&['thumbnail.image.rakuten.co.jp','shop.r10s.jp','image.rakuten.co.jp','tshop.r10s.jp'].includes(u.hostname)&&/\.(?:jpe?g|png|webp)$/i.test(u.pathname)&&!u.hash?src:'';
 }
 // Resolve only known resize variants of the same retailer image; never search for a different product.
 function shopFullImage(item,src){
  const u=new URL(src),k=shopImageProvider(item);
  if(k==='rakuten'){
   const cabinet=u.pathname.match(/^\/(?:@0_mall\/)?([a-zA-Z0-9_-]+\/cabinet\/[a-zA-Z0-9_./%-]+\.(?:jpe?g|png|webp))$/i);
   const params=[...u.searchParams],resize=!params.length||params.length===1&&((params[0][0]==='_ex'&&/^\d{1,4}x\d{1,4}$/.test(params[0][1]))||(['fitin','downsize'].includes(params[0][0])&&/^\d{1,4}:(?:\d{1,4}|\*)$/.test(params[0][1])));
   if(cabinet&&resize&&!cabinet[1].split('/').some(p=>p==='..'||p==='.'))return 'https://image.rakuten.co.jp/'+cabinet[1];
  }else if(k==='amazon'){
   // Amazon's size transforms follow the image ID, e.g. ._AC_SL160_.jpg.
   u.pathname=u.pathname.replace(/\._(?:AC_)?(?:SL|SX|SY|SS|UL|UX|UY|US)\d{1,4}(?:_(?:(?:SL|SX|SY|SS|UL|UX|UY|US|QL)\d{1,4}|SR\d{1,4},\d{1,4}|CR\d{1,4},\d{1,4},\d{1,4},\d{1,4}))*_(?=\.(?:jpe?g|png|webp)$)/i,'');
   return u.href;
  }
  return src;
 }
 function shopPhotoFile(item,url,index){
  const src=shopImageFor(item,url);
  if(!src||src!==shopImageFor(item,shopImageSource(item)))return Promise.reject(Error('同じ商品の写真を確認できませんでした。'));
  const key=item.url+'\n'+src,cache=shopPhotoPending;
  if(cache.has(key))return cache.get(key);
  const task=(async()=>{
   const k=shopImageProvider(item),full=shopFullImage(item,src);
   async function checked(r){
    if(!r.ok||Number(r.headers.get('Content-Length'))>6000000)throw Error('写真を取得できません。');
    const b=await r.blob(),ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[b.type];
    if(!ext||!b.size||b.size>6000000)throw Error('写真形式を確認してください。');
    const obj=URL.createObjectURL(b);
    try{
     const img=new Image();img.src=obj;await img.decode();
     const w=img.naturalWidth,h=img.naturalHeight;if(!w||!h||w*h>30000000)throw Error('写真サイズを確認してください。');
     const file=new File([b],'chiikawa-product-'+(index+1)+'.'+ext,{type:b.type});file.originalWidth=w;file.originalHeight=h;return file;
    }finally{URL.revokeObjectURL(obj);}
   }
   let best=null;
   for(const candidate of [...new Set([full,src])]){
    if(!shopImageFor(item,candidate))continue;
    let file;
    try{
     const a=api('list'),u=new URL(k==='rakuten'?'product-flow.php':'amazon-creators.php',a.url);u.searchParams.set('action','image');
     file=await checked(await fetch(u,{method:'POST',headers:{Authorization:'Bearer '+a.key,'Content-Type':'application/json'},body:JSON.stringify({url:candidate}),signal:AbortSignal.timeout(32000),cache:'no-store'}));
    }catch{
     try{file=await checked(await fetch(candidate,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000),cache:'no-store'}));}catch{continue;}
    }
    if(!best||file.originalWidth*file.originalHeight>best.originalWidth*best.originalHeight)best=file;
    if(Math.max(file.originalWidth,file.originalHeight)>=640)break;
   }
   if(!best)throw Error('元画像を取得できませんでした。');
   // The original/selected retail image was decoded; do not infer its size from thumbnails.
   rememberEvergreenPhoto(item,src,best);
   return best;
  })();
  cache.set(key,task);task.catch(()=>{if(cache.get(key)===task)cache.delete(key);});return task;
 }
 function renderShopImage(item,raw,v){
  const box=$('otaShopPhotoPreview'),src=shopImageFor(item,raw);box.replaceChildren();photoWaiting=false;
  if(!src){
   box.textContent='同じ商品の写真を取得できませんでした。';const link=element('a','元の商品ページで確認');link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';
   const retry=element('button','写真を再取得');retry.type='button';retry.className='small-btn';retry.onclick=()=>showShopPhoto(item,detailSeq,saved[seriesKey(item)]||v);
   box.append(document.createElement('br'),link,document.createElement('br'),retry);photoStatus();return;
  }
  if(!photoUrls.includes(src)){
   if(photoUrls.length>=20){photoStatus();return;}
   const i=photoUrls.length;photoUrls.push(src);
   if((!v.shopPhotoInitialized||v.photos?.includes(src))&&photoOrder.length<collageLimit())photoOrder.push(i);
  }
  renderPhotos();loadPhotos();save();
 }
 async function showShopPhoto(item,seq,v={}){
  $('otaShopPhotoPanel').hidden=false;const box=$('otaShopPhotoPreview'),src=shopImageFor(item,shopImageSource(item));
  if(src){renderShopImage(item,src,v);return;}
  const k=shopImageProvider(item),identity=retailerIdentity(k,item.url);
  if(!identity){renderShopImage(item,'',v);return;}
  photoWaiting=true;box.textContent='同じ商品の写真を再確認中…';photoStatus();
  try{
   const data=await affRequest(k,k==='amazon'?'search':'affiliate-search',{keywords:k==='amazon'?identity:item.title,page:1},AbortSignal.timeout(25000));
   if(selected!==item||seq!==detailSeq)return;
   const exact=offerRows(k,data).find(r=>retailerIdentity(k,r.url)===identity&&shopImageFor(item,r.image));
   if(exact){item.shopImage=shopImageFor(item,exact.image);renderShopImage(item,item.shopImage,v);}else renderShopImage(item,'',v);
  }catch{if(selected===item&&seq===detailSeq)renderShopImage(item,'',v);}
 }
 $('otaShopPhotoInput').onchange=async()=>{const item=selected,seq=detailSeq,input=$('otaShopPhotoInput'),files=Array.from(input.files||[]);input.value='';if(!item?.ideaShop)return;let added=0;for(const file of files){if(selected!==item||seq!==detailSeq||photoUrls.length>=20)break;if(!/^image\/(?:jpeg|png|webp)$/.test(file.type)||file.size>15000000)continue;const url=URL.createObjectURL(file);try{const image=new Image();image.src=url;await image.decode();if(selected!==item||seq!==detailSeq||!image.naturalWidth||image.naturalWidth*image.naturalHeight>30000000){URL.revokeObjectURL(url);continue;}}catch{URL.revokeObjectURL(url);continue;}const index=photoUrls.length;shopPhotoUrls.push(url);photoUrls.push(url);photoFiles[index]=file;if(photoOrder.length<collageLimit())photoOrder.push(index);added++;}if(selected!==item||seq!==detailSeq)return;renderPhotos();save();$('otaShopPhotoUploadNote').textContent=added?added+'枚追加しました（この編集画面のみ。再度開く場合は追加し直してください）。':'写真を追加できませんでした。JPEG・PNG・WebP（15MB以下）を選んでください。';};
 async function loadOfficialGallery(item,seq,previous){
  const note=$('otaGalleryNote'),current=()=>selected===item&&seq===detailSeq;
  const before=photoOrder.join(','),unresolvedAtStart=photoSelectionUnresolved;
  note.hidden=false;note.textContent='公式ページの写真を確認中…';
  try{
   const a=api('list'),u=new URL(a.url);u.pathname=u.pathname.replace(/\/otaota\.php$/,'/chiikawa-collect.php');
   u.search=new URLSearchParams({source:'gallery',url:item.url});
   if(item.extraSource!=='gourmandise')u.searchParams.set('feed',item.extraSource);
   const r=await fetch(u,{headers:{Authorization:'Bearer '+a.key},cache:'no-store',signal:AbortSignal.timeout(24000)});
   if(!r.ok)throw Error();
   const data=await r.json();if(!current())return;
   if(!data.ok||!Array.isArray(data.images))throw Error();
   const gallery=[...new Set(data.images.map(x=>extraPhotoUrl(item,x)).filter(Boolean))];
   if(!gallery.length)throw Error();
   const wanted=before===photoOrder.join(',')&&(!unresolvedAtStart||photoSelectionUnresolved)&&Array.isArray(previous)&&previous.length?previous:photoOrder.map(i=>photoUrls[i]);
   const oldCover=photoUrls[0];
   const parade=['parade_prize','parade_caps'].includes(item.extraSource);
   const photoIdentity=x=>{try{const u=new URL(x);if(item.extraSource==='agatsuma'&&u.pathname==='/_next/image')return u.searchParams.get('url')||x;
    if(item.extraSource==='skater')return u.pathname.replace(/^\/@0_mall\//,'/');
    if(['heart','parade_prize','parade_caps'].includes(item.extraSource))return u.origin+u.pathname.replace(/-\d+x\d+(?=\.(?:jpe?g|png|webp)$)/i,'');
    if(['shobido','lec','marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco','morishita','bushiroad'].includes(item.extraSource))return u.origin+u.pathname;
    return x;}catch{return x;}};
   const resized=['agatsuma','heart','shobido','lec','marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco','morishita','bushiroad','skater'].includes(item.extraSource);
   photoOrder=[...new Set(wanted.map(x=>gallery.includes(x)?gallery.indexOf(x):parade||resized?((gallery.findIndex(y=>photoIdentity(x)===photoIdentity(y))>=0)?gallery.findIndex(y=>photoIdentity(x)===photoIdentity(y)):(x===oldCover?0:-1)):x===oldCover?0:-1).filter(i=>i>=0))].slice(0,collageLimit());
   photoSelectionUnresolved=false;if(photoViewer.open)photoViewer.close();photoUrls=gallery;photoFiles={};photoErrors={};
   renderPhotos();loadPhotos();
   note.textContent='取得した商品写真 '+photoUrls.length+'枚';
  }catch{
   if(!current())return;
   note.textContent='追加写真を取得できませんでした。';
   const retry=element('button','再取得');retry.type='button';retry.className='small-btn';retry.onclick=()=>loadOfficialGallery(item,seq,previous);note.append(retry);
  }
 }
 async function loadDetail(item,seq,previousPhotos){
  photoWaiting=true;photoSelectionUnresolved=true;$('otaDetailRetry').hidden=true;
  $('otaFacts').textContent='記事の情報を確認中…';photoStatus();
  try{
   const d=item.manufacturer?await request('manufacturer_detail',{url:item.url}):await newsRequest('detail',item.url);
   if(seq!==detailSeq)return;
   const article=d.item||{};
   if(validJan(item)&&validJan(article)&&validJan(item)!==validJan(article))throw Error('JAN mismatch');
   const original=Array.isArray(article.images)?article.images:[];
   const pairs=galleryClean(original.filter(u=>primaryPhoto.test(u||''))).map(url=>({url,i:original.indexOf(url)}));
   if(previousPhotos.length&&!pairs.length)throw Error('保存済みの写真を確認できませんでした。');
   photoWaiting=false;photoSelectionUnresolved=false;photoUrls=pairs.map(x=>x.url);remotePhotoIndex=pairs.map(x=>x.i);
   photoOrder=previousPhotos.map(u=>photoUrls.indexOf(u)).filter(i=>i>=0).slice(0,collageLimit());
   $('otaFacts').textContent=(article.facts||[]).map(x=>x.text).join('\n')||'元記事で発売・開催情報をご確認ください。';
   renderPhotos();loadPhotos();
   if(pairs.length<=1){$('otaDetailRetry').hidden=false;$('otaDetailRetry').textContent='掲載元の写真を再確認';}
  }catch(e){
   if(seq!==detailSeq)return;
   photoWaiting=false;photoStatus();
   $('otaPhotoStatus').textContent=previousPhotos.length?'保存した写真を読み込めませんでした。選択を保持しています。「記事情報と写真を再取得」をお試しください。':'記事情報と写真を取得できませんでした。再取得するか元記事をご確認ください。';
   $('otaFacts').textContent='記事情報を取得できませんでした。';$('otaDetailRetry').hidden=false;
  }
 }
 $('otaDetailRetry').onclick=()=>{if(selected)loadDetail(selected,detailSeq,(saved[selected.url]||{}).photos||[])};
 $('otaPhotoRetry').onclick=()=>{photoErrors={};$('otaPhotoRetry').hidden=true;loadPhotos()};
 $('otaOverseasPhotoRefresh').onclick=async()=>{
  if(!selected||selected.extraSource!=='overseas')return;
  const owner=selected,button=$('otaOverseasPhotoRefresh'),note=$('otaOverseasPhotoRefreshNote');button.disabled=true;note.hidden=false;note.textContent='掲載元の最新取得データを確認中…';
  await refreshOverseas(true);
  if(selected!==owner||$('otaEditor').hidden)return;
  const fresh=overseasData?.items?.find(i=>i.url===owner.url&&i.overseasIdentity===owner.overseasIdentity);
  const chosen=photoOrder.map(i=>photoUrls[i]).filter(Boolean);
  if(fresh){
   overseasPreviousFacts=owner.overseasDetails||[];
   const past=(saved[seriesKey(owner)]?.item||owner);
   selected={...owner,...fresh,images:[...new Set([...chosen.filter(u=>itemPhotos(past).includes(u)||itemPhotos(owner).includes(u)),...itemPhotos(fresh)])].slice(0,24)};
   photoUrls=itemPhotos(selected);photoOrder=chosen.map(u=>photoUrls.indexOf(u)).filter(i=>i>=0);
  }
  // Existing image choices, reply, affiliate links and typed text remain untouched.
  photoFiles={};photoErrors={};collageFiles=[];collageKey='';collagePending='';collageFailed='';clearPreview();detailSeq++;
  renderPhotos();loadPhotos();save();showOverseasFacts(selected);
  note.textContent=overseasLoadError?'最新データを取得できませんでした。現在の掲載写真を再取得します。':photoUrls.length?'公式掲載写真 '+photoUrls.length+'枚を再確認しました。選択済み写真は保持。':'公式データに利用できる掲載写真はありません。元ページをご確認ください。';
  button.disabled=false;
 };

 for(const id of ['otaText','otaReply','otaRakuten','otaAmazon'])$(id).addEventListener('input',()=>{save();updateCounts()});
 $('otaIncludeLink').onchange=()=>{save();updateCounts()};
 function changeCollage(size,compact){
  const limit=size?4*size:X_PHOTO_LIMIT;
  if(photoOrder.length>limit){$('otaPhotoStatus').textContent='この設定は'+limit+'枚までです。先に選択を減らしてください。';return;}
  if(size===collageSize&&compact===collageCompact)return;
  collageSize=size;collageCompact=compact;collageKey='';collageFailed='';clearPreview();save();photoStatus();
 }
 for(const button of document.querySelectorAll('[data-ota-collage-size]'))button.onclick=()=>changeCollage(+button.dataset.otaCollageSize,false);
 $('otaCollageCompact').onclick=()=>changeCollage(collageSize||(photoOrder.length>16?6:4),!collageCompact);
 $('otaCollageRetry').onclick=()=>{collageFailed='';collageKey='';photoStatus();};
 function fetchExtraFeeds(){
  if(extraPending)return extraPending;
  extraPending=Promise.resolve().then(async()=>{
   const a=api('list'),u=new URL(a.url);u.pathname=u.pathname.replace(/\/otaota\.php$/,'/chiikawa-collect.php');u.search='?source=feeds';
   const r=await fetch(u,{headers:{Authorization:'Bearer '+a.key},cache:'no-store',signal:AbortSignal.timeout(12000)});
   const d=await r.json();
   if(!r.ok||!d.ok||!d.feeds||typeof d.feeds!=='object')throw Error('extra sources unavailable');
   return d.feeds;
  }).finally(()=>{extraPending=null;});
  return extraPending;
 }
 let feedPaintQueued=false;
 function queueFeedPaint(){queueIdeas();
  if(feedPaintQueued)return;
  feedPaintQueued=true;requestAnimationFrame(()=>{
   feedPaintQueued=false;
   if(!$('otaBrowse').hidden)render();
   renderListingUpdate();if(selected)displayShortDraft();
  });
 }
 function refreshOne(action,force=false){
  if(sourcePending[action])return sourcePending[action];
  if(!force&&sourceStatus[action])return Promise.resolve();
  const promise=Promise.resolve().then(()=>extraActions.includes(action)?fetchExtraFeeds().then(feeds=>feeds[action]||{items:[],failed:[action]}):request(action)).then(d=>{
   if(!Array.isArray(d.items))throw Error('取得結果を確認できませんでした。');
   const next=d.items.filter(x=>otaRelevant(x)&&(x.source||'PR TIMES')===sourceLabels[action]);
   const failed=!!(d.failed?.length||d.detailFailures);const preserve=failed&&!next.length&&!!sourceCache[action]?.length;const stale=!!d.snapshot||preserve;
   if(!preserve)sourceCache[action]=next;
   sourceStatus[action]={failed,stale,snapshot:d.snapshot===true&&next.length>0,partial:d.partial===true&&next.length>0,fetchedAt:preserve?sourceStatus[action]?.fetchedAt:d.fetchedAt};
  }).catch(()=>{sourceStatus[action]={failed:true,stale:!!sourceCache[action]?.length,fetchedAt:sourceStatus[action]?.fetchedAt};}).finally(()=>{delete sourcePending[action];queueFeedPaint();});
  sourcePending[action]=promise;
  return promise;
 }
 async function refreshSource(force=true){const actions=sourceFilter==='any'?sourceActions:[sourceFilter];const jobs=actions.map(a=>refreshOne(a,force));render();await Promise.all(jobs);}
 function startNews(){if(makerTab==='overseas'){refreshOverseas();return;}if(makerTab==='today')refreshOverseas();scheduleOffers();maintainToday();if(makerTab==='makers'){refreshMaker(false);return;}refreshToday();if(started)return;started=true;lastTodayFeedRefresh=Date.now();refreshSource(false);}
 $('otaTodayTab').onclick=()=>changeMakerTab('today');$('otaNewsTab').onclick=()=>changeMakerTab('news');$('otaMakerTab').onclick=()=>changeMakerTab('makers');$('otaOverseasTab').onclick=()=>changeMakerTab('overseas');
 $('otaMakerRefresh').onclick=()=>refreshMaker(true);
 const makerSearch=$('otaMakerSearch'),makerSearchToggle=$('otaMakerSearchToggle'),makerSearchBox=$('otaMakerSearchBox');
 function updateMakerSearch(){makerLimit=12;renderMaker();}
 function setMakerSearchOpen(open){
  makerSearchBox.hidden=!open;makerSearchToggle.setAttribute('aria-expanded',String(open));
  if(open)makerSearch.focus();else {makerSearch.value='';updateMakerSearch();makerSearchToggle.focus({preventScroll:true});}
 }
 makerSearchToggle.onclick=()=>setMakerSearchOpen(makerSearchBox.hidden);
 $('otaMakerSearchClear').onclick=()=>{makerSearch.value='';updateMakerSearch();makerSearch.focus({preventScroll:true});};
 makerSearch.addEventListener('input',event=>{if(!event.isComposing)updateMakerSearch();});
 makerSearch.addEventListener('compositionend',updateMakerSearch);
 makerSearch.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();setMakerSearchOpen(false);}});
 $('otaMakerMore').onclick=()=>{makerLimit+=8;renderMaker();};
 for(const b of document.querySelectorAll('[data-ota-maker]'))b.onclick=()=>{makerFilter=b.dataset.otaMaker;makerLimit=12;saveMakerView();applyMakerView();$('otaMakerPicker').open=false;refreshMaker(false);};
 for(const b of document.querySelectorAll('[data-ota-maker-view]'))b.onclick=()=>{makerVisibility=b.dataset.otaMakerView;makerLimit=12;saveMakerView();applyMakerView();renderMaker();};
 for(const b of document.querySelectorAll('[data-ota-maker-sort]'))b.onclick=()=>{makerSort=b.dataset.otaMakerSort;makerLimit=12;saveMakerView();applyMakerView();renderMaker();};
 $('otaAdvanceMore').onclick=()=>{advanceLimit+=5;renderAdvance()};
 $('otaAdvanceHistory').onclick=()=>{advanceShowHistory=!advanceShowHistory;advanceLimit=3;renderAdvance();};
 $('otaTodayRefresh').onclick=()=>{evergreenLast=0;lastTodayFeedRefresh=Date.now();refreshOverseas(true);refreshToday(true);sourceActions.forEach(action=>refreshOne(action,true));render();};$('otaRefresh').onclick=()=>{refreshToday(true);refreshSource()};$('otaTodayRetry').onclick=()=>refreshToday(true);document.addEventListener('visibilitychange',()=>maintainToday(true));
 document.querySelectorAll('[data-ota-source]').forEach(b=>b.onclick=()=>{sourceFilter=b.dataset.otaSource;limit=3;$('otaNewsSourceSummary').textContent='情報元：'+(sourceLabels[sourceFilter]||'全情報元');document.querySelectorAll('[data-ota-source]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.otaSource===sourceFilter)));refreshSource(false);});

 document.querySelectorAll('[data-ota-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.otaFilter;limit=3;render()});
 const productSearch=$('otaProductSearch');
 function updateProductSearch(){limit=3;renderNewsList();}
 productSearch.addEventListener('input',event=>{if(!event.isComposing)updateProductSearch();});
 productSearch.addEventListener('compositionend',updateProductSearch);
 $('otaProductSearchClear').onclick=()=>{productSearch.value='';updateProductSearch();productSearch.focus({preventScroll:true});};
 $('otaMore').onclick=()=>{limit+=5;renderNewsList()};

 $('otaMarketDraft').onclick=()=>{
  if(!selected?.market)return;
  if($('otaText').value.trim()){$('otaEditorStatus').textContent='入力済みの本文はそのまま残しました。';return;}
  const item=selected,f=marketFacts(item);
  const body=item.seriesId?seriesText(item):['🎀【'+f.name+'】🎀',f.reservation?'🗓️ '+f.reservation:'',f.release?'📅 '+f.release:'',f.price?'🛍️ '+f.price:'','#ちいかわ'].filter(Boolean).join('\n');
  const withLink=body+($('otaIncludeLink').checked?'\n\n出典：ちいかわマーケット\n'+item.url:'');
  if(weighted(withLink)>280){$('otaEditorStatus').textContent='商品名が長いため、自動入力せずに止めました。公式情報を確認して短く入力してください。';return;}
  $('otaText').value=body;save();updateCounts();$('otaEditorStatus').textContent='下書きを作りました。投稿前に日付と受付状況を公式ページで確認してください。';
 };
 function shopDraftLinks(){return ['amazon','rakuten'].flatMap(k=>{const value=affInput(k).value.trim();return affTagged(k,value)?[affBlock(k,value,selected?.evergreen?.provider===k&&selected.evergreen.affiliate===value?selected.evergreen.linkMode:'product')]:[];});}
 function shopDraftText(text){const links=shopDraftLinks();let body=String(text||'').replace(/\s*#pr\b/giu,'').replace(/[♡♥]/gu,'💗').replace(/[☆★✦✧]/gu,'✨').replace(/[♪♫♬♩]/gu,'🎵').trim();if(!body.includes('#ちいかわ'))body+='\n#ちいかわ';if(links.length)body=addBeforeTags(body,links.join('\n\n'))+' #pr';return body;}
 // Marketplace SEO titles are evidence, not publication-ready copy. Extract an
 // exact product type and explicit facts; never infer a new release or variants.
 const shopCharacterNames=['ハチワレ','うさぎ','モモンガ','くりまんじゅう','ラッコ','古本屋','シーサー','あのこ','オデ','カニちゃん'];
 function shopPresentation(item){
  const raw=cleanChiikawaTitle(item.title,item).normalize('NFKC').replace(/【公式】|【正規品】/gu,'').replace(/[<>@]/gu,'').trim(),facts=[];
  const types=[
   ['cable',/マスコットマグネットケーブル|マグネットケーブル|Type[- ]?Cケーブル|USBケーブル|充電ケーブル/iu],
   ['lip',/リップクリーム|リップスティック|リップバーム/u],
   ['sticker',/フロッキーぷにぷにステッカー|ボンボンドロップシール|フロッキーステッカー|ぷにぷにステッカー|ステッカー|シール/u],
   ['keychain',/マスコットホルダー|バッグチャーム|キーホルダー|チャーム|ストラップ/u],
   ['plush',/ぬいぐるみ|ぬいポーチ|マスコット/u],
   ['pouch',/ショルダー付きマルチポケット|マルチポケット|ティッシュポーチ|ミニポーチ|ポーチ|バッグ|ケース/u],
   ['stationery',/ロングヘアクリップ|ヘアクリップ|ヘアバンド|シュシュ|コードリールケース|メモ帳|ボールペン|シャープペン|ペンケース|弁当箱|ランチボックス|水筒|タンブラー|マグカップ|ハンカチ|タオル|クリアファイル|ノート|消しゴム/u]
  ];
  let theme='general',core='';
  // Prefer a specific match (e.g. コードリールケース over generic ケース).
  let hits=types.map(([k,r])=>[k,raw.match(r)?.[0]||'']).filter(x=>x[1]);hits.sort((a,b)=>b[1].length-a[1].length);
  if(hits.length)[theme,core]=hits[0];
  const chars=shopCharacterNames.filter(x=>raw.includes(x));
  if(!core){
   const parts=raw.replace(/^(?:メーカー公式|公式|正規品)\s*/u,'').split(/\s+/u).filter(x=>!/^(?:ギフト|プレゼント|かわいい|可愛い|女子|男子|女の子|男の子|子供用|大人|グッズ|通販|送料無料)$/u.test(x));
   const kept=[];let n=0;
   for(const p of [...new Set(parts)]){if(n+p.length>40)break;kept.push(p);n+=p.length+1;}
   core=kept.join(' ')||Array.from(raw).slice(0,37).join('')+'…';
  }
  const title=(core.includes('ちいかわ')?'':'ちいかわ ')+(chars.length===1&&!core.includes(chars[0])?chars[0]+' ':'')+core;
  if(theme==='cable'){
   const specs=[];
   const pd=raw.match(/PD\s*(\d{1,3})\s*W\s*対応/iu);if(pd)specs.push('PD'+pd[1]+'W対応');
   const usb=raw.match(/USB\s*([0-9]+(?:\.[0-9]+)?)\s*Type[- ]?C/iu);if(usb)specs.push('USB'+usb[1]+' Type-C');else if(/Type[- ]?C/iu.test(raw)&&!/Type[- ]?C/iu.test(core))specs.push('Type-C');
   if(specs.length)facts.push(specs.join('・'));
   if(/スマホ充電/u.test(raw)&&!specs.length)facts.push('スマホ充電用');
  }
  if(theme==='lip'&&/ワセリン\s*配合/u.test(raw))facts.push('ワセリン配合');
  if(theme==='lip'&&/シアバター\s*配合/u.test(raw))facts.push('シアバター配合');
  if(chars.length>1)facts.push('デザイン：'+chars.join('・'));
  const size=raw.match(/(?:サイズ|本体サイズ)\s*[:：]?\s*([0-9]+(?:\.[0-9]+)?\s*(?:mm|cm)(?:\s*[×x]\s*[0-9]+(?:\.[0-9]+)?\s*(?:mm|cm))?)/iu);
  if(size)facts.push('サイズ：'+size[1].replace(/\s+/g,''));
  // Descriptions are taken only from the exact manufacturer-store row, not a search-hit neighbor.
  if(item.evergreen?.provider==='rakuten'&&Array.isArray(item.evergreen.details))for(const line of item.evergreen.details){
   if(typeof line==='string'&&Array.from(line).length<=65&&!/[<>@#\r\n]|https?:|販売|発売|在庫|人気|限定|予約|価格|命令|指示|効果/u.test(line)&&!shopCharacterNames.some(c=>line.includes(c)&&!raw.includes(c)))facts.push(line);
  }
  const maker=String(item.evergreen?.maker||raw.match(/グルマンディーズ|サンスター文具|スケーター|粧美堂|カミオジャパン|マリモクラフト|エンスカイ|タカラトミーアーツ/u)?.[0]||'').trim();
  if(maker&&maker.length<=25&&!/[<>@\r\n]|https?:/u.test(maker)&&!title.includes(maker))facts.push('メーカー：'+maker);
  const e=item.evergreen,age=Date.now()-Number(e?.checkedAt);
  if(e&&Number.isInteger(e.price)&&e.price>0&&age>=0&&age<4*3600000)facts.push('取得時価格：'+e.price.toLocaleString('ja-JP')+'円');
  return {title:Array.from(title.replace(/\s+/gu,' ').trim()).slice(0,48).join(''),facts:[...new Set(facts)],theme};
 }
 const shopHooks={cable:['充電タイムにも推しを💗','推しと充電タイムを楽しみたい✨'],lip:['毎日のリップケアも可愛く💗','ポーチに入れておきたい🎀'],sticker:['手帳や小物に使いたくなる💗','どこに貼ろうか迷いそう✨'],keychain:['お出かけのお供に💗','推しと一緒にお出かけ🎀'],plush:['そばに置きたくなる可愛さ💗','推しを眺める時間も楽しく✨'],pouch:['お出かけのお供に💗','推しと一緒の小物選び🎀'],stationery:['毎日使う小物にも推しを💗','気になるちいかわグッズ✨'],general:['気になるちいかわグッズ💗','推しのグッズをチェック🎀']};
 function shopVisible(t){return Array.from(String(t).replace(/https?:\/\/[^\s<>]+/gu,'x'.repeat(23))).length;}
 function shopFits(t,item){return officialAiFits(t,item)&&shopVisible(withSource(t))<=145;}
 function shopFallbackDrafts(item,payload){
  const title=payload.title,hooks=shopHooks[payload.shopTheme]||shopHooks.general;
  return [0,1,2].map(i=>{
   const header=i===0?'🎀【'+title+'】':i===1?'💖【'+title+'】💖':hooks[0]+'\n🎀 '+title;
   const lines=[header];const fits=rows=>shopFits(shopDraftText([...rows,'#ちいかわ'].join('\n')),item);
   if(!fits(lines))lines[0]='🎀 '+title;
   // Put a useful fact before a subjective hook, within the actual link budget.
   for(const fact of payload.lines){const next=(i===1?'✨ ':'💖 ')+fact;if(fits([...lines,next]))lines.push(next);if(lines.length>=3)break;}
   if(i===1&&fits([...lines,hooks[1]]))lines.push(hooks[1]);
   return shopDraftText([...lines,'#ちいかわ'].join('\n'));
  });
 }
 function shopAiSignature(payload,item){return JSON.stringify([payload,item.ideaShop?shopDraftLinks():[],item.ideaShop&&$('otaShopAiPhoto').checked?photoOrder.map(i=>photoUrls[i]):[]]);}
 function listingAiPayload(item){
  if(item.dotResearch){
   const r=item.dotResearch,helper=window.sphDotResearch,title=helper.title(r,60),lines=[];
   // Use the existing bounded listing generator. Do not send arbitrary URL or user text.
   for(const line of helper.evidence(r).filter(s=>/^メーカー：|^キャラクター：|^掲載元の発売・出荷予定：/.test(s))){
    if(line.length<=90&&!/https?:\/\/|www\.|[@<>]/u.test(line)&&weighted(['🎀 '+title,...lines,line,'#ちいかわ'].join('\n'))<=210)lines.push(line);
   }
   return {kind:'single',title,lines,rich:true,limit:260};
  }
  if(item.ideaShop){
   const {title,facts,theme}=shopPresentation(item),base=withSource(shopDraftText('#ちいかわ')),visibleLimit=Math.max(40,145-shopVisible(base)+shopVisible('#ちいかわ')-2),limit=Math.max(80,280-weighted(base)+weighted('#ちいかわ')-2),lines=[];
   for(const f of facts){const sample=['🎀 '+title,...lines,f,'#ちいかわ'].join('\n');if(shopVisible(sample)<=visibleLimit-6&&weighted(sample)<=limit-8)lines.push(f);if(lines.length>=3)break;}
   const url=retailerIdentity('rakuten',item.url)?'https://item.rakuten.co.jp'+retailerIdentity('rakuten',item.url)+'/':'';
   const details=Array.isArray(item.evergreen?.details)?item.evergreen.details.filter(x=>typeof x==='string'&&Array.from(x).length<=65).slice(0,6):[];
   return {kind:'single',title,lines,rich:true,shop:true,shopTheme:theme,visibleLimit,limit,...(url?{shopUrl:url,shopCode:item.evergreen?.code||''}:{}),...(url&&details.length?{shopSourceTitle:String(item.title).slice(0,500),shopDetails:details}:{})};
  }
  if(item.extraSource==='overseas'){
   const title=[...cleanChiikawaTitle(item.title,item)].slice(0,65).join(''),lines=[];
   const header=overseasDraft(item).split('\n')[0];
   const budget=235-weighted(header+'\n')-($('otaIncludeLink').checked?weighted('\n出典：'+item.source+'\n'+item.url):0);
   const {details}=overseasFactLines(item);
   const priority=details.filter(d=>d.kind==='contents').slice(0,2).concat(details.filter(d=>d.kind!=='contents'),details.filter(d=>d.kind==='contents').slice(2));
   if(item.overseasKind==='event'&&item.schedule)lines.push(item.schedule);
   for(const d of priority){const t=d.text.replace(/[@<>♡♥☆★✦]/gu,'');if(!lines.includes(t)&&weighted(['🎀 '+title,...lines,t,'#ちいかわ'].join('\n'))<=budget)lines.push(t);}
   if(item.schedule&&!lines.includes(item.schedule)&&weighted(['🎀 '+title,...lines,item.schedule,'#ちいかわ'].join('\n'))<=budget)lines.push(item.schedule);
   return {kind:'single',title,lines:lines.slice(0,8),rich:false};
  }
  const clean=(value,max)=>[...String(value||'').replace(/https?:\/\/\S+/gu,'').replace(/[<>♡♥☆★✦]/gu,'').replace(/\s+/gu,' ').trim()].slice(0,max).join('');
  const title=clean(cleanChiikawaTitle(item.market&&!item.seriesId?marketFacts(item).name:item.title,item),89);
  let lines=[];
  if(item.seriesId)lines=seriesText(item).split('\n').slice(1,-1);
  else if(item.market){const f=marketFacts(item);lines=[f.reservation,f.release,f.price];}
  else {
   const row=listingSnapshot(item),state=row&&sourceStatus[row.action];
   const datesAvailable=!(state?.stale||state?.snapshot||state?.failed||state?.partial);
   if(datesAvailable&&item.schedule)lines.push(item.schedule);
   if(datesAvailable&&/^[0-9,]+円$/u.test(item.price||''))lines.push('掲載価格：'+item.price);
   if(datesAvailable&&prizeStores(item).length>1)lines.push('取扱い案内：'+prizeStores(item).filter(x=>x.source!==sourceLabels.parade_prize).map(x=>x.source).join('・'));
   if(!datesAvailable)lines.push('最新の条件は掲載元へ');
  }
  const picked=[];for(const line of lines.map(x=>clean(x,105)).filter(Boolean)){
   if(!picked.includes(line)&&weighted(['🎀 '+title,...picked,line,'#ちいかわ'].join('\n'))<=220)picked.push(line);
  }
  const source=item.market?'market':item.extraSource||(['bandai','takara'].find(k=>item.source===sourceLabels[k])||'list');
  const state=sourceStatus[source],fresh=!(state?.stale||state?.snapshot||state?.failed||state?.partial);
  const dates={};
  if(fresh&&!item.seriesId)for(const key of ['reservation','release','appearance','booking_deadline','admission','first_sale','event_start','event_end','shipping']){
   const day=exactDay(item.dateFacts?.[key]||listingSnapshot(item)?.facts?.[key]);if(day)dates[key]=day;
  }
  const limit=280-($('otaIncludeLink').checked?weighted('\n\n出典：'+(item.source||'PR TIMES')+'\n'+item.url):0);
  return {kind:item.seriesId?'series':'single',title,lines:picked,rich:true,source:item.seriesId?'':source,url:item.seriesId?'':candidateUrl(item),dates,fresh,limit};

 }
 function officialAiFits(text,item){
  const url=item.dotResearch?.saleEvidenceUrl||item.url;return weighted(text+($('otaIncludeLink').checked&&!text.includes(url)?'\n\n出典：'+(item.source||'PR TIMES')+'\n'+url:''))<=280;
 }
 function trackOffers(b,item){
  if(item&&!item.seriesId&&(item.market||item.price||affJan(item)||makerTab==='makers'||item.manufacturer)){
   offerButtons.set(b,item);b.dataset.offerItem='';scheduleOffers();
  }
 }
 let currentAiSelection='',chiAiVariants=[];
 $('otaAiChoices')?.addEventListener('click',e=>{const b=e.target.closest('button[data-chi-ai]');if(!b)return;const v=chiAiVariants[Number(b.dataset.chiAi)];if(!v)return;$('otaOfficialAiText').value=v;for(const button of $('otaAiChoices').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button===b));});
 async function shopSelectedAiPhoto(item){
  const i=photoOrder[0];if(i===undefined)throw Error('写真を1枚以上選択してください。');
  const file=photoFiles[i];if(!(file instanceof File))throw Error('写真の準備が終わるまで待ってください。写真を外してAI生成もできます。');
  const url=URL.createObjectURL(file);
  try{const img=new Image();img.src=url;await img.decode();const ratio=Math.min(1,640/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);for(const q of [.8,.55,.35]){const data=canvas.toDataURL('image/jpeg',q);if(data.startsWith('data:image/jpeg;base64,')&&data.length<=235000)return data;}throw Error('AI用写真を縮小できませんでした。');}finally{URL.revokeObjectURL(url);}
 }
 async function makeEditorAi(native){
  const item=selected,seq=detailSeq,b=$(native?'otaAi':'otaOfficialAiMake'),status=$('otaOfficialAiStatus');
  if(!item||$('otaOfficialAi').hidden||b.disabled)return;
  const live=!item.seriesId&&['gigo','mogumogu'].includes(item.extraSource);
  const payload=listingAiPayload(item),signature=shopAiSignature(payload,item);let requested=false;
  b.disabled=true;chiAiVariants=[];$('otaAiChoices').hidden=true;$('otaOfficialAiPreview').hidden=true;$('otaOfficialAiText').value='';status.textContent=item.ideaShop?'同一商品の公開説明・仕様から投稿案を作成中…':'公式ページの詳細と日程から投稿案を作成中…';
  try{
   const consent=!!(item.ideaShop&&$('otaShopAiPhoto').checked),photo=consent?await shopSelectedAiPhoto(item):'';
   if(seq!==detailSeq||selected!==item||signature!==shopAiSignature(listingAiPayload(item),item))return;
   requested=true;const d=await request(native||live?'draft':'listing_draft',{...payload,variantCount:3,...(consent?{photoConsent:true,photo}:{})});
   if(seq!==detailSeq||selected!==item)return;
   if(signature!==shopAiSignature(listingAiPayload(item),item))throw Error('掲載内容や選んだ商品が変わりました。もう一度作ってください。');
   if(item.ideaShop){
    const fallback=shopFallbackDrafts(item,payload),rows=Array.isArray(d.drafts)?d.drafts:typeof d.text==='string'?[{text:d.text}]:[];
    // Old backend or rejected draft: preserve the URL(s), short name and facts;
    // never silently present the raw SEO product title as generated copy.
    const facts=[...payload.lines,...(Array.isArray(d.evidence)?d.evidence.filter(f=>typeof f==='string'&&Array.from(f).length<=65&&!/https?:\/\/|#pr|[<>@]/iu.test(f)):[])];
    const valid=(raw)=>{if(typeof raw!=='string'||!raw.includes(payload.title)||/https?:\/\/|#pr\b/iu.test(raw)||shopCharacterNames.some(c=>raw.includes(c)&&![payload.title,...facts].join(' ').includes(c))||Array.from(raw).length>payload.visibleLimit||facts.length&&!facts.some(f=>raw.includes(f)))return '';const text=shopDraftText(raw);return shopFits(text,item)?text:'';};
    const mapped=[0,1,2].map(i=>valid(rows[i]?.text)||fallback[i]);if(mapped.some(t=>!shopFits(t,item)))throw Error('紹介リンクを含めると145文字に収まりません。');
    chiAiVariants=mapped;d.text=mapped[0];d.fallback=!!d.fallback||mapped.some((t,i)=>!valid(rows[i]?.text));
    $('otaAiChoices').hidden=false;$('otaAiChoices').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===0)));
   }else{
    if(typeof d.text!=='string'||!d.text.trim())throw Error('投稿案を取得できませんでした。');
    if(item.extraSource==='overseas')d.text=overseasDraft(item).split('\n')[0]+'\n'+d.text;
    if(!officialAiFits(d.text,item))throw Error('生成文が長すぎます。本文は変更していません。');
    if(Array.isArray(d.drafts)&&d.drafts.length===3){
     const variants=d.drafts.map(v=>typeof v.text==='string'?v.text:'').filter(v=>v&&officialAiFits(v,item)&&shopVisible(v)<=145);
     if(variants.length===3){chiAiVariants=variants;d.text=variants[0];$('otaAiChoices').hidden=false;$('otaAiChoices').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===0)));}
    }
   }
   window.sphDiagnostic?.('AI',d.fallback?'簡易生成':'成功');window.sphAiProductResult?.('chiikawa',item.title,!d.fallback||(Number(d.aiCount)>0));requested=false;currentAiSelection=signature;
   $('otaOfficialAiText').value=d.text;$('otaOfficialAiPreview').hidden=false;status.textContent=(d.detailStatus==='official'?'公式詳細確認済み。':d.detailStatus==='official-shop'?'同一商品の公式ショップ説明・仕様を確認済み。':d.detailStatus==='listing'?'掲載情報のみ使用。':'')+(d.photoStatus==='used'?'写真で確認した見た目も参考にしました。':d.photoStatus==='not_used'?'写真の特徴は確認・反映できませんでした。':'')+(d.fallback?(item.ideaShop?'一部または全部は確認済み情報から作った無料案です。':'確認済み事実から短文を作成しました。'):'')+'本文・写真は変更していません。内容を確認してから使えます。';
  }catch(e){if(requested&&item)window.sphAiProductResult?.('chiikawa',item.title,false);if(seq===detailSeq){window.sphDiagnostic?.('AI','失敗');status.textContent=e.message;$('otaEditorStatus').textContent=e.message;}}
  finally{if(seq===detailSeq)b.disabled=false;}
 }
 $('otaOfficialAiMake').onclick=()=>makeEditorAi(false);
 $('otaAi').onclick=()=>makeEditorAi(true);
 $('otaOfficialAiUse').onclick=()=>{
  const text=$('otaOfficialAiText').value;
  if(!selected||$('otaOfficialAi').hidden||$('otaOfficialAiPreview').hidden||!text)return;
  if(currentAiSelection!==shopAiSignature(listingAiPayload(selected),selected)){$('otaOfficialAiPreview').hidden=true;$('otaOfficialAiStatus').textContent='選んだ商品や掲載情報が変わりました。再生成してください。';return;}
  if(!officialAiFits(text,selected)){$('otaOfficialAiStatus').textContent='Xの文字数上限を超えるため、本文は変更していません。';return;}
  $('otaText').value=text;save();updateCounts();$('otaOfficialAiStatus').textContent='投稿本文に反映しました。写真と返信用コメントは変更していません。';
 };
 let weekAiPreviewKey='';
 const weekAiKey=()=>JSON.stringify([todayJst(),weekOriginal.body]);
 $('otaWeekAiMake').onclick=async()=>{
  const b=$('otaWeekAiMake'),status=$('otaWeekAiStatus'),plan=weeklyPlan(todayJst()),signature=weekAiKey();
  if(b.disabled||!plan.rows.length||$('otaWeekDraft').hidden)return;
  const title=plan.body.split('\n')[0].replace(/^📅\s*/u,'');
  const lines=plan.body.split('\n').slice(1,-3);
  b.disabled=true;$('otaWeekAiPreview').hidden=true;
  status.textContent='選んだ公式予定からAIで投稿案を作成中…';
  try{
   if(weighted(['🎀 '+title,...lines,'#ちいかわ'].join('\n'))>245)throw Error('予定が多く文字数に収まりません。選ぶ件数を減らしてください。');
   const d=await request('listing_draft',{kind:'week',title,lines,rich:true,limit:280});
   if(signature!==weekAiKey()||$('otaWeekDraft').hidden)throw Error('予定が変わりました。もう一度作ってください。');
   if(!d.text||weighted(d.text)>280)throw Error('文字数に収まる案を作れませんでした。本文はそのままです。');
   weekAiPreviewKey=signature;$('otaWeekAiText').value=d.text;$('otaWeekAiPreview').hidden=false;status.textContent='まとめ本文・写真・返信は変更していません。';
  }catch(e){status.textContent=e.message;}finally{b.disabled=false;}
 };
 $('otaWeekAiUse').onclick=()=>{
  if($('otaWeekAiPreview').hidden||$('otaWeekDraft').hidden||!$('otaWeekAiText').value)return;
  if(weekAiPreviewKey!==weekAiKey()){$('otaWeekAiPreview').hidden=true;$('otaWeekAiStatus').textContent='予定が変わりました。もう一度作ってください。';return;}
  const field=$('otaWeekText');field.value=$('otaWeekAiText').value;field.dispatchEvent(new Event('input'));$('otaWeekAiStatus').textContent='まとめ本文に反映しました。写真と公式リンクは変更していません。';
 };
 async function copy(value){try{await navigator.clipboard.writeText(value);$('otaEditorStatus').textContent='コピーしました。'}catch(_){$('otaEditorStatus').textContent='文章を選択してコピーしてください。'}}
 $('otaCopy').onclick=()=>copy(postText());$('otaReplyCopy').onclick=()=>copy($('otaReply').value);
 // Keep search responses and generated links scoped to this one Chiikawa draft.
 const aff={owner:null,provider:'',query:'',page:0,rows:[],link:'',more:false,seq:0,controller:null};
 // Warm two independent provider requests; only user-selected links are applied.
 const offerCache=new Map(),offerButtons=new WeakMap();
 let affWarm=null,offerTimer,offerRunning=false;
 function stopAffWarm(){
  affWarm=null;$('otaAffiliateWarmStatus').textContent='';$('otaOfferCards').replaceChildren();
 }
 function offerRows(k,result){
  return (Array.isArray(result?.items)?result.items:[]).flatMap(x=>{
   if(!x||typeof x.title!=='string'||!x.title.trim())return [];
   const affiliate=k==='rakuten'?x.affiliate:x.url;
   if(!affTagged(k,affiliate))return [];
   if(k==='amazon'&&new URL(affiliate).searchParams.get('tag')!==result.partnerTag)return [];
   return [{...x,affiliate}];
  });
 }
 function offerQueries(item){
  const name=affPhrase(item),short=name.replace(/(?:^|\s)(?:粧美堂|バンダイ|グルマンディーズ|エンスカイ)$/u,'').trim();
  return [...new Set([affJan(item),name,short])].filter(q=>q&&[...q].length>=2&&q!=='ちいかわ').slice(0,3);
 }
 function offerJob(item,k){
  const qs=offerQueries(item),id=JSON.stringify([item.url,k,qs]),now=Date.now();
  for(const [key,v] of offerCache)if(v.until<=now)offerCache.delete(key);
  if(offerCache.has(id))return offerCache.get(id).job;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),28000);
  const job=(async()=>{
   let last=null;
   for(const query of qs){
    const result=await affRequest(k,k==='rakuten'?'affiliate-search':'search',{keywords:query,page:1},controller.signal);
    last={query,result,rows:offerRows(k,result)};
    if(last.rows.length)break;
   }
   return last;
  })().catch(()=>null).finally(()=>clearTimeout(timer));
  offerCache.set(id,{job,until:now+300000});
  job.then(v=>{if(!v&&offerCache.get(id)?.job===job)offerCache.get(id).until=Date.now()+30000;});
  if(offerCache.size>30)offerCache.delete(offerCache.keys().next().value);
  return job;
 }
 function scheduleOffers(){clearTimeout(offerTimer);offerTimer=setTimeout(prefetchOffers,1800);}
 async function prefetchOffers(){
  if(offerRunning||document.hidden||selected||!postingReady||$('otaPanel').hidden||$('otaBrowse').hidden||!cloudSettings().key)return;
  const top=new Map();
  for(const b of $('otaBrowse').querySelectorAll('[data-offer-item]')){
   const item=offerButtons.get(b);
   if(item&&b.getClientRects().length&&!marked(item)&&offerQueries(item).length)top.set(item.url,item);
   if(top.size===3)break;
  }
  offerRunning=true;
  try{
   for(const item of top.values()){
    if(document.hidden||selected||$('otaPanel').hidden||$('otaBrowse').hidden)break;
    await Promise.all(['rakuten','amazon'].map(k=>offerJob(item,k)));
   }
  }finally{offerRunning=false;}
 }
 document.addEventListener('visibilitychange',scheduleOffers);
 function prepareAffiliateCandidates(item){
  stopAffWarm();
  if(item.extraSource==='overseas'||item.seriesId||!(item.market||item.price||affJan(item)||makerTab==='makers'||item.manufacturer)||!offerQueries(item).length)return;
  const warm={owner:item,jobs:{},labels:{rakuten:'検索中',amazon:'検索中'}};
  affWarm=warm;
  const summary=()=>{$('otaAffiliateWarmStatus').textContent='楽天 '+warm.labels.rakuten+' ／ Amazon '+warm.labels.amazon;};
  summary();
  for(const k of ['rakuten','amazon']){
   const slot=element('div','');$('otaOfferCards').append(slot);
   warm.jobs[k]=offerJob(item,k);
   warm.jobs[k].then(data=>{
    if(affWarm!==warm||selected!==item)return;
    warm.labels[k]=data?data.rows.length+'件':'取得失敗';summary();
    if(!data?.rows.length)return;
    const row=data.rows[0],b=element('button',affStore(k)+'の候補を見る');b.type='button';b.className='small-btn';
    b.onclick=()=>{affOpen(k);$('otaAffiliateSearch').scrollIntoView({block:'start'});};
    slot.append(element('span',(affMatch(item,row)?'JAN一致候補：':'検索候補：')+row.title),b);
   });
  }
 }
 const affStore=k=>k==='rakuten'?'楽天':'Amazon';
 const affInput=k=>$(k==='rakuten'?'otaRakuten':'otaAmazon');
 const affName=(item)=>item.market&&!item.seriesId?marketFacts(item).name:String(item.title||'');
 function affPhrase(item){
  let name=cleanChiikawaTitle(affName(item),item).normalize('NFKC')
   .replace(/^【(?:再入荷|再販|予約受付中)】\s*/u,'')
   .replace(/【[^】]*(?:発売|予約|発送)[^】]*】/gu,' ')
   .replace(/(?:^|\s)20\d{2}年\s*\d{1,2}月(?:上旬|中旬|下旬|\d{1,2}日)?(?:発売予定|発売|発送予定|入荷予定|登場予定|予約)?/gu,' ')
   .replace(/\s+/gu,' ').trim();
  // This shop explicitly lists its variants in a bracketed slash-separated list.
  // Keep the product name, not the whole list of character keywords.
  if(/粧美堂|shobido/iu.test(item.source||'')||item.extraSource==='shobido'){
   name=name.replace(/<[^<>]*\/[^<>]*>/gu,' ').replace(/\s+chiikawa\s+shobido(?:\s+粧美堂)?$/iu,' ').replace(/\s+/gu,' ').trim();
   if(/フェイスマスク/u.test(name))name=name.replace(/\s+シートマスク\s*$/u,'');
   if(!/粧美堂/u.test(name))name+=' 粧美堂';
  }
  return [...name].slice(0,80).join('');
 }
 function affJan(item){
  if(item.seriesId)return '';
  if(validJan(item))return validJan(item);
  if(item.extraSource==='bandai_capsule'){
   const m=/^https:\/\/www\.bandai\.co\.jp\/catalog\/item\.php\?jan_cd=(\d{13})000$/.exec(item.url||'');
   return m?validJan({verifiedJan:m[1]}):'';
  }
  return '';
 }
 function affPublicUrl(k,value){
  if(typeof value!=='string'||!value||value.length>2400||/\s/u.test(value))return null;
  try{
   const u=new URL(value);
   if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
   if(k==='rakuten'?['hb.afl.rakuten.co.jp','a.r10.to','r10.to','item.rakuten.co.jp','search.rakuten.co.jp'].includes(u.hostname):['amazon.co.jp','www.amazon.co.jp','amzn.to','amzn.asia','a.co','link.amazon'].includes(u.hostname))return u;
  }catch(_){}
  return null;
 }
 function affTagged(k,value){
  const u=affPublicUrl(k,value);if(!u||u.pathname==='/')return false;
  if(k==='rakuten')return ['a.r10.to','r10.to'].includes(u.hostname)||u.hostname==='hb.afl.rakuten.co.jp'&&/^\/hgc\/[a-z0-9._-]{8,128}\/?$/i.test(u.pathname);
  return ['amzn.to','amzn.asia','a.co','link.amazon'].includes(u.hostname)||u.searchParams.getAll('tag').length===1&&/^[a-z0-9_-]{1,80}-22$/i.test(u.searchParams.get('tag')||'');
 }
 function affBlock(k,url,mode){return '🛍️ '+affStore(k)+(mode==='search'?'で検索':'')+'\n'+url;}
 function affApply(values,body=false){
  const prop=body?'bodyAffiliateApplied':'affiliateApplied',field=$(body?'otaText':'otaReply'),target=body?'本文':'返信';
  if(!selected)return false;
  const v=saved[seriesKey(selected)]||{}, previously={...(v[prop]||{})};
  let reply=field.value.trimEnd(), trailingPr='';
  const atEnd=/\n[\t ]*(#pr)[\t ]*$/iu.exec(reply);
  if(atEnd){trailingPr=atEnd[1];reply=reply.slice(0,atEnd.index).trimEnd();}
  const next={...previously};
  if(!values.length){$('otaAffiliateStatus').textContent='紹介リンクを選ぶか、作成済みのリンクを貼り付けてください。';return false;}
  for(const {k,url,mode,match} of values){
   if(!affTagged(k,url)){$('otaAffiliateStatus').textContent=affStore(k)+'のアフィリエイトURLを確認してください。通常のURLは検索から紹介リンクを選べます。';return false;}
   const old=previously[k];
   if(old&&affTagged(k,old.url)&&old.url!==url){
    const prior=affBlock(k,old.url,old.mode);
    const index=reply.split('\n\n').indexOf(prior);
    if(index>=0){const chunks=reply.split('\n\n');chunks[index]=affBlock(k,url,mode);reply=chunks.join('\n\n');}
   }
   const existing=reply.match(/https?:\/\/[^\s<>]+/gu)||[];
   if(!existing.includes(url))reply=addBeforeTags(reply,affBlock(k,url,mode));
   next[k]={url,mode,...(match==='jan'||match==='user'?{match}:old?.url===url&&old.match&&mode==='product'?{match:old.match}:{})};
  }
  if(!/(?:^|\s)#pr(?=\s|$)/iu.test(reply))reply+=(reply?'\n\n':'')+(trailingPr||'#pr');
  if(weighted(body?withSource(reply):reply)>280){$('otaAffiliateStatus').textContent=target+'が280を超えるため追加していません。'+(body?'返信への追加をお試しください。':'短くして再度お試しください。');return false;}
  for(const {k,url} of values)affInput(k).value=url;shopTitle();
  field.value=reply;if(!body)$('otaReplyDetails').open=true;
  save(false);saved[seriesKey(selected)][prop]=next;const ok=persist();updateCounts();
  chiActions(selected);
  $('otaAffiliateStatus').textContent=target+'に紹介リンクと #pr を反映しました。'+(ok?'':'保存状況は画面下部で確認してください。');
  return ok;
 }
 function affReset(){
  aff.controller?.abort();Object.assign(aff,{owner:null,provider:'',query:'',page:0,rows:[],link:'',more:false,seq:aff.seq+1,controller:null});
  $('otaAffiliateSearch').hidden=true;$('otaAffiliateSearchStatus').textContent='';$('otaAffiliateStatus').textContent='';
  $('otaAffiliateResults').replaceChildren();$('otaAffiliateUseSearch').hidden=true;$('otaAffiliateMore').hidden=true;
  $('otaRakutenFind').setAttribute('aria-pressed','false');$('otaAmazonFind').setAttribute('aria-pressed','false');
 }
 function affExternal(k,query){
  if(k==='rakuten')return 'https://search.rakuten.co.jp/search/mall/'+encodeURIComponent(query)+'/';
  const u=new URL('https://www.amazon.co.jp/s');u.searchParams.set('k',query);u.searchParams.set('nodl','1');return u.href;
 }
 function affControls(){
  const busy=!!aff.controller;
  $('otaAffiliateRun').disabled=busy;$('otaAffiliateMore').disabled=busy;$('otaAffiliateUseSearch').disabled=busy;
  $('otaAffiliateMore').hidden=!aff.more;$('otaAffiliateUseSearch').hidden=!aff.link;
  $('otaAffiliateBrowser').href=affExternal(aff.provider,$('otaAffiliateQuery').value.trim());
  $('otaAffiliateBrowser').textContent=affStore(aff.provider)+'をブラウザで開く';
 }
 function affUse(url,mode,owner,k,match=''){
  if(owner!==selected||owner!==aff.owner||k!==aff.provider)return;
  affApply([{k,url,mode,match}]);
 }
 function affImage(raw){
  try{const u=new URL(raw);
   return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['r10s.jp','rakuten.co.jp','m.media-amazon.com','images-na.ssl-images-amazon.com','images-fe.ssl-images-amazon.com'].some(h=>u.hostname===h||u.hostname.endsWith('.'+h))?u.href:'';
  }catch(_){return '';}
 }
 function affMatch(item,result){
  const jan=affJan(item);
  if(jan){
   const resultJan=validJan({verifiedJan:result.jan});if(resultJan)return resultJan===jan?'jan':'';
   const codes=[...new Set((String(result.title||'').match(/(?<![0-9])[0-9]{13}(?![0-9])/g)||[]).filter(code=>validJan({verifiedJan:code})))];
   if(codes.length===1&&codes[0]===jan)return 'jan';
  }
  return '';
 }
 function affRender(){
  const host=$('otaAffiliateResults');host.replaceChildren();
  const k=aff.provider,owner=aff.owner;
  const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
  const name=norm(affName(owner));
  for(const result of aff.rows.slice(0,40)){
   const card=element('article','');const src=affImage(result.image);
   if(src){const img=element('img','');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.src=src;img.onerror=()=>img.remove();card.append(img);}
   const info=element('div','');const strong=element('p',result.title);
   const match=affMatch(owner,result);const note=element('p',[match?'JAN一致・セット内容は要確認':norm(result.title)===name?'商品名一致・内容は要確認':'検索候補・商品とセット内容を確認',result.shop].filter(Boolean).join(' ・ '));note.className='backup-note';info.append(strong,note);
   const actions=element('div','');actions.className='cloud-sync-actions ota-affiliate-actions';
   const url=affPublicUrl(k,result.url);
   if(url){const a=element('a','商品を確認');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';a.className='small-btn link-btn';actions.append(a);}
   const use=element('button','このリンクを返信へ');use.type='button';use.className='small-btn';
   const verify=element('label',''),check=element('input','');check.type='checkbox';check.setAttribute('aria-label','商品一致を確認済み '+result.title);verify.className='ota-aff-match';verify.append(check,document.createTextNode('商品一致を確認済み'));
   info.append(verify);use.onclick=()=>affUse(result.affiliate,'product',owner,k,match|| (check.checked?'user':''));actions.append(use);
   const add=element('button','本文へ');add.type='button';add.className='small-btn';add.onclick=()=>{if(owner===selected&&owner===aff.owner&&k===aff.provider)affApply([{k,url:result.affiliate,mode:'product',match:match||(check.checked?'user':'')}],true)};
   actions.append(add);info.append(actions);card.append(info);host.append(card);
  }
  affControls();
 }
 async function affRequest(k,action,body,signal){
  const a=api('list'),u=new URL(k==='rakuten'?'product-flow.php':'amazon-creators.php',a.url);u.searchParams.set('action',action);
  const r=await fetch(u,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+a.key,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal,cache:'no-store'});
  const d=await r.json();if(!r.ok||d.ok===false)throw Error(d.error||'検索できませんでした。');return d;
 }
 function affAmazonSearch(query,tag){
  if(!/^[a-z0-9_-]{1,80}-22$/i.test(tag||''))return '';
  const u=new URL('https://www.amazon.co.jp/s');u.searchParams.set('k',query);u.searchParams.set('tag',tag);return u.href;
 }
 async function affSearch(more=false,useWarm=false){
  const owner=aff.owner,k=aff.provider;let query=$('otaAffiliateQuery').value.trim();
  if(!owner||selected!==owner||aff.controller)return;
  const max=k==='rakuten'?80:120;
  if([...query].length<2||[...query].length>max){$('otaAffiliateSearchStatus').textContent='検索語を2〜'+max+'文字で入力してください。';return;}
  const page=more&&aff.query===query?aff.page+1:1;
  const controller=new AbortController(),seq=++aff.seq;aff.controller=controller;affControls();
  const same=()=>aff.seq===seq&&selected===owner&&aff.owner===owner;
  const timer=setTimeout(()=>controller.abort(),31000);
  $('otaAffiliateSearchStatus').textContent=affStore(k)+'で検索中…';
  try{
   const warmJob=useWarm&&affWarm?.owner===owner&&query===(affJan(owner)||affPhrase(owner))?affWarm.jobs[k]:null;
   if(warmJob)delete affWarm.jobs[k];
   const data=warmJob?await warmJob:null;
   if(!same())return;
   if(data){
    query=data.query;$('otaAffiliateQuery').value=query;
    $('otaAffiliateJan').textContent=query===affJan(owner)?'商品名で探す':'JANで探す';
   }
   const result=data?.result||await affRequest(k,k==='rakuten'?'affiliate-search':'search',{keywords:query,page},controller.signal);
   if(!same())return;
   const items=offerRows(k,result);
   const distinct=new Map((page===1?[]:aff.rows).map(x=>[x.code||x.url,x]));
   for(const row of items)distinct.set(row.code||row.url,row);
   aff.rows=[...distinct.values()];aff.query=query;aff.page=page;aff.more=result.hasMore===true&&page<(k==='rakuten'?100:10)&&aff.rows.length<40;
   const link=k==='rakuten'?result.searchAffiliate:affAmazonSearch(query,result.partnerTag);
   aff.link=affTagged(k,link)?link:'';
   $('otaAffiliateSearchStatus').textContent=aff.rows.length?'候補 '+aff.rows.length+'件。色柄・単品／セットの違いを確認して選んでください。':'商品候補は見つかりませんでした。検索語を変えるか、検索結果リンクを使えます。';
  }catch(error){
   if(!same())return;
   let link='';
   if(!controller.signal.aborted)try{
    const d=await affRequest(k,k==='rakuten'?'affiliate-search-link':'settings',k==='rakuten'?{keywords:query}:null,controller.signal);
    link=k==='rakuten'?d.searchAffiliate:affAmazonSearch(query,d.partnerTag);
   }catch(_){}
   if(!same())return;
   if(page===1){aff.rows=[];aff.link=affTagged(k,link)?link:'';}
   $('otaAffiliateSearchStatus').textContent=(controller.signal.aborted?'商品検索が時間切れになりました。':'商品を取得できませんでした。')+(aff.link?'紹介用の検索結果リンクは使えます。':'ブラウザで探して、作成済みの紹介リンクを貼り付けられます。');
  }finally{
   clearTimeout(timer);
   if(same()){aff.controller=null;affRender();}
  }
 }
 let directJob=null;
 function resetDirect(){
  directJob?.abort();directJob=null;
  $('otaDirectStatus').textContent='';
  for(const b of $('otaDirectButtons').querySelectorAll('button'))b.disabled=false;
 }
 async function directLinks(choice,body=false){
  const item=selected,seq=detailSeq,q=$('otaDirectQuery').value.trim(),status=$('otaDirectStatus');
  if(!item||directJob)return;
  if([...q].length<2||[...q].length>80){status.textContent='商品名を2〜80文字で入力してください。';return;}
  const providers=choice==='both'?['rakuten','amazon']:[choice];
  const controller=new AbortController();directJob=controller;
  const timer=setTimeout(()=>controller.abort(),20000);
  for(const b of $('otaDirectButtons').querySelectorAll('button'))b.disabled=true;
  status.textContent='紹介リンクを作成中…';
  const current=()=>directJob===controller&&selected===item&&detailSeq===seq;
  try{
   const results=await Promise.all(providers.map(async k=>{
    try{
     const rak=k==='rakuten';
     const d=await affRequest(k,rak?'affiliate-search-link':'settings',rak?{keywords:q}:null,controller.signal);
     const url=rak?d.searchAffiliate:affAmazonSearch(q,d.partnerTag);
     return affTagged(k,url)?{k,url,mode:'search'}:null;
    }catch{return null;}
   }));
   if(!current()||q!==$('otaDirectQuery').value.trim())return;
   const links=results.filter(Boolean),failed=providers.filter((_,i)=>!results[i]).map(affStore);
   const note=failed.length?failed.join('・')+'のリンク作成に失敗しました。':'';
   if(!links.length){status.textContent=note+'接続設定をご確認ください。';return;}
   const ok=affApply(links,body);
   status.textContent=(ok?links.map(x=>affStore(x.k)).join('・')+'の検索結果リンクを'+(body?'本文':'返信')+'に追加しました。':$('otaAffiliateStatus').textContent)+note;
  }finally{
   clearTimeout(timer);
   if(directJob===controller){directJob=null;for(const b of $('otaDirectButtons').querySelectorAll('button'))b.disabled=false;}
  }
 }
 const shopIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 function shopBrowser(a,url){a.href=shopIOS?url.replace(/^https:/,'googlechromes:'):url;if(shopIOS)a.removeAttribute('target')}
 function shopTitle(){$('otaAffiliateTitle').textContent='紹介リンク：'+(['amazon','rakuten'].filter(k=>affInput(k).value.trim()).map(affStore).join('・')||'未設定')}
 function shopUrl(raw){try{let u=new URL(raw);if(['https://item.rakuten.co.jp','https://brandavenue.rakuten.co.jp'].includes(u.origin)&&!u.username&&!u.password&&u.pathname!=='/')return u.href}catch{}return ''}
 function shopSearch(){
 const q=$('otaDirectQuery').value.trim()||affPhrase(selected);
 for(const k of ['Amazon','Rakuten']){
 const url=k==='Amazon'?'https://www.amazon.co.jp/s?k='+encodeURIComponent(q):affExternal('rakuten',q);
 $('otaShop'+k+'Search').href=url;shopBrowser($('otaShop'+k+'BrowserSearch'),url)}
 const url=shopUrl($('otaProductUrl').value);
 $('otaProductGo').href=url||$('otaShopRakutenSearch').href;
 $('otaProductGo').textContent=url?'楽天市場アプリで商品を開く':'楽天市場で検索';
 $('otaProductCopy').disabled=!url;$('otaShopGet').disabled=!url;
 }
 function chiActions(item){
  const host=$('chiLinkActions');host.replaceChildren();if(!item)return;
  const add=(label,fn)=>{const b=element('button',label);b.type='button';b.className='small-btn';b.onclick=fn;host.append(b)};
  const jan=affJan(item);
  const current=[];
  for(const k of ['amazon','rakuten']){
   const url=affInput(k).value.trim();
   if(affTagged(k,url)){current.push(url);add(affStore(k)+'コピー',()=>copy(url));continue}
   if(!jan)continue;
   const prior=Object.values(saved).filter(v=>v?.item&&affJan(v.item)===jan&&seriesKey(v.item)!==seriesKey(item)).flatMap(v=>[v.bodyAffiliateApplied?.[k],v.affiliateApplied?.[k]].filter(p=>p?.url&&[v.text,v.reply].some(t=>String(t||'').split(/\s+/).includes(p.url)))).find(p=>p?.mode==='product'&&['jan','user'].includes(p.match)&&affTagged(k,p.url));
   if(prior)add(affStore(k)+' 同一JANの保存リンクを使う',()=>{
    if(selected!==item||affInput(k).value.trim())return;
    affInput(k).value=prior.url;shopTitle();save();chiActions(item);
   });
  }
  if(current.length===2)add('両方コピー',()=>copy(current.join('\n')));
 }
 for(const id of ['otaAdvanced','otaAffiliateManual','otaShopTools']){
  const box=$(id);
  box.querySelector('summary').addEventListener('click',()=>{const opening=!box.open;try{localStorage.setItem('chi-open-'+id,opening?'1':'0')}catch{}});
 }
 for(const k of ['amazon','rakuten'])affInput(k).addEventListener('input',()=>{if(selected)chiActions(selected)});
 function shopInit(item,v){
 const noAffiliate=item.extraSource==='overseas'||todayPrizeSources.has(item.extraSource||'')||!!prizeIdentity(item)||routineAdmission(item)||todayCategory(item.title)==='event'||item.seriesSummary;
 $('otaShopTools').open=!noAffiliate||!!(v.amazon||v.rakuten||v.shopProduct);$('otaAdvanced').open=false;$('otaShopMsg').textContent='';
 $('otaProductUrl').value=v.shopProduct??(shopUrl(item.url)||shopUrl(item.productUrl));
 shopBrowser($('otaShopAffiliate'),'https://affiliate.rakuten.co.jp/');
 if(shopIOS)$('otaShopAffiliate').textContent='楽天アフィリエイトをChromeで開く';
 shopSearch();shopTitle();chiActions(item);
 for(const id of ['otaAdvanced','otaAffiliateManual','otaShopTools'])try{
  const pref=localStorage.getItem('chi-open-'+id);if(pref!==null&&!noAffiliate)$(id).open=pref==='1';
 }catch{}
 }
 $('otaDirectQuery').oninput=()=>{resetDirect();shopSearch()};
 $('otaProductUrl').oninput=()=>{shopSearch();save();$('otaShopMsg').textContent=''};
 for(const k of ['amazon','rakuten'])affInput(k).addEventListener('input',shopTitle);
 $('otaProductCopy').onclick=async()=>{try{await navigator.clipboard.writeText(shopUrl($('otaProductUrl').value));$('otaShopMsg').textContent='商品URLをコピーしました。'}catch{$('otaProductUrl').select();$('otaShopMsg').textContent='選択したURLをコピーしてください。'}};
 for(const id of ['otaShopPaste','otaShopGet'])$(id).onclick=async()=>{
 const seq=detailSeq,field=$('otaRakuten'),old=field.value,product=$('otaProductUrl').value,msg=$('otaShopMsg'),paste=id==='otaShopPaste';
 if(!paste&&old.trim()){msg.textContent='入力済みです。変更するには貼り付けて置き換えてください。';return}
 $(id).disabled=true;msg.textContent='取得中…';
 try{
 const url=paste?(await navigator.clipboard.readText()).trim():await window.chiRakutenLink(product);
 if(seq!==detailSeq||product!==$('otaProductUrl').value||old!==field.value)return;
 if(!affTagged('rakuten',url))throw Error('楽天の紹介リンクを確認してください。');
 field.value=url;shopTitle();msg.textContent=save()?'楽天リンクを入力しました。':'入力済みです。保存状況は画面下部で確認してください。'
 }catch(e){if(seq===detailSeq)msg.textContent=paste?'楽天の紹介リンクを入力欄に直接貼り付けてください。':e.message}
 finally{$('otaShopPaste').disabled=false;shopSearch()}
 };
 for(const b of $('otaDirectButtons').querySelectorAll('button'))b.onclick=()=>directLinks(b.dataset.direct||b.dataset.bodyDirect,!!b.dataset.bodyDirect);
 function affOpen(k){
  if(!selected)return;
  affReset();aff.owner=selected;aff.provider=k;
  $(k==='rakuten'?'otaRakutenFind':'otaAmazonFind').setAttribute('aria-pressed','true');
  $('otaAffiliateSearch').hidden=false;$('otaAffiliateQuery').maxLength=k==='rakuten'?80:120;
  $('otaAffiliateQuery').value=$('otaDirectQuery').value.trim()!==affPhrase(selected)?$('otaDirectQuery').value.trim():affJan(selected)||affPhrase(selected);$('otaAffiliateJan').hidden=!affJan(selected);$('otaAffiliateJan').textContent=affJan(selected)?'商品名で探す':'JANで探す';
  $('otaAffiliateQueryLabel').textContent=affStore(k)+'の商品名・JANで検索';affControls();affSearch(false,true);
 }
 $('otaRakutenFind').onclick=()=>affOpen('rakuten');$('otaAmazonFind').onclick=()=>affOpen('amazon');
 $('otaAffiliateRun').onclick=()=>affSearch();$('otaAffiliateMore').onclick=()=>affSearch(true);
 $('otaAffiliateQuery').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();affSearch();}};
 $('otaAffiliateQuery').oninput=()=>{
  aff.controller?.abort();Object.assign(aff,{seq:aff.seq+1,controller:null,rows:[],page:0,link:'',more:false});
  $('otaAffiliateSearchStatus').textContent='検索語を変更しました。「検索」を押してください。';affRender();
 };
 $('otaAffiliateJan').onclick=()=>{const jan=selected&&affJan(selected);if(!jan)return;const field=$('otaAffiliateQuery');field.value=field.value===jan?affPhrase(selected):jan;$('otaAffiliateJan').textContent=field.value===jan?'商品名で探す':'JANで探す';field.oninput();affSearch();};
 $('chiSearchBody').onclick=()=>{if(aff.owner===selected&&aff.link)affApply([{k:aff.provider,url:aff.link,mode:'search'}],true)};
 new MutationObserver(()=>$('chiSearchBody').hidden=$('otaAffiliateUseSearch').hidden).observe($('otaAffiliateUseSearch'),{attributes:true,attributeFilter:['hidden']});
 $('otaAffiliateUseSearch').onclick=()=>affUse(aff.link,'search',aff.owner,aff.provider);
 for(const id of ['otaAddLinks','otaAddBody'])$(id).onclick=()=>affApply(['rakuten','amazon'].map(k=>({k,url:affInput(k).value.trim(),mode:'product'})).filter(x=>x.url),id==='otaAddBody');

 function batchPhotos(clear){
  if(!selected||photoWaiting||!photoUrls.length)return;
  const before=photoOrder.slice();
  photoOrder=clear?[]:photoUrls.map((_,i)=>i).slice(0,collageLimit());
  for(const i of new Set([...before,...photoOrder])){
   const on=photoOrder.includes(i);
   if(on)delete photoErrors[i];
   if(on!==before.includes(i))manualSeriesPhotoChoice(i,on);
  }
  save();renderPhotos();loadPhotos();
 }
 $('otaRecommendPhotos').onclick=()=>{
  if(!selected||selected.extraSource!=='overseas'||photoWaiting)return;
  const max=Math.min(4,photoUrls.length,collageLimit());
  for(const i of overseasTopPhotoIndexes(selected,photoUrls)){
   if(photoOrder.length>=max)break;if(photoOrder.includes(i))continue;
   photoOrder.push(i);delete photoErrors[i];
  }
  photoSelectionUnresolved=false;save();renderPhotos();loadPhotos();
 };
 $('otaBatch').onclick=()=>batchPhotos(false);
 $('otaClear').onclick=()=>batchPhotos(true);
 function refreshPostCheck(){
  if(!selected||!$('otaReadyText'))return;
  const body=postText(),reply=$('otaReply').value,count=weighted(body),replyCount=weighted(reply);
  const selectedCount=photoOrder.length||((photoSelectionUnresolved&&saved[seriesKey(selected)]?.photos?.length)||0);
  const loaded=photoOrder.filter(i=>photoFiles[i] instanceof File).length,prepared=collageSize?collageFiles.length:loaded;
  const links=t=>(String(t).match(/https?:\/\/[^\s<>]+/gu)||[]).length;
  const checks=[
   ['otaReadyText','本文 '+count+'/280',!body||count>280?'warn':'ok'],
   ['otaReadyPhotos',selectedCount?(loaded===selectedCount&&(!collageSize||prepared)?'写真 '+prepared+'枚準備済み':'写真 '+loaded+'/'+selectedCount+'枚準備中・要確認'):'写真未選択',selectedCount&&loaded===selectedCount&&(!collageSize||prepared)?'ok':'warn'],
   ['otaReadyLinks','リンク 本文'+links(body)+'・返信'+links(reply),replyCount>280?'warn':'ok']
  ];
  for(const [id,label,state] of checks){const el=$(id);el.textContent=label;el.dataset.state=state;}
  const warn=$('otaReadyWarning');warn.textContent=(!body||count>280?'本文を確認してください。':replyCount>280?'返信が280を超えています。':selectedCount?'写真・掲載元を確認してから投稿してください。':'写真は選択されていません。本文のみの共有もできます。');
 }
 const review=$('otaPreviewPost');
 let reviewUrls=[],reviewKey='';
 review.onclose=()=>{reviewUrls.forEach(url=>URL.revokeObjectURL(url));reviewUrls=[];$('otaReviewPhotos').replaceChildren();};
 $('otaReviewClose').onclick=()=>review.close();
 $('otaReview').onclick=()=>{
  if(!selected)return;
  refreshPostCheck();$('otaReviewSummary').textContent=[$('otaReadyText').textContent,$('otaReadyPhotos').textContent,$('otaReadyLinks').textContent,$('otaReadySave').textContent].join(' ・ ');
  $('otaReviewWarning').textContent=$('otaReadyWarning').textContent;
  reviewKey=JSON.stringify([readyKey(),postText(),$('otaReply').value]);
  $('otaReviewBody').textContent=postText()||'本文が未入力です';
  $('otaReviewReply').textContent=$('otaReply').value||'返信なし';
  const files=photoOrder.length?(collageSize?collageFiles:photoOrder.map(i=>photoFiles[i])):[];
  for(const [i,file] of files.entries()){
   if(!(file instanceof File))continue;
   const img=document.createElement('img');img.src=URL.createObjectURL(file);reviewUrls.push(img.src);
   img.alt='共有写真 '+(i+1);$('otaReviewPhotos').append(img);
  }
  $('otaReviewShare').textContent=$('otaShare').textContent;
  $('otaReviewShare').disabled=$('otaShare').disabled||!postText()||weighted(postText())>280;
  review.showModal();
 };
 $('otaReviewShare').onclick=()=>{
  review.close();
  if(reviewKey!==JSON.stringify([readyKey(),postText(),$('otaReply').value])){$('otaEditorStatus').textContent='内容が変わりました。もう一度確認してください。';return;}
  shareChiikawaDraft();
 };
 function jumpChiikawaEditor(id){
  const target=$(id);if(!target||$('otaEditor').hidden)return;
  if(id==='otaAffiliate')$('otaShopTools').open=true;target.focus({preventScroll:true});target.scrollIntoView({block:'start'});
 }
 for(const jump of document.querySelectorAll('[data-ota-editor-jump]'))jump.onclick=()=>jumpChiikawaEditor(jump.dataset.otaEditorJump);
 async function shareChiikawaDraft(textOnly=false){
  if(!selected)return;
  if(selected.dotResearch&&!window.sphDotResearch.ready(selected.dotResearch)){$('otaEditorStatus').textContent='販売確認が古くなりました。Dot発掘を更新してから開いてください。';return;}
  if(!textOnly&&$('otaShare').disabled)return;
  const seq=detailSeq,photoKey=readyKey();
  const text=postText();
  if(!text){$('otaEditorStatus').textContent='本文を入力してください。';return;}
  if(weighted(text)>280){$('otaEditorStatus').textContent='本文がXの文字数制限を超えています。短くしてから共有してください。';return;}
  const files=textOnly?[]:collageSize?(photoOrder.length?collageFiles:[]):photoOrder.map(i=>photoFiles[i]);
  if(!textOnly&&collageSize&&photoOrder.length&&(collageKey!==readyKey()||!files.length)){$('otaEditorStatus').textContent='まとめ画像を準備してください。';return;}
  if(files.some(f=>!(f instanceof File))){$('otaEditorStatus').textContent='写真を準備できませんでした。';return;}
  save();
  try{
   if(files.length){
    if(!canShareChiikawa({files,text})){offerPhotoOnly(files,photoKey);return;}
    await navigator.share({text,files});
   }else if(navigator.share)await navigator.share({text});
   else window.open('https://twitter.com/intent/tweet?text='+encodeURIComponent(text),'_blank','noopener');
   if(seq!==detailSeq)return;
   if(files.length){photoShareFallbackKey='';$('otaSharePhotosOnly').hidden=true;}
   $('otaEditorStatus').textContent=textOnly?'本文のみで共有しました。選んだ写真は下書きに残しています。':'Xでちいかわfan infoのアカウントを選び、本文と画像を確認して投稿してください。投稿後は「投稿済み」を押してください。';
  }catch(e){
   if(seq!==detailSeq||e.name==='AbortError')return;
   if(files.length)offerPhotoOnly(files,photoKey);
   else $('otaEditorStatus').textContent='共有できませんでした。「投稿文をコピー」をお試しください。';
  }
 }
 function canShareChiikawa(payload){try{return !!(navigator.share&&navigator.canShare?.(payload));}catch(_){return false;}}
 function offerPhotoOnly(files,key){
  const offered=key===readyKey()&&canShareChiikawa({files});
  photoShareFallbackKey=offered?key:'';$('otaSharePhotosOnly').hidden=!offered;
  $('otaEditorStatus').textContent=offered?'本文と写真を一緒に共有できませんでした。「投稿文をコピー」してから「写真だけ共有」を押し、Xで本文を貼り付けてください。':'写真を共有できませんでした。選択は下書きに残っています。';
 }
 $('otaSharePhotosOnly').onclick=async()=>{
  if(!selected||$('otaShare').disabled||photoShareFallbackKey!==readyKey())return;
  const seq=detailSeq,button=$('otaSharePhotosOnly'),files=collageSize?collageFiles:photoOrder.map(i=>photoFiles[i]);
  if(!files.length||files.some(f=>!(f instanceof File))||!canShareChiikawa({files}))return;
  button.disabled=true;
  try{await navigator.share({files});if(seq===detailSeq)$('otaEditorStatus').textContent='写真だけを共有しました。Xでコピーした本文を貼り付け、内容を確認してください。';}
  catch(e){if(seq===detailSeq&&e.name!=='AbortError')$('otaEditorStatus').textContent='写真を共有できませんでした。下書きの本文・写真選択はそのままです。';}
  finally{button.disabled=false;}
 };
 $('otaShare').onclick=()=>shareChiikawaDraft();
 $('otaShareTextOnly').onclick=()=>shareChiikawaDraft(true);
 async function mark(state){
  if(!selected||postingLocked)return;
  postingLocked=true;const item=selected;
  const buttons=['otaDone','otaSkip','otaBack','otaBackBottom','otaStockWait','forceLatest'].map($);
  buttons.forEach(b=>b.disabled=true);
  try{
   if(item.chiReminder){
    save(false);const v=saved[seriesKey(item)];v.state=state;v.finishedAt=Date.now();
    if(!await ensureDraftSaved()){delete saved[seriesKey(item)].state;persist();$('otaEditorStatus').textContent='保存できませんでした。';return}
    stopAffWarm();affReset();++detailSeq;clearPreview();$('otaEditor').hidden=true;$('otaBrowse').hidden=false;selected=null;render();restoreBrowseScroll();return;
   }
   // Skipping a repeat must not erase an earlier posted mark.
   if(item.shopRound&&state==='skip'){
    save(false);saved[seriesKey(item)].state='skip';saved[seriesKey(item)].finishedAt=Date.now();
    if(!await ensureDraftSaved()){delete saved[seriesKey(item)].state;persist();$('otaEditorStatus').textContent='保存できませんでした。';return;}
    stopAffWarm();affReset();++detailSeq;clearPreview();$('otaEditor').hidden=true;$('otaBrowse').hidden=false;selected=null;render();restoreBrowseScroll();return;
   }
   const members=item.seriesSummary?[collectionMark(item)]:item.seriesId?item.seriesMembers:[item];
   const links=[$('otaText').value,$('otaReply').value].join('\n').match(/https?:\/\/[^\s<>]+/gu)||[];const meta={postType:item.seriesSummary?'summary':item.shopRestock?'restock':/再入荷|再販|販売再開/u.test(item.title||'')?'restock':freshNewsDate(item,todayJst())||['release','appearance','reservation'].some(k=>item.dateFacts?.[k]===todayJst())||/発売|登場|展開予定|予約開始/u.test(item.schedule||'')?'news':'other',affiliate:links.some(url=>affTagged('amazon',url)||affTagged('rakuten',url))};
   importLocalPosting();const canUndo=members.every(member=>!statusOf(member));
   const written=await savePosting(members,state,meta);
   if(!written){
    $('otaEditorStatus').textContent='投稿状況を保存できませんでした。画面を閉じず、再度お試しください。';return;
   }
   save(false);
   if(state==='done'&&item.shopRestock)await writeStockWait(item,false);
   saved[seriesKey(item)].state=state;
   if(item.seriesId&&!item.seriesSummary)for(const member of members){const old=saved[member.url]||{};saved[member.url]={...old,item:old.item||member,state};}
   persist();
   stopAffWarm();affReset();++detailSeq;clearPreview();$('otaEditor').hidden=true;$('otaBrowse').hidden=false;selected=null;const draftSaved=await ensureDraftSaved();
   const undo=canUndo?{entries:written,members,state,draftKeys:item.seriesSummary?[seriesKey(item)]:[...new Set([seriesKey(item),...members.map(m=>m.url)])]}:null;
   let dotUpdated=true;if(item.dotResearch)try{await window.sphDotResearch.reviewCandidate(item.dotResearch.id,state==='done'?'reviewed':'dismissed','chiikawa');}catch{dotUpdated=false;}
   postingNotice((state==='done'?'投稿済みにしました。':'見送った候補として保存しました。')+(draftSaved?'':' 下書き本文の変更は保存できませんでした。')+(dotUpdated?'':' Dot発掘の記録は更新できませんでした。'),undo);
   render();restoreBrowseScroll();maintainToday(todayRolloverDay!==todayJst());
  }finally{postingLocked=false;buttons.forEach(b=>b.disabled=false);}
 }
 $('otaDone').onclick=()=>mark('done');$('otaSkip').onclick=()=>mark('skip');
 $('otaStockCheck').onclick=async()=>{
  if(!selected?.evergreen||postingLocked)return;const item=selected,b=$('otaStockCheck'),seq=detailSeq;b.disabled=true;$('otaEditorStatus').textContent='同じ商品の販売ページを再確認中…';
  const result=await checkEvergreenStock(item);if(seq!==detailSeq)return;b.disabled=false;
  if(result?.status==='out_of_stock'){await $('otaStockWait').onclick();return;}
  if(result?.status==='in_stock'){$('otaEditorStatus').textContent='同じ商品の在庫ありを確認しました。投稿文・写真・保存リンクは変更していません。';return;}
  $('otaEditorStatus').textContent='在庫を確認できませんでした。販売ページでご確認ください。';
 };
 $('otaStockWait').onclick=async()=>{
  if(!selected?.evergreen||postingLocked)return;
  const item=selected,b=$('otaStockWait');b.disabled=true;postingLocked=true;
  save(false);if(!await ensureDraftSaved()||!await writeStockWait(item,true)){b.disabled=false;postingLocked=false;$('otaEditorStatus').textContent='再入荷待ちを保存できませんでした。下書きはそのままです。';return;}
  postingLocked=false;backToBrowse();postingNotice('再入荷待ちにしました。同じ商品で在庫が確認できるまで候補から外します。');
 };
 $('otaBack').onclick=$('otaBackBottom').onclick=()=>backToBrowse();
 const dock=$('chiDock');
 for(const btn of dock.querySelectorAll('button')){
  const target=()=>$(btn.dataset.chi==='ai'?($('otaAi').hidden?'otaOfficialAiMake':'otaAi'):btn.dataset.chi);
  const sync=()=>{btn.disabled=target().disabled||target().hidden||btn.dataset.chi==='ai'&&$('otaOfficialAi').hidden};
  const observer=new MutationObserver(sync);
  for(const el of btn.dataset.chi==='ai'?[$('otaOfficialAi'),$('otaAi'),$('otaOfficialAiMake')]:[target()])observer.observe(el,{attributes:true,attributeFilter:['hidden','disabled']});
  sync();btn.onclick=()=>{if(!selected)return;const t=target();if(t.disabled)return;t.click();if(btn.dataset.chi==='ai')jumpChiikawaEditor('otaBodyStart');};
 }

 // Chiikawa-only performance. Persist derived features, never raw CSV or ZIP.
 const chiDataKey='chiPerformanceV1',chiFxKey='chiForeignRatesV1';
 function chiRead(k){try{return JSON.parse(localStorage.getItem(k)||'{}')||{}}catch{return {}}}
 let chiHistory=chiRead(chiDataKey),chiRates=chiRead(chiFxKey),chiModel=new Map();
 const chiCategories={food:'食品',toy:'ガチャ・玩具',plush:'ぬいぐるみ',goods:'雑貨',apparel:'衣類',event:'イベント',beauty:'美容',book:'書籍'};
 const chiNames=['ハチワレ','うさぎ','モモンガ','くりまんじゅう','ラッコ','シーサー','古本屋','カニちゃん','あのこ','ちいかわ'];
 const chiMakers=['バンダイ','タカラトミーアーツ','キタンクラブ','エンスカイ','ちいかわマーケット','グルマンディーズ','セブン-イレブン','ファミリーマート','ローソン','しまむら','スケーター','リーメント','パレード','ナガノマーケット'];
 function chiFeatures(raw){
  const t=String(raw).normalize('NFKC').replace(/https?:\/\/\S+/g,'').replace(/セブン[‐ー]?イレブン/g,'セブン-イレブン');
  const chars=chiNames.filter(n=>t.includes(n));
  const category=todayCategory(t);
  // Extra shopping-specific categories refine old broad 「雑貨」 metrics on the next CSV import.
  const shopping=chiShoppingCategory(t);
  return [...chars.filter(n=>n!=='ちいかわ'||chars.length===1).map(n=>'キャラ｜'+n),...chiMakers.filter(n=>t.includes(n)).map(n=>'メーカー・販売元｜'+n),...(category?['分類｜'+chiCategories[category]]:[]),...(shopping?['商品分類｜'+shopping]:[])];
 }
 function chiShoppingCategory(raw){
  const t=String(raw||'').normalize('NFKC');
  if(/弁当|水筒|コップ|食器|箸|ランチ|タオル|ふきん|キッチン|マグ/u.test(t))return '毎日使える実用品';
  if(/スマホ|イヤホン|充電|ケーブル|コードリール/u.test(t))return 'スマホ・デスク周り';
  if(/リップ|コスメ|化粧品|ネイル/u.test(t))return '美容';
  if(/ペン|ノート|シール|文具|メモ帳|クリアファイル|筆箱/u.test(t))return '文房具';
  if(/ぬいぐるみ|ぬいマスコット|ぬいポーチ|マスコットホルダー|マスコット|ポーチ|バッグ|チャーム|キーホルダー/u.test(t))return 'ぬい活・お出かけ';
  return '';
 }
 function chiBuild(){
  const list=$('chiAnalyticsRows');list.replaceChildren();chiModel=new Map();
  const posts=Object.values(chiHistory);
  for(const p of posts)for(const tag of p.tags){
   const m=chiModel.get(tag)||{count:0,n:0,views:0,clicks:0,likes:0,likeN:0};
   m.count++;if(Number.isFinite(p.likes)){m.likes+=p.likes;m.likeN++}
   if(p.views>0&&Number.isFinite(p.clicks)){m.n++;m.views+=p.views;m.clicks+=p.clicks}
   chiModel.set(tag,m);
  }
  $('chiDataSummary').textContent='ちいかわ投稿実績 ・ '+posts.length+'件';
  for(const [tag,m] of [...chiModel].sort((a,b)=>b[1].count-a[1].count)){
   const rate=m.views?(' ／ CTR '+(100*m.clicks/m.views).toFixed(2)+'%（'+m.n+'件）'):'';
   list.append(element('p',tag+' ・ '+m.count+'件'+(m.likeN?' ／ 平均いいね '+Math.round(m.likes/m.likeN):'')+rate));
  }
 }
 function chiBoost(item,explain=false){
  if(!chiModel.size)return explain?'':0;
  let best=0,reason='';
  for(const tag of chiFeatures([item.title,item.source].join(' '))){
   if(tag.startsWith('商品分類｜'))continue; // The shopping deck uses these separately.
   const m=chiModel.get(tag);if(!m)continue;
   const ctr=m.n>=3&&m.views>=1000;
   const points=ctr?Math.min(10,Math.round(200*m.clicks/m.views)):m.likeN>=5?Math.min(4,Math.floor(Math.log10(1+m.likes/m.likeN)*2)):0;
   if(points>best){
    best=points;
    reason=tag.split('｜')[1]+' ・ '+(ctr?m.n+'件のCTR '+(100*m.clicks/m.views).toFixed(2)+'%':m.likeN+'件の平均いいね '+Math.round(m.likes/m.likeN))+'（+'+points+'点）';
   }
  }
  return explain?reason:best;
 }
 function chiNumber(value){
  const str=String(value??'').replace(/,/g,'').trim();
  return /^\d+$/.test(str)?Number(str):null;
 }
 async function chiImport(file){
  const rows=new Map();
  const add=(id,text,date,views,clicks,likes,photos)=>{
   const key=String(id||'').trim(),t=String(text||'');
   if(!/^\d{5,24}$/.test(key)||/^RT\s+@/.test(t)||!/ちいかわ|chiikawa|ハチワレ|くりまんじゅう/i.test(t))return;
   const tags=chiFeatures(t);
   if(photos>0)tags.push('写真｜'+photos+'枚');
   const time=String(date||'');
   if(/\d:\d\d/.test(time)){
    const explicit=/(?:Z|[+-]\d\d:?\d\d)(?:\s|$)/.test(time);
    const hour=explicit?new Date(Date.parse(time)+32400000).getUTCHours():Number(time.match(/(\d{1,2}):\d\d/)[1]);
    if(hour>=0&&hour<24)tags.push('時間帯｜'+(hour-hour%3)+'〜'+(hour-hour%3+2)+'時');
   }
   const prev=rows.get(key)||chiHistory[key]||{};
   rows.set(key,{products:[...new Set([...chiProductKeysFromText(t),...(prev.products||[])])].slice(0,12),tags:[...new Set([...tags,...(prev.tags||[]).filter(v=>v.startsWith('写真｜')&&!photos)])],views:chiNumber(views)??prev.views??null,clicks:chiNumber(clicks)??prev.clicks??null,likes:chiNumber(likes)??prev.likes??null});
  };
  if(/\.zip$/i.test(file.name)){
   for(const t of await globalThis.chiReadTweets(file))add(t.id_str||t.id,t.full_text||t.text,t.created_at,null,null,t.favorite_count,t.extended_entities?.media?.filter(m=>m.type==='photo').length);
  }else{
   const csv=parseCSV(await file.text());
   for(const v of csv)add(v['ポストID']||v['Tweet id']||v['Post id'],v['ポスト本文']||v['Tweet text']||v['Post text'],v['日付']||v.time||v.Date,v['インプレッション数']||v.impressions||v.Impressions,v['URLのクリック数']||v['url clicks']||v['URL clicks'],v['いいね']||v.likes||v.Likes);
  }
  if(!rows.size)throw Error('該当するちいかわ投稿がありません。');
  const next={...chiHistory,...Object.fromEntries(rows)};
  localStorage.setItem(chiDataKey,JSON.stringify(next));chiHistory=next;chiBuild();renderToday();
  return rows.size;
 }
 $('chiDataFile').onchange=async e=>{
  const input=e.target,file=input.files[0];if(!file)return;
  input.disabled=true;const msg=$('chiImportNote');msg.textContent='端末内で集計中…';
  try{const n=await chiImport(file);msg.textContent=n+'件を照合しました。同じ投稿IDは1件で集計します。'}catch{msg.textContent='取込できませんでした。ちいかわのXアーカイブZIP・投稿別CSVと空き容量をご確認ください。'}finally{input.value='';input.disabled=false}
 };
 chiBuild();
 function chiReminders(entries,today){
  const out=$('chiFollowRows'),seen=new Set();out.replaceChildren();
  for(const v of Object.values(saved)){
   if(!v?.item?.chiReminder||!['done','skip'].includes(v.state)||!Number.isFinite(v.finishedAt))continue;
   if(new Date(v.finishedAt+32400000).toISOString().slice(0,10)===today)seen.add(verifiedProductIdentity(v.item)||candidateUrl(v.item));
  }
  for(const entry of entries){
   const x=entry?.item;if(!x||!candidateUrl(x)||!otaRelevant(x)||statusOf(x)!=='done'||x.extraSource==='overseas'||/延期|終了しました|中止|見合わせ|完売/.test(x.title||''))continue;
   if(x.dateFacts?.event_end&&x.dateFacts.event_end<today)continue;
   const prev=Math.max(0,...journalMatches(x).filter(e=>e.state==='done').map(e=>e.time));
   if(!prev||new Date(prev+32400000).toISOString().slice(0,10)>=today)continue;
   const id=verifiedProductIdentity(x)||candidateUrl(x);
   const facts={...x.dateFacts,...entry.facts},cutoff=bookingCutoff(facts),release=exactDay(facts.release)||marketCollectionDay(x);
   const news=freshNewsDate(x,today);
   const choices=[
    [cutoff&&cutoff.stamp>Date.now()&&cutoff.day===dayOffset(today,1),'deadline','明日 '+(cutoff?.time||'')+' 抽選締切',cutoff?.day],
    [exactDay(facts.reservation)===today,'reservation','本日予約開始予定',today],
    [release===today,'release','本日発売予定',today],
    [release===dayOffset(today,3),'soon','発売予定まであと3日',release],
    [news===today&&/再入荷|再販|販売再開/.test(x.title||''),'restock','再入荷・再販のお知らせ',today]
   ];
   for(const [due,phase,label,date] of choices){
    if(!due||seen.has(id))continue;
    const key='chi-reminder:'+JSON.stringify([id,phase,date]);
    if(['done','skip'].includes(saved[key]?.state)){seen.add(id);break}
    const row=element('div',''),b=element('button',saved[key]?'続きから':'再告知を準備');
    b.type='button';b.className='small-btn';
    const title=cleanChiikawaTitle(x.title,x);
    b.onclick=()=>{
     if(todayJst()!==today||phase==='deadline'&&Date.now()>=cutoff.stamp){renderToday();return}
     const draft='📣💛【'+label+'】💛📣\n\n🎀 '+[...title].slice(0,75).join('')+'\n🗓️ '+date.replaceAll('-','/')+'\n\n#ちいかわ';
     edit({...x,chiReminder:key,dateFacts:facts},draft);
    };
    row.append(element('strong',label+' ・ '+date.slice(5).replace('-','/')),element('p',title),b);out.append(row);seen.add(id);break;
   }
  }
  $('chiFollow').hidden=!out.childElementCount;
 }

 function chiAbroad(item){
  const box=$('chiAbroad');box.hidden=item.extraSource!=='overseas';box.open=false;if(box.hidden)return;
  const k=item.overseasRegion,region=overseasRegions[k],unit={TW:'TWD',CN:'CNY',KR:'KRW',HK:'HKD'}[k],goods=item.overseasKind==='goods';
  const price=(item.overseasDetails||[]).find(x=>x.kind==='price')?.text||'',day=exactDay(item.dateFacts?.release);
  const name=$('chiName'),amount=$('chiAmount'),rate=$('chiRate'),draft=$('chiProduct');
  $('chiLocal').textContent=[region+'の現地情報（日本での販売は別途確認）',day?'現地発売予定 '+day:'',price,unit+' → 円'].filter(Boolean).join(' ・ ');
  name.value=goods?String(item.title||'').replace(/吉伊卡哇|吉伊卡娃|치이카와/g,'ちいかわ').replace(/华服系列|華服系列/g,'中華風衣装シリーズ').replace(/毛絨玩具|毛绒玩具|인형/g,'ぬいぐるみ').replace(/鑰匙圈|钥匙扣|키링/g,'キーホルダー').replace(/https?:\/\/\S+/g,'').trim():'';
  const p=price.normalize('NFKC').replace(/,/g,'');
  const nums=p.match(/\d+(?:\.\d+)?/g)||[];
  amount.value=nums.length===1&&({TW:/NT\$|TWD|新台幣/i,HK:/HK\$|HKD|港幣/i,KR:/KRW|원|₩/i,CN:/RMB|CNY|元|人民币/i}[k])?.test(p)?nums[0]:'';
  rate.value=chiRates[k]||'';
  const update=()=>{
   const yen=Number(amount.value)*Number(rate.value);
   $('chiYen').textContent=Number.isFinite(yen)&&amount.value>0&&rate.value>0?'参考 約'+Math.round(yen).toLocaleString('ja-JP')+'円':'金額とレートを入力すると参考額を表示します。';
   draft.value=name.value.trim()?['🌏💛【海外グッズ情報｜'+region+'】💛🌏','🎀 '+name.value.trim(),goods&&day?'🗓️ 現地発売予定 '+day:'',goods&&price?'💰 '+price:'','#ちいかわ'].filter(Boolean).join('\n'):'';
  };
  rate.oninput=()=>{chiRates[k]=rate.value;try{localStorage.setItem(chiFxKey,JSON.stringify(chiRates))}catch{}update()};
  amount.oninput=name.oninput=update;update();
  $('chiCopy').onclick=()=>{if(draft.value)copy(draft.value)};
 }

 
 // Stock-backed discovery is separate from release/news signals. No "new" or
 // "restocked" claims are inferred from a shopping search.
 const evergreenShops=['casmin','gourmandise','cocobeaumo','sp-rendez-vous','marushin-onlineshop','lecdirect','lecdirect-2'];
 const evergreenMakers=['スケーター','グルマンディーズ','粧美堂','カミオジャパン','マリモクラフト','サンスター文具','丸眞','エンスカイ','バンダイ','サン・アロー'];
 let evergreenRows=[],evergreenLast=0,evergreenBusy=false,evergreenResults=[],evergreenDay='',evergreenLimit=5,evergreenImageErrors=new Set(),evergreenOpenFamilies=new Set(),evergreenWaitOpen=false;
 const evergreenName=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/【公式】|\[公式\]|公式/g,'').replace(/[^\p{L}\p{N}]/gu,'');
 const evergreenCategory=x=>chiShoppingCategory(x.title)||(/ケース|ストラップ/u.test(x.title)?'スマホ・デスク周り':'気になるグッズ');
 function evergreenItem(provider,row,result){
  if(row?.inStock!==true||!row.title||!otaRelevant(row)||!/ちいかわ|chiikawa/i.test(row.title)||/中古|非公式|非正規|予約|発売予定|取り寄せ|受注|在庫切れ|完売|並行輸入|すみっコぐらし|ポケモン|ディズニー|ミッフィー|スヌーピー/iu.test(row.title))return null;
  const affiliate=provider==='rakuten'?row.affiliate:row.url,image=affImage(row.image);
  if(!image||!affTagged(provider,affiliate)||!affPublicUrl(provider,row.url))return null;
  const u=new URL(row.url);u.search='';u.hash='';
  if(provider==='amazon'){
   const m=u.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i);
   if(u.hostname!=='www.amazon.co.jp'||!m||row.seller!=='Amazon.co.jp'||!evergreenMakers.includes(row.maker)||new URL(affiliate).searchParams.get('tag')!==result.partnerTag)return null;
   u.pathname='/dp/'+m[1].toUpperCase();
  }else{
   if(u.hostname!=='item.rakuten.co.jp'||!evergreenShops.includes(u.pathname.split('/')[1])||String(row.code||'').split(':')[0]!==u.pathname.split('/')[1])return null;
  }
  const item={url:u.href,title:row.title,source:provider==='rakuten'?'楽天':'Amazon',manual:true,ideaShop:true,otaTopic:'chiikawa',verifiedJan:validJan({verifiedJan:row.jan}),evergreen:{provider,code:provider==='rakuten'?String(row.code||''):'',affiliate,image,linkMode:row.linkMode==='search'?'search':'product',shop:String(row.shop||row.seller||''),maker:row.maker,price:Number(row.price)||0,at:Date.now(),checkedAt:result.checkedAt*1000,details:provider==='rakuten'&&Array.isArray(row.details)?row.details.filter(v=>typeof v==='string'&&Array.from(v).length<=65).slice(0,6):[]}};
  return item;
 }
 function evergreenBody(item){
  const e=item.evergreen,{title,facts}=shopPresentation(item);
  const body=lines=>['🎀【'+title+'】🎀',...lines,'🛍️ '+item.source+(e.linkMode==='search'?'で検索':''),e.affiliate,'#ちいかわ #pr'].join('\n\n');
  const lines=[];for(const f of facts){if(shopVisible(body([...lines,'💖 '+f]))<=145&&weighted(body([...lines,'💖 '+f]))<=280)lines.push('💖 '+f);if(lines.length>=2)break;}
  return body(lines);
 }
 // Only exact listing identifiers are used for past product performance.
 function chiProductKeysFromText(text){
  const keys=[];
  for(const raw of String(text||'').match(/https?:\/\/[^\s<>「」]+/gu)||[]){
   try{let u=new URL(raw);if(u.hostname==='hb.afl.rakuten.co.jp'&&u.searchParams.get('pc'))u=new URL(u.searchParams.get('pc'));
    const am=u.hostname==='www.amazon.co.jp'&&u.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i);
    if(am)keys.push('amazon:'+am[1].toUpperCase());
    if(u.hostname==='item.rakuten.co.jp'&&/^\/[a-z0-9_-]+\/[a-z0-9_-]+\/?$/i.test(u.pathname))keys.push('rakuten:'+u.pathname.replace(/\/$/,'').toLowerCase());
   }catch{}
  }
  return [...new Set(keys)];
 }
 function evergreenPerformance(item){
  const keys=chiProductKeysFromText(item.url);let clicks=0,likes=0,views=0,posts=0,measured=0,measuredClicks=0,single=0;
  const metric=x=>Number.isFinite(x)&&x>=0?x:0;
  for(const p of Object.values(chiHistory))if(p.products?.some(k=>keys.includes(k))){
   posts++;clicks+=metric(p.clicks);likes+=metric(p.likes);
   if(p.products.length===1)single++;
   // CTR uses only rows with both an actual impression count and URL click count.
   if(Number.isFinite(p.views)&&p.views>0&&Number.isFinite(p.clicks)&&p.clicks>=0){measured++;views+=p.views;measuredClicks+=p.clicks;}
  }
  return {posts,clicks,likes,views,measured,measuredClicks,single,good:clicks>0||likes>0};
 }
 const evergreenPhotoQuality=new Map();
 function rememberEvergreenPhoto(item,src,file){
  if(!item?.evergreen||src!==item.evergreen.image||!file?.originalWidth||!file?.originalHeight)return;
  const key=item.url+'\n'+src;
  evergreenPhotoQuality.delete(key);
  evergreenPhotoQuality.set(key,{w:file.originalWidth,h:file.originalHeight});
  // Only small numeric metadata, no files or guessed dimensions. Bound session memory.
  if(evergreenPhotoQuality.size>200)evergreenPhotoQuality.delete(evergreenPhotoQuality.keys().next().value);
 }
 function evergreenSignal(item){
  const e=item.evergreen,actual=evergreenPerformance(item),reasons=[];
  let points=0;
  // Clicks on a post which includes the exact listing; not sales or per-SKU conversions.
  // A post containing several products is a weaker signal and always labeled accordingly.
  if(actual.good){
   const ctr=actual.views?100*actual.measuredClicks/actual.views:null;
   const ctrPoints=ctr===null?0:Math.min(16,Math.max(0,ctr*2));
   const volume=actual.clicks>0?Math.min(14,Math.log2(1+actual.clicks)*2):Math.min(5,Math.log2(1+actual.likes));
   points+=(ctrPoints+volume)*(actual.single>0?1:0.5);
   const metric=(actual.clicks>0||actual.measured)?actual.clicks.toLocaleString('ja-JP')+'クリック':actual.likes.toLocaleString('ja-JP')+'いいね';
   const rate=actual.measured?'・CTR '+ctr.toFixed(2)+'%（'+actual.measured+'件）':'';
   reasons.push('同一リンクを含む投稿 '+metric+rate+(actual.single<actual.posts?'・複数商品含む':''));
  }
  // Only sufficiently sampled category or specific-character histories. The word
  // 「ちいかわ」 is the franchise name on nearly every listing, not reliable character evidence.
  const related=chiFeatures(item.title).filter(t=>t.startsWith('分類｜')||t.startsWith('商品分類｜')||t.startsWith('キャラ｜')&&t!=='キャラ｜ちいかわ');
  let best={points:0,reason:''};
  for(const tag of related){
   const m=chiModel.get(tag);if(!m)continue;
   const ctr=m.n>=3&&m.views>=1000?100*m.clicks/m.views:null;
   const score=ctr!==null?Math.min(11,ctr*2):m.likeN>=5?Math.min(4,Math.log2(1+m.likes/m.likeN)):0;
   if(score>best.points)best={points:score,reason:tag.split('｜')[1]+'の過去投稿 '+(ctr===null?m.likeN+'件・平均いいね '+Math.round(m.likes/m.likeN):m.n+'件・CTR '+ctr.toFixed(2)+'%')};
  }
  if(best.points>0){points+=best.points;reasons.push(best.reason);}
  if(e.price>0&&e.price<=1000){points+=4;reasons.push('1,000円以下');}
  else if(e.price>0&&e.price<=3000){points+=2;reasons.push('3,000円以下');}
  const dimensions=evergreenPhotoQuality.get(item.url+'\n'+e.image);
  if(dimensions&&Math.min(dimensions.w,dimensions.h)>=640){points+=3;reasons.push('元画像 '+dimensions.w+'×'+dimensions.h+'px確認済み');}
  else if(dimensions&&Math.max(dimensions.w,dimensions.h)<640){points-=3;reasons.push('元画像 '+dimensions.w+'×'+dimensions.h+'px（小さめ）');}
  // Missing dimensions are unknown, never labeled low/high quality.
  const minutes=(Date.now()-e.checkedAt)/60000;
  if(minutes>=0&&minutes<=15)points+=3;else if(minutes>=0&&minutes<=60)points+=1;
  if(item.shopRepeat)points+=5;
  if(item.shopRestock)reasons.unshift('同じ商品の再入荷を確認');
  if(!reasons.length)reasons.push('在庫・商品画像URL確認済み');
  if(!actual.good&&!best.points)reasons.push('反応実績は未評価');
  return {points,reasons};
 }
 function evergreenCompare(a,b,signals){
  return Number(!!b.shopRestock)-Number(!!a.shopRestock)||signals.get(b).points-signals.get(a).points||
   Number(!!b.shopRepeat)-Number(!!a.shopRepeat)||a.title.localeCompare(b.title,'ja')||a.url.localeCompare(b.url);
 }
 function evergreenSame(a,b){
  const x=evergreenName(a?.title),y=evergreenName(b?.title);
  return !!(a&&b&&(sameIdentity(a,b)||(x.length>=8&&x===y)));
 }
 // Keep the product-family condition strict: same established line, same maker,
 // same remaining full title, explicit character variants. No generic "case" grouping.
 function evergreenFamily(item){
  const maker=item?.evergreen?.maker||item?.shopMaker||'',raw=String(item?.title||'').normalize('NFKC');
  if(!maker||!/フロッキーぷにぷにステッカー|ボンボンドロップシール|マスコットマグネットケーブル|ぷにシャカ シール|コードリールケース/u.test(raw))return '';
  if(!shopCharacterNames.some(c=>raw.includes(c)))return '';
  let base=raw.replace(/【公式】|【正規品】/gu,'').replace(/\bS[0-9]{6,9}\b/gu,'').replace(/\b(?:JAN[:：]?)?\d{13}\b/gu,'');
  for(const c of shopCharacterNames)base=base.replaceAll(c,'');
  return maker+'|'+evergreenName(base);
 }
 const stockWaitId=item=>candidateUrl(item).replace(/#.*$/,'')+'#sph-stock-wait';
 const isStockWait=e=>e?.kind==='stock-wait';
 function stockWaits(){return Object.values(posting).filter(e=>isStockWait(e)&&e.state==='skip');}
 function stockWaitFor(item){return posting[stockWaitId(item)]?.state==='skip'?posting[stockWaitId(item)]:null;}
 async function writeStockWait(item,waiting){
  importLocalPosting();const url=candidateUrl(item);if(!url||!item.evergreen)return false;
  const id=stockWaitId(item),prev=posting[id],e=item.evergreen;
  const minimal={url,title:item.title,source:item.source,manual:true,otaTopic:'chiikawa',ideaShop:true,evergreen:{provider:e.provider,code:e.code||'',maker:e.maker,shop:e.shop,image:e.image},verifiedJan:validJan(item)};
  return !!await storePostingEntries([{id,kind:'stock-wait',item:minimal,keys:['stock-wait:'+url],state:waiting?'skip':'clear',time:Math.max(Date.now(),(prev?.time||0)+1)}]);
 }
 function evergreenLastPost(item){
  const family=evergreenFamily(item),same=x=>evergreenSame(item,x)||family&&evergreenFamily(x)===family;
  let last=0,skipped=false;
  for(const e of Object.values(posting))if(!isStockWait(e)&&same(e.item)){
   if(e.state==='done')last=Math.max(last,e.time);if(e.state==='skip'&&evergreenSame(item,e.item))skipped=true;
  }
  for(const [key,e] of Object.entries(saved))if(same(e.item)&&!e.item?.chiReminder){
   if(e.state==='done')last=Math.max(last,e.finishedAt||e.touchedAt||0);if(e.state==='skip'&&!e.item?.shopRound&&evergreenSame(item,e.item))skipped=true;
  }
  // A newer explicit undo overrides a legacy draft mark.
  if(statusOf(item)==='skip')skipped=true;
  return {last,skipped};
 }
 function evergreenRound(item){
  const w=stockWaitFor(item),age=Date.now()-item.evergreen.checkedAt;
  if(age<0||age>7200000)return null;
  if(w){if(item.evergreen.checkedAt<=w.time)return null;return {...item,shopRound:'shop-restock:'+item.url+':'+w.time,shopRestock:true};}
  const {last,skipped}=evergreenLastPost(item);if(skipped)return null;
  if(!last&&!marked(item))return item;
  if(last&&Date.now()-last>=30*86400000&&evergreenPerformance(item).good)return {...item,shopRound:'shop-repeat:'+item.url+':'+last,shopRepeat:true};
  return null;
 }
 function evergreenEligible(item,exclusions){
  if(!item.evergreen||Date.now()-item.evergreen.at>30*60*1000||evergreenImageErrors.has(item.url)||exclusions.some(x=>evergreenSame(item,x)))return null;
  const round=evergreenRound(item);if(!round)return null;
  if(round.shopRound&&['done','skip'].includes(saved[round.shopRound]?.state))return null;
  return round;
 }
 async function refreshEvergreen(){
  if(evergreenBusy||!cloudSettings().key)return;
  const day=todayJst(),now=Date.now();
  if(evergreenDay===day&&now-evergreenLast<30*60*1000)return;
  if(evergreenDay!==day)evergreenLimit=5;
  evergreenBusy=true;evergreenLast=now;evergreenDay=day;evergreenResults=[];evergreenImageErrors.clear();
  evergreenRows=[];
  const rotation=Math.floor(Date.parse(day+'T00:00:00+09:00')/86400000),rows=[];
  async function query(provider,body){
   try{
    const result=await affRequest(provider,'chiikawa-stock',body,AbortSignal.timeout(45000));
    if(!Array.isArray(result.items)||!Number.isFinite(result.checkedAt)||Date.now()/1000-result.checkedAt>7200||result.checkedAt>Date.now()/1000+600)throw Error();
    rows.push(...result.items.map(row=>evergreenItem(provider,row,result)).filter(Boolean));evergreenResults.push(true);
    evergreenRows=[...new Map(rows.map(x=>[x.url,x])).values()];if(postingReady&&!selected)renderToday();
   }catch{evergreenResults.push(false)}
  }
  // The Amazon endpoint serializes calls; do not run multiple maker searches concurrently.
  await Promise.all([...evergreenShops.map(shop=>query('rakuten',{shop})),(async()=>{
    for(let offset=0;offset<2;offset++){if(offset)await new Promise(resolve=>setTimeout(resolve,5200));await query('amazon',{maker:evergreenMakers[((rotation*2+offset)%evergreenMakers.length+evergreenMakers.length)%evergreenMakers.length]});}
  })()]);
  // Exact checks for outstanding Rakuten waits; a missing search result is not evidence of a stock change.
  const pending=stockWaits().filter(w=>w.item.evergreen?.provider==='rakuten'&&!rows.some(x=>x.url===w.item.url&&x.evergreen.checkedAt>w.time));
  const offset=pending.length?Math.floor(now/1800000)%pending.length:0;
  await Promise.all([...pending.slice(offset),...pending.slice(0,offset)].slice(0,4).map(async w=>{
   const result=await checkEvergreenStock(w.item);if(result?.status==='in_stock'&&result.item)rows.push(result.item);
  }));
  evergreenRows=[...new Map(rows.map(x=>[x.url,x])).values()];evergreenBusy=false;if(postingReady)renderToday();
 }
 async function checkEvergreenStock(item){
  if(item.evergreen?.provider!=='rakuten')return null;
  try{const d=await affRequest('rakuten','chiikawa-stock-check',{url:item.url,code:item.evergreen.code||''},AbortSignal.timeout(18000));
   if(d.url!==item.url||!Number.isFinite(d.checkedAt)||d.checkedAt*1000<Date.now()-180000||d.checkedAt*1000>Date.now()+10000)return null;
   if(d.status==='out_of_stock')return {status:d.status};
   if(d.status==='in_stock'&&d.item){const valid=evergreenItem('rakuten',d.item,d);if(valid&&valid.url===item.url)return {status:d.status,item:valid};}
  }catch{}return null;
 }
 function evergreenBodyTitle(item){
  const raw=String(item.title||'').trim();return raw.length<=42?raw:shopPresentation(item).title;
 }
 function openEvergreen(item){
  const existing=saved[seriesKey(item)];
  if(item.shopRound&&!existing){
   const prior=saved[item.url];
   if(prior){
    // Keep saved original affiliate URLs and selected photos; do not copy old claims/body.
    const links=[['amazon',prior.amazon],['rakuten',prior.rakuten]].filter(([k,v])=>affTagged(k,v));
    const e=item.evergreen,body=evergreenBody({...item,evergreen:{...e,affiliate:links.find(([k])=>k===e.provider)?.[1]||e.affiliate}});
    const extra=links.filter(([k])=>k!==e.provider).map(([k,v])=>affBlock(k,v,'product'));
    const text=extra.length?addBeforeTags(body,extra.join('\n\n')):body;
    saved[seriesKey(item)]={item,photos:(prior.photos||[]).filter(u=>u===e.image),amazon:prior.amazon||'',rakuten:prior.rakuten||'',text,touchedAt:Date.now()};
    if(e.provider==='amazon'&&!saved[seriesKey(item)].amazon)saved[seriesKey(item)].amazon=e.affiliate;
    if(e.provider==='rakuten'&&!saved[seriesKey(item)].rakuten)saved[seriesKey(item)].rakuten=e.affiliate;
   }
  }
  edit(item,evergreenBody(item));
 }
 function renderStockWaits(list){
  const waits=stockWaits();if(!waits.length)return;
  const pane=element('details',''),title=element('summary','再入荷待ち（'+waits.length+'件）');pane.className='chi-stock-waits';pane.open=evergreenWaitOpen;pane.ontoggle=()=>{if(pane.isConnected)evergreenWaitOpen=pane.open;};pane.append(title,element('p','同じ商品を在庫ありと確認した時だけ候補に戻します。検索に出ないだけでは在庫切れと判断しません。'));
  for(const w of waits){const ready=evergreenRows.find(x=>candidateUrl(x)===w.item.url&&x.evergreen.checkedAt>w.time&&Date.now()-x.evergreen.checkedAt<7200000);const row=element('div','');row.className='chi-stock-wait-row';
   const link=element('a',evergreenBodyTitle(w.item));link.href=w.item.url;link.target='_blank';link.rel='noopener noreferrer';
   const cancel=element('button','解除');cancel.className='small-btn';cancel.type='button';cancel.onclick=async()=>{cancel.disabled=true;if(await writeStockWait(w.item,false))renderToday();else cancel.disabled=false;};
   row.append(link,element('small',ready?'在庫あり・候補に復帰':'再確認待ち'),cancel);pane.append(row);}
  list.append(pane);
 }
 function renderEvergreen(list,picks,eligible,previous){
  const candidates=evergreenRows.map(x=>evergreenEligible(x,eligible.map(p=>p.entry.item))).filter(x=>x&&!morningDisplayed.has(x.url)&&!morningStockMatches.some(m=>evergreenSame(m,x)));
  const groups=[],seen=new Set(),signals=new Map(candidates.map(item=>[item,evergreenSignal(item)]));
  for(const item of [...candidates].sort((a,b)=>evergreenCompare(a,b,signals))){
   if(seen.has(item.url))continue;
   const exact=groups.find(g=>g.items.some(x=>evergreenSame(x,item)));if(exact){seen.add(item.url);continue;}
   const family=evergreenFamily(item),group=family?groups.find(g=>g.family===family):null;
   if(group)group.items.push(item);else groups.push({family,items:[item]});seen.add(item.url);
  }
  const sorted=[],topics=new Map(),makers=new Map(),characters=new Map();
  const named=item=>chiNames.filter(n=>n!=='ちいかわ'&&item.title.includes(n));
  const count=(map,value)=>map.get(value)||0,inc=(map,value)=>map.set(value,count(map,value)+1);
  while(sorted.length<groups.length){
   // Diversify within each five-card page, without removing qualified candidates.
   if(sorted.length%5===0){topics.clear();makers.clear();characters.clear();}
   const remaining=groups.filter(g=>!sorted.includes(g)),one=g=>g.items[0];
   const value=g=>{const x=one(g),chars=named(x);return signals.get(x).points-7*count(topics,evergreenCategory(x))-3*count(makers,x.evergreen.maker)-(chars.length===1?3*count(characters,chars[0]):0);};
   const pick=remaining.sort((a,b)=>Number(!!one(b).shopRestock)-Number(!!one(a).shopRestock)||value(b)-value(a)||evergreenCompare(one(a),one(b),signals))[0];
   const x=one(pick),names=named(x);sorted.push(pick);inc(topics,evergreenCategory(x));inc(makers,x.evergreen.maker);if(names.length===1)inc(characters,names[0]);
  }
  const oldRemaining=oldStockUsedToday()||morningStockMatches.length?0:1;
  const restocks=sorted.filter(g=>g.items[0].shopRestock),ordinary=sorted.filter(g=>!g.items[0].shopRestock);
  const visible=todayRevenueOnly?sorted.slice(0,evergreenLimit):[...restocks.slice(0,2),...ordinary.slice(0,oldRemaining)];
  const note=element('p',visible.length?(todayRevenueOnly?'販売中のグッズ紹介（'+visible.length+' / '+sorted.length+'件）':'通販の補助候補（旧商品は1日最大1件）'):!todayRevenueOnly&&oldRemaining===0?'旧商品紹介は本日の1件のみ。その他は収益化候補で確認できます。':evergreenBusy?'販売中のグッズを確認中…':evergreenResults.length?(evergreenResults.some(x=>!x)?'通販の一部を取得できませんでした。':'購入可能な未投稿商品は見つかりませんでした。'):'販売中のグッズも確認します。');
  note.className='backup-note';note.id='chiEvergreenStatus';list.append(note);
  if(visible.length){
   $('otaTodayCount').textContent='（'+(picks.length+visible.length)+'件）';
   $('otaTodayUnpostedCount').textContent='未投稿候補 '+(eligible.length+visible.length+morningStockMatches.length)+'件';
   $('otaTodayStatus').textContent='公式情報 '+(picks.length+morningCount-morningStockMatches.length)+'件 ／ 通販補助 '+(visible.length+morningStockMatches.length)+'件（取得時点・投稿前に再確認）';
  }
  for(const group of visible){
   const item=group.items[0],e=item.evergreen;
   const row=stableTodayNode(previous,'stock:'+item.url,[group,signals.get(item).reasons,!!saved[seriesKey(item)]?.text],()=>{
   const row=element('article','');row.className='ota-row chi-evergreen-row';
   const photo=element('div','');photo.className='ota-thumb-slot';const img=element('img','');img.alt='商品確認用画像';img.loading='lazy';img.src=e.image;img.className='ota-thumb';photo.append(img);
   img.onerror=()=>{evergreenImageErrors.add(item.url);if(row.isConnected)renderToday();};
   const info=element('div','');info.className='ota-row-info';
   const badge=element('span',item.shopRestock?'再入荷・在庫確認済み':item.shopRepeat?'再紹介・過去反応あり':evergreenCategory(item));badge.className='chi-stock-label';
   const name=element('strong',evergreenBodyTitle(item));name.title=item.title;info.append(badge,name);
   const details=element('span',[e.price>0?e.price.toLocaleString('ja-JP')+'円':'','在庫あり '+new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(e.checkedAt))].filter(Boolean).join(' ・ '));details.className='backup-note';
   const shop=element('span',e.shop+(e.linkMode==='search'?' ・ 検索リンク':''));shop.className='backup-note';info.append(details,shop);
   const reason=element('span','おすすめ理由：'+signals.get(item).reasons.join(' ／ '));reason.className='backup-note chi-stock-reason';info.append(reason);
   const actions=element('div','');actions.className='ota-row-actions';const b=element('button',saved[seriesKey(item)]?.text?'続きから':'投稿準備');b.className='small-btn';b.type='button';b.onclick=()=>openEvergreen(item);actions.append(b);
   row.append(photo,info,actions);
   if(group.items.length>1){const variants=element('details','');variants.className='chi-stock-variants';variants.open=evergreenOpenFamilies.has(group.family);variants.ontoggle=()=>{if(variants.isConnected){if(variants.open)evergreenOpenFamilies.add(group.family);else evergreenOpenFamilies.delete(group.family);}};variants.append(element('summary','同シリーズ '+group.items.length+'種類を選ぶ'));
    for(const x of group.items){const line=element('div','');line.className='chi-stock-variant';const pic=element('img','');pic.loading='lazy';pic.src=x.evergreen.image;pic.alt='';const caption=element('span',evergreenBodyTitle(x)+' ・ '+x.evergreen.price.toLocaleString('ja-JP')+'円');const pick=element('button','投稿準備');pick.type='button';pick.className='small-btn';pick.onclick=()=>openEvergreen(x);line.append(pic,caption,pick);variants.append(line);}row.append(variants);}
   return row;});
   list.append(row);
  }
  if(todayRevenueOnly&&sorted.length>visible.length){const b=element('button','次の5件を見る（あと'+(sorted.length-visible.length)+'件）');b.id='chiEvergreenNext';b.type='button';b.className='small-btn';b.onclick=()=>{evergreenLimit+=5;renderToday();};list.append(b);}
  const themes=new Map();for(const group of visible){const item=group.items[0],name=evergreenCategory(item);if(!themes.has(name))themes.set(name,[]);themes.get(name).push(item);}
  const themeArea=element('div','');themeArea.className='backup-note';
  for(const [name,items] of [...themes].filter(([,xs])=>xs.length>=2).slice(0,2)){
   const lines=['🎀【ちいかわ '+name+'】🎀'];for(const x of items.slice(0,3)){const line='🛍️ '+evergreenBodyTitle(x)+'\n'+x.evergreen.affiliate;if(weighted([...lines,line,'#ちいかわ #pr'].join('\n'))>280)break;lines.push(line);}if(lines.length<3)continue;
   const b=element('button',name+' '+(lines.length-1)+'点の本文案をコピー');b.type='button';b.className='small-btn';b.onclick=async()=>{try{await navigator.clipboard.writeText([...lines,'#ちいかわ #pr'].join('\n'));b.textContent='コピーしました';}catch{b.textContent='コピーできませんでした';}};themeArea.append(b);
  }
  if(todayRevenueOnly&&themeArea.childElementCount){themeArea.prepend(element('strong','テーマ別紹介案'));list.append(themeArea);}
  renderStockWaits(list);
 }
 const ideaKey='chiIdeasV1';
 let ideaBank=[],ideaTimer,ideaError='',ideaRange=180,ideaLimit=8,ideaMode='all',ideaShopBusy=false,ideaWrite=Promise.resolve(),ideaDurable='';
 try{const rows=JSON.parse(localStorage.getItem(ideaKey)||'[]');if(Array.isArray(rows))ideaBank=rows.filter(r=>r?.x?.title&&/^https:\/\//.test(r.x.url)&&Number.isFinite(r.first));}catch{ideaError='保存履歴を読み込めませんでした';}
 rescueDb.then(db=>{if(!db)return;const req=db.transaction('drafts').objectStore('drafts').get(ideaKey);req.onsuccess=()=>{try{const rows=JSON.parse(req.result||'[]');if(!Array.isArray(rows))return;const by=new Map(ideaBank.map(r=>[r.x.url,r]));for(const row of rows)if(row?.x?.title&&/^https:\/\//.test(row.x.url)&&Number.isFinite(row.first)&&!by.has(row.x.url))by.set(row.x.url,row);ideaBank=[...by.values()];ideaDurable=req.result||'';if(postingReady)queueIdeas()}catch{}}}).catch(()=>{});
 const ideaThemes=[
  ['うさぎ',/うさぎ/],['ハチワレ',/ハチワレ/],['モモンガ',/モモンガ/],['くりまんじゅう',/くりまんじゅう/],['シーサー',/シーサー/],['ラッコ',/ラッコ/],
  ['ぬいぐるみ・マスコット',/ぬいぐるみ|マスコット/],['キッチン雑貨',/マグカップ|プレート|食器|タンブラー|弁当箱|お皿|スプーン/],['文房具',/ボールペン|ノート|付箋|ふせん|消しゴム|クリアファイル/],['バッグ・ポーチ',/バッグ|ポーチ|巾着/],['お出かけ小物',/キーホルダー|チャーム|ストラップ/],['お菓子・食玩',/グミ|ウエハース|キャンディ|食玩|チョコレート/]
 ];
 function ideaProduct(x){
  return !!(x?.title&&/^https:\/\//.test(x.url)&&!x.seriesId&&!x.chiReminder&&!x.manual&&x.extraSource!=='overseas'&&otaRelevant(x)&&
   !/完売|中止|延期|終了しました|抽選|キャンペーン|入場|整理券|開催|営業時間|お知らせ|販売終了/.test(x.title)&&
   (validJan(x)||x.market&&marketProductUrl.test(x.url)||x.manufacturer||ideaThemes.slice(6).some(([,re])=>re.test(x.title))||/フィギュア|タオル|シール|ケース|アクスタ|ガチャ|クッション|缶バッジ/.test(x.title)));
 }
 function ideaId(x){return validJan(x)||x.url}
 function collectIdeas(){
  const now=Date.now(),by=new Map(ideaBank.filter(r=>now-r.first<180*86400000).map(r=>[r.x.url,r]));
  function take(x,time=now){
   if(!ideaProduct(x))return;
   const old=by.get(x.url),first=Math.min(old?.first||now,time||now);
   if(now-first>=180*86400000)return;
   const row={...x,images:itemPhotos(x).slice(0,4)};
   delete row.relatedSources;
   if(old&&(!row.images.length&&old.x.images?.length||time!==now)){old.first=first;return}
   by.set(x.url,{first,x:row});
  }
  for(const v of Object.values(saved))if(v?.item&&v.state==='done'&&Number.isFinite(v.finishedAt))take(v.item,v.finishedAt);
  if(dailyAsOf===todayJst())daily.forEach(e=>take(e.item));
  for(const k of sourceActions){
   const st=sourceStatus[k];if(st&&(!st.failed&&!st.stale&&!st.snapshot||st.snapshot&&['ckrestaurant','ramenbuta','suizokukan'].includes(k)))for(const x of sourceCache[k]||[])take(x);
  }
  ideaBank=[...by.values()].sort((a,b)=>b.first-a.first).slice(0,500);
  let raw=JSON.stringify(ideaBank);
  while(raw.length>550000&&ideaBank.length){ideaBank.length=Math.floor(ideaBank.length*.85);raw=JSON.stringify(ideaBank)}
  try{if(localStorage.getItem(ideaKey)!==raw)localStorage.setItem(ideaKey,raw);ideaError=''}
  catch{
   if(raw===ideaDurable){ideaError='履歴は予備領域に保存済み';return;}
   ideaError='履歴を予備領域へ保存中';
   ideaWrite=ideaWrite.catch(()=>{}).then(async()=>{
    const db=await deadline(rescueDb,2500);if(!db)throw Error();
    await new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put(raw,ideaKey);tx.oncomplete=resolve;tx.onabort=tx.onerror=reject;});
    ideaDurable=raw;ideaError='履歴は予備領域に保存済み';if(ideaUI)paintIdeas();
   }).catch(()=>{ideaError='端末の容量不足で新しい履歴は今回のみ表示';if(ideaUI)paintIdeas()});
  }
 }
 function ideaBtn(label,fn){const b=element('button',label);b.type='button';b.className='small-btn';b.onclick=fn;return b}
 function ideaLine(label){
  const el=element('div','');el.className='chi-idea-row';if(label)el.append(element('span',label));return el
 }
 function ideaGroup(parent,name){
  const box=element('details',''),head=element('summary',name),body=element('div','');box.append(head,body);parent.append(box);return {head,body,box}
 }
 function ideaSetup(){
  const host=element('section','');host.id='chiIdeas';$('otaTodayList').after(host);
  const style=element('style','#chiIdeas{margin:12px 0;font-size:14px;overflow-wrap:anywhere}#chiIdeas details{border:1px solid var(--line);border-radius:12px;margin:7px 0;padding:10px}#chiIdeas summary{cursor:pointer;font-weight:700;padding:4px}#chiIdeas .chi-idea-row{display:flex;align-items:center;flex-wrap:wrap;gap:7px;border-top:1px solid var(--line);padding:9px 0}#chiIdeas span{flex:1;min-width:135px}#chiIdeas img{width:54px;height:54px;object-fit:contain;border-radius:7px}#chiIdeas select,#chiIdeas button{max-width:100%;min-height:38px}#chiIdeas small{display:block;margin:6px 0;line-height:1.55}');
  const note=element('small','');host.append(style,element('strong','💡 投稿ネタを探す'),note);
  const domestic=ideaGroup(host,'国内の公式特集を開く');
  for(const [title,url] of [['ちいかわ焼き','https://www.chiikawa-yaki.com/'],...['ckrestaurant','ramenbuta','suizokukan'].map(k=>[sourceLabels[k],'https://chiikawamarket.jp/collections/'+(k==='ckrestaurant'?'chiikawarestaurant':k)])]){
   const a=element('a',title+' ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.style.cssText='display:block;padding:10px';domestic.body.append(a)
  }
  const old=ideaGroup(host,'過去商品'),themes=ideaGroup(host,'テーマ別まとめ'),shop=ideaGroup(host,'Amazon・楽天で発掘'),health=ideaGroup(host,'取得状況');
  const filters=ideaLine(''),items=element('div','');old.body.append(filters,items);
  function menu(parent,label,values,change){
   const sel=element('select','');sel.setAttribute('aria-label',label);
   for(const [value,title] of values){const o=element('option',title);o.value=value;sel.append(o)}
   sel.onchange=()=>change(sel.value);parent.append(sel);return sel;
  }
  menu(filters,'初回記録からの日数',[180,90,30].map(n=>[n,n+'日以内']),v=>{ideaRange=+v;ideaLimit=8;paintIdeas()});
  menu(filters,'紹介状況',[['all','すべて'],['new','未投稿'],['again','再紹介'],['photo','写真あり']],v=>{ideaMode=v;ideaLimit=8;paintIdeas()});
  const tools=ideaLine(''),msg=element('small','テーマを選ぶと両店舗を検索します。初検出は発売日を意味しません。'),results=element('div','');
  const query=menu(tools,'通販検索テーマ',['予約','再販','食玩','ガチャ','収納','車用品','キッチン','モモンガ','推し活','ぬいぐるみ','文房具','ハチワレ','うさぎ'].map(t=>[t,t]),()=>run());
  const go=ideaBtn('両店舗を検索',run);tools.append(go);shop.body.append(tools,msg,results);
  async function run(){
   if(ideaShopBusy)return;
   ideaShopBusy=query.disabled=go.disabled=true;results.replaceChildren();
   const keywords='ちいかわ '+query.value;
   msg.textContent=keywords+' を検索中…';
   try{
    await Promise.all(['amazon','rakuten'].map(async k=>{
     const name=k==='amazon'?'Amazon':'楽天',section=element('div',''),title=element('strong',name+' 確認中');section.append(title);results.append(section);
     const c=new AbortController(),timer=setTimeout(()=>c.abort(),25000);
     try{
      const data=await affRequest(k,k==='amazon'?'search':'affiliate-search',{keywords,page:1},c.signal);
      if(!Array.isArray(data?.items))throw Error();
      const used=new Set();let count=0;
      for(const x of offerRows(k,data)){
       const url=affPublicUrl(k,x.url)?x.url:x.affiliate;
       const item={title:x.title,url,source:name,manual:true,ideaShop:true,shopProvider:k,shopAffiliate:x.affiliate,shopImage:affImage(x.image)};
       if(!url||!affTagged(k,x.affiliate)||!otaRelevant(item)||used.has(url)||marked(item))continue;
       used.add(url);count++;
       const line=ideaLine(x.title),src=affImage(x.image);
       if(src){const img=element('img','');img.alt='';img.loading='lazy';img.src=src;line.prepend(img)}
       const link=element('a','商品確認');link.href=x.affiliate;link.target='_blank';link.rel='noopener noreferrer sponsored';
       line.append(link,ideaBtn('下書き',()=>edit(item,'🎀【ちいかわグッズ】🎀\n\n'+x.title+'\n\n🛍️ '+name+'\n'+x.affiliate+'\n\n#ちいかわ #pr')));section.append(line);
       if(count>=8)break;
      }
      title.textContent=name+' ・ '+count+'件'+(!count&&data.items.length?'（紹介リンク・対象・投稿履歴で絞り込み）':'');
     }catch{title.textContent=name+' ・ 取得失敗（接続・API設定を確認）'}finally{clearTimeout(timer)}
    }));
   }finally{ideaShopBusy=query.disabled=go.disabled=false;msg.textContent=keywords+' の検索候補。商品名・セット内容・リンク先を確認してください。'}
  }
  return {note,old,items,themes,health}
 }

 let ideaUI;
 function queueIdeas(){
  clearTimeout(ideaTimer);ideaTimer=setTimeout(()=>{if(!postingReady)return;collectIdeas();paintIdeas()},350)
 }
 function ideaSummary(item){
  const labels=item.seriesMembers.map(x=>'💖 '+x.title.replace(/^ちいかわ\s*/,'').trim());
  const head='🎀【ちいかわ '+item.title+'】🎀';
  const body=[head,...labels,'どれが気になる？✨','#ちいかわ'].join('\n');
  return weighted(body)<=270?body:[head,'写真の中でどれが気になる？✨','#ちいかわ'].join('\n')
 }
 function paintIdeas(){
  const {note,old,items,themes,health}=ideaUI ||= ideaSetup();
  const now=Date.now(),day=86400000,ids=new Set(),rows=[],recent=new Set();
  for(const v of Object.values(saved))if(v?.item?.chiReminder&&(!v.finishedAt||now-v.finishedAt<14*day))recent.add(ideaId(v.item));
  const season=[11,12,1,2].includes(+todayJst().slice(5,7))?/冬|雪|あったか|ニット|ブランケット|正月/:/お出かけ|水筒|タオル|ランチ/;
  for(const {x,first} of ideaBank){
   if(!ideaProduct(x))continue;
   const id=ideaId(x),state=statusOf(x),again=state==='done';
   if(ids.has(id)||recent.has(id)||state&&!again||saved[x.url]&&!saved[x.url].state)continue;
   if(again){
    const last=Math.max(saved[x.url]?.finishedAt||0,...journalMatches(x).filter(e=>e.state==='done').map(e=>e.time));
    if(!last||now-last<30*day)continue;
   }
   ids.add(id);
   const pic=itemPhotos(x)[0],age=Math.floor((now-first)/day);
   rows.push({x,again,pic,age,score:(!again?8:0)+(pic?4:0)+(season.test(x.title)?2:0)+(validJan(x)?1:0)})
  }
  rows.sort((a,b)=>b.score-a.score||a.age-b.age);
  const shown=rows.filter(r=>r.age<ideaRange&&(ideaMode==='all'||(ideaMode==='photo'?r.pic:ideaMode==='again'?r.again:!r.again)));
  old.head.textContent='過去商品・未投稿を探す（'+shown.length+'件）';
  items.replaceChildren(element('small','この端末で初めて記録した日が基準です。再紹介は前回の投稿から30日以上。発売日・在庫は元ページで確認してください。'));
  for(const {x,again,pic,age} of shown.slice(0,ideaLimit)){
   const line=ideaLine((again?'再紹介':'未投稿')+' ・ '+(age?age+'日前':'今日')+'に記録\n'+x.title);
   if(pic&&old.box.open)line.prepend(thumbnail(x));
   line.append(ideaBtn('下書き',()=>{
    const data=again?{...x,chiReminder:'chi-reminder:'+JSON.stringify([ideaId(x),'archive',todayJst()])}:x;
    edit(data,'🎀【ちいかわグッズ】🎀\n\n'+x.title+'\n\n#ちいかわ')
   }));items.append(line)
  }
  if(shown.length>ideaLimit)items.append(ideaBtn('さらに8件',()=>{ideaLimit+=8;paintIdeas()}));
  old.box.ontoggle=()=>{if(old.box.open)paintIdeas()};
  if(!shown.length)items.append(element('small','該当なし。期間・投稿状況を変更するか、通販検索をお試しください。'));
  themes.body.replaceChildren(element('small','未投稿で写真のある商品を2〜4点選びます。投稿済みにすると選んだ商品にも記録されます。'));
  const sets=new Set();
  for(const [name,re] of ideaThemes){
   const pics=new Set(),names=new Set(),members=[];
   for(const {x,again,pic} of rows){
    if(again||!pic||!re.test(x.title)||!(x.market||x.extraSource))continue;
    const key=seriesPhotoKey(pic),title=x.title.normalize('NFKC').replace(/\s/g,'');
    if(pics.has(key)||names.has(title))continue;
    pics.add(key);names.add(title);members.push(x);if(members.length===4)break;
   }
   const signature=JSON.stringify(members.map(ideaId).sort());
   if(members.length<2||sets.has(signature))continue;
   sets.add(signature);
   const line=ideaLine(name+' ・ '+members.length+'点'),gallery=element('div','');
   gallery.style.cssText='display:flex;flex-wrap:wrap;gap:4px;width:100%';
   if(themes.box.open)for(const x of members)gallery.append(thumbnail(x));
   line.append(ideaBtn('まとめ作成',()=>{
    const id='chi-theme:'+name+':'+signature;
    const item={...members[0],market:false,source:'テーマ別まとめ',title:name,ideaTheme:true,seriesMaker:'theme',seriesRoot:id,seriesId:id,seriesMembers:members,seriesOptions:members,otaTopic:'chiikawa'};
    const prior=saved[id]?.item;edit(prior||item,seriesText(prior||item))
   }),gallery);themes.body.append(line)
  }
  themes.box.ontoggle=()=>{if(themes.box.open)paintIdeas()};
  themes.head.textContent='写真でまとめる（'+sets.size+'テーマ）';
  if(!sets.size)themes.body.append(element('small','同じテーマで異なる写真が2点以上そろうと表示します。'));
  note.textContent=[rows.filter(r=>!r.again).length+'件未投稿',rows.filter(r=>r.again).length+'件再紹介',ideaBank.length+'件記録済み',ideaError].filter(Boolean).join(' ・ ');
  let errors=0,checked=0;
  const statuses=sourceActions.map(k=>{
   const st=sourceStatus[k],count=sourceCache[k]?.length||0;
   const label=sourcePending[k]?'取得中':!st?'未取得':st.failed?'取得失敗':st.partial?'一部取得':st.stale||st.snapshot?'前回データ':'正常';
   if(st)checked++;
   if(st?.failed||st?.partial||st?.stale||st?.snapshot)errors++;
   return {k,label,count,st,rank:st?.failed?0:st?.partial||st?.stale||st?.snapshot?1:!st?2:3}
  });
  health.head.textContent='情報元の取得状況 '+checked+'/'+sourceActions.length+' ・ 要確認 '+errors;
  health.body.replaceChildren(element('small','現在の取得結果です。件数は重複や投稿済みを除く前の値です。'));
  if(health.box.open)for(const {k,label,count,st} of statuses.sort((a,b)=>a.rank-b.rank)){
   const line=ideaLine([sourceLabels[k],label,st?count+'件':'',snapshotTime(st?.fetchedAt)].filter(Boolean).join(' ・ '));
   if(!sourcePending[k])line.append(ideaBtn(st?'再取得':'取得',()=>{refreshOne(k,true);queueIdeas()}));
   health.body.append(line)
  }
  health.box.ontoggle=()=>{if(health.box.open)paintIdeas()};
 }

 // Only an authenticated ready candidate offered from the visible Chiikawa inbox.
 window.sphChiikawaOpenDot=async r=>{
  const helper=window.sphDotResearch;
  if(!helper?.ready(r)||r.ip!=='chiikawa'||$('otaPanel').hidden||$('otaBrowse').hidden||postingLocked)return false;
  await rescueReady.catch(()=>{});if($('otaPanel').hidden||$('otaBrowse').hidden||postingLocked)return false;
  const image=helper.photos(r),source=r.saleEvidenceUrl,url=helper.draftKey(r);
  const item={url,title:r.title,source:'Dot確認情報',extraSource:'dot',otaTopic:'chiikawa',images:image,image:image[0],verifiedJan:(r.jans||[]).length===1?r.jans[0]:'',productUrl:helper.retailUrl(r.rakutenUrl,'rakuten')||helper.retailUrl(source,'rakuten'),relatedSources:(r.sourceUrls||[]).filter(u=>u!==source).map(u=>({url:u,source:'Dot掲載元'})),dotResearch:r};
  if(!otaRelevant(item))return false;
  await edit(item,helper.buildDraft(r));return selected?.dotResearch?.id===r.id;
 };
 draftNotice(saveState);applyMakerView();render();if(!$('otaPanel').hidden)startNews();
 const initialJournal=readPostingDb();
 initialJournal.then(entries=>{mergePosting(entries);if(postingReady)render();}).catch(()=>{});
 Promise.all([postingWithin(initialJournal,1200).catch(()=>{}),rescueReady.catch(()=>{}),postingWithin(loadRemoteHistory(),2500).catch(()=>{})]).finally(()=>{postingReady=true;render();});
})();
