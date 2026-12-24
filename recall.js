(()=> {
 'use strict';
 const $=id=>document.getElementById(id);
 const panel=$('recallPanel');if(!panel)return;
 const key='sphRecallV1',dayMs=86400000;
 const today=now=>new Date(now+9*3600000).toISOString().slice(0,10);
 const url=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:'';}catch{return '';}};
 const day=value=>{if(!/^20\d\d-\d\d-\d\d$/.test(value||''))return '';const d=new Date(value+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value?value:'';};
 const stage=(offset,ending)=>offset===0?(ending?'本日締切':'本日'):offset===1?(ending?'明日締切':'明日'):offset>=2&&offset<=7?'予告':'';
 let state={marks:{},drafts:{},manual:[]},storageError=false;
 const valid=s=>s&&s.marks&&s.drafts&&Array.isArray(s.manual);
 try{const s=JSON.parse(localStorage.getItem(key)||'null');if(valid(s))state=s;}catch{}
 function idb(value){
  return new Promise((resolve,reject)=>{
   let request;try{request=indexedDB.open('sphRecallStoreV1',1);}catch(e){reject(e);return;}
   request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('state'))request.result.createObjectStore('state');};
   request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new Error('blocked'));
   request.onsuccess=()=>{const db=request.result;try{const tx=db.transaction('state',value===undefined?'readonly':'readwrite'),store=tx.objectStore('state'),q=value===undefined?store.get(key):store.put(value,key);tx.oncomplete=()=>{db.close();resolve(q.result);};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error);};}catch(e){db.close();reject(e);}};
  });
 }
 const ready=idb().then(s=>{if(valid(s))state=s;}).catch(()=>{});
 let writes=Promise.resolve(true);

 let rows=[],filter='pending',active=null,files=[],loadRun=0;
 function persist(){const snapshot=JSON.parse(JSON.stringify(state));writes=writes.then(async()=>{try{await idb(snapshot);}catch{try{localStorage.setItem(key,JSON.stringify(snapshot));}catch{storageError=true;$('recallStatus').textContent='端末に保存できません。ブラウザの保存設定を確認してください。';$('recallEditorStatus').textContent='端末に保存できません。';return false;}}storageError=false;return true;});return writes;}
 function add(map,item,date,kind,phase,label,now){
  const link=url(item.url),dateKey=day(date),title=String(item.title||'').trim();
  if(!link||!dateKey||!title||!phase)return;
  const canonical=new URL(link);canonical.hash='';canonical.pathname=canonical.pathname.replace(/\/$/,'')||'/';
  const id=JSON.stringify([canonical.href,kind,dateKey,phase]);
  if(!map.has(id))map.set(id,{id,title,link,date:dateKey,kind,phase,label:String(label||''),source:String(item.source||''),image:url(item.images?.[0]||item.image||item.thumbnail||''),offset:Math.round((Date.parse(dateKey)-Date.parse(today(now)))/dayMs)});
 }
 function candidates(input,manual,now){
  const data=new Map(),dateNow=Date.parse(today(now));
  for(const e of input.dates||[]){
   if(!['発売','登場','展開開始','予約開始'].includes(e.kind))continue;
   const offset=(Date.parse(e.day)-dateNow)/dayMs;
   add(data,e.item,e.day,e.kind,stage(offset,false),e.label,now);
  }
  for(const item of input.news||[]){
   const raw=String(item.date||'').match(/^(20\d\d)[/-](\d{1,2})[/-](\d{1,2})/);
   if(!raw)continue;const d=day(raw[1]+'-'+raw[2].padStart(2,'0')+'-'+raw[3].padStart(2,'0'));
   const offset=(Date.parse(d)-dateNow)/dayMs;
   if(offset<=0&&offset>=-2)add(data,item,d,'再入荷情報','掲載情報','公式掲載日（在庫は要確認）',now);
  }
  for(const entry of manual){
   const offset=(Date.parse(entry.date)-dateNow)/dayMs;
   const ending=entry.kind==='セール終了'||entry.kind==='予約締切';
   if(!['セール終了','予約締切','再入荷'].includes(entry.kind))continue;
   add(data,{title:entry.title,url:entry.url,source:'手動登録'},entry.date,entry.kind,stage(offset,ending),'登録した日程（情報元を確認）',now);
  }
  return [...data.values()].sort((a,b)=>Math.abs(a.offset)-Math.abs(b.offset)||a.offset-b.offset||a.title.localeCompare(b.title,'ja'));
 }
 function defaultText(r){const date=r.date.slice(5).replace('-','/');const timing=r.phase==='掲載情報'?'再入荷・再販情報':r.phase+' '+r.kind+'情報';return ['🎀【'+timing+'】🎀',r.title,'',r.phase==='掲載情報'?'🗓️ '+date+' 公式掲載':('🗓️ '+date+' '+r.kind+'予定'),'詳細・販売状況は掲載元をご確認ください。',r.link,'#サンリオ'].join('\n');}
 function saveDraft(){if(!active)return;state.drafts[active.id]={text:$('recallText').value,affiliate:$('recallAffiliate').value};persist();}
 let marking=false;
 async function changeMark(kind){if(!active||marking)return;marking=true;const id=active.id,old=state.marks[id];state.marks[id]=kind;try{if(!await persist()){if(old)state.marks[id]=old;else delete state.marks[id];return;}if(active?.id===id)back();render();}finally{marking=false;}}
 function back(){active=null;files=[];$('recallAttachPreview').hidden=true;$('recallEditor').hidden=true;$('recallList').hidden=false;$('recallManual').hidden=false;}
 function open(r){active=r;files=[];$('recallList').hidden=true;$('recallManual').hidden=true;$('recallEditor').hidden=false;
  $('recallTitle').textContent=r.title;$('recallEvidence').textContent=[r.date,r.kind,r.label,r.source].filter(Boolean).join(' ／ ');
  $('recallSource').href=r.link;$('recallPreview').replaceChildren();$('recallAttachPreview').hidden=!r.image;$('recallAttachPreview').disabled=false;if(r.image){const img=new Image();img.src=r.image;img.alt='掲載元の写真';img.referrerPolicy='no-referrer';img.onerror=()=>{img.remove();$('recallAttachPreview').hidden=true;};$('recallPreview').append(img);}
  $('recallText').value=state.drafts[r.id]?.text??defaultText(r);$('recallAffiliate').value=state.drafts[r.id]?.affiliate||'';$('recallPhotos').value='';$('recallPhotoStatus').textContent='写真は未添付です。掲載元で利用可能な写真を選択してください。';$('recallEditorStatus').textContent='';
  $('recallEditor').scrollIntoView({block:'start'});
 }
 function button(label,fn){const b=document.createElement('button');b.type='button';b.className='small-btn';b.textContent=label;b.onclick=fn;return b;}
 function render(){
  const options={pending:'未投稿',all:'すべて',done:'投稿済み',skip:'見送り'};
  $('recallFilters').replaceChildren(...Object.entries(options).map(([v,label])=>{const b=button(label,()=>{back();filter=v;render();});b.setAttribute('aria-pressed',String(filter===v));return b;}));
  if(active)return;
  const host=$('recallList');host.replaceChildren();
  const visible=rows.filter(r=>filter==='all'||(filter==='pending'?!state.marks[r.id]:state.marks[r.id]===filter));
  $('recallStatus').textContent=(storageError?'保存できない状態です。 ':'')+visible.length+'件 ／ 取得済みデータから表示';
  for(const r of visible){const card=document.createElement('article');card.className='recall-row';const content=document.createElement('div');const h=document.createElement('h3');h.textContent=r.title;const p=document.createElement('p');p.className='backup-note';p.textContent=[r.phase,r.date,r.kind,r.source,state.marks[r.id]?options[state.marks[r.id]]:''].filter(Boolean).join(' ／ ');content.append(h,p);if(r.image){const img=new Image();img.className='recall-thumb';img.alt='';img.src=r.image;img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();content.prepend(img);}
   const action=state.marks[r.id]?button('未投稿に戻す',async()=>{const old=state.marks[r.id];delete state.marks[r.id];if(!await persist())state.marks[r.id]=old;render();}):button('投稿準備',()=>open(r));card.append(content,action);host.append(card);}
  if(!visible.length){const p=document.createElement('p');p.className='backup-note';p.textContent='該当する確定日程がありません。ニュース・新着タブの情報を更新すると候補が増えます。';host.append(p);}
 }
 async function load(){const run=++loadRun;if(active)return;try{await ready;const now=Date.now(),data=await window.sphRecallSource(now);if(run!==loadRun)return;rows=candidates(data,state.manual,now);render();}catch{$('recallStatus').textContent='日程の読み込みができませんでした。再表示してください。';}}
 function copy(){const input=$('recallText');if(navigator.clipboard?.writeText)return navigator.clipboard.writeText(input.value);input.focus();input.select();if(!document.execCommand('copy'))throw Error('copy');return Promise.resolve();}
 $('recallCopy').onclick=async()=>{try{await copy();$('recallEditorStatus').textContent='本文をコピーしました。';}catch{$('recallEditorStatus').textContent='コピーできません。本文を長押ししてコピーしてください。';}};
 $('recallShare').onclick=async()=>{const text=$('recallText').value.trim();if(!text)return;try{const data={text,...(files.length?{files}: {})};if(navigator.share&&(!files.length||navigator.canShare?.(data))){await navigator.share(data);$('recallEditorStatus').textContent='共有先で確認・投稿し、完了後に「投稿済み」を押してください。';}else{$('recallEditorStatus').textContent='写真付き共有に対応していません。本文をコピーして、写真をXで添付してください。';}}catch(e){if(e.name!=='AbortError')$('recallEditorStatus').textContent='共有できませんでした。本文コピーをお使いください。';}};
 $('recallAttachPreview').onclick=async()=>{const r=active;if(!r?.image)return;const b=$('recallAttachPreview');b.disabled=true;$('recallPhotoStatus').textContent='掲載元の写真を取得中…';try{
  let file;try{const res=await fetch(r.image,{credentials:'omit',signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error('image');const blob=await res.blob();if(!/^image\/(jpeg|png|webp)$/.test(blob.type))throw Error('type');file=new File([blob],'recall-photo.'+(blob.type==='image/jpeg'?'jpg':blob.type.split('/')[1]),{type:blob.type});}catch{
   const detail=await newsRequest('detail',r.link);const photos=detail.item?.images||[];
   const chosen=photos.findIndex(v=>url(v)===r.image);if(chosen<0)throw Error('matching photo not found');file=await newsRequest('image',detail.item.url||r.link,chosen);
  }
  if(active?.id!==r.id)return;files=[file,...files.filter(f=>f.name!==file.name)].slice(0,20);$('recallPhotoStatus').textContent=files.length+'枚添付済み。共有前に内容を確認してください。';
 }catch{if(active?.id===r.id)$('recallPhotoStatus').textContent='同じ写真を自動取得できませんでした。掲載元から保存し、ファイルを選択してください。';}finally{if(active?.id===r.id)b.disabled=false;}};
 $('recallPhotos').onchange=e=>{files=Array.from(e.target.files).filter(f=>/^image\/(jpeg|png|webp)$/.test(f.type)).slice(0,20);$('recallPhotoStatus').textContent=files.length+'枚選択（最大20枚）';};
 $('recallAddLink').onclick=()=>{const link=url($('recallAffiliate').value);if(!link){$('recallEditorStatus').textContent='正しい紹介リンクを入力してください。';return;}const input=$('recallText');if(!input.value.includes(link))input.value=input.value.replace(/\s*#pr\s*$/,'')+'\n\n🛍️ '+link+'\n#pr';saveDraft();};
 $('recallText').oninput=saveDraft;$('recallAffiliate').oninput=saveDraft;$('recallDone').onclick=()=>changeMark('done');$('recallSkip').onclick=()=>changeMark('skip');$('recallBack').onclick=()=>{saveDraft();back();render();};$('recallReload').onclick=()=>{if(active)saveDraft();back();load();};
 $('recallManualForm').onsubmit=async e=>{e.preventDefault();const entry={title:$('recallManualTitle').value.trim(),kind:$('recallManualKind').value,date:day($('recallManualDay').value),url:url($('recallManualUrl').value)};if(!entry.title||!entry.date||!entry.url){$('recallStatus').textContent='商品名・日付・HTTPSの情報元URLを確認してください。';return;}const before=state.manual;state.manual=[...before.filter(m=>!(m.url===entry.url&&m.date===entry.date&&m.kind===entry.kind)),entry];if(!await persist()){state.manual=before;return;}e.target.reset();$('recallManual').open=false;load();};
 document.addEventListener('sph-recall-tab',load);
 document.addEventListener('sph-domestic-evidence',()=>{if(!panel.hidden&&!active)load();});
})();
