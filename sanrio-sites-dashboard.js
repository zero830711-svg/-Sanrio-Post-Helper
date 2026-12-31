(()=>{
'use strict';
const ENDPOINT='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/sanrio-sites-insights.php';
const labels={sanrio:'サンリオ',smart:'Smart Work Lab'};
const el=(t,text,cls)=>{const n=document.createElement(t);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n};
const fmt=n=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('ja-JP'):'未取得';
const count=n=>typeof n==='number'&&Number.isFinite(n)?fmt(n):'記録なし';
const date=d=>d||'未取得';
function sourceText(m){if(!m)return '未取得';const map={ok:'取得済み',legacy:'前回保存データ',empty:'記録なし',unavailable:'未取得',error:'取得失敗',stale:'更新遅延',partial:'一部未取得',degraded:'一部失敗'};return (map[m.status]||'未確認')+(m.latest?' ／ '+m.latest:'')+(m.thresholded?' ／ 一部制限あり':'');}
function coverage(w){return w?.end?`${w.start}〜${w.end}（取得 ${w.observed}/${w.expected}日）`:'期間データなし';}
function linkSafe(url,domain){try{const v=new URL(url);const d=new URL(domain);return v.protocol==='https:'&&v.hostname===d.hostname&&!v.username&&!v.password&&!v.port&&!v.search&&!v.hash?v.href:null;}catch{return null}}
function mount(root,parent){
 root.className='sph-sites-panel';let current='all',period='7',tab='access',data=null,loaded=false,seq=0,loading=false;
 const header=el('div',null,'ssi-head'),title=el('h3','両ブログのSEO・収益分析'),refresh=el('button','更新','ssi-refresh');refresh.type='button';header.append(title,refresh);
 const statuses=el('p','開くと読み込みます。','ssi-muted');const sites=el('div',null,'ssi-buttons'),periods=el('div',null,'ssi-buttons'),tabs=el('div',null,'ssi-buttons'),body=el('div',null,'ssi-body');
 const groups=[sites,periods,tabs];root.append(header,statuses,...groups,body);
 const siteNames=[['all','両サイト'],['sanrio','サンリオ'],['smart','Smart Work Lab'],['x','X検索'],['threads','Threads']];
 function buttons(container,choices,active,choose){container.replaceChildren();for(const [id,name] of choices){const b=el('button',name);b.type='button';b.dataset.value=id;b.setAttribute('aria-pressed',String(active===id));b.onclick=()=>{choose(id);render()};container.append(b)}}
 function section(name){const h=el('h4',name,'ssi-subhead');body.append(h);return h;}
 function text(s,cls='ssi-muted'){body.append(el('p',s,cls))}
 function metric(parent,label,value,sub){const c=el('div',null,'ssi-metric');c.append(el('span',label),el('strong',value));if(sub)c.append(el('small',sub));parent.append(c)}
 function row(name,detail,url,domain){const r=el('article',null,'ssi-row'),href=linkSafe(url,domain);let label=el(href?'a':'strong',name);if(href){label.href=href;label.target='_blank';label.rel='noopener noreferrer'}r.append(label,el('small',detail));body.append(r)}
 function delta(n){return n==null?'前週比較：不足データ':`前週比 ${n>0?'+':''}${fmt(n)}%`;}
 function shortUrl(u,domain){return linkSafe(u,domain)?u.slice(domain.length)||'/':u;}
 function chart(trend,k,caption){section(caption);if(!trend?.length){text('日別データなし');return}const recent=trend.slice(-28),max=Math.max(1,...recent.map(x=>typeof x[k]==='number'?x[k]:0));const chart=el('div',null,'ssi-chart');chart.setAttribute('role','list');chart.setAttribute('aria-label',caption);
 for(const d of recent){const n=d[k],item=el('div',null,'ssi-barcell');item.setAttribute('role','listitem');item.setAttribute('aria-label',`${d.date} ${n==null?'未取得':fmt(n)}`);item.title=`${d.date} ${n==null?'未取得':fmt(n)}`;const bar=el('div',null,'ssi-bar');if(n==null)bar.classList.add('ssi-missing');else bar.style.height=`${Math.max(2,n/max*100)}%`;const space=el('div',null,'ssi-barspace');space.append(bar);item.append(space,el('small',d.date.slice(-2)));chart.append(item);}body.append(chart);text('灰色：未取得日（0に換算しません）');}
 function summaryCard(key,s){const c=el('article',null,'ssi-summary');c.append(el('h4',labels[key]));if(s?.status!=='ok'){c.append(el('p','分析データ未取得','ssi-muted'));body.append(c);return;}
 const w=s.periods?.[period],ga=w?.ga||{},g=w?.search||{},ix=s.index||{};const grid=el('div',null,'ssi-grid');metric(grid,'ブログ閲覧',fmt(ga.pv)+' PV',ga.end?`GA4 ${ga.observed}/${ga.expected}日`:'');metric(grid,'検索クリック',fmt(g.clicks),g.end?`GSC ${g.observed}/${g.expected}日`:'');metric(grid,'検索表示',fmt(g.impressions),g.ctr==null?'':`CTR ${fmt(g.ctr)}%`);metric(grid,'登録済み（検査範囲）',ix.indexed==null?'未検査':`${fmt(ix.indexed)} / ${fmt(ix.sample)}件`,ix.latest?`検査 ${ix.latest}`:'');c.append(grid,el('small',`GA4最終日 ${date(ga.end)} ／ GSC最終日 ${date(g.end)}${s.sources?.gsc_total?.dataState==='final'?'（確定）':'（保存済み・確定未確認）'}`,'ssi-muted'));
 const b=el('button','詳しい分析');b.type='button';b.onclick=()=>{current=key;tab='access';render()};c.append(b);body.append(c);}
 function render(){
  buttons(sites,siteNames,current,id=>{current=id;tab='access'});buttons(periods,[['7','7日間'],['28','28日間']],period,id=>{period=id});
  tabs.hidden=current==='all'||current==='x'||current==='threads';if(!tabs.hidden)buttons(tabs,[['access','アクセス'],['search','検索'],['affiliate','購入先'],['lifecycle','成果・改善'],['index','登録状況'],['ai','AI検索'],['bing','Bing'],['speed','速度'],['bot','巡回']],tab,id=>{tab=id});
  body.replaceChildren();if(loading&&!data){text('集計中…');return}if(!data){text('「更新」で取得してください。');return}
  if(current==='threads'){
   section('Threads　@fansanrio_jp');
   const t=data.threads;
   if(!t?.posts){text('初回同期待ち');return}
   const start=new Date(Date.parse(t.at)+32400000-(Number(period)-1)*86400000).toISOString().slice(0,10);
   text(start+' 以降に公開した直近50件までの累計値・閲覧順 ／ 同期 '+new Date(t.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}));
   const posts=t.posts.filter(p=>p.day>=start).sort((a,b)=>(b.views??-1)-(a.views??-1));
   if(!posts.length)text('期間内の投稿はありません');
   for(const p of posts){
    const a=el('a',p.day+' '+p.title);
    if(/^https:\/\/(www\.)?threads\.(net|com)\//i.test(p.url)){a.href=p.url;a.target='_blank';a.rel='noopener noreferrer'}
    body.append(a);
    text(['閲覧','いいね','返信','再投稿','引用'].map((k,i)=>k+' '+(p[['views','likes','replies','reposts','quotes'][i]]??'未取得')).join(' ／ '));
   }
   return
  }
  if(current==='x'){
   const x=data.xSearch;
   section('Google検索でのX投稿の実績');
   text('X内の閲覧や購入成果は含みません。AI検索は全体の内数です。登録直後は表示まで約48時間かかる場合があります。');
   if(!x?.profiles){text('初回同期待ち');return}
   const start=new Date(Date.parse(x.end)-(Number(period)-1)*86400000).toISOString().slice(0,10);
   text(start+' ～ '+x.end+'（米国太平洋時間・速報含む）／ 同期 '+new Date(x.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}));
   const rate=([c,i])=>i+'表示 ／ '+c+'クリック ／ CTR '+(i?(100*c/i).toFixed(2)+'%':'算出不可');
   for(const [name,title] of [['sanrio_fan_jp','Sanrio fan info JP'],['otarhythm','ちいかわ fan info']]){
    section(title+'　@'+name);
    const p=x.profiles[name];
    if(!p?.verified){text('APIでプロパティを確認できません');continue}
    text('プロパティ確認済み');
    for(const [key,label] of [['total','検索全体'],['ai','AI検索'],['posts','投稿・プロフィール別'],['queries','検索語'],['postQueries','投稿別の検索語'],['aiPosts','AI検索に表示された投稿']]){
     const r=p[key];
     if(!r||!['ok','empty'].includes(r.state)){text(label+'　未取得 '+(r?.state||''));continue}
     const items=r.rows.filter(a=>a[0]>=start&&a[0]<=x.end);
     if(!items.length){text(label+'　期間内のデータ待ち');continue}
     const group=new Map();
     for(const a of items){const k=JSON.stringify(a.slice(1,-2)),v=group.get(k)||[0,0];v[0]+=a.at(-2);v[1]+=a.at(-1);group.set(k,v)}
     if(['total','ai'].includes(key)){row(label,rate(group.get('[]'))+' ／ '+items.length+'日分');continue}
     text(label+(r.limited?'（取得上限）':''));
     for(const [keyText,values] of [...group].sort((a,b)=>b[1][1]-a[1][1]).slice(0,10)){
      const [first,query]=JSON.parse(keyText);
      const url=key!=='queries'&&/^https:\/\/(?:www\.)?(?:twitter|x)\.com\//i.test(first)?first:null;
      row(query?query+'　'+first:first,rate(values),url,url||'https://x.com/')
     }
    }
   }return
  }
  if(current==='all'){summaryCard('sanrio',data.sites.sanrio);summaryCard('smart',data.sites.smart);text('GA4とSearch Consoleの集計日は異なります。数値は確認できた取得行の集計で、未取得日は0に含めません。');return}
  const s=data.sites[current];if(s?.status!=='ok'){text('このサイトは読み取れませんでした。もう一度更新してください。');return}
  const w=s.periods?.[period],ga=w?.ga||{},g=w?.search||{},ix=s.index||{};
  const ext=s.ext_search?.data||{},end=ext.end,days=Number(period);
  const after=end?new Date(Date.parse(end)-(days-1)*86400000).toISOString().slice(0,10):'';
  const within=d=>d>=after&&d<=end;
  const descState=x=>x?.state==='empty'?'該当行なし':x?.state==='http404'?'データなし（404）':'未取得 '+(x?.state||'');
  const sum=(rows,k)=>rows.reduce((v,a)=>v+Number(a[k]||0),0);
  const rates=(c,i)=>i+'表示 ／ '+c+'クリック ／ CTR '+(i?(100*c/i).toFixed(2)+'%':'算出不可');
  if(tab==='lifecycle'){
   const life=s.lifecycle,stamp=life?.at?new Date(life.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'未取得';
   section('記事の公開後3・7・14・28日');
   text('公開翌日からの各固定期間。GA4は日本時間、検索は米国太平洋時間。取得日と記事に実際の記録があった日を区別します。購入先クリックは報酬ではありません。');
   text('記事情報 '+stamp+' ／ '+(life?.state==='ok'?'取得 '+life.inventoryCount+'記事':'取得待ち・一部未取得')+'（最新100件＋更新100件を重複除外）');
   const metricRow=(label,x,key)=>{if(!x)return label+' 未取得';const c=v=>v==null?'記録なし':fmt(v);let val=key==='ga'?c(x.pv)+' PV':key==='affiliate'?'Amazon '+c(x.amazon)+'・楽天 '+c(x.rakuten)+'回':c(x.impressions)+'表示・'+c(x.clicks)+'クリック'+(x.position==null?'':'・平均'+x.position+'位');return label+' '+val+' ／ 取得 '+x.observed+'/'+x.expected+'日・記事記録 '+x.matched+'日 ('+x.start+'〜'+x.end+')';};
   const windowRows=(host,x)=>{for(const [key,label] of [['ga','閲覧'],['affiliate','購入先'],['search','Google検索']])host.append(el('small',metricRow(label,x?.[key],key),'ssi-life-metric'));};
   function articleHeader(a){const h=el('a',a.title||shortUrl(a.url,s.domain));const u=linkSafe(a.url,s.domain);if(u){h.href=u;h.target='_blank';h.rel='noopener noreferrer'}return h;}
   const cohort=el('details',null,'ssi-life-cohort');cohort.append(el('summary','公開後の実績（'+(life?.articles?.length||0)+'記事）'));
   if(life?.state==='ok')for(const a of (life.articles||[])){
    const box=el('details',null,'ssi-life-card'),summary=el('summary',(a.title||shortUrl(a.url,s.domain))+' ／ 公開'+a.age+'日');box.append(summary,articleHeader(a));
    for(const n of [3,7,14,28]){const item=el('div',null,'ssi-life-window');item.append(el('strong',n+'日間'));windowRows(item,a.windows?.[n]);box.append(item);}
    cohort.append(box);
   }
   if(life?.articles?.length)body.append(cohort);
   if(!life?.articles?.length)text('公開日照合済みの記事データがまだありません。');
   section('SEO改善候補（確認・リライト）');
   const queue=window.sphActionInsights?.seoQueue(data)||{ready:[],hold:[]};
   const queueRows=queue.ready.filter(x=>x.key===current);
   for(const a of queueRows)row(a.type+' ｜ '+shortUrl(a.url,s.domain),a.reason,a.url,s.domain);
   if(!queueRows.length)text('確認基準を満たす候補なし、または取得データ不足。');
   if(queue.hold.some(x=>x.key===current)){section('再変更せず効果測定中');for(const a of queue.hold.filter(x=>x.key===current))row(shortUrl(a.url,s.domain),a.reason+' ／ 更新直後または既存比較試験中',a.url,s.domain);}
   section('記事更新前後の比較（各7日）');
   text('WordPress更新日時を基準にした観測です。更新内容やSEOの因果関係を自動判定しません。更新当日は除外し、欠けたデータを0扱いしません。');
   const changes=el('details',null,'ssi-life-cohort');changes.append(el('summary','更新比較（'+(life?.updates?.length||0)+'記事）'));
   for(const a of life?.updates||[]){
    const box=el('details',null,'ssi-life-card');box.append(el('summary',(a.title||shortUrl(a.url,s.domain))+' ／ 更新 '+a.modified.slice(0,10)),articleHeader(a));
    for(const [k,label] of [['before','更新前7日'],['after','更新後7日']]){const item=el('div',null,'ssi-life-window');item.append(el('strong',label));windowRows(item,a.change?.[k]);box.append(item);}changes.append(box);
   }
   if(life?.updates?.length)body.append(changes);
   if(!life?.updates?.length)text('比較対象のWordPress更新記録なし。');
   if(current==='sanrio'){section('既存SEO比較試験');text('12/31：内部リンク試験（対象7・比較7 URL）とCSS軽量化試験（対象2記事）。1/1・1/7・1/14の確認までは再変更を優先しません。登録状況タブの既存試験結果と併せてご確認ください。');}
   return;
  }
  if(tab==='ai'){
   section('Google生成AI検索');text('ウェブ検索全体の内数です。速報値を含みます。平均順位と検索語は対象外です。');
   if(ext.ai?.state!=='ok'){text(descState(ext.ai));return}
   const rows=ext.ai.rows.filter(a=>within(a[0])).sort((a,b)=>a[0].localeCompare(b[0]));
   text(after+' ～ '+end+' ／ 記録 '+rows.length+'日');
   if(rows.length)row('期間合計',rates(sum(rows,1),sum(rows,2)));else text('期間内の記録なし');
   chart(rows.map(([date,c,i])=>({date,i})),'i','日別表示回数');
   section('表示された記事');
   const by=new Map();
   for(const [day,url,c,i] of ext.ai_pages?.rows||[])if(within(day)){const v=by.get(url)||[0,0];by.set(url,[v[0]+c,v[1]+i])}
   if(!by.size)text(ext.ai_pages?.state==='ok'?'期間内の記録なし':descState(ext.ai_pages));
   for(const [url,[c,i]] of [...by].sort((a,b)=>b[1][1]-a[1][1]).slice(0,15))row(shortUrl(url,s.domain),rates(c,i),url,s.domain);
   section('日別の表示とクリック');for(const [date,c,i] of rows.reverse())row(date,rates(c,i));return
  }
  if(tab==='bing'){
   section('Bing 検索');text('取得 '+date(s.ext_search?.day)+' ／ Googleとは別集計');
   for(const [key,label] of [['GetRankAndTrafficStats','サイト全体'],['GetCrawlStats','クロール'],['GetQueryStats','検索語'],['GetPageStats','ページ']]){
    const v=ext[key];section(label);
    if(v?.state!=='ok'){text(descState(v));continue}
    const last=v.rows[0].day,cut=new Date(Date.parse(last)-(days-1)*86400000).toISOString().slice(0,10),rs=v.rows.filter(x=>x.day>=cut);
    text('最終記録 '+last+' ／ API返却分');
    if(key==='GetCrawlStats'){for(const a of rs.slice(0,5))row(a.day,'クロール '+fmt(a.CrawledPages)+' ／ エラー '+fmt(a.CrawlErrors)+' ／ 登録 '+fmt(a.InIndex));continue}
    if(key==='GetRankAndTrafficStats'){row('期間合計',rates(sum(rs,'Clicks'),sum(rs,'Impressions')));continue}
    const by=new Map();for(const a of rs){const k=a.Page||a.Query;if(k)by.set(k,[...(by.get(k)||[]),a])}
    for(const [k,items] of [...by].sort((a,b)=>sum(b[1],'Impressions')-sum(a[1],'Impressions')).slice(0,10))row(k,rates(sum(items,'Clicks'),sum(items,'Impressions')),key==='GetPageStats'?k:null,s.domain)
   }return
  }
  if(tab==='speed'){
   section('モバイル速度　'+date(s.ext_speed?.day));text('最新測定。ラボは単発、CrUXは実利用の75パーセンタイル。時間はミリ秒、CLSは単位なし。');
   const val=v=>v==null?'未取得':String(Math.round(Number(v)*1000)/1000);
   const field=x=>x?.state==='ok'?['LCP','CLS','INP'].map((k,i)=>k+' '+val(x.rows.values[i])).join(' ／ '):descState(x);
   for(const x of s.ext_speed?.data||[]){
    row(shortUrl(x.url,s.domain)||'トップ',x.lab.state==='ok'?'ラボ '+['LCP','CLS','TBT','初期応答'].map((k,i)=>k+' '+val(x.lab.rows.values[i])).join(' ／ '):descState(x.lab),x.url,s.domain);
    text('CrUX ページ '+field(x.field));if(x.origin)text('CrUX サイト全体 '+field(x.origin));
    for(const tip of x.lab.rows?.tips||[])text('改善候補　'+tip)
   }return
  }
  if(tab==='bot'){
   section('Googlebot 生ログ');text('ロリポップの取得済み日だけを表示。DNSの逆引き・正引きで確認したリクエスト数です。');
   if(!s.bot?.length)text('未取込');
   for(const [day,n,paths,e4,e5,other] of (s.bot||[]).slice(0,days))row(day,n+'回 ／ '+paths+'パス ／ 4xx '+e4+'件 ／ 5xx '+e5+'件 ／ 未確認 '+other+'件');
   const details=el('details'),a=el('textarea'),b=el('button','集計を保存'),msg=el('p');
   a.placeholder='集計済みの数値JSONのみ';a.setAttribute('aria-label','ログ集計JSON');b.type='button';
   details.append(el('summary','集計データ取込'),a,b,msg);body.append(details);
   b.onclick=async()=>{b.disabled=true;try{
    const values=JSON.parse(a.value);
    if(!Array.isArray(values)||!values.every(v=>Array.isArray(v)&&v.length===7&&['smart','sanrio'].includes(v[0])&&/^\d{4}-\d\d-\d\d$/.test(v[1])&&v.slice(2).every(Number.isSafeInteger)))throw Error();
    const r=await fetch(ENDPOINT,{method:'POST',headers:{Authorization:'Bearer '+localStorage.getItem('sanrioCloudSyncKey').trim(),'Content-Type':'application/json'},body:JSON.stringify(values),redirect:'error'});
    if(!r.ok||!(await r.json()).ok)throw Error();await load()
   }catch{msg.textContent='保存できませんでした。入力形式と接続を確認してください。'}finally{b.disabled=false}};return
  }
  if(tab==='access'){
   text('GA4：'+coverage(ga)+' ／ 日本時間');text(sourceText(s.sources?.ga4_total?.parsedDays?s.sources.ga4_total:s.sources?.ga4));
   const grid=el('div',null,'ssi-grid');metric(grid,'ページ閲覧',fmt(ga.pv)+' PV',ga.basis==='page_rows_only'?'取得行の合計':'サイト全体の日別集計');metric(grid,'セッション',fmt(ga.sessions),ga.basis==='page_rows_only'?'サイト全体の計測待ち':'');body.append(grid);if(period==='7')text(delta(ga.weekChange));
   chart(ga.trend,'pv','日別PV');section('SNS・検索からの流入（PV）');for(const name of ['X','Threads','Pinterest','Google検索','直接','その他']){const x=ga.social?.find(r=>r.key===name);row(name,count(x?.count)+' PV');}text('参照元の記録に基づく集計。参照元不明やアプリの計測制限があります。');
   section('アクセスの多いページ');for(const r of ga.pages||[])row(shortUrl(r.key,s.domain),fmt(r.count)+' PV',r.key,s.domain);if(!ga.pages?.length)text('ページ別データ未取得');
   section('流入元別');for(const r of ga.traffic||[])row(r.key,fmt(r.count)+' PV');
  }else if(tab==='search'){
   text('Search Console：'+coverage(g)+' ／ 米国太平洋時間');text(sourceText(s.sources?.gsc_total)+' ／ '+(s.sources?.gsc_total?.dataState==='final'?'確定データ':'前回保存・確定未確認'));
   const grid=el('div',null,'ssi-grid');metric(grid,'検索クリック',fmt(g.clicks));metric(grid,'表示回数',fmt(g.impressions));metric(grid,'CTR',g.ctr==null?'未取得':fmt(g.ctr)+'%');metric(grid,'平均順位',g.position==null?'未取得':fmt(g.position)+'位');body.append(grid);if(period==='7')text(delta(g.weekChange));chart(g.trend,'clicks','日別検索クリック');
   const desc=r=>`${fmt(r.impressions)}表示 ／ ${fmt(r.clicks)}クリック ／ CTR ${r.ctr==null?'—':fmt(r.ctr)+'%'} ／ ${r.position==null?'順位不明':fmt(r.position)+'位'}`;
   section('改善候補（平均4〜20位・表示10回以上）');for(const r of g.improve||[])row(shortUrl(r.key,s.domain),desc(r),r.key,s.domain);if(!g.improve?.length)text('条件を満たす取得済みページなし。記事の一律変更はしません。');
   section('ページ別の検索実績');for(const r of g.pages||[])row(shortUrl(r.key,s.domain),desc(r),r.key,s.domain);if(!g.pages?.length)text('ページ別記録なし');
   section('検索キーワード');for(const r of g.queries||[])row(r.key,desc(r));if(!g.queries?.length)text('キーワード別記録なし（非表示の検索語もあります）');
  }else if(tab==='affiliate'){
   const a=ga.affiliate||{},m=s.sources?.ga4_affclick; text('GA4 購入先クリック：'+(ga.end?`${ga.start}〜${ga.end}`:'取得待ち'));text(sourceText(m)+' ／ イベント記録 '+(a.observed??0)+'日');const grid=el('div',null,'ssi-grid');metric(grid,'Amazon送客クリック',count(a.amazon));metric(grid,'楽天送客クリック',count(a.rakuten));body.append(grid);
   text('クリックは購入・成果報酬ではありません。未取得または記録のないイベントを0とは扱いません。');section('購入先クリックの記録がある記事');for(const r of a.pages||[])row(shortUrl(r.url,s.domain),`Amazon ${count(r.amazon)} ／ 楽天 ${count(r.rakuten)}`,r.url,s.domain);if(!a.pages?.length)text('記事別イベントの取得待ち');section('実際の成果報酬');text('Amazon・楽天の報酬データは未取得。自動取得が確認できた場合のみ追加します。CSVの手動入力は不要です。');
  }else{
   text('URL検査：'+date(ix.latest)+' ／ '+sourceText({status:ix.status}));const grid=el('div',null,'ssi-grid');metric(grid,'登録済み',ix.indexed==null?'未検査':fmt(ix.indexed)+'件');metric(grid,'未検出',ix.unknown==null?'未検査':fmt(ix.unknown)+'件');metric(grid,'その他',ix.other==null?'未検査':fmt(ix.other)+'件');metric(grid,'直近検査のユニークURL',ix.latest?fmt(ix.sample)+'件':'未検査');body.append(grid);if(ix.latestAudit)text(`今回 実行${ix.latestAudit.attempted}件・取得成功${ix.latestAudit.verified}件・失敗${ix.latestAudit.errors}件`);text('サンプルの検査結果であり、サイト全体のインデックス登録率ではありません。');if(ix.study?.groups){section('内部リンク比較検証 '+ix.study.day);for(const [k,v] of Object.entries(ix.study.groups))row(k==='target'?'改善対象':'比較対象',`取得 ${v.verified}/${v.planned}件 ／ 登録 ${v.indexed}件 ／ 変更後の巡回 ${v.crawled_since_intervention??'未確認'}件`);}
   section('Google・Bing 同一URL比較');
   text('同じURLのGoogle検査とBingの検索表示・巡回情報を照合。Bingの表示実績や巡回日は現在の登録確定ではありません。記録なしと未登録を区別します。');
   const cmp=window.sphActionInsights?.comparisons(s,period)||[];
   if(!cmp.length)text('比較用データの取得待ち');
   for(const r of cmp.slice(0,10)){
    const detail=[(r.opportunity?'改善候補 ／ ':'')+'Google '+r.google+'（検査 '+r.scan+'）','Google 最終巡回 '+date(r.googleCrawl)+' ／ 検索 '+(r.googleImpressions==null?'記録なし':fmt(r.googleImpressions)+'表示'),'Bing検索 '+(r.bingImpressions==null?'記録なし':fmt(r.bingImpressions)+'表示')+' ／ 最終巡回 '+date(r.bingCrawl),r.bingState==='ok'?'Bing URL情報取得済み（登録確定は未確認）':'Bing URL情報未取得'].join(' ／ ');
    row(shortUrl(r.url,s.domain),detail,r.url,s.domain);
   }

  }
 }
 async function load(){if(loading)return;const key=localStorage.getItem('sanrioCloudSyncKey')?.trim(),request=++seq;data=null;loaded=false;if(!key){loading=false;statuses.textContent='管理で同期キーを設定すると表示されます。';window.sphActionInsights?.setData(null,'');render();return;}loading=true;refresh.disabled=true;statuses.textContent='集計を取得中…';render();
  try{const r=await fetch(ENDPOINT,{headers:{Authorization:'Bearer '+key},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();const j=await r.json();if(request!==seq)return;if(localStorage.getItem('sanrioCloudSyncKey')?.trim()!==key||j.ok!==true||j.schema!==1||!j.sites)throw Error();data=j;loaded=true;statuses.textContent='ロリポップの保存データを表示中';window.sphActionInsights?.setData(j,key);}
  catch{if(request===seq){statuses.textContent='統合データを取得できません。再更新してください。';window.sphActionInsights?.setData(null,key)}}
  finally{if(request===seq){loading=false;refresh.disabled=false;render();}}
 }
 window.sphActionInsights?.attachLoader(load);refresh.onclick=load;parent.addEventListener('toggle',()=>{if(parent.open&&!loaded&&!loading)load()});render();if(parent.open)load();
}
window.sphSitesDashboard={mount};
})();
