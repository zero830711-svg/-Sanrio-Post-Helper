(()=>{
 const box=$('flashBox'),status=$('flashStatus'),list=$('flashRows'),button=$('flashRefresh');
 let last=0,snapshot,failed=false,officialAt=0,officialRows=[],officialBusy=false;
 const sourceLabel=s=>s==='IP4'?'IP4（カプセルトイ）':s;
 const stamp=t=>new Date(t).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tokyo'});
 const jstDay=t=>new Date(t+9*3600000).toISOString().slice(0,10);
 function officialBackup(){
  if(officialBusy||Date.now()-officialAt<300000||typeof newsRequest!=='function'||typeof cloudSettings!=='function'||!cloudSettings().key||document.hidden||$('todayHomePanel').hidden||$('accountSanrio').getAttribute('aria-pressed')!=='true')return;
  officialBusy=true;officialAt=Date.now();
  // The existing read-only official source fetch is separate from cron and sends no push.
  newsRequest('list-source','サンリオ公式').then(data=>{
   if(!['ok','partial'].includes(data.sourceStatuses?.['サンリオ公式']?.state))return;
   officialRows=(data.items||[]).filter(x=>x?.source==='サンリオ公式'&&/^https:\/\/(?:www\.)?sanrio\.co\.jp\/news\//.test(x.url||'')&&String(x.date||'').replaceAll('/','-').slice(0,10)===jstDay(Date.now())).slice(0,12);
   if(snapshot&&(Date.now()-snapshot.checked>1200000||failed))render();else if(!snapshot&&failed){list.replaceChildren();appendBackup(list,new Set());}
  }).catch(()=>{}).finally(()=>{officialBusy=false;});
 }
 function appendBackup(list,existing){
  const available=officialRows.filter(x=>!newsState.marks[x.url]&&!globalThis.sphWork?.match(x)&&!existing.has(x.url)).slice(0,3);
  if(!available.length)return;
  const label=document.createElement('p');label.className='backup-note';label.textContent='代替確認：本日の公式掲載（速報検出とは別）';list.append(label);
  for(const x of available){
   const row=document.createElement('div');row.className='today-action-row';
   const content=document.createElement('div'),title=document.createElement('h3'),meta=document.createElement('p'),go=document.createElement('button');
   title.textContent=x.title;meta.className='backup-note';meta.textContent='掲載 '+String(x.date).slice(0,10)+' ／ サンリオ公式';content.append(title,meta);
   go.type='button';go.className='small-btn';go.textContent='投稿準備';go.onclick=()=>{setHomeView('news');newsPrepare(x.url);};row.append(content,go);list.append(row);globalThis.sphTodayBoard?.track(row,x,'flash');
  }
 }

 function render(){
  if(!snapshot)return;
  const {checked,active,rows,sourceCount=8}=snapshot;
  const items=rows.filter(x=>Date.now()-x.at<86400000&&!newsState.marks[x.url]&&!globalThis.sphWork?.match(x)&&/^https:\/\//.test(x.url));
  const stale=Date.now()-checked>1200000||failed||!active.length;
  if(typeof todayOps!=='undefined')todayOps.setCount('flash',stale?0:items.length,stale?'更新待ち':'');
  status.textContent=(stale?(failed?'取得失敗':'更新遅れ')+'・前回 '+items.length+'件':items.length+'件')+'・最終取得 '+stamp(checked);
  if(stale)button.title='公開済みの速報データを再読み込みします';
  else button.removeAttribute('title');
  $('flashDetail').textContent='5分ごとに確認予定（遅延あり）。直近24時間に初めて検出した記事を表示。時刻は検出時刻です。今回取得できた情報元 '+active.length+'/'+sourceCount+'件　'+active.map(sourceLabel).join('、');
  const wasOpen=list.querySelector?.('details[data-flash-previous]')?.open===true;
  list.replaceChildren();
  if(stale){
   const note=document.createElement('p');note.className='backup-note';
   note.textContent='最新結果待ち・自動再確認中。前回の速報は新着扱いしません。';
   list.append(note);appendBackup(list,new Set(items.map(x=>x.url)));officialBackup();
  }
  const previous=document.createElement('details'),previousLabel=document.createElement('summary');
  if(stale){previous.dataset&&(previous.dataset.flashPrevious='1');previous.open=wasOpen;previousLabel.textContent='前回の速報（'+items.length+'件）';previous.append(previousLabel);list.append(previous);}
  const more=document.createElement('details'),label=document.createElement('summary');
  label.textContent='残り'+(items.length-3)+'件を見る';more.append(label);
  items.forEach((x,i)=>{
   const row=document.createElement('div'),link=document.createElement('a'),go=document.createElement('button');
   row.style.cssText='display:flex;gap:6px;align-items:center;border-bottom:1px solid #ebdfe6;padding:6px 0;font-size:13px';
   link.style.cssText='flex:1;color:inherit;overflow-wrap:anywhere';
   link.href=x.url;link.target='_blank';link.rel='noopener noreferrer';
   link.textContent=sourceLabel(x.source)+'　'+x.title;
   const info=document.createElement('small');info.className='flash-row-meta';info.textContent=(x.date?(['サンリオ公式','PR TIMES'].includes(x.source)?'掲載 ':'資料日付 ')+String(x.date).slice(0,10)+' ／ ':'')+'検出 '+stamp(x.at)+(x.schedule?' ／ '+x.schedule:'');
   const caption=document.createElement('div');caption.className='flash-row-copy';caption.append(link,info);
   go.type='button';go.className='small-btn';go.textContent='投稿準備';
   go.onclick=()=>{setHomeView('news');newsPrepare(x.url)};
   row.append(caption,go);(stale?previous:i<3?list:more).append(row);
   if(!stale)globalThis.sphTodayBoard?.track(row,x,'flash');
  });
  if(!stale&&items.length>3)list.append(more);
 }
 async function refresh(force=false){
  if(document.hidden||button.disabled||(!force&&Date.now()-last<(failed||snapshot&&Date.now()-snapshot.checked>1200000?30000:60000)))return;
  last=Date.now();box.hidden=false;button.disabled=true;
  if(!snapshot)status.textContent='確認中…';
  try{
   const options={cache:'no-store',signal:AbortSignal.timeout(12000)};
   let r=await fetch(new URL('flash-push.php?action=snapshot',DEFAULT_CLOUD_API_URL),options);
   if([404,405].includes(r.status)){
    r=await fetch('https://raw.githubusercontent.com/zero830711-svg/-Sanrio-Post-Helper/refs/heads/news-flash/flash.json?t='+Math.floor(last/60000),options);
   }
   if(!r.ok)throw Error();
   const next=await r.json();
   if(!Number.isFinite(next.checked)||!Array.isArray(next.active)||!Array.isArray(next.rows))throw Error();
   if(!snapshot||next.checked>=snapshot.checked)snapshot=next;failed=false;render();
   document.dispatchEvent(new CustomEvent('sph-flash-updated',{detail:Date.now()-snapshot.checked<=1200000&&snapshot.active.length?snapshot.rows:[]}));
  }catch{failed=true;if(snapshot)render();else{if(typeof todayOps!=='undefined')todayOps.setCount('flash',0,'取得待ち');status.textContent='速報を取得できませんでした・自動再確認中';officialBackup();}document.dispatchEvent(new CustomEvent('sph-flash-updated',{detail:[]}));}
  finally{button.disabled=false}
 }
 button.onclick=()=>refresh(true);
 document.addEventListener('sph-today',()=>{render();refresh()});
 document.addEventListener('visibilitychange',()=>refresh());
 setInterval(()=>refresh(),30000);refresh();
})();
