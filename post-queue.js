(()=>{
 'use strict';
 const el=id=>document.getElementById(id);
 const panel=el('postQueuePanel');
 const labels={ready:'準備OK',photo:'写真待ち',link:'リンク待ち',body:'本文待ち'};
 const dayMs=86400000;
 let mode='drafts',drafts=[],draftRun=0,refreshingDates=false;
 const button=(label,action)=>{
  const control=document.createElement('button');
  control.className='small-btn';control.type='button';control.textContent=label;control.onclick=action;
  return control;
 };
 function row(title,metadata,action){
  const card=document.createElement('article');card.className='post-queue-row';
  const detail=document.createElement('div');
  const heading=document.createElement('h3');heading.textContent=title;
  const status=document.createElement('p');status.className='backup-note';status.textContent=metadata;
  detail.append(heading,status);card.append(detail,action);
  return card;
 }
 function empty(host,text){
  const message=document.createElement('p');message.className='backup-note';message.textContent=text;
  host.append(message);
 }
 function missing(draft){
  if(draft.pending)return ['body','photo','link'];
  return [!String(draft.body||'').trim()?'body':'',!draft.photos?.length?'photo':'',!draft.link?'link':''].filter(Boolean);
 }
 function renderDrafts(){
  const host=el('postQueueDraftList'),filter=el('postQueueDraftFilter').value;
  host.replaceChildren();
  const visible=drafts.filter(draft=>{
   const needs=missing(draft);
   return filter==='all'||(filter==='ready'?!needs.length:needs.includes(filter));
  });
  for(const draft of visible){
   const needs=missing(draft);
   const state=draft.pending?'未準備':needs.map(key=>labels[key]).join('・')||labels.ready;
   host.append(row(draft.title,draft.source+' ／ '+state,button(draft.pending?'投稿準備':'開く',draft.open)));
  }
  if(!visible.length)empty(host,'この条件の下書き・保存候補はありません。');
 }
 async function newsDrafts(){
  await Promise.all([newsRestoreDrafts(),newsRestoreMarks()]);
  return [...new Set(newsState.drafts.values())].filter(entry=>entry.item?.title&&!newsState.marks[entry.item.url]).map(entry=>({
   title:entry.item.title,source:'新作ニュース',
   body:entry.text,photos:entry.selected,link:entry.affiliateLinks?.amazon||entry.affiliateLinks?.rakuten,
   savedAt:entry.savedAt,open:()=>{setHomeView('news');return newsPrepare(entry.item.url);}
  }));
 }
 async function loadDrafts(){
  const run=++draftRun,status=el('postQueueDraftStatus');
  drafts=[];el('postQueueDraftList').replaceChildren();
  status.textContent='下書きを読み込み中…';
  const pending=[['新着商品',lovelyWatch.postQueueDrafts],['新作ニュース',newsDrafts],
    ['Amazon',amazonProductSearch.postQueueDrafts],['楽天',rakutenProductFlow.postQueueDrafts]];
  const failed=[];
  await Promise.all(pending.map(async ([name,load])=>{
   try{
    const entries=await load();
    if(run!==draftRun)return;
    drafts.push(...entries);
    drafts.sort((a,b)=>(Number(b.savedAt)||0)-(Number(a.savedAt)||0)||a.title.localeCompare(b.title,'ja'));
    if(drafts.length)renderDrafts();
   }catch{failed.push(name);}
  }));
  if(run!==draftRun)return;
  renderDrafts();
  status.textContent=drafts.length+'件'+(failed.length?' ／ '+failed.join('・')+'の下書きは取得できませんでした。':'');
 }
 function scheduleRows(now){
  const today=domesticCandidates.today(now),month=today.slice(0,7),events=new Map();
  const [year,number]=month.split('-').map(Number);
  const nextMonth=new Date(Date.UTC(year,number,1)).toISOString().slice(0,7);
  for(const item of domesticCandidates.scheduleEvidence()){
   if(!item?.verified||!item.title||!domesticCandidates.trusted(item.url))continue;
   const observed=Date.parse(item.observedAt);
   if(!Number.isFinite(observed)||observed>now||now-observed>7*dayMs)continue;
   for(const [kind,date] of [['予約開始',item.reservation],['発売',item.release]]){
    if(!date?.value)continue;
    const dateMonth=date.value.slice(0,7);
    if(dateMonth<month||dateMonth>nextMonth)continue;
    const day=date.precision==='day'?domesticCandidates.day(date.value):'';
    if(date.precision==='day'&&(!day||day<today))continue;
    const offset=day?Math.round((Date.parse(day)-Date.parse(today))/dayMs):Infinity;
    const key=[item.url,item.title,kind,day||date.text].join('\n');
    events.set(key,{item,kind,day,date,offset,nextMonth:dateMonth===nextMonth});
   }
  }
  return [...events.values()].sort((a,b)=>a.offset-b.offset||a.kind.localeCompare(b.kind,'ja')||a.item.title.localeCompare(b.item.title,'ja'));
 }
 function renderDates(now=Date.now()){
  const host=el('postQueueDatesList');host.replaceChildren();
  const entries=scheduleRows(now);
  const groups=[['今日',event=>event.offset===0],['明日',event=>event.offset===1],
    ['今後7日以内',event=>event.offset>1&&event.offset<=7],
    ['今月の予定（8日後以降・日付未確定）',event=>!event.nextMonth&&event.offset>7],
    ['来月の予定',event=>event.nextMonth&&event.offset>7]];
  const format=new Intl.DateTimeFormat('ja-JP',{month:'numeric',day:'numeric',weekday:'short',timeZone:'Asia/Tokyo'});
  for(const [label,match] of groups){
   const list=entries.filter(match);if(!list.length)continue;
   const heading=document.createElement('h3');heading.textContent=label;heading.className='post-queue-date-group';host.append(heading);
   for(const {item,kind,day,date} of list){
    const link=document.createElement('a');link.className='small-btn link-btn';link.textContent='公式情報';
    link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';
    const schedule=kind+' '+(day?format.format(new Date(day+'T00:00:00Z')):date.text);
    host.append(row(item.title,[schedule,item.source].filter(Boolean).join(' ／ '),link));
   }
  }
  if(!entries.length)empty(host,'今月・来月で確認できた予約・発売予定はありません。');
  return entries.length;
 }
 function chooseMode(next){
  mode=next;
  el('postQueueDraftsTab').setAttribute('aria-pressed',String(mode==='drafts'));
  el('postQueueDatesTab').setAttribute('aria-pressed',String(mode==='dates'));
  el('postQueueDraftsPanel').hidden=mode!=='drafts';
  el('postQueueDatesPanel').hidden=mode!=='dates';
  if(mode==='drafts')loadDrafts();else renderDates();
 }
 el('postQueueDraftsTab').onclick=()=>chooseMode('drafts');
 el('postQueueDatesTab').onclick=()=>chooseMode('dates');
 el('postQueueDraftFilter').onchange=renderDrafts;
 el('postQueueDatesRefresh').onclick=async()=>{
  if(refreshingDates)return;
  const control=el('postQueueDatesRefresh'),status=el('postQueueDatesStatus');
  if(!cloudSettings().key){status.textContent='管理画面で同期キーを設定すると更新できます。';return;}
  refreshingDates=true;control.disabled=true;status.textContent='新作ニュースと新着商品を確認中…';
  try{
   const results=await Promise.allSettled([newsLoad(),lovelyWatch.refresh()]);
   const count=renderDates();
   const partial=results.some(result=>result.status!=='fulfilled'||result.value!==true);
   status.textContent=(count?count+'件の予定を表示しています。':'')+
    (partial?'一部の情報元を取得できませんでした。':count?'':'新作ニュースと新着商品を確認しました。');
  }finally{refreshingDates=false;control.disabled=false;}
 };
 document.addEventListener('sph-post-queue-tab',()=>chooseMode(mode));
 document.addEventListener('sph-domestic-evidence',()=>{if(!panel.hidden&&mode==='dates'&&!refreshingDates)renderDates();});
})();
