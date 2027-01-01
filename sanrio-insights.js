(()=>{
'use strict';
let data,articles=[],period='',tab=0,terms=[];
const make=(tag,text)=>{const el=document.createElement(tag);el.textContent=text??'';return el};
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s/g,'');
window.sphSearchBonus=x=>terms.some(([q])=>norm([x.title,x.name,x.text,x.productName].join(' ')).includes(norm(q)))?3:0;
const box=make('details'),summary=make('summary','両ブログのSEO・収益分析'),nav=make('div'),body=make('div'),status=make('p'),refresh=make('button','更新');
box.id='sphInsights';const integrated=make('div'),legacy=make('details'),legacySummary=make('summary','サンリオ詳細（既存のURL検査・日次記事）');legacy.className='ssi-legacy';nav.className='ssi-legacy-nav';legacy.append(legacySummary,status,refresh,nav,body);box.append(summary,integrated,legacy);window.sphSitesDashboard?.mount(integrated,box);
refresh.type='button';refresh.className='small-btn';
const labels=['アクセス','検索','購入先','登録状況'];
labels.forEach((name,i)=>{const b=make('button',name);b.type='button';b.onclick=()=>{tab=i;draw()};nav.append(b)});
function draw(){
 body.replaceChildren();[...nav.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(tab===i)));
 const line=(s,tag='p')=>body.append(make(tag,s));
 function row(name,detail,url){
  const p=make('article'),link=make(url&&url.startsWith('https://sanrio-fan.site/')?'a':'strong',name);
  if(link.tagName==='A'){link.href=url;link.target='_blank';link.rel='noopener noreferrer'}
  p.append(link,make('div',detail));body.append(p)
 }
 if(tab===2){
  line('購入先クリック数順','h3');line(period||'今日のブログの集計待ち');
  line('日次記事で計測したクリックです。注文数・報酬額は含みません。');
  if(!articles.length)line('対象記事の計測データがありません。');
  for(const r of articles)row(r.title,'Amazon '+r.amazon+'回 ／ 楽天 '+r.rakuten+'回 ／ 操作あり閲覧 '+r.views+(r.partial||r.saturated?'（一部計測）':''),r.url);
  return
 }
 if(!data)return;
 const d=data;
 if(!tab){
  line(d.gaDays?.length?'GA4　'+d.views.toLocaleString()+' PV':'GA4　取得できたデータなし','h3');
  if(d.gaDays?.length)line(d.gaDays[0]+' ～ '+d.gaDays.at(-1)+'（'+d.gaDays.length+'日分・取得行の合計。未取得日は0として扱いません）');
  line('流入元別の表示回数','h4');for(const [key,v] of d.traffic)row(key,v+' PV');
  line('よく読まれたページ','h4');for(const [path,v] of d.pages)row(path,v+' PV',path.startsWith('/')?'https://sanrio-fan.site'+path:null)
 }else if(tab===1){
  line(d.health?.sources?.gsc_total?.latest?'最終取得可能日 '+d.health.sources.gsc_total.latest+'（米国太平洋時間・確定データ）':d.health?'検索データ未取得／取得状態を確認してください。':d.start+' ～ '+d.end+'（米国太平洋時間・速報値を含む）');
  line('急上昇した検索語','h3');line('直近7日間の表示が10回以上で前週の2倍以上。両週に記録がある語を対象にします。');
  if(!d.terms.length)line('該当なし。検索による加点はありません。');
  for(const [q,v,b] of d.terms)row(q,b+'回 → '+v+'回');
  for(const [title,list] of [['サイト全体',d.total],['検索語別',d.queries],['ページ別',d.search]]){
   line(title,'h4');if(!list.length)line('表示できるデータがありません。');
   for(const [k,c,i,r,p] of list)row(k==='total'?'Google検索':k.replace('https://sanrio-fan.site/','/'),i+'表示 ／ '+c+'クリック ／ CTR '+r+'% ／ 平均'+p+'位',list===d.search?k:null)
  }
 }else{
  line('URL検査　直近29回の最新結果','h3');
  const all=d.history,unknown=a=>/認識されていません|unknown to google/i.test(a[2]),indexed=a=>a[1]==='PASS';
  const missed=all.filter(unknown),ok=all.filter(indexed);
  line('登録済み '+ok.length+'件 ／ 未検出 '+missed.length+'件 ／ その他 '+(all.length-ok.length-missed.length)+'件');
  if(d.inspectionHealth?.status==='degraded')line('一部検査失敗・未確認。予約 '+(d.inspectionHealth.reserved??d.inspectionHealth.attempted)+'件・実行 '+d.inspectionHealth.attempted+'件・取得失敗 '+d.inspectionHealth.errors+'件。登録状態の分母に含めません。');
  line((d.scanDate||'')+'　検査成功 '+d.audit.length+'件 ／ 試行 '+(d.attempted?.length||d.audit.length)+'件。最新記事を優先し、残りは未検査・検査の古い順に最大100件。サイト全体の比率ではありません。');
  line('未検出と登録済みの比較','h4');
  const share=(items,fn)=>{const known=items.map(fn).filter(x=>x!=null),n=known.filter(Boolean).length;return known.length?Math.round(100*n/known.length)+'%（'+n+'/'+known.length+'）':'対象なし'};
  const age=a=>a[7]?.[0]?(Date.parse(a[5])-Date.parse(a[7][0]))/86400000:null;
  for(const [label,fn] of [
   ['日次商品記事',a=>a[0].includes('/sf-daily-product-')],
   ['検査時点で公開7日未満',a=>age(a)==null?null:age(a)<7],
   ['公開30日以上',a=>age(a)==null?null:age(a)>=30],
   ['サイトマップ情報なし',a=>a[7]?!a[7][1]:null],
   ['参照元情報なし',a=>a[7]?!a[7][2]:null]
  ])row(label,'未検出 '+share(missed,fn)+' ／ 登録済み '+share(ok,fn));
  line('情報なしはGoogleの応答に記載がない状態です。リンクやサイトマップの欠落を断定できません。公開日不明のURLは期間別集計から除外します。');
  const filters=make('div'),list=make('div');body.append(filters,list);
  function show(items){
   list.replaceChildren();let count=0;
   const more=make('button','さらに20件');more.type='button';
   function next(){
    more.remove();
    for(const a of items.slice(count,count+20)){
     const [url,v,reason,crawl,canonical,date,prev]=a;
     row(url.replace('https://sanrio-fan.site/','/'),date+'　'+(prev==='PASS'&&v!=='PASS'?'前回登録済み・要確認 ／ ':'')+(v==='PASS'?'登録済み':reason||v)+(a[7]?.[0]?' ／ 公開 '+a[7][0]:'')+' ／ 最終クロール '+(crawl?.slice(0,10)||'不明')+(canonical&&canonical!==url?' ／ Google選択 '+canonical:''),url);
     list.append(body.lastElementChild)
    }
    count+=20;if(count<items.length)list.append(more)
   }
   if(!items.length)list.append(make('p','該当なし'));more.onclick=next;next()
  }
  for(const [title,items] of [['未検出',missed],['登録済み',ok],['その他',all.filter(a=>!unknown(a)&&!indexed(a))],['全件',all]]){
   const b=make('button',title);b.type='button';b.onclick=()=>{for(const el of filters.children)el.setAttribute('aria-pressed',String(el===b));show(items)};filters.append(b)
  }
  filters.firstChild.click()
 }
}
window.sphClickRows=(rows,dates)=>{articles=[...rows].sort((a,b)=>b.amazon+b.rakuten-a.amazon-a.rakuten).slice(0,15);period=dates;draw()};
async function load(){
 const key=localStorage.getItem('sanrioCloudSyncKey')?.trim();terms=[];data=null;draw();
 if(!key){status.textContent='管理で同期キーを設定してください。';return}
 refresh.disabled=true;status.textContent='集計を取得中…';
 try{
 const r=await fetch('https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/sanrio-insights.php',{headers:{Authorization:'Bearer '+key},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error();
 const d=await r.json();if(!d.at||!Array.isArray(d.history)||localStorage.getItem('sanrioCloudSyncKey')?.trim()!==key)throw Error();
 data=d;const fresh=Date.now()-Date.parse(d.at)<48*3600000;
 const healthy=!d.health||!d.health.failed?.length;
 terms=fresh&&healthy?d.terms:[];
 status.textContent='同期 '+new Date(d.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+(fresh?'':' ／ 更新待ち・加点停止')+(healthy?'':' ／ 一部取得異常・加点停止');
 if(d.health?.sources){const m=d.health.sources;status.textContent+=' ／ GA4 '+(m.ga4?.latest||'未取得')+'・検索 '+(m.gsc_total?.latest||'未取得');}
 draw();if(terms.length&&typeof renderToday==='function')renderToday().catch(()=>{})
 }catch{status.textContent='分析を取得できません。同期キーと通信状況をご確認ください。'}
 finally{refresh.disabled=false}
}
refresh.onclick=load;
document.addEventListener('DOMContentLoaded',()=>{
 document.querySelector('#operationsPanel .opsContent')?.after(box);
 document.head.append(make('style','#sphInsights{padding:12px;margin:10px 0;background:#fff8fb;color:#493347;border:1px solid #efcfdf;border-radius:14px;overflow-wrap:anywhere;font-size:14px}#sphInsights summary{font-weight:700;cursor:pointer}#sphInsights .ssi-legacy-nav{display:flex;flex-wrap:wrap;gap:4px;margin:10px 0}#sphInsights button{font-size:13px;padding:7px 9px;min-height:38px;width:auto}#sphInsights [aria-pressed=false]{background:white;color:#87365e;border:1px solid #dfb5c7}#sphInsights article{background:white;border-radius:8px;padding:10px;margin:5px 0;line-height:1.65}#sphInsights a{color:#8d295a}'));
 load()
});
})();