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
 function calendarNews(){
  const cached=newsReadListCache(newsStorageKey('ListCacheV3'));
  const items=newsState.items.length?newsState.items:cached?.items||[];
  return items.filter(item=>{
   if(!item?.title||item.instagram||item.overseas||['shipping','event','order'].includes(item.timingKind))return false;
   try{
    const url=new URL(item.url);
    return url.protocol==='https:'&&!url.username&&!url.password&&!url.port;
   }catch{return false;}
  });
 }
 function prepareNews(item){
  return button('投稿準備',()=>{setHomeView('news');return newsPrepare(item.url);});
 }
 function scheduleRows(now){
  const today=domesticCandidates.today(now),month=today.slice(0,7),events=new Map();
  const [year,number]=month.split('-').map(Number);
  const nextMonth=new Date(Date.UTC(year,number,1)).toISOString().slice(0,7);
  const todayStamp=Date.parse(today);
  function add(item,kind,day,label,period,fromNews=false){
   if(!period||period>nextMonth)return;
   const offset=day?Math.round((Date.parse(day)-todayStamp)/dayMs):Infinity;
   if(offset<0&&(offset< -7||!['発売','登場','展開開始'].includes(kind)))return;
   if(!day&&period<month)return;
   const url=new URL(item.url);
   const key=[url.origin+url.pathname.replace(/\/$/,'')+url.search,kind,day||period].join('\n');
   const existing=events.get(key);
   if(existing&&!fromNews)return;
   events.set(key,{item,kind,day,label,offset,nextMonth:period===nextMonth,fromNews});
  }
  for(const item of domesticCandidates.scheduleEvidence()){
   if(!item?.verified||!item.title||!domesticCandidates.trusted(item.url))continue;
   const observed=Date.parse(item.observedAt);
   if(!Number.isFinite(observed)||observed>now||now-observed>7*dayMs)continue;
   for(const [kind,date] of [['予約開始',item.reservation],['発売',item.release]]){
    if(!date?.value)continue;
    const day=date.precision==='day'?domesticCandidates.day(date.value):'';
    if(date.precision==='day'&&!day)continue;
    add(item,kind,day,date.text,date.value.slice(0,7));
   }
  }
  for(const item of calendarNews()){
   for(const date of newsReleaseDates(item,todayStamp,true)){
    if(!['発売','予約開始','登場','展開開始'].includes(date.kind))continue;
    const first=new Date(date.start).toISOString().slice(0,10);
    const exact=date.start===date.end;
    if(!exact&&date.end<todayStamp)continue;
    add(item,date.kind,exact?first:'',date.label.replace(date.kind+' ',''),first.slice(0,7),true);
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
    ['来月の予定',event=>event.nextMonth&&event.offset>7],
    ['直近7日で発売・登場',event=>event.offset<0]];
  const format=new Intl.DateTimeFormat('ja-JP',{month:'numeric',day:'numeric',weekday:'short',timeZone:'Asia/Tokyo'});
  for(const [label,match] of groups){
   const list=entries.filter(match);if(!list.length)continue;
   const heading=document.createElement('h3');heading.textContent=label;heading.className='post-queue-date-group';host.append(heading);
   for(const {item,kind,day,label,fromNews} of list){
    const link=document.createElement('a');link.className='small-btn link-btn';link.textContent='公式情報';
    link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';
    const schedule=kind+' '+(day?format.format(new Date(day+'T00:00:00Z')):label);
    if(fromNews){
     const actions=document.createElement('div');actions.className='post-queue-schedule-actions';
     actions.append(prepareNews(item),link);
     host.append(row(item.title,[schedule,item.source].filter(Boolean).join(' ／ '),actions));
    }else host.append(row(item.title,[schedule,item.source].filter(Boolean).join(' ／ '),link));
   }
  }
  if(!entries.length)empty(host,'表示できる予約・発売・登場情報はありません。');
  if(entries.length<3){
   const scheduled=new Set(entries.map(entry=>newsArticleKey(entry.item.url)));
   const review=calendarNews().filter(item=>{
    const published=Date.parse(item.date);
    const hasProduct=/発売|予約|登場|グッズ|マスコット|ぬいぐるみ|チャーム|フィギュア|ガシャポン|くじ/.test(item.title);
    return hasProduct&&!scheduled.has(newsArticleKey(item.url))&&!newsState.marks[item.url]&&published<=now&&now-published<=14*dayMs;
   }).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
   if(review.length){
    const heading=document.createElement('h3');heading.textContent='日程を確認する候補';heading.className='post-queue-date-group';host.append(heading);
    const seen=new Set();
    for(const item of review){
     const key=newsArticleKey(item.url);
     if(seen.has(key))continue;
     seen.add(key);
     host.append(row(item.title,[item.source,'発売・予約日を要確認'].filter(Boolean).join(' ／ '),prepareNews(item)));
     if(seen.size===5)break;
    }
   }
  }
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
