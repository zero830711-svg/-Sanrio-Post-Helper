/* Today is a posting workspace; monitoring and analysis retain their native controls. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
function openParents(node){for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;}
function boot(){
 const panel=$('todayHomePanel'),rows=$('todayTopPicksRows'),status=$('todayTopPicksStatus'),monitor=$('todayMonitorSections'),ops=$('operationsPanel');
 if(!panel||!rows||!monitor||!ops)return;
 const move=(id,host)=>{const node=$(id);if(node)host.append(node);};
 for(const id of ['todayMonitorUnavailable','todayRestockShelf','restockMonitor','monitorDetails'])move(id,monitor);
 for(const id of ['archiveInsights','todaySupport','workExtras'])move(id,ops);
 const counts=$('todayCountsSummary')?.parentElement;if(counts)ops.append(counts);
 const help=[...panel.querySelectorAll(':scope > details.today-selection-help')].find(d=>d.querySelector('summary')?.textContent==='候補の選び方');if(help)ops.append(help);
 // Keep native action/event handlers. Jump controls open any closed parent.
 $('workQuick').addEventListener('click',e=>{const id=e.target.closest('[data-work-go]')?.dataset.workGo;if(id&&$(id))openParents($(id));},true);
 const categoryState=new Map();
 function compact(id,label,hasReady){
  const section=$(id);if(!section)return;
  let state=categoryState.get(id);
  if(!state){const wrapper=make('details',null,'today-compact-category'),summary=make('summary',label);section.before(wrapper);wrapper.append(summary,section);state={wrapper,summary,ready:null};categoryState.set(id,state);}
  if(state.ready===null||state.ready!==hasReady){state.wrapper.open=hasReady;state.ready=hasReady;}
 }
 const priority={'発売・予約':0,'速報':1,'本日新着':2,'Dot確認済み':4,'再入荷確認':2,'ブログ公開済み':5,'Amazon販売確認':6,'再投稿・販売確認':7};
 let timer=0,last='',latest=[];
 function update(){
  timer=0;
  if(counts){if(panel.dataset.feed==='reuse'&&counts.parentElement!==panel)$('todayMoreStatus').after(counts);else if(panel.dataset.feed!=='reuse'&&counts.parentElement!==ops)ops.append(counts);}
  if(panel.dataset.feed!=='focus'){const ref=$('sanrioAmazonReference');if(panel.dataset.emptyStock==='true'){if(ref&&!ref.hidden&&ref.parentElement!==$('sanrioAmazonCards'))$('sanrioAmazonCards').append(ref);const wrapper=$('sanrioAmazonToday')?.closest('details');if(wrapper)wrapper.open=true;}return;}
  const ref=$('sanrioAmazonReference');if(ref&&!ref.hidden&&ref.parentElement!==monitor)monitor.append(ref);
  const daily=$('todayDailyPipelineList');
  const dailyWaiting=[...daily?.querySelectorAll(':scope > details > summary')||[]].some(s=>s.textContent.startsWith('ブログの再入荷待ち・再確認'));
  compact('todayDailyPipeline','ブログ',!!daily?.querySelector('[data-today-card=blog]')||dailyWaiting||!$('todayDailyEditor')?.hidden);
  compact('todaySignals','再入荷・値下げ',!!$('workRestocks')?.querySelector('[data-today-card]')||!!$('workPriceDrops')?.querySelector('[data-today-card]'));
  compact('sanrioAmazonToday','Amazon投稿候補',!!$('sanrioAmazonCards')?.querySelector('[data-today-card=amazon]')||!$('sanrioAmazonEditor')?.hidden);
  const candidates=[...panel.querySelectorAll('[data-posting-ready],#todayDailyPipelineList [data-today-card=blog]')].map(c=>{
   const kind=c.dataset.postingReady||'ブログ公開済み';
   if(c.dataset.todaySecondary==='true'||c.closest('[hidden]'))return null;
   const img=c.querySelector('img'),title=c.querySelector('h3,h4,.flash-row-copy a'),button=[...c.querySelectorAll('button')].find(b=>/^(?:SNS)?投稿準備$/.test(b.textContent.trim()));
   const src=img?.currentSrc||img?.src;
   if(!src||img.hidden||(img.complete&&img.naturalWidth===0)||(!title&&!c.dataset.postingTitle)||!button)return null;
   const name=(c.dataset.postingTitle||title.textContent).trim(),key=name.normalize('NFKC').replace(/\s+/g,'').toLowerCase();
   if(!name)return null;
   return {kind,src,name,key,button};
  }).filter(Boolean).sort((a,b)=>(priority[a.kind]??99)-(priority[b.kind]??99));
  const unique=[];for(const r of candidates)if(!unique.some(x=>x.key===r.key||x.src===r.src))unique.push(r);
  latest=unique.slice(0,3);
  const summary=$('todayMonitoring')?.querySelector(':scope > summary');if(summary){const n=$('dotResearch-sanrio')?.querySelector('[data-dot-status]')?.textContent?.match(/未確認 (\d+)件/)?.[1];const label='先行発見・確認待ち'+(n?'（Dot未確認 '+n+'件）':'');if(summary.textContent!==label)summary.textContent=label;}
  const signature=latest.map(x=>[x.kind,x.key,x.src]).join('|');
  const label=latest.length?'写真と根拠のある投稿準備候補を優先':'写真・根拠を確認できたおすすめはまだありません。';
  if(status.textContent!==label)status.textContent=label;
  if(last===signature&&rows.childElementCount===latest.length)return;last=signature;
  rows.replaceChildren();
  latest.forEach((r,i)=>{
   const card=make('article',null,'today-top-pick'),img=make('img'),copy=make('div'),button=make('button','投稿準備','small-btn');
   img.src=r.src;img.alt='商品確認用写真';img.referrerPolicy='no-referrer';img.onerror=()=>{img.hidden=true;};
   copy.append(make('small',r.kind),make('h4',r.name));button.type='button';
   button.addEventListener('click',()=>{const dest=latest[i]?.button;if(dest?.isConnected){openParents(dest);dest.click();}});
   card.append(img,copy,button);rows.append(card);
  });
 }
 const schedule=()=>{if(!timer)timer=setTimeout(update,90);};
 new MutationObserver(records=>{if(records.some(r=>!r.target.closest?.('#todayTopPicks')))schedule();}).observe(panel,{subtree:true,childList:true,attributes:true,attributeFilter:['data-posting-ready','hidden','data-feed','data-today-secondary','src']});
 panel.addEventListener('load',schedule,true);panel.addEventListener('error',schedule,true);schedule();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
