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
function build(posts){
 const unique=new Map(),groups=new Map();
 for(const x of posts){
  if(!x||x.deleted||x._deleted||x.deletedAt||x.isDeleted||x.excluded||num(x.impressions)<1000||[x.urlClicks,x.bookmarks].some(v=>v==null||v===''))continue;
  const id=String(x.postId||x.id||x.text||'');if(!id||num(unique.get(id)?.impressions)>=num(x.impressions))continue;
  unique.set(id,x);
 }
 const all=[];
 for(const [id,x] of unique){
  const {cat,ch}=features(x),imp=num(x.impressions),c=num(x.urlClicks),s=num(x.bookmarks);
  if(c>imp||s>imp)continue;
  const v={id,imp,c,s,ctr:c/imp,save:s/imp};all.push(v);
  for(const key of [ch&&cat&&ch+' × '+cat,cat,ch].filter(Boolean)){if(!groups.has(key))groups.set(key,[]);groups.get(key).push(v)}
 }
 const base=k=>all.length?Math.max(.0001,median(all.map(v=>v[k])),mean(all,k)*.25):1;
 const bc=base('ctr'),bs=base('save');
 return x=>{
  const {cat,ch}=features(x),id=String(x.postId||x.id||'');
  if(all.length<10)return null;
  for(const key of [ch&&cat&&ch+' × '+cat,cat,ch].filter(Boolean)){
   const rows=groups.get(key);if(!rows)continue;
   const a=id?rows.filter(v=>v.id!==id):rows,n=a.length;if(n<3)continue;
   const lift=(k,b)=>Math.log2((median(a.map(v=>v[k]))+b*.5)/(b*1.5));
   const score=Math.round(Math.max(0,Math.min(100,50+25*(lift('ctr',bc)*.65+lift('save',bs)*.35)*n/(n+6))));
   return {score,label:key,n,views:Math.round(mean(a,'imp')),clicks:Math.round(mean(a,'c')),saves:Math.round(mean(a,'s')),ctr:+(median(a.map(v=>v.ctr))*100).toFixed(2),save:+(median(a.map(v=>v.save))*100).toFixed(2)};
  }
  return null;
 };
}
let rate=()=>null;
function line(x){const r=x.rating||rate(x);return r?'おすすめ '+r.score+'点 ／ '+r.label+'・過去'+r.n+'件':'実績不足・評価保留'}
function detail(x){const r=x.rating||rate(x);if(!r)return '表示1,000以上でクリック・保存の記録がある類似投稿が不足しています。';return '平均表示 '+Number(r.views).toLocaleString('ja-JP')+' ／ 平均クリック '+r.clicks+' ／ 平均保存 '+r.saves+' ／ 中央値 CTR '+r.ctr+'%・保存率 '+r.save+'%'}
function html(x){
 const safe=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 return '<details class="sph-rating" style="font-size:13px;line-height:1.6;color:#85375b;grid-column:1/-1"><summary style="cursor:pointer;font-weight:700">'+safe(line(x))+'</summary>'+safe(detail(x))+'<br>表示1,000以上の類似投稿3件以上で集計。クリック率65%・保存率35%で評価。50点が基準です。</details>';
}
const api={html,features,build,line,detail,rate:x=>rate(x),refresh:posts=>{rate=build(posts)}};
if(typeof module==='object'&&module.exports){
 module.exports=api;
 if(require.main===module){const {posts,items}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));const evaluate=build(posts);process.stdout.write(JSON.stringify(items.map(x=>({rating:evaluate(x),topic:features(x).cat}))))}
}else root.sphRating=api;
})(globalThis);
