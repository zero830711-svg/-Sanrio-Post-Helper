/* Private editorial indicator. Never expose archive text or metrics in public articles. */
(function(root){
'use strict';
const categories=[
 ['ヘアアクセ',/ヘアクリップ|ヘアゴム|バレッタ|ヘアピン|カチューシャ/],
 ['カード用品',/カードケース|学生証|トレカ|パスケース|カードホルダー/],
 ['スマホ用品',/スマホ|iPhone|充電器|モバイル|AirPods|MagSafe/i],
 ['本・手芸',/イラスト|手芸|あみぐるみ|編みぐるみ|ぬりえ|塗り絵|ムック|書籍|編み物/],
 ['シール',/シール|ステッカー/],['フィギュア',/フィギュア|TOP TOY|ブラインドボックス/i],
 ['ぬいぐるみ',/ぬいぐるみ|マスコット|ぬい服/],['寝具',/寝具|まくら|枕|布団|毛布|ブランケット/],
 ['ポーチ',/ポーチ|巾着/],['バッグ',/バッグ|リュック|ショルダー|トート/],
 ['キーホルダー',/キーホルダー|キーリング|チャーム|キーチェーン/],['アクリル',/アクリル|アクスタ/],
 ['ファッション',/パジャマ|シャツ|ルームウェア|ソックス|靴下|スニーカー/],
 ['食器・ランチ',/食器|マグ|コップ|プレート|弁当箱|水筒|タンブラー/],
 ['タオル',/タオル|ハンカチ/],['文具',/文具|文房具|ノート|ペンケース|ボールペン|付箋/],
 ['美容',/リップ|コスメ|美容|フェイスマスク|ハンドクリーム|メイク/]];
const names=['ハローキティ','クロミ','マイメロディ','シナモロール','ポムポムプリン','ポチャッコ','ハンギョドン','マイスウィートピアノ','タキシードサム','こぎみゅん','リトルツインスターズ','バッドばつ丸','シュガーバニーズ','ウィッシュミーメル','あひるのペックル','けろけろけろっぴ','ぐでたま','ハローミミィ','チャーミーキティ','はなまるおばけ'];
function features(x){
 const t=[x.title,x.text].filter(Boolean).join(' ').normalize('NFKC').replace(/https?:\/\/\S+/gi,'').replace(/キキ[&＆と]ララ|キキララ/g,'リトルツインスターズ').replace(/マイメロ(?!ディ)/g,'マイメロディ').replace(/シナモン(?!ロール)/g,'シナモロール').replace(/(?<!ハロー|チャーミー)キティ/g,'ハローキティ');
 const chars=names.filter(n=>t.includes(n));
 const cat=categories.find(([,re])=>re.test(t))?.[0]||'';
 return {cat,ch:chars.length===1?chars[0]:''};
}
const num=x=>Math.max(0,Number(String(x??'').replace(/,/g,''))||0);
const mean=(a,k)=>a.reduce((s,x)=>s+x[k],0)/a.length;
const median=a=>{const b=a.slice().sort((x,y)=>x-y);return (b[Math.floor((b.length-1)/2)]+b[Math.floor(b.length/2)])/2};
function band(x){
 const prices=[...String(x.text||x.title||'').normalize('NFKC').matchAll(/(?<![\d,])(\d{1,3}(?:,\d{3})+|\d{2,6})\s*円/g)].map(m=>num(m[1]));
 const p=num(x.price||x.productInfo?.price)||(new Set(prices).size===1?prices[0]:0);
 return !p?'':p<1000?'千円未満':p<3000?'千〜3千円未満':p<5000?'3千〜5千円未満':'5千円以上';
}
function themes(x){
 const {cat,ch}=features(x),price=band(x),pair=ch&&cat&&ch+' × '+cat;
 return [pair&&price&&pair+' × '+price,pair,cat&&price&&cat+' × '+price,cat,ch].filter(Boolean);
}
function weighted(rows,k){
 const sorted=rows.slice().sort((a,b)=>a[k]-b[k]);
 let left=sorted.reduce((s,v)=>s+v.w,0)/2;
 for(const [i,v] of sorted.entries()){
  left-=v.w;if(left<0)return v[k];if(left===0)return (v[k]+sorted[i+1][k])/2;
 }
}
function build(posts,now=Date.now()){
 const month=t=>new Date(t+32400000).toISOString().slice(0,7);
 const lastYear=String(+month(now).slice(0,4)-1)+month(now).slice(4);
 const unique=new Map(),groups=new Map(),all=[];
 const known=x=>x!=null&&String(x).trim()!==''&&Number.isFinite(Number(String(x).replace(/,/g,'')))&&num(x)>=0;
 for(const x of posts){
  if(!x||x.deleted||x._deleted||x.deletedAt||x.isDeleted||x.excluded||num(x.impressions)<1000)continue;
  const id=String(x.postId||x.id||x.text||'');if(!id||num(unique.get(id)?.impressions)>=num(x.impressions))continue;
  unique.set(id,x);
 }
 for(const [id,x] of unique){
  const imp=num(x.impressions),date=Date.parse(x.postedAt||''),recent=date<=now&&now-date<90*86400000;
  const seasonal=Number.isFinite(date)&&month(date)===lastYear;
  const v={id,imp,w:recent?2:seasonal?1.5:1,recent,seasonal};
  const targets=new Map(Object.entries(x.archiveTargets||{}));
  for(const e of Array.isArray(x.entities?.urls)?x.entities.urls:[])if(e?.url&&e.expanded_url)targets.set(e.url,e.expanded_url);
  const urls=(String(x.text||'').match(/https?:\/\/[^\s<>"「」]+/gi)||[]).map(u=>u.replace(/[。、,.)）】]+$/g,'')).map(u=>/^https?:\/\/t\.co\//i.test(u)?targets.get(u)||u:u).filter(u=>/^https?:\/\//i.test(u)&&!/^https?:\/\/(?:www\.)?(?:t\.co|x\.com|twitter\.com|pic\.twitter\.com|pbs\.twimg\.com)\//i.test(u));
  const shop=urls.some(u=>/^https?:\/\/(?:[\w.-]+\.)?(?:amazon\.co\.jp|amazon\.com|amzn\.to|link\.amazon|r10\.to|rakuten\.co\.jp|rakuten\.ne\.jp)\//i.test(u));
  const blog=urls.some(u=>/^https?:\/\/(?:www\.)?sanrio-fan\.site\//i.test(u));
  if(urls.length&&known(x.urlClicks)&&num(x.urlClicks)<=imp){
   v.c=num(x.urlClicks);v.ctr=v.c/imp;
   if(shop&&!blog)v.shop=v.ctr;
   if(blog&&!shop)v.blog=v.ctr;
  }
  if(known(x.bookmarks)&&num(x.bookmarks)<=imp){v.s=num(x.bookmarks);v.save=v.s/imp}
  if(known(x.reposts)&&num(x.reposts)<=imp)v.spread=num(x.reposts)/imp;
  if(v.save==null&&v.spread==null&&v.ctr==null)continue;
  all.push(v);
  for(const k of themes(x)){if(!groups.has(k))groups.set(k,[]);groups.get(k).push(v)}
 }
 const base={};
 for(const k of ['ctr','save','spread','blog','shop']){
  const rows=all.filter(v=>v[k]!=null);
  if(rows.length>=3)base[k]=Math.max(.0001,weighted(rows,k),mean(rows,k)*.25);
 }
 return x=>{
  if(all.length<10)return null;
  const {cat,ch}=features(x),id=String(x.postId||x.id||'');
  for(const key of themes(x)){
   const a=(groups.get(key)||[]).filter(v=>v.id!==id),n=a.length;if(n<3)continue;
   const metric=k=>{
    const r=a.filter(v=>v[k]!=null),b=base[k],count=r.length;
    if(count<3||!b)return {count,score:null};
    const m=weighted(r,k);
    return {count,pct:+(m*100).toFixed(2),score:Math.round(Math.max(0,Math.min(100,50+25*Math.log2((m+b*.5)/(b*1.5))*count/(count+6))))};
   };
   const ctr=metric('ctr'),save=metric('save'),spread=metric('spread'),shop=metric('shop'),blog=metric('blog');
   const valid=[[ctr,50],[save,30],[spread,20]].filter(([m])=>m.score!=null);
   if(!valid.length)continue;
   const score=Math.round(valid.reduce((s,[m,w])=>s+m.score*w,0)/valid.reduce((s,[,w])=>s+w,0));
   const avg=k=>{const r=a.filter(v=>v[k]!=null);return r.length>=3?Math.round(mean(r,k)):'—'};
   return {score,label:key,n,recent:a.filter(v=>v.recent).length,seasonal:a.filter(v=>v.seasonal).length,confidence:n>=30?'高':n>=10?'中':'低',views:avg('imp'),clicks:avg('c'),saves:avg('s'),ctr:ctr.pct,save:save.pct,metrics:{ctr,save,spread,shop,blog}};
  }
  return null;
 };
}
let rate=()=>null;
function line(x){const r=x.rating?.metrics?x.rating:rate(x);return r?'おすすめ '+r.score+'点 ／ '+r.label+'・過去'+r.n+'件':'実績不足・評価保留'}
function detail(x){const r=x.rating?.metrics?x.rating:rate(x);if(!r)return '集計できる類似投稿が不足しています。';const field=(k,name)=>name+' '+(r.metrics[k].score==null?'保留':r.metrics[k].score+'点')+'（'+r.metrics[k].count+'件）';
 return [r.confidence?'母数による信頼度 '+r.confidence+' ／ 直近90日 '+r.recent+'件・前年同月 '+r.seasonal+'件':'',field('shop','収益期待度（通販クリック）'),field('spread','拡散期待度'),field('blog','ブログ誘導期待度'),'平均表示 '+Number(r.views).toLocaleString('ja-JP')+' ／ 平均クリック '+r.clicks+' ／ 平均保存 '+r.saves+' ／ 加重中央値 CTR '+(r.ctr==null?'—':r.ctr+'%')+'・保存率 '+(r.save==null?'—':r.save+'%')].join('\n')}
function html(x){
 const safe=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 return '<details class="sph-rating" style="font-size:13px;line-height:1.6;color:#85375b;grid-column:1/-1"><summary style="cursor:pointer;font-weight:700">'+safe(line(x))+'</summary>'+safe(detail(x)).replace(/\n/g,"<br>")+'<br>表示1,000以上、各3件から。直近90日は2倍、前年同月は1.5倍。リンク先不明のt.coはクリック集計から除外。総合はリンク付きのクリック率50・保存率30・リポスト率20の比率で、集計できる項目のみ使用。基準50点。通販とブログは本文のURLで分類。売上は未計測です。</details>';
}
const api={html,features,build,line,detail,rate:x=>rate(x),refresh:posts=>{rate=build(posts)}};
if(typeof module==='object'&&module.exports){
 module.exports=api;
 if(require.main===module){const {posts,items}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));const evaluate=build(posts);process.stdout.write(JSON.stringify(items.map(x=>({rating:evaluate(x),topic:features(x).cat}))))}
}else root.sphRating=api;
})(globalThis);
