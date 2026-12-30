/* Local, aggregate-only editorial style hint. Never output a past caption,
 * source URL, performance count, post ID or user data to the generation API. */
(function(root){
'use strict';
const rating=typeof module==='object'&&module.exports?require('./archive-score.js'):root.sphRating;
const patterns=[
 ['design',/柄|模様|モチーフ|デザイン|イラスト|カラー|配色|刺繍|プリント|お顔|フェイス|色合い|フォルム/u],
 ['use',/持ち歩|持ち運び|お出かけ|収納|取り付け|飾り|飾る|使って|使える|使いたい|デスク|食卓|バッグに|ポーチに|毎日使/u],
 ['detail',/サイズ|寸法|容量|対応機種|素材|全\s*[0-9０-９]+\s*(?:種|色)|[0-9０-９]+\s*(?:cm|mm|mL)/iu],
 ['fan',/推し|好きさん|好きな方|好きには|たまらない|気になる|可愛い|かわいい|キュート/u],
];
const num=v=>Number(String(v??'').replace(/,/g,''));
function raw(v){return String(v??'').normalize('NFKC').replace(/https?:\/\/[^\s<>]+|[#＃][^\s]+/gu,' ').trim()}
function hook(post){
 const lines=raw(post.text||post.title).split(/\r?\n/u).filter(l=>l.trim());
 // Identify only the first meaningful hook, not affiliate or footer wording.
 const head=lines.slice(0,3).join(' ').slice(0,180);
 let first=null;
 for(const [style,re] of patterns){const i=head.search(re);if(i>=0&&(!first||i<first[1]))first=[style,i]}
 return first?.[0]||'';
}
function build(posts,now=Date.now()){
 const unique=new Map(),groups=new Map();
 for(const x of posts||[]){
  const id=String(x?.postId||x?.id||'');
  if(!id||x.deleted||x._deleted||x.deletedAt||x.isDeleted||x.excluded)continue;
  const date=Date.parse(x.postedAt||'');
  if(!Number.isFinite(date)||date>now||now-date>365*86400000)continue;
  const imp=num(x.impressions),click=num(x.urlClicks),save=num(x.bookmarks);
  if(!Number.isFinite(imp)||imp<1000||x.urlClicks==null||x.bookmarks==null||String(x.urlClicks).trim()===''||String(x.bookmarks).trim()===''||!Number.isFinite(click)||!Number.isFinite(save)||click<0||save<0||click>imp||save>imp)continue;
  if(!unique.has(id)||unique.get(id).imp<imp)unique.set(id,{x,imp,click,save});
 }
 for(const {x,imp,click,save} of unique.values()){
  const {cat,ch}=rating?.features(x)||{},style=hook(x);if(!style||!cat&&!ch)continue;
  const v={style,imp:Math.min(imp,50000),rate:Math.min(.1,(click+save)/imp),responses:click+save};
  for(const key of [cat&&ch&&'both:'+cat+'|'+ch,cat&&'cat:'+cat,ch&&'ch:'+ch].filter(Boolean)){
   if(!groups.has(key))groups.set(key,[]);groups.get(key).push(v);
  }
 }
 return item=>{
  if(item?.comparison?.length>1)return '';
  const {cat,ch}=rating?.features({title:item?.title})||{};
  // Match similar character/category first; never infer a global preference.
  for(const key of [cat&&ch&&'both:'+cat+'|'+ch,cat&&'cat:'+cat,ch&&'ch:'+ch].filter(Boolean)){
   const all=groups.get(key)||[];if(all.length<8)continue;
   const styles=patterns.map(([style])=>{
    const rows=all.filter(r=>r.style===style);
    const views=rows.reduce((s,r)=>s+r.imp,0),responses=rows.reduce((s,r)=>s+r.responses,0);
    return {style,n:rows.length,views,responses,rate:views?rows.reduce((s,r)=>s+r.rate*r.imp,0)/views:0};
   }).filter(r=>r.n>=3&&r.views>=3000&&r.responses>=5).sort((a,b)=>b.rate-a.rate);
   if(styles.length<2)continue;
   const [a,b]=styles;
   // Nothing is inferred from a negligible difference or 1-2 viral posts.
   if(a.rate>=b.rate*1.15&&a.rate-b.rate>=.001)return a.style;
  }
  return '';
 };
}
const api={build,hook};
if(typeof module==='object'&&module.exports)module.exports=api;else root.sphProductCopyStyle=api;
})(globalThis);
