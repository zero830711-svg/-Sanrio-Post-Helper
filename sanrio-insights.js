(()=>{
'use strict';
let data,articles=[],period='',tab=0,terms=[];
const make=(tag,text)=>{const el=document.createElement(tag);el.textContent=text??'';return el};
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s/g,'');
window.sphSearchBonus=x=>terms.some(([q])=>norm([x.title,x.name,x.text,x.productName].join(' ')).includes(norm(q)))?3:0;
const box=make('details'),summary=make('summary','アクセス分析・検索順位・登録状況'),nav=make('div'),body=make('div'),status=make('p'),refresh=make('button','更新');
box.id='sphInsights';box.append(summary,status,refresh,nav,body);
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
  line('GA4　'+d.views.toLocaleString()+' PV','h3');
  line(d.gaDays[0]+' ～ '+d.gaDays.at(-1)+'（'+d.gaDays.length+'日分・取得行の合計）');
  line('流入元別の表示回数','h4');for(const [key,v] of d.traffic)row(key,v+' PV');
  line('よく読まれたページ','h4');for(const [path,v] of d.pages)row(path,v+' PV',path.startsWith('/')?'https://sanrio-fan.site'+path:null)
 }else if(tab===1){
  line(d.start+' ～ '+d.end+'（米国太平洋時間・速報値を含む）');
  line('急上昇した検索語','h3');line('直近7日間の表示が10回以上で前週の2倍以上。両週に記録がある語を対象にします。');
  if(!d.terms.length)line('該当なし。検索による加点はありません。');
  for(const [q,v,b] of d.terms)row(q,b+'回 → '+v+'回');
  for(const [title,list] of [['サイト全体',d.total],['検索語別',d.queries],['ページ別',d.search]]){
   line(title,'h4');if(!list.length)line('表示できるデータがありません。');
   for(const [k,c,i,r,p] of list)row(k==='total'?'Google検索':k.replace('https://sanrio-fan.site/','/'),i+'表示 ／ '+c+'クリック ／ CTR '+r+'% ／ 平均'+p+'位',list===d.search?k:null)
  }
 }else{
  line('URL検査　直近29回分','h3');line('毎日最大5件を巡回。検査したURLの最新結果のみ表示します。');
  if(!d.history.length)line('検査結果はまだありません。');
  for(const [url,v,reason,crawl,canonical,date,prev] of d.history)row(url.replace('https://sanrio-fan.site/','/'),date+'　'+(prev==='PASS'&&v!=='PASS'?'前回登録済み・要確認 ／ ':'')+(v==='PASS'?'登録済み':reason||v)+' ／ 最終クロール '+(crawl?.slice(0,10)||'不明')+(canonical&&canonical!==url?' ／ Google選択 '+canonical:''),url)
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
 terms=fresh?d.terms:[];
 status.textContent='同期 '+new Date(d.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+(fresh?'':' ／ 更新待ち・加点停止');
 draw();if(terms.length&&typeof renderToday==='function')renderToday().catch(()=>{})
 }catch{status.textContent='分析を取得できません。同期キーと通信状況をご確認ください。'}
 finally{refresh.disabled=false}
}
refresh.onclick=load;
document.addEventListener('DOMContentLoaded',()=>{
 document.querySelector('#todayHomePanel .today-head')?.after(box);
 document.head.append(make('style','#sphInsights{padding:12px;margin:10px 0;background:#fff8fb;color:#493347;border:1px solid #efcfdf;border-radius:14px;overflow-wrap:anywhere;font-size:14px}#sphInsights summary{font-weight:700;cursor:pointer}#sphInsights>div:first-of-type{display:flex;flex-wrap:wrap;gap:4px;margin:10px 0}#sphInsights button{font-size:13px;padding:7px 9px;min-height:38px;width:auto}#sphInsights [aria-pressed=false]{background:white;color:#87365e;border:1px solid #dfb5c7}#sphInsights article{background:white;border-radius:8px;padding:10px;margin:5px 0;line-height:1.65}#sphInsights a{color:#8d295a}'));
 load()
});
})();