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
 const siteNames=[['all','両サイト'],['sanrio','サンリオ'],['smart','Smart Work Lab']];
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
  tabs.hidden=current==='all';if(current!=='all')buttons(tabs,[['access','アクセス'],['search','検索'],['affiliate','購入先'],['index','登録状況']],tab,id=>{tab=id});
  body.replaceChildren();if(loading&&!data){text('集計中…');return}if(!data){text('「更新」で取得してください。');return}
  if(current==='all'){summaryCard('sanrio',data.sites.sanrio);summaryCard('smart',data.sites.smart);text('GA4とSearch Consoleの集計日は異なります。数値は確認できた取得行の集計で、未取得日は0に含めません。');return}
  const s=data.sites[current];if(s?.status!=='ok'){text('このサイトは読み取れませんでした。もう一度更新してください。');return}
  const w=s.periods?.[period],ga=w?.ga||{},g=w?.search||{},ix=s.index||{};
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
  }
 }
 async function load(){const key=localStorage.getItem('sanrioCloudSyncKey')?.trim(),request=++seq;data=null;loaded=false;if(!key){loading=false;statuses.textContent='管理で同期キーを設定すると表示されます。';render();return;}loading=true;refresh.disabled=true;statuses.textContent='集計を取得中…';render();
  try{const r=await fetch(ENDPOINT,{headers:{Authorization:'Bearer '+key},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();const j=await r.json();if(request!==seq)return;if(localStorage.getItem('sanrioCloudSyncKey')?.trim()!==key||j.ok!==true||j.schema!==1||!j.sites)throw Error();data=j;loaded=true;statuses.textContent='ロリポップの保存データを表示中';}
  catch{if(request===seq)statuses.textContent='統合データを取得できません。再更新してください。';}
  finally{if(request===seq){loading=false;refresh.disabled=false;render();}}
 }
 refresh.onclick=load;parent.addEventListener('toggle',()=>{if(parent.open&&!loaded&&!loading)load()});render();if(parent.open)load();
}
window.sphSitesDashboard={mount};
})();
