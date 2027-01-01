(()=>{
 'use strict';
 const el=id=>document.getElementById(id);
 const panel=el('postQueuePanel');
 const labels={ready:'準備OK',photo:'写真待ち',link:'リンク待ち',body:'本文待ち'};
 const dayMs=86400000;
 let mode='drafts',drafts=[],draftRun=0,refreshingDates=false;
 let todayRefresh=null,todayRefreshStatus='',flashCandidates=[],todayActionRun=0,todayActionAt=0;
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
 function sourcePhoto(item){
  const value=item?.image||item?.thumbnail||item?.images?.[0];
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:'';}catch{return '';}
 }
 function postingReady(item){return !!sourcePhoto(item)&&!/(?:logo|placeholder|dummy|no[_-]?image)/i.test(sourcePhoto(item))&&domesticCandidates.trusted(item.url)&&!/在庫なし|在庫切れ|売り切れ|完売|受付終了|販売終了/.test(String(item.schedule||''));}
 function candidateRow(item,meta,action){
  const card=row(item.title,meta,action);card.classList.add('today-source-row');
  const image=sourcePhoto(item);
  if(image){const img=new Image(64,64);img.alt='商品確認用画像';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>{img.remove();card.classList.remove('with-thumb');};img.src=image;card.classList.add('with-thumb');card.prepend(img);}
  return card;
 }
 let emptyRefreshAt=0,emptyRefreshTimer=null;
 function emptyDiscovery(host,description){
  empty(host,description);
  el('todayHomePanel').dataset.emptyStock='true';
  queueMicrotask(()=>{if(el('todayHomePanel').dataset.emptyStock==='true')window.sphSanrioAmazonFallback?.();});
  const retry=button('公式情報を再確認',refreshTodayDates);retry.disabled=!!todayRefresh;host.append(retry);
  if(todayRefreshStatus)empty(host,todayRefreshStatus);
  if(cloudSettings().key&&!todayRefresh&&Date.now()-emptyRefreshAt>=300000&&!emptyRefreshTimer){
   emptyRefreshAt=Date.now();emptyRefreshTimer=setTimeout(()=>{emptyRefreshTimer=null;if(['surprise','fresh'].includes(feed)&&el('todayHomePanel').dataset.emptyStock==='true'&&!document.hidden&&!el('todayHomePanel').hidden)refreshTodayDates();},250);
  }
 }
 const quick=el('workQuick');
 const quickNames={todayNow:'今すぐ投稿',todayDailyPipeline:'ブログ',todayActionTop:'発売・予約',todaySignals:'再入荷・値下げ',todayReuseHeading:'再投稿'};
 let quickTimer=null;
 function updateQuick(){
  quickTimer=null;
  const panel=el('todayHomePanel');if(panel.dataset.feed!=='focus')return;
  const counts=todayOps.counts();
  const n=(id,kinds)=>[...el(id)?.querySelectorAll('[data-today-card]')||[]].filter(x=>kinds.includes(x.dataset.todayCard)&&x.dataset.todaySecondary!=='true').length;
  const flash=counts.flash,dates=counts.dates,amazon=n('sanrioAmazonCards',['amazon']),newCount=n('todayFeed',['new']),immediate=amazon+newCount+(el('dotResearch-sanrio')?.querySelectorAll('[data-posting-ready]').length||0)+(flash&&!flash.label?flash.n:0);
  const blogState=el('todayDailyPipelineStatus').dataset.dailyState;
  const data={
   todayNow:immediate>0||flash&&!flash.label?immediate:null,
   todayDailyPipeline:blogState==='today'?n('todayDailyPipelineList',['blog']):null,
   todayActionTop:dates?.n??null,
   todaySignals:n('workRestocks',['restock'])+n('workPriceDrops',['price']),
   todayReuseHeading:counts.reuse?counts.reuse.n:null
  };
  for(const b of quick.querySelectorAll('button')){
   const k=b.dataset.workGo,count=data[k],unavailable=k==='todayDailyPipeline'&&/未取得|同期キー|前回結果/.test(el('todayDailyPipelineStatus').textContent)||k==='todayNow'&&flash?.label;
   const pending=k==='todayDailyPipeline'&&blogState==='previous'?'準備待ち':unavailable||k==='todayDailyPipeline'&&blogState==='unavailable'?'要確認':'確認中';
   const label=quickNames[k]+' '+(count==null?pending:count+'件');
   if(b.textContent!==label)b.textContent=label;
  }
 }
 function scheduleQuick(){if(!quickTimer)quickTimer=setTimeout(updateQuick,60);}
 new MutationObserver(scheduleQuick).observe(el('todayHomePanel'),{subtree:true,childList:true,attributes:true,attributeFilter:['data-today-secondary','data-feed']});
 quick.addEventListener('click',e=>{
  const b=e.target.closest('button[data-work-go]');if(!b)return;
  e.stopImmediatePropagation();const id=b.dataset.workGo;for(let p=el(id)?.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
  if(feed!=='focus')showFeed('focus');
  if(id==='todayActionTop'&&el(id).hidden){el('todayModeDetails').open=true;showFeed('release');return;}
  if(id==='todayNow'&&!el('todayFeed').querySelector('[data-today-card=new]')&&!todayOps.counts().flash?.n&&el('sanrioAmazonCards')?.querySelector('[data-today-card=amazon]:not([data-today-secondary=true])')){requestAnimationFrame(()=>el('sanrioAmazonToday').scrollIntoView({block:'start'}));return;}
  if(id==='todayReuseHeading'){showFeed('reuse');requestAnimationFrame(()=>el('todayReuseHeading').scrollIntoView({block:'center'}));return;}
  requestAnimationFrame(()=>{(el(id).hidden?el('todayNow'):el(id)).scrollIntoView({block:'start'});});
 },true);
 function empty(host,text){
  const message=document.createElement('p');message.className='backup-note';message.textContent=text;
  host.append(message);
 }
 function missing(draft){
  if(draft.pending)return ['body','photo','link'];
  return [!String(draft.body||'').trim()?'body':'',!draft.photos?.length?'photo':'',!draft.link?'link':''].filter(Boolean);
 }
 const storageKey='sphQueueDeferredV1';
 const selected=new Set();
 let filter='all',picking=false,deferred={},feed='focus';
 try{deferred=JSON.parse(localStorage.getItem(storageKey))||{};}catch{}
 const key=d=>JSON.stringify([d.source,d.url,d.savedAt]);
 const held=d=>!!deferred[key(d)];
 globalThis.document?.addEventListener('sph-work-sync',()=>{deferred=sphWork.merge('queue',deferred);if(!el('postQueuePanel').hidden&&mode==='drafts')renderDrafts()});
 const old=d=>Number(d.savedAt)>0&&Number(d.savedAt)<Date.now()-30*dayMs;
 function matches(d,f){
  if(globalThis.sphWork?.match(d)==='done')return false;
  if(f==='skip')return held(d);
  if(held(d))return false;
  if(f==='old')return old(d);
  return f==='all'||(f==='ready'?!missing(d).length:missing(d).includes(f));
 }
 function controls(id,options,current,choose){
  el(id).replaceChildren(...Object.entries(options).map(([value,label])=>{
   const b=button(label,()=>choose(value));
   if(value==='surprise')b.classList.add('surprise-mode');
   b.setAttribute('aria-pressed',String(current===value));return b;
  }));
 }
 function draftGroups(rows){
  const pg=sphProductGroup;
  return pg.group(rows,d=>pg.identity(d,d.title),(a,b,x,y)=>pg.same(a,b)||(pg.compatible(a,b)&&pg.urlKey(x.url)&&x.url===y.url&&a.names.some(n=>b.names.includes(n))));
 }
 function renderDrafts(){
  const host=el('postQueueDraftList');
  host.replaceChildren();
  const options={all:'すべて',...labels,old:'30日以上',skip:'見送り'};
  for(const f in options)options[f]+=' '+draftGroups(drafts.filter(d=>matches(d,f))).length;
  controls('queueFilters',options,filter,f=>{filter=f;selected.clear();renderDrafts();});
  const visible=drafts.filter(d=>matches(d,filter));
  el('pickDrafts').textContent=picking?'選択解除':'複数選択';
  el('olderDrafts').hidden=!picking||!visible.some(old);
  const apply=el('deferDrafts');
  apply.hidden=!picking;apply.disabled=!selected.size;
  apply.textContent=selected.size+'件を'+(filter==='skip'?'戻す':'見送り');
  el('queueNote').textContent=picking||filter==='skip'?'投稿待ちの見送りを同期します。下書きは残ります。':'';
  const groups=draftGroups(visible);
  for(const group of groups){
   const d=[...group].sort((a,b)=>missing(a).length-missing(b).length||Number(b.savedAt||0)-Number(a.savedAt||0))[0];
   const needs=missing(d);
   const state=d.pending?'未準備':needs.map(k=>labels[k]).join('・')||labels.ready;
   const action=button(d.pending?'投稿準備':'開く',d.open);
   const card=row(d.title,d.source+' ／ '+state,action);
   const detail=card.firstChild;
   if(picking){
    const input=document.createElement('input');input.type='checkbox';input.setAttribute('aria-label',d.title);
    input.checked=group.every(x=>selected.has(key(x)));input.indeterminate=!input.checked&&group.some(x=>selected.has(key(x)));
    input.onchange=()=>{for(const x of group){if(input.checked)selected.add(key(x));else selected.delete(key(x));}renderDrafts();};
    card.prepend(input);
   }else if(/^https:\/\//i.test(d.image)){
    const img=new Image(46,46);img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();img.src=d.image;card.prepend(img);
   }
   if(!picking&&needs.includes('link')){
    const q=encodeURIComponent(d.title.slice(0,100));
    for(const [shop,url] of [['Amazon','https://www.amazon.co.jp/s?k='+q],['楽天','https://search.rakuten.co.jp/search/mall/'+q+'/']]){
     const a=document.createElement('a');a.href=url;a.textContent=shop+'検索';a.target='_blank';a.rel='noopener noreferrer';detail.append(a);
    }
   }
   if(group.length>1&&!picking){
    const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='元の下書き '+group.length+'件を見る';details.append(summary);
    for(const original of group)details.append(button(original.source+' ／ '+original.title,original.open));
    detail.append(details);
   }
   host.append(card);
  }
  if(!visible.length)empty(host,'この条件の下書き・保存候補はありません。');
  if(!picking&&!document.hidden&&groups.length>1&&typeof todayVisualFingerprint==='function'){
   sphProductGroup.prepareVisualMatches(groups.map(g=>g[0]),d=>sphProductGroup.identity(d,d.title),todayVisualFingerprint).then(changed=>{
    if(changed&&!document.hidden&&!el('postQueuePanel').hidden&&mode==='drafts')renderDrafts();
   }).catch(console.error);
  }
 }
 el('pickDrafts').onclick=()=>{picking=!picking;selected.clear();renderDrafts();};
 el('olderDrafts').onclick=()=>{drafts.filter(d=>matches(d,filter)&&old(d)).forEach(d=>selected.add(key(d)));renderDrafts();};
 el('deferDrafts').onclick=()=>{
  const next={...deferred};
  for(const id of selected){if(filter==='skip')delete next[id];else next[id]=true;}
  try{globalThis.sphWork?sphWork.saveMap('queue',next):localStorage.setItem(storageKey,JSON.stringify(next));}catch{el('queueNote').textContent='保存できませんでした。';return;}
  deferred=next;picking=false;selected.clear();renderDrafts();
 };
 function refreshTodayDates(){
  if(todayRefresh)return todayRefresh;
  if(!cloudSettings().key){
   todayRefreshStatus='同期キーが未設定です。「データ・更新情報」から設定すると更新できます。';
   showFeed(feed);return;
  }
  todayRefreshStatus='新作ニュースと新着商品を確認中…';
  todayRefresh=Promise.resolve().then(()=>Promise.allSettled([newsLoad(),lovelyWatch.refresh()])).then(results=>{
   const [news,products]=results;
   const newsAvailable=news.status==='fulfilled'&&news.value===true;
   const productAvailable=products.status==='fulfilled'&&products.value===true;
   todayRefreshStatus=newsAvailable&&productAvailable?'日程の情報を更新しました。':
    newsAvailable||productAvailable?'一部の情報を更新しました。取得できなかった情報元があります。':'日程の情報を更新できませんでした。';
  }).finally(()=>{todayRefresh=null;showFeed(feed);});
  showFeed(feed);
  return todayRefresh;
 }
 function renderTodayAction(force=false){
  const top=el('todayActionTop');
  if(feed!=='focus'||el('todayHomePanel').hidden||el('accountSanrio').getAttribute('aria-pressed')!=='true'){top.hidden=true;return;}
  top.hidden=false;
  if(!force&&Date.now()-todayActionAt<60000){top.hidden=!top.childElementCount;return;}
  todayActionAt=Date.now();const run=++todayActionRun;
  const draw=rows=>{
   if(run!==todayActionRun||feed!=='focus'||el('todayHomePanel').hidden)return;
   rows=rows.filter(r=>!globalThis.sphWork?.match(r));
   top.reflow=()=>draw(rows);
   top.replaceChildren();todayOps.setCount('dates',rows.length);
   if(!rows.length){top.hidden=true;return;}
   top.hidden=false;
   const title=document.createElement('h3');title.className='today-group-title';title.textContent='今日・明日｜発売・予約・再入荷（'+rows.length+'件）';
   const actions=button('再告知一覧',()=>setHomeView('recall'));actions.className='today-section-link';
   const header=document.createElement('div');header.className='today-group-head';header.append(title,actions);top.append(header);
   const remaining=document.createElement('details'),more=document.createElement('summary');
   const limit=3; // Today/tomorrow releases must not be displaced by unrelated restock rows.
   more.textContent='ほかの発売・予約情報 '+(rows.length-limit)+'件';remaining.append(more);
   for(const [index,r] of rows.entries()){
    const card=candidateRow(r,[r.label,r.date,r.source,r.price].filter(Boolean).join(' ／ '),button('投稿準備',r.open));
    card.classList.add('today-action-row');
    (index<limit?top:remaining).append(card);
    if(postingReady(r))card.dataset.postingReady='発売・予約';globalThis.sphTodayBoard?.track(card,r,'recall');
   }
   if(rows.length>limit)top.append(remaining);

  };
  if(!top.childElementCount)empty(top,'今日・明日の公式日程を確認中…');
  Promise.resolve().then(()=>window.sphRecallToday?.(Date.now(),draw)).catch(()=>{if(run===todayActionRun){top.replaceChildren();empty(top,'日程を読み込めませんでした。再告知タブで確認できます。');}});
 }
 function showFeed(next){
  if(next==='ready'){filter='ready';picking=false;selected.clear();mode='drafts';setHomeView('queue');return;}
  feed=next;
  el('todayHomePanel').dataset.emptyStock='false';
  if(next!=='focus')el('todayModeDetails').open=true;
  controls('todayModes',{focus:'今日のおすすめ',surprise:'意外な新作',fresh:'本日発見',release:'発売間近',reserve:'予約開始',stock:'再入荷情報',reuse:'再投稿',ready:'準備OK'},feed,showFeed);
  const host=el('todayFeed');host.replaceChildren();
  el('todayHomePanel').dataset.feed=feed;
  renderTodayAction();
  scheduleQuick();
  el('todayReuseSearchBox').hidden=feed!=='reuse';
  if(feed==='reuse'){if(typeof renderToday==='function')renderToday();return;}
  if(feed==='focus'){if(typeof renderToday==='function')renderToday();window.sanrioOverseas?.today?.();}
  if(feed==='surprise'){showSurprise(host);return;}
  const now=Date.now(),today=domesticCandidates.today(now);
  const pool=new Map();
  function add(item,label,action){
   if(globalThis.sphWork?.match(item))return;
   if(feed==='focus'){
    if(pool.has(item.url))return;
    const card=candidateRow(item,label,action);
    pool.set(item.url,{item,card});return;
   }
   if(!pool.has(item.url))pool.set(item.url,candidateRow(item,label,action));
  }
  const withDates=['release','reserve'].includes(feed);
  const hidden=withDates?lovelyWatch.localScheduleHiddenUrls():new Set();
  const scheduleHidden=url=>!!newsState.marks[url]||hidden.has(url);
  const schedule=withDates?scheduleRows(now):[];
  if(schedule.length){
   for(const e of schedule){
    if(e.offset<0||e.offset>(feed==='focus'?3:7)||scheduleHidden(e.item.url))continue;
    if(feed!=='focus'&&(e.kind==='予約開始')!==(feed==='reserve'))continue;
    const link=document.createElement('a');link.textContent='公式情報';link.className='small-btn';link.href=e.item.url;link.target='_blank';link.rel='noopener noreferrer';
    add(e.item,[e.day+' '+e.kind,e.item.source,e.local?'取得済み資料':''].filter(Boolean).join(' ／ '),
     e.open?button('投稿準備',e.open):e.fromNews?prepareNews(e.item):link);
   }
  }
  if(['focus','fresh','stock'].includes(feed)){
   for(const item of calendarNews()){
    if(newsState.marks[item.url])continue;
    const date=String(item.date||'').slice(0,10);
    if(feed==='stock'?(!/再入荷|再販|販売再開/.test(item.title)||!(Date.parse(date)>=Date.parse(today)-7*dayMs&&date<=today)):date!==today)continue;
    add(item,date+' 発表 ／ '+item.source,prepareNews(item));
   }
   for(const d of lovelyWatch.dailyProducts(today,feed==='stock'))add(d.item,d.label,button('投稿準備',d.open));
   if(feed!=='stock')for(const d of amazonProductSearch.dailyProducts(today))add(d.item,'Amazon ／ 本日取得',button('投稿準備',d.open));
  }
  const cards=[...pool.values()];
  if(feed==='focus'){
   const paint=()=>{
    if(feed!=='focus')return;
    host.replaceChildren();
    const ready=cards.filter(({item})=>!globalThis.sphWork?.match(item)&&!newsState.marks[item.url]&&!(el('flashRows')&&Array.from(el('flashRows').querySelectorAll('a')).some(a=>a.href===item.url)));
    const monitor=el('todayNewMonitoring'),wasOpen=monitor?.querySelector('details')?.open;if(monitor)monitor.replaceChildren();
    const waiting=ready.filter(({item})=>!postingReady(item));
    if(waiting.length&&monitor){const d=document.createElement('details'),s=document.createElement('summary');s.textContent='新着・写真／情報元確認待ち '+waiting.length+'件';d.open=!!wasOpen;d.append(s,...waiting.map(x=>x.card));monitor.append(d);}
    const usable=ready.filter(({item})=>postingReady(item));
    if(!usable.length)return;
    const heading=document.createElement('h3');heading.className='today-group-title';heading.textContent='本日の厳選商品（'+Math.min(usable.length,3)+'件）';host.append(heading);
    const more=document.createElement('details'),summary=document.createElement('summary');summary.textContent='ほかの新着 '+(usable.length-3)+'件';more.append(summary);
    usable.map(x=>({...x,r:globalThis.sphRating?.rate(x.item)})).sort((a,b)=>Number(!!sourcePhoto(b.item))-Number(!!sourcePhoto(a.item))||(b.r?.score??50)-(a.r?.score??50)).forEach(({item,card},index)=>{
     const detail=card.querySelector(':scope > div');
     detail.querySelector('.sph-rating')?.remove();
     if(globalThis.sphRating)detail.insertAdjacentHTML('beforeend',globalThis.sphRating.html(item));
     (index<3?host:more).append(card);card.dataset.postingReady='本日新着';
     globalThis.sphTodayBoard?.track(card,item,'new');
    });
    if(usable.length>3)host.append(more);
   };
   paint();
   if(host.refreshScores)document.removeEventListener('sph-ratings-ready',host.refreshScores);
   host.refreshScores=paint;document.addEventListener('sph-ratings-ready',paint);
   return;
  }
  if(feed==='fresh'||feed==='stock')cards.sort((a,b)=>Number(b.classList.contains('with-thumb'))-Number(a.classList.contains('with-thumb')));
  host.append(...cards);
  if(feed==='focus')return;
  else if(['release','reserve'].includes(feed)){
   const approximate=new Set();
   for(const e of schedule){
    if(e.day||!e.range||scheduleHidden(e.item.url)||pool.has(e.item.url)||approximate.has(e.item.url)||
      (e.kind==='予約開始')!==(feed==='reserve'))continue;
    const [start,end]=e.range;
    if(end<Date.parse(today)||start>Date.parse(today)+7*dayMs)continue;
    if(!approximate.size)empty(host,'時期のみ確認できた候補（日付は未確認）');
    approximate.add(e.item.url);
    const info=document.createElement('a');info.textContent='公式情報';info.className='small-btn';info.href=e.item.url;info.target='_blank';info.rel='noopener noreferrer';
    host.append(candidateRow(e.item,[e.kind+' '+e.label,e.item.source].filter(Boolean).join(' ／ '),
     e.open?button('投稿準備',e.open):e.fromNews?prepareNews(e.item):info));
   }
   if(!cards.length&&!approximate.size&&!todayRefresh){
    empty(host,feed==='release'?'今後7日以内の発売日を確認できた未投稿候補はありません。':'今後7日以内の予約開始日を確認できた未投稿候補はありません。');
   }
   if(todayRefreshStatus)empty(host,todayRefreshStatus);
   const refresh=button('発売・予約情報を更新',refreshTodayDates);
   refresh.disabled=!!todayRefresh;
   host.append(refresh);
  }else if(!cards.length){if(feed==='fresh')emptyDiscovery(host,'確認済みの本日発見はありません。以下は販売中の商品候補です（新作とは別）。');else empty(host,'取得済みの情報に該当する候補がありません。各タブで更新できます。');}
 }
 function showSurprise(host){
  if(!window.surprisePicks||el('accountOta').getAttribute('aria-pressed')==='true')return;
  const now=Date.now(),today=domesticCandidates.today(now),midnight=Date.parse(today);
  const hidden=lovelyWatch.localScheduleHiddenUrls(),marks=new Set([...Object.keys(newsState.marks),...hidden].map(newsArticleKey));
  const entries=[];
  const info=(item,open,eligible,launch='',catalog=false)=>({item,open,eligible,releaseToday:!!launch,
   timing:launch||(surprisePicks.localDay(item.date,now)===today?(catalog?'本日掲載':newsHasSource(item,'PR TIMES')?'本日発表':'本日掲載'):''),
   urlKey:newsArticleKey(item.url),ids:lovelyWatch.candidateIds(item),handled:marks.has(newsArticleKey(item.url))||item.domesticPosted===true});
  const newsShape=item=>({...item,facts:Array.isArray(item.facts)?item.facts:[]});
  const launchToday=item=>{
   const d=newsReleaseDates(newsShape(item),midnight,true).find(d=>d.start===midnight&&d.end===midnight&&['発売','登場','展開開始'].includes(d.kind));
   return d?'本日'+d.kind+(/予定/.test(d.label)?'予定':'')+(d.label.includes('順次')?'（順次）':''):'';
  };
  const addNews=item=>{
   // Only first-party company/product articles or PR TIMES item announcements, not aggregator headlines.
   const official=domesticCandidates.trusted(item.url)||item.source==='IP4'&&/^https:\/\/www\.ip4\.co\.jp\/cupsuletoy\/[a-z0-9_-]+\/$/i.test(item.url);
   const open=()=>{setHomeView('news');return newsPrepare(item.url);};
   entries.push(info(item,open,official,official?launchToday(item):''));
  };
  for(const item of calendarNews())addNews(item);
  for(const item of flashCandidates){
   if(item?.title&&Number.isFinite(item.at)&&item.at<=now&&now-item.at<dayMs)addNews(item);
  }
  for(const {item,open} of lovelyWatch.dailyProducts(today,false)){
   const evidence=domesticCandidates.extract(item,now);
   const verified=evidence.verified&&!item.catalogUpdate&&!item.needsReview&&evidence.event==='new';
   const released=domesticCandidates.upcomingDates(evidence,now).release===today;
   entries.push(info(item,open,verified,verified&&released?'本日発売'+(/予定/.test(evidence.evidence.join(' '))?'予定':''):'',true));
  }
  const picks=surprisePicks.choose(entries,now,(a,b)=>newsSameStory(newsShape(a),newsShape(b)));
  if(!picks.length){emptyDiscovery(host,'確認済みの意外な新作はありません。以下は販売中の商品候補です（新作とは別）。');return;}
  empty(host,'今日の意外な新作：'+picks.length+'件');
  for(const {item,open,reason,opening,timing} of [...picks].sort((a,b)=>Number(!!sourcePhoto(b.item))-Number(!!sourcePhoto(a.item)))){
   const card=candidateRow(item,[timing,item.source,reason].filter(Boolean).join(' ／ '),button('投稿準備',open));
   const example=document.createElement('p');example.className='surprise-opening';example.textContent='書き出し案：'+opening;
   card.classList.add('surprise-pick');card.querySelector(':scope > div').append(example);host.append(card);
  }
 }
 el('accountSanrio').addEventListener('click',()=>{if(feed==='surprise')showFeed(feed);});
 document.addEventListener('sph-flash-updated',e=>{
  flashCandidates=Array.isArray(e.detail)?e.detail:[];
  if(feed==='surprise'&&!el('todayHomePanel').hidden)showFeed(feed);
 });
 el('todayMore').addEventListener('click',()=>{if(feed==='focus')showFeed('reuse');},true);
 el('todayReuseSearch').addEventListener('input',()=>{todayAdditionalLimit=0;renderToday();});
 document.addEventListener('sph-work-refresh',()=>{if(!el('todayHomePanel').hidden&&feed==='focus'){todayActionAt=0;showFeed(feed)}});
 document.addEventListener('sph-recall-mark',()=>{todayActionAt=0;if(feed==='focus'&&!el('todayHomePanel').hidden)renderTodayAction(true);});
 document.addEventListener('sph-today',()=>showFeed(feed));
 document.addEventListener('sph-domestic-evidence',()=>{todayActionAt=0;if(!el('todayHomePanel').hidden)showFeed(feed);});
 window.addEventListener("load",()=>showFeed(feed));
 setInterval(()=>{if(!document.hidden&&feed==='focus'&&!el('todayHomePanel').hidden&&el('accountSanrio').getAttribute('aria-pressed')==='true')renderTodayAction(true);},300000);
 async function newsDrafts(){
  await Promise.all([newsRestoreDrafts(),newsRestoreMarks()]);
  return [...new Set(newsState.drafts.values())].filter(entry=>entry.item?.title&&!newsState.marks[entry.item.url]).map(entry=>({
   url:entry.item.url,images:entry.item.images,image:entry.item.images?.[entry.selected?.[0]??0],title:entry.item.title,source:'新作ニュース',
   body:entry.text,photos:entry.selected,link:entry.affiliateLinks?.amazon||entry.affiliateLinks?.rakuten,
   savedAt:entry.savedAt,open:()=>{setHomeView('news');return newsPrepare(entry.item.url);}
  }));
 }
 async function loadDrafts(){
  const run=++draftRun,status=el('postQueueDraftStatus');
  selected.clear();picking=false;drafts=[];el('postQueueDraftList').replaceChildren();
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
  status.textContent=draftGroups(drafts).length+'商品（元の下書き '+drafts.length+'件）'+(failed.length?' ／ '+failed.join('・')+'の下書きは取得できませんでした。':'');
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
 function observedRange(date){
  if(!date||!['上旬','中旬','下旬'].includes(date.precision)||!/^20\d\d-\d\d$/.test(date.value))return null;
  const [y,m]=date.value.split('-').map(Number);
  if(m<1||m>12)return null;
  const from={上旬:1,中旬:11,下旬:21}[date.precision];
  const to={上旬:10,中旬:20,下旬:new Date(Date.UTC(y,m,0)).getUTCDate()}[date.precision];
  return [Date.UTC(y,m-1,from),Date.UTC(y,m-1,to)];
 }
 function scheduleRows(now){
  const today=domesticCandidates.today(now),month=today.slice(0,7),events=new Map();
  const [year,number]=month.split('-').map(Number);
  const nextMonth=new Date(Date.UTC(year,number,1)).toISOString().slice(0,7);
  const todayStamp=Date.parse(today);
  function add(item,kind,day,label,period,fromNews=false,open=null,range=null){
   if(!period||period>nextMonth)return;
   const offset=day?Math.round((Date.parse(day)-todayStamp)/dayMs):Infinity;
   if(offset<0&&(offset< -7||!['発売','登場','展開開始'].includes(kind)))return;
   if(!day&&period<month)return;
   const url=new URL(item.url);
   const key=[url.origin+url.pathname.replace(/\/$/,'')+url.search,kind,day||period].join('\n');
   const existing=events.get(key);
   if(existing&&(existing.open&&!open||!fromNews&&!open))return;
   events.set(key,{item,kind,day,label,offset,nextMonth:period===nextMonth,fromNews,open,range,local:!!open});
  }
  for(const item of domesticCandidates.scheduleEvidence()){
   if(!item?.verified||!item.title||!domesticCandidates.trusted(item.url))continue;
   const observed=Date.parse(item.observedAt);
   if(!Number.isFinite(observed)||observed>now||!item.manual&&now-observed>90*dayMs)continue;
   for(const [kind,date] of [['予約開始',item.reservation],['発売',item.release]]){
    if(!date?.value)continue;
    const day=date.precision==='day'?domesticCandidates.day(date.value):'';
    if(date.precision==='day'&&!day)continue;
    add(item,kind,day,date.text,date.value.slice(0,7),false,null,observedRange(date));
   }
  }
  for(const {item,release,reservation,open} of lovelyWatch.localScheduleProducts(now)){
   for(const [kind,date] of [['予約開始',reservation],['発売',release]]){
    if(!date?.value)continue;
    const day=date.precision==='day'?domesticCandidates.day(date.value):'';
    if(date.precision==='day'&&!day)continue;
    add(item,kind,day,date.text,date.value.slice(0,7),false,open,observedRange(date));
   }
  }
  for(const item of calendarNews()){
   for(const date of newsReleaseDates(item,todayStamp,true)){
    if(!['発売','予約開始','登場','展開開始'].includes(date.kind))continue;
    const first=new Date(date.start).toISOString().slice(0,10);
    const exact=date.start===date.end;
    if(!exact&&date.end<todayStamp)continue;
    add(item,date.kind,exact?first:'',date.label.replace(date.kind+' ',''),first.slice(0,7),true,null,
     !exact&&/上旬|中旬|下旬|第[1-6]週/.test(date.label)?[date.start,date.end]:null);
   }
  }
  return [...events.values()].sort((a,b)=>a.offset-b.offset||a.kind.localeCompare(b.kind,'ja')||Number(!!sourcePhoto(b.item))-Number(!!sourcePhoto(a.item))||a.item.title.localeCompare(b.item.title,'ja'));
 }

 // Read-only adapter for the independent re-announcement tab.
 // Exact dated purchase deadlines only. No guesses from publication date or ambiguous ranges.
 function recallDeadlineDates(item,now){
  const result=[],lines=[item.schedule,item.retailerSchedule,...(item.facts||[]).filter(f=>f.kind==='schedule').map(f=>f.text),item.title,...(Array.isArray(item.paragraphs)?item.paragraphs.slice(0,20):[])].filter(Boolean);
  const published=item.date||item.publishedAt||'';
  for(const raw of lines)for(const line of String(raw).normalize('NFKC').split(/[。！？\n]/)){
   if(/終了しました|締め切りました|受付終了済|中止|延期|変更前/.test(line))continue;
   const reservation=/予約(?:受付)?(?:期間|締切|締め切り|終了)|受注(?:受付)?(?:期間|締切|終了)|予約受付.*まで/.test(line);
   const sale=/セール(?:販売)?(?:期間|終了|締切)|セール.*まで/.test(line);
   if(reservation===sale)continue;
   const dates=domesticCandidates.dates(line,published).filter(x=>x.precision==='day');
   const range=dates.length===2&&/[〜～~－–]|から/.test(line.slice(dates[0].index+dates[0].length,dates[1].index));
   const ending=reservation?'予約締切':'セール終了';
   if(range&&/期間|受付/.test(line)){
    if(dates[0].value>dates[1].value)continue;
    if(reservation)result.push({kind:'予約開始',day:dates[0].value,label:line});
    result.push({kind:ending,day:dates[1].value,label:line});
   }else if(dates.length===1&&/締切|締め切り|終了|まで/.test(line)){
    result.push({kind:ending,day:dates[0].value,label:line});
   }
  }
  return result;
 }
 let recallFreshNews=[],recallFreshReadAt=0,recallArchiveSnapshot=null,recallArchiveReadAt=0,recallArchivePending=null;
 async function recallArchiveRead(force=false){
  if(!force&&recallArchiveSnapshot&&Date.now()-recallArchiveReadAt<3*60*1000)return recallArchiveSnapshot;
  if(recallArchivePending)return recallArchivePending;
  recallArchivePending=(async()=>{try{const posts=await dbGetAll();recallArchiveSnapshot=posts;recallArchiveReadAt=Date.now();return posts;}finally{recallArchivePending=null;}})();
  return recallArchivePending;
 }
 function recallNameKey(value){
  return String(value||'').normalize('NFKC').replace(/[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D]/gu,'')
   .replace(/^\s*【(?:本日|明日|予約|発売|再販|再入荷|新作|新商品|速報|予告)[^】]{0,30}】\s*/,'')
   .replace(/^\s*(?:[「『"])+|(?:[」』"])+\s*$/g,'')
   .replace(/[!！。]+\s*$/,'').replace(/\s+/g,'').toLowerCase();
 }
 function recallSpecificName(key){
  return Array.from(key).length>=12&&Array.from(key).length<=120&&!/新作グッズ|新商品情報|コラボアイテム|イベント情報|発売情報|サンリオキャラクターズグッズ|入店予約|セール情報/.test(key);
 }
 function recallExactUrl(raw){
  try{const u=new URL(String(raw||'').replace(/[。、）】」』]+$/g,''));if(u.protocol!=='https:'||u.username||u.password||u.port)return '';u.hash='';u.pathname=u.pathname.replace(/\/$/,'')||'/';for(const k of [...u.searchParams.keys()])if(/^utm_/i.test(k))u.searchParams.delete(k);u.searchParams.sort();return u.href;}catch{return '';}
 }
 function recallPostId(raw){
  try{const u=new URL(String(raw||''));if(u.protocol!=='https:'||u.username||u.password||u.port||!['x.com','www.x.com','twitter.com','www.twitter.com'].includes(u.hostname))return '';return u.pathname.match(/\/status\/(\d+)(?:\/|$)/)?.[1]||'';}catch{return '';}
 }
 function recallPostLinks(post){
  if(typeof todayAffiliateLinks!=='function')return [];
  const text=[post.text,typeof post.replyText==='string'?post.replyText:''].filter(Boolean).join('\n');
  return todayAffiliateLinks({...post,text}).filter(l=>['amazon','rakuten'].includes(l.kind)&&newsValidAffiliate(l.url,l.kind));
 }
 // Read only: title equality is a suggestion, never a verified identity or ranking signal.
 window.sphRecallPastLinks=async ({url,title,jan},force=false)=>{
  const [posts]=await Promise.all([recallArchiveRead(force),newsRestoreDrafts()]);
  const name=recallNameKey(title),specific=recallSpecificName(name),sourceKey=recallExactUrl(url),out=[];
  const marks=Object.entries(newsState.marks||{}).filter(([u,m])=>recallExactUrl(u)===sourceKey&&m?.kind==='done').map(([,m])=>recallPostId(m.xUrl)).filter(Boolean);
  for(const p of posts){
   if(p.deletedAt||p.candidateExcluded||p.overseas)continue;
   const postUrl=[p.xUrl,p.tweetUrl,p.url].find(v=>recallPostId(v));
   const xId=recallPostId(postUrl),text=[p.text,typeof p.replyText==='string'?p.replyText:''].filter(Boolean).join('\n');
   const srcs=[p.sourceUrl,p.manufacturerInfo?.url,p.productUrl,p.url,...(text.match(/https?:\/\/[^\s<>"']+/g)||[])].filter(Boolean);
   const jans=jan?[...new Set([...(Array.isArray(p.productIds)?p.productIds.filter(v=>/^jan:(?:\d{8}|\d{13})$/.test(v)):[]),...[p.jan,p.productInfo?.jan].filter(v=>/^(?:\d{8}|\d{13})$/.test(String(v||''))).map(v=>'jan:'+v)])]:[];
   const exactJan=!!jan&&jans.length===1&&jans[0]==='jan:'+jan;
   let match=marks.includes(xId)&&xId?'過去投稿URL一致':exactJan?'JAN一致':sourceKey&&srcs.some(u=>recallExactUrl(u)===sourceKey)?'掲載元URL一致':'';
   if(!match&&specific){
    const lines=String(p.text||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).slice(0,30);
    const names=[recallNameKey(p.title)];
    for(let i=0;i<lines.length;i++)for(let count=1;count<=3&&i+count<=lines.length;count++){
     const pieces=lines.slice(i,i+count);if(pieces.some(l=>/https?:\/\/|^#|^@/.test(l)))break;names.push(recallNameKey(pieces.join(' ')));
    }
    if(names.includes(name))match='商品名一致・要確認';
   }
   if(!match)continue;
   // Different explicit JANs make a title-level or URL-level match ambiguous: do not suggest.
   if(jan&&jans.length&&(!exactJan))continue;
   const links=recallPostLinks(p);if(!links.length)continue;
   const date=String(p.lastRepostedAt||p.postedAt||p.date||'').slice(0,10);
   for(const l of links)out.push({...l,date,label:match,group:p.id||xId?'post:'+String(p.id||xId):'',postUrl:postUrl?new URL(postUrl).href:''});
  }
  for(const [draftUrl,entry] of newsState.drafts){
   if(!sourceKey||recallExactUrl(draftUrl)!==sourceKey||entry?.item?.url&&recallExactUrl(entry.item.url)!==sourceKey)continue;
   for(const kind of ['amazon','rakuten']){
    const link=entry?.affiliateLinks?.[kind];if(link&&newsValidAffiliate(link,kind))out.push({kind,url:link,date:Number.isFinite(entry.savedAt)?new Date(entry.savedAt).toISOString().slice(0,10):'',label:'ニュース下書き・掲載元一致',group:'draft:'+sourceKey});
   }
  }
  const weight=x=>x.label==='JAN一致'?0:x.label==='過去投稿URL一致'?1:x.label==='掲載元URL一致'?2:x.label==='ニュース下書き・掲載元一致'?3:4;
  out.sort((a,b)=>weight(a)-weight(b)||String(b.date).localeCompare(String(a.date)));
  return [...new Map(out.reverse().map(x=>[x.kind+'|'+x.url,x])).values()].reverse().slice(0,12);
 };
 window.sphRecallSource=async (now,refresh=false)=>{
  await newsRestoreMarks();
  const relevant=item=>{
   const title=String(item.title||'').normalize('NFKC');
   // A retailer or a keyword-feed result alone never proves a Sanrio product.
   const named=/サンリオ|sanrio|マイスウィートピアノ|ウサハナ|コロコロクリリン|ディアダニエル|はなまるおばけ|シナモエンジェルス|はぴだんぶい|パティ[＆&]ジミー|チアリーチャム|ふわふわにゃんこ|がおぱわるぅ|かぶきにゃんたろう|ボタンノーズ|たらいぐま|タイニーチャム|マシュマロみたいな|Hapidanbui|usahana|my sweet piano|キキ[＆&・]ララ|ジュエルペット/i.test(title)||!!characterNameForText(title);
   if(!named&&/しろたん|ちいかわ|すみっコぐらし|ミッフィー|スヌーピー|リラックマ|ポケモン|ディズニー/i.test(title))return false;
   return named||/^https:\/\/(?:www\.)?(?:sanrio\.co\.jp|puroland\.jp)\//i.test(item.url);
  };
  window.sphRecallRelevant=relevant;
  const rejected=item=>newsState.marks[item.url]?.kind==='skip'||!relevant(item);
  const cache=newsReadListCache(newsStorageKey('ListCacheV3'));
  const local=newsState.items.length?newsState.items:cache?.items||[];
  let refreshFailed=false;
  if(refresh||(!local.length&&!recallFreshNews.length&&now-recallFreshReadAt>15*60*1000)){recallFreshReadAt=now;try{const d=await newsRequest('list');if(Array.isArray(d.items))recallFreshNews=d.items;else refreshFailed=true;}catch{refreshFailed=true;}}
  const combined=new Map();
  // Read only: don't change shared news marks, drafts, archive or cached list.
  for(const item of [...local,...recallFreshNews]){
   if(!item?.url||!item.title||item.instagram||item.overseas||item.timingKind==='shipping'||item.timingKind==='event')continue;
   if(!domesticCandidates.trusted(item.url)&&!newsHasSource(item,'PR TIMES'))continue;
   if(rejected(item))continue;
   const k=newsArticleKey(item.url);if(!k)continue;
   const full=newsState.drafts.get(item.url)?.item;
   combined.set(k,{...item,...(full?.url===item.url?full:{}),image:full?.images?.[0]||item.image||item.thumbnail||''});
  }
  const listed=[...combined.values()],day0=Date.parse(domesticCandidates.today(now));
  const dated=scheduleRows(now).filter(e=>!rejected(e.item)&&e.day&&e.offset>=0&&e.offset<=14&&
   (e.fromNews?domesticCandidates.trusted(e.item.url)||newsHasSource(e.item,'PR TIMES'):true));
  for(const item of listed){
   for(const d of newsReleaseDates(item,day0,true)){
    if(d.start!==d.end||!['発売','登場','展開開始','予約開始'].includes(d.kind))continue;
    const day=new Date(d.start).toISOString().slice(0,10),offset=(d.start-day0)/dayMs;
    if(offset>=0&&offset<=14)dated.push({item,kind:d.kind,day,label:d.label,offset,fromNews:true});
   }
   for(const d of recallDeadlineDates(item,now)){
    const offset=(Date.parse(d.day)-day0)/dayMs;
    if(offset>=0&&offset<=14)dated.push({...d,item,offset,fromNews:true});
   }
  }
  const news=listed.filter(item=>/再入荷|再販|販売再開|予約再開/.test(item.title));
  let archive=new Map();
  try{
   const matches=domesticCandidates.reuse(await recallArchiveRead(true),undefined,now);
   for(const {post,evidence} of matches){
    const k=newsArticleKey(evidence.url);if(!k)continue;
    const date=String(post.lastRepostedAt||post.postedAt||post.date||'').slice(0,10);
    const found=typeof todayAffiliateLinks==='function'?todayAffiliateLinks(post).filter(l=>['amazon','rakuten'].includes(l.kind)&&newsValidAffiliate(l.url,l.kind)).map(l=>({kind:l.kind,url:l.url,date})):[];
    const v={id:canonicalPostKey(post),xUrl:post.xUrl,date,impressions:post.impressions,urlClicks:post.urlClicks??post.clicks,title:post.title,links:found};
    const prior=archive.get(k),posts=[...(prior?.posts||[]),v],stats=sphProductGroup.stats(posts);
    const links=[...new Map([...(prior?.links||[]),...found].map(l=>[l.kind+'|'+l.url,l])).values()].slice(0,8);
    archive.set(k,{date,impressions:stats.impressions,clicks:stats.clicks,ctr:stats.ctr,posts,links});
   }
  }catch{}
  const decorate=item=>{const k=newsArticleKey(item.url);return {...item,...(combined.get(k)||{}),recallArchive:archive.get(k)||null};};
  return {dates:dated.map(e=>({...e,item:decorate(e.item)})),news:news.map(decorate),refreshFailed};
 };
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
   const pg=sphProductGroup,dateGroups=pg.group(list,e=>pg.identity(e.item,e.item.title),(a,b,x,y)=>!!x.day&&x.day===y.day&&x.kind===y.kind&&pg.same(a,b));
   for(const group of dateGroups){
    const {item,kind,day,label,fromNews,open}=group[0];
    const link=document.createElement('a');link.className='small-btn link-btn';link.textContent='公式情報';
    link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';
    const schedule=kind+' '+(day?format.format(new Date(day+'T00:00:00Z')):label);
    if(fromNews||open){
     const actions=document.createElement('div');actions.className='post-queue-schedule-actions';
     actions.append(open?button('投稿準備',open):prepareNews(item),link);
     host.append(row(item.title,[schedule,item.source].filter(Boolean).join(' ／ '),actions));
    }else host.append(row(item.title,[schedule,item.source].filter(Boolean).join(' ／ '),link));
    if(group.length>1){
     const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='元情報 '+group.length+'件を見る';details.append(summary);
     for(const e of group){const a=document.createElement('a');a.href=e.item.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=e.item.title+' ／ '+e.item.source;const p=document.createElement('p');p.append(a);if(e.open||e.fromNews)p.append(e.open?button('投稿準備',e.open):prepareNews(e.item));details.append(p);}
     host.lastElementChild.firstChild.append(details);
    }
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
