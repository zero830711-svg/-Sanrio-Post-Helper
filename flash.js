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

 // Group only explicit wholesaler color variants with the same base name and
 // schedule. Keep each model, URL and original preparation control intact.
 function early(item,now=Date.now()){
  const m=String(item.schedule||'').match(/(20\d{2})年\s*(\d{1,2})月(?:\s*(\d{1,2})日)?/);
  if(!m||!/卸|GoodsMart/i.test(item.source||'')||+m[2]<1||+m[2]>12)return false;
  const date=Date.parse(m[1]+'-'+m[2].padStart(2,'0')+'-'+(m[3]||'01').padStart(2,'0'));
  return date>Date.parse(jstDay(now))+7*86400000;
 }
 function group(items){
  const groups=new Map();
  for(const x of items){
   const m=/^(.*?)\s+(ピンク|赤|青|白|黒|黄色|緑|レッド|ブルー|ホワイト|ブラック|イエロー|グリーン)\s*[（(]型番\s*[:：]\s*([A-Z0-9-]+)[）)]$/i.exec(String(x.title||'').normalize('NFKC'));
   const k=m&&/GoodsMart/i.test(x.source||'')&&x.schedule?JSON.stringify([x.source,m[1].trim(),x.schedule]):x.url;
   if(!groups.has(k))groups.set(k,{title:m&&k!==x.url?m[1].trim():x.title,items:[]});
   groups.get(k).items.push(x);
  }
  return [...groups.values()].sort((a,b)=>Number(b.items.some(x=>photo(x)))-Number(a.items.some(x=>photo(x))));
 }
 function photo(x){
  const value=x.image||x.thumbnail||x.images?.[0];
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:'';}catch{return '';}
 }
 function ready(x){
  if(!photo(x)||/(?:logo|placeholder|dummy|no[_-]?image)/i.test(photo(x))||/卸|GoodsMart/i.test(x.source||'')||/在庫なし|在庫切れ|売り切れ|完売|受付終了|販売終了|予約掲載/.test(x.schedule||''))return false;
  return domesticCandidates.trusted(x.url)||/在庫あり|予約受付中|販売中|注文受付中/.test(x.schedule||'');
 }
 function flashRow(x){
  const row=document.createElement('div'),link=document.createElement('a'),go=document.createElement('button');
  row.className='today-action-row today-source-row';
  link.href=x.url;link.target='_blank';link.rel='noopener noreferrer';
  link.textContent=sourceLabel(x.source)+'　'+x.title;
  const info=document.createElement('small');info.className='flash-row-meta';info.textContent=(x.date?(['サンリオ公式','PR TIMES'].includes(x.source)?'掲載 ':'資料日付 ')+String(x.date).slice(0,10)+' ／ ':'')+'検出 '+stamp(x.at)+(x.schedule?' ／ '+x.schedule:'');
  const caption=document.createElement('div');caption.className='flash-row-copy';caption.append(link,info);
  go.type='button';go.className='small-btn';go.textContent='投稿準備';go.onclick=()=>{setHomeView('news');newsPrepare(x.url)};
  if(photo(x)){const image=new Image(64,64);image.alt='商品確認用画像';image.loading='lazy';image.referrerPolicy='no-referrer';image.onerror=()=>image.remove();image.src=photo(x);row.append(image);}
  row.append(caption,go);return row;
 }
 function appendGroup(host,g,tracked){
  if(g.items.length===1){const x=g.items[0],row=flashRow(x);host.append(row);if(tracked){row.dataset.postingReady='速報';globalThis.sphTodayBoard?.track(row,x,'flash');}return;}
  const detail=document.createElement('details'),summary=document.createElement('summary');summary.textContent=g.title+'（'+g.items.length+'種）';detail.append(summary);
  for(const x of g.items){const row=flashRow(x);detail.append(row);if(tracked){row.dataset.postingReady='速報';globalThis.sphTodayBoard?.track(row,x,'flash');}}
  host.append(detail);
 }
 function render(){
  if(!snapshot)return;
  const {checked,active,rows,sourceCount=8}=snapshot;
  const items=rows.filter(x=>Date.now()-x.at<86400000&&!newsState.marks[x.url]&&!globalThis.sphWork?.match(x)&&/^https:\/\//.test(x.url));
  const stale=Date.now()-checked>1200000||failed||!active.length;
  const immediate=group(items.filter(x=>!early(x)&&ready(x))),waiting=group(items.filter(x=>!early(x)&&!ready(x))),ahead=group(items.filter(x=>early(x)));
  if(typeof todayOps!=='undefined')todayOps.setCount('flash',stale?0:immediate.length,stale?'更新待ち':'');
  status.textContent=(stale?(failed?'取得失敗':'更新遅れ')+'・前回 '+items.length+'件':'投稿準備 '+immediate.length+'件'+(waiting.length?'・確認待ち '+waiting.length+'件':'')+(ahead.length?'・先行発見 '+ahead.length+'件':''))+'・最終取得 '+stamp(checked);
  if(stale)button.title='公開済みの速報データを再読み込みします';
  else button.removeAttribute('title');
  const coverage=Object.entries(snapshot.coverage||{}), gap=snapshot.previousChecked>0?Math.round((checked-snapshot.previousChecked)/60000):null;
  const parts=['直近24時間の初検出。発売・掲載時刻とは異なります。',gap>0?'前回から約'+gap+'分':'5分ごとに確認予定（遅延あり）'];
  if(coverage.length){
   for(const [key,label] of Object.entries({ok:'該当あり',empty:'該当なし',partial:'一部失敗',failed:'取得失敗',unknown:'未確認'})){
    const names=coverage.filter(([,state])=>state===key).map(([source])=>sourceLabel(source));
    if(names.length)parts.push(label+' '+names.length+'件 '+names.join('、'));
   }
  }else parts.push('対象データあり '+active.length+'/'+sourceCount+'件 '+active.map(sourceLabel).join('、'));
  $('flashDetail').textContent=parts.join(' ／ ');
  const monitor=$('todayFlashMonitoring')||list;
  const wasOpen=monitor.querySelector?.('details[data-flash-previous]')?.open===true, waitingOpen=monitor.querySelector('details[data-flash-waiting]')?.open, aheadOpen=monitor.querySelector('details[data-flash-ahead]')?.open;
  list.replaceChildren();if(monitor!==list)monitor.replaceChildren();
  if(stale){
   const note=document.createElement('p');note.className='backup-note';
   note.textContent='最新結果待ち・自動再確認中。前回の速報は新着扱いしません。';
   list.append(note);appendBackup(list,new Set(items.map(x=>x.url)));officialBackup();
  }
  const previous=document.createElement('details'),previousLabel=document.createElement('summary');
  if(stale){previous.dataset&&(previous.dataset.flashPrevious='1');previous.open=wasOpen;previousLabel.textContent='前回の速報（'+items.length+'件）';previous.append(previousLabel);monitor.append(previous);}
  const more=document.createElement('details'),label=document.createElement('summary');
  label.textContent='残り'+Math.max(0,immediate.length-3)+'件を見る';more.append(label);
  if(stale){for(const g of [...immediate,...waiting,...ahead])appendGroup(previous,g,false);}
  else{
   immediate.forEach((g,i)=>appendGroup(i<3?list:more,g,true));
   if(immediate.length>3)list.append(more);
   if(waiting.length){const d=document.createElement('details'),s=document.createElement('summary');d.dataset.flashWaiting='1';d.open=!!waitingOpen;s.textContent='速報・写真／販売確認待ち '+waiting.length+'件';d.append(s);for(const g of waiting)appendGroup(d,g,false);monitor.append(d);}
   if(ahead.length){
    const earlyList=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent='先行発見（卸掲載・7日より先） '+ahead.length+'件';earlyList.append(summary);earlyList.dataset.flashAhead='1';earlyList.open=!!aheadOpen;
    for(const g of ahead)appendGroup(earlyList,g,false);
    monitor.append(earlyList);
   }
  }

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
