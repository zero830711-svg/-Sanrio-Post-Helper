/* Sanrio (not Chiikawa): verified Amazon retail and documented marketplace offers, separate from the daily
   three blog publications. Amazon previews are comparison-only; independent archive photos are prepared separately. */
(function(root){
'use strict';
const MAKERS=['スケーター','グルマンディーズ','ナカジマコーポレーション','粧美堂','カミオジャパン','ティーズファクトリー','ケイカンパニー','マリモクラフト','サンアート','サンスター文具','丸眞','エンスカイ','バンダイ','サン・アロー','サンリオ','タカラトミー','リーメント','ハシートップイン','エフトイズ','アイプランニング','グッドスマイルカンパニー'];
const TTL=1800,DAY=86400000,tagOK=t=>/^[a-z0-9_-]{1,80}-22$/i.test(t||'');
const list=(v)=>Array.isArray(v)?v:[];
function url(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u:null;}catch{return null;}}
function asin(raw){const u=url(raw);return u&&['amazon.co.jp','www.amazon.co.jp'].includes(u.hostname)?(u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:\/|$)/i)?.[1]||'').toUpperCase():'';}
function image(raw){const u=url(raw);return u&&['m.media-amazon.com','images-na.ssl-images-amazon.com','images-fe.ssl-images-amazon.com'].includes(u.hostname)&&/^\/images\/I\/[A-Za-z0-9_.,%+()-]+\.(?:jpe?g|png|webp)$/i.test(u.pathname)?raw:'';}
const ip=/サンリオ|sanrio|キティ|hello\s*kitty|マイメロ|クロミ|シナモロール|ポムポムプリン|ポチャッコ|ハンギョドン|タキシードサム|けろけろけろっぴ|ばつ丸|ペックル|ぐでたま|ウィッシュミーメル|マイスウィートピアノ|リトルツインスターズ|キキララ|こぎみゅん|シュガーバニーズ|ウサハナ|マロンクリーム|がおぱわるぅ|はなまるおばけ|ぼんぼんりぼん|ディアダニエル|まるもふびより|コロコロクリリン|マシュマロみたいなふわふわにゃんこ|チョコキャット|KIRIMIちゃん|おさるのもんきち|ゴロピカドン|ジュエルペット|みんなのたあ坊|リトルフォレストフェロォ|ルロロマニック|JOCHUM/i;
const forbidden=/予約|発売予定|取り寄せ|受注|非正規|非公式|互換品|類似品|在庫切れ|完売|中古|並行輸入|訳あり|ちいかわ|chiikawa/i;
const STORES={
 A2DEX23KBU434D:['あみあみ','https://www.amiami.jp/top/page/t/fakesite.html',['amiami']],
 A3M7P37SHEXB2L:['アキバのエックス','https://www.x-jpn.co.jp/store/store-18220/',[]],
 A3D2SCXCVGQNAP:['アキバホビー','https://shop.akbh.jp/en/pages/info-fakesite',[]]
};
const OFFICIAL={'スケーター':'casmin','グルマンディーズ':'gourmandise','粧美堂':'cocobeaumo','サンリオ':'sanrio'};
function sellerEligible(row,now){
 if(row.seller==='Amazon.co.jp'&&(!row.sellerId||row.sellerId==='AN1VRQENFRJN5'))return true;
 const store=STORES[row.sellerId],m=row.rakutenMatch,u=url(m?.url);
 const jan=/^\d{13}$/.test(row.jan||'')&&[...row.jan].reduce((s,v,i)=>s+Number(v)*(i%2?3:1),0)%10===0;
 const kind=jan?'JAN':'型番',value=jan?row.jan:row.model;
 return !!store&&row.seller===store[0]&&row.sellerEvidence===store[1]&&!row.marketPending&&!!m&&m.kind===kind&&!!value&&m.value===value&&[OFFICIAL[row.maker],...store[2]].includes(m.shop)&&Number.isInteger(m.checkedAt)&&m.checkedAt<=now/1000&&m.checkedAt>now/1000-TTL&&!!u&&u.hostname==='item.rakuten.co.jp'&&u.pathname.startsWith('/'+m.shop+'/')&&/^\/[a-z0-9_-]+\/[a-z0-9_-]+\/$/i.test(u.pathname);
}
function eligible(row,partnerTag,now=Date.now()){
 if(!row||typeof row.title!=='string'||!ip.test(row.title)||forbidden.test(row.title)||!MAKERS.includes(row.maker)||!sellerEligible(row,now)||row.inStock!==true||!Number.isInteger(row.price)||row.price<=0||!Number.isInteger(row.checkedAt)||row.checkedAt>now/1000||row.checkedAt<=now/1000-TTL||!image(row.image))return false;
 const u=url(row.url);return !!u&&!!asin(row.url)&&row.asin===asin(row.url)&&tagOK(partnerTag)&&u.searchParams.get('tag')===partnerTag;
}
function explicitJAN(x){
 const ids=[x.jan,x.productInfo?.jan,...list(x.productIds).filter(v=>/^jan:\d{13}$/.test(v)).map(v=>v.slice(4))];
 for(const m of String(x.text||'').normalize('NFKC').matchAll(/JAN(?:コード)?[ ：:]+(\d{13})(?!\d)/gi))ids.push(m[1]);
 return [...new Set(ids.filter(v=>/^\d{13}$/.test(String(v||''))).map(String))];
}
function exact(candidate,post,ids){
 const match=list(ids(post));const am=match.filter(v=>/^asin:[A-Z0-9]{10}$/.test(v));const jans=explicitJAN(post);
 if(am.length>1||jans.length>1||am.length===1&&am[0]!=='asin:'+candidate.asin)return false;
 if(jans.length===1&&candidate.jan&&jans[0]!==candidate.jan)return false;
 return am[0]==='asin:'+candidate.asin||!!candidate.jan&&jans[0]===candidate.jan;
}
const num=v=>Number(String(v??'').replace(/,/g,'')),known=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(num(v))&&num(v)>=0;
const priceBand=p=>p<=1000?'budget':p<=2000?'mid':p<=4000?'premium':'high';
function productUse(title){
 const t=String(title||'');
 if(/充電|ケーブル|ライト|掃除|キッチン|家電|加湿|時計|計量|工具|防災|携帯(?:ゲーム|扇風機)/i.test(t))return '変わり種・実用品';
 if(/弁当|水筒|マグ|食器|箸|タオル|ペンケース|文具|スマホ|傘|ポーチ|収納|ケース/i.test(t))return '毎日使える実用品';
 return '';
}
function rank(rows,partnerTag,posts,options={}){
 const now=options.now??Date.now(),ids=options.ids??(x=>list(x.productIds)),reward=options.reward??(()=>0),rate=options.rate??(()=>null),features=options.features??(()=>({})),demand=options.demand??(()=>null),blocked=options.blocked??(()=>false);
 const unique=new Map();
 for(const row of rows){
  if(!eligible(row,partnerTag,now)||blocked(row))continue;
  if(!unique.has(row.asin)||unique.get(row.asin).checkedAt<row.checkedAt)unique.set(row.asin,row);
 }
 const ranked=[];
 for(const row of unique.values()){
  const history=new Map();
  for(const p of posts){
   if(!p||p.deleted||p._deleted||p.deletedAt||p.isDeleted||!exact(row,p,ids))continue;
   const key=String(p.postId||p.xUrl||p.id||p.text||'');if(!key)continue;
   if(!history.has(key)||num(history.get(key).impressions)<num(p.impressions))history.set(key,p);
  }
  const matched=[...history.values()];
  if(matched.some(p=>p.excluded||[p.postedAt,p.lastRepostedAt].some(t=>{const dt=Date.parse(t||'');return dt<=now&&dt>now-30*DAY;})||Date.parse(p.skippedAt||'')>now-7*DAY))continue;
  const knownMetrics=matched.filter(p=>known(p.impressions)&&num(p.impressions)>=1000&&known(p.urlClicks??p.clicks)&&num(p.urlClicks??p.clicks)<=num(p.impressions));
  const clicks=knownMetrics.reduce((s,p)=>s+num(p.urlClicks??p.clicks),0),imps=knownMetrics.reduce((s,p)=>s+num(p.impressions),0);
  const commission=Math.max(0,Number(reward(row))||0);
  const comparable=rate(row);
  const themes=features(row)||{};
  const reasons=[];
  // Report exact historical post metrics, not clicks on the Amazon offer or
  // commission from that post. Product-level commission has unknown channel.
  if(imps){reasons.push('同一商品を含む過去'+knownMetrics.length+'投稿：'+clicks.toLocaleString('ja-JP')+'クリック・CTR '+(100*clicks/imps).toFixed(2)+'%');}
  if(commission>0)reasons.push('同一ASINの報酬実績あり（投稿経由は不明）');
  if(comparable?.n>=3&&Number.isFinite(comparable.score))reasons.push('類似テーマ '+comparable.n+'件・おすすめ '+comparable.score+'点');
  if(!reasons.length)reasons.push('反応実績は未評価');
  const signal=demand(row);const demandBonus=signal?.query?Math.min(4,Math.max(0,Number(signal.bonus)||0)):0;if(demandBonus)reasons.push(...(signal.reasons||[]).filter(x=>/検索「/.test(x)));
  const score=demandBonus+Math.log1p(commission)*12+Math.log1p(clicks)*6+(imps?Math.min(.2,clicks/imps)*140:0)+(comparable?.n>=3&&Number.isFinite(comparable.score)?comparable.score/5:0);
  // New source rows never overwrite archived product URLs or editable drafts.
  const use=productUse(row.title);
  if(use)reasons.push(use);
  ranked.push({...row,score,reasons,character:themes.ch||'',category:themes.cat||'',priceBand:priceBand(row.price),use,matched});
 }
 ranked.sort((a,b)=>b.score-a.score||b.checkedAt-a.checkedAt||a.asin.localeCompare(b.asin));
 const result=[],usedJans=new Set(),chars=new Set(),cats=new Set(),makers=new Set(),bands=new Set(),uses=new Set();
 while(ranked.length){
  const allowed=r=>!r.jan||!usedJans.has(r.jan);
  if(!ranked.some(allowed))break;
  // Preserve the strongest first pick. The following two visible slots reward
  // distinct makers, characters, categories and price bands, and reserve one
  // affordable slot when a verified <=1000-yen candidate actually exists.
  const candidates=ranked.map((r,i)=>({r,i})).filter(({r})=>allowed(r));
  let choices=candidates;
  if(result.length===2&&!bands.has('budget')&&candidates.some(({r})=>r.priceBand==='budget'))choices=candidates.filter(({r})=>r.priceBand==='budget');
  const diversity=({r})=>Number(!makers.has(r.maker))*12+Number(!!r.character&&!chars.has(r.character))*8+Number(!!r.category&&!cats.has(r.category))*7+Number(!bands.has(r.priceBand))*6+Number(!!r.use&&!uses.has(r.use))*3;
  const best=result.length===0?choices[0]:choices.sort((a,b)=>(b.r.score+diversity(b))-(a.r.score+diversity(a))||a.i-b.i)[0];
  const r=ranked.splice(best.i,1)[0];result.push(r);if(r.jan)usedJans.add(r.jan);if(r.character)chars.add(r.character);if(r.category)cats.add(r.category);makers.add(r.maker);bands.add(r.priceBand);if(r.use)uses.add(r.use);
 }

 return result;
}
function blogUrl(raw){const u=url(raw);return u&&u.hostname==='sanrio-fan.site'&&u.pathname!=='/'&&!u.search&&!u.hash?u.href:'';}
function ownLink(raw){
 const u=url(raw);return u&&['amazon.co.jp','www.amazon.co.jp','m.amazon.co.jp','amzn.to','amzn.asia','a.co','link.amazon'].includes(u.hostname)?raw:'';
}
function linkFor(row,article,links){
 const blog=blogUrl(article?.url);if(blog)return blog;
 // A saved link is an explicit user choice. It may be a search URL or a short
 // URL: preserve its bytes only when the archive established this exact product
 // and there is one candidate link (never infer an ASIN from search text).
 for(const p of row.matched||[]){
  const own=list(links?.(p)).filter(l=>l.kind==='amazon'&&ownLink(l.url));
  if(own.length===1){const original=own[0].url,code=asin(original);if(!code||code===row.asin)return original;}
 }
 return row.url;
}
function weighted(s){let n=0;for(const c of s.replace(/https?:\/\/\S+/g,()=>{n+=23;return ''}))n+=c.codePointAt(0)<=4351?1:2;return n;}
function defaultBody(row){
 let t=displayTitle(row).replace(/\s+(?:[A-Z]{1,5}\d{5,}|\d{8,})$/,'').trim();
 const ch=t.match(/マイメロディ|シナモロール|リトルツインスターズ|ポムポムプリン|ポチャッコ|ハローキティ|クロミ|マイスウィートピアノ|ハンギョドン/gu)||[];
 const type=t.match(/ルームシューズ|フェイスタオル|3連アクリルキーホルダー|マスコットホルダー|ペンケース|キーホルダー|ポーチ|マグカップ|弁当箱|ぬいぐるみ/);
 const one=[...new Set(ch)];
 if(one.length===1&&type&&!/セット|BOX|全\d|ペア|[××]/i.test(t)){
  const label=one[0]+'の'+type[0];
  const note=type[0]==='ルームシューズ'?'おうち時間にも推しを🎀':type[0]==='フェイスタオル'?'毎日使える推しグッズ✨':type[0]==='3連アクリルキーホルダー'?'バッグやポーチに添えたくなる可愛さ💖':'気になる方はチェックしてみてください✨';
  return '🎀💖【'+label+'】💖🎀\n'+note;
 }
 const chars=Array.from(t);
 if(chars.length>55)t=chars.slice(0,54).join('')+'…';
 return '🎀💖【サンリオグッズ】💖🎀\n'+t+'✨';
}
// Only the user's own already archived media from exact, single-product posts.
// Amazon thumbnails, retailer previews, arbitrary URLs and multi-item posts
// are never automatically reused as files.
function archivePhotos(row,ids){
 const photos=[];
 for(const p of list(row.matched)){
  if(!exact(row,p,ids)||p.excluded||p.deleted||p._deleted||p.deletedAt||p.isDeleted)continue;
  if(list(ids(p)).filter(v=>String(v).startsWith('rakuten:')).length>1)continue;
  for(const src of list(p.images||(p.image?[p.image]:[]))){
   const u=url(src);if(!u)continue;
   if(u.hostname==='pbs.twimg.com'&&/^\/media\/[A-Za-z0-9_-]+(?:\.(?:png|jpe?g|webp))?$/i.test(u.pathname)||
      u.hostname==='fan-info.zombie.jp'&&/^\/sanrio-fan\/.*\/media\/\d+\/[a-f0-9]{64}\.(?:png|jpe?g|webp)$/i.test(u.pathname))photos.push(src);
  }
 }
 return [...new Set(photos)].slice(0,4);
}
// These are independently verified manufacturer references, not image licenses.
const MAKER_REFERENCE={
 '丸眞':{'3785006100':'https://sunheart-shop.com/c/gr1/sanrio/my_melody/3785006100','3005049600':'https://marushinbb.com/product.php?id=10304'},
 'サンスター文具':{'S8353174':'https://www.sun-star-st.jp/items/260801131005/'}
};
function makerReference(row){
 const codes=MAKER_REFERENCE[row.maker]||{};
 const match=Object.keys(codes).filter(k=>row.model===k||new RegExp('(?:^|[^A-Za-z0-9])'+k+'(?:$|[^A-Za-z0-9])','i').test(row.title));
 return match.length===1?codes[match[0]]:'';
}
function compose(body,link){
 const label=blogUrl(link)?'🔎 詳細・購入先はブログでチェック':/\/s(?:\?|\/|$)|\/gp\/search/.test(link)?'🛍️ Amazonで探す':'🛍️ Amazonでチェック';
 // Links are a separate field. Do not accidentally retain another URL/#pr
 // inside a generated draft or silently rewrite the selected destination.
 return body.trim()+'\n\n'+label+'\n'+link+'\n\n#サンリオ #pr';
}
// Presentation only: preserve the seller's complete name in the editor,
// identity, ranking, draft, and the title attribute on the compact card.
function displayTitle(row){
 const full=String(row.title||'').replace(/\s+/g,' ').trim();
 let t=full;
 if(row.maker==='マリモクラフト')t=t.replace(/^MARIMO\s+CRAFT\s+/i,'');
 if(row.maker&&t.startsWith(row.maker)){
  const rest=t.slice(row.maker.length);
  if(/^[\s(（]/.test(rest))t=rest.replace(/^\s*[(（][A-Za-z][A-Za-z0-9 .&'\-]*[)）]\s*/, '').trim();
 }
 t=t.replace(/^(?:サンリオキャラクターズ|サンリオsanrio|サンリオ|キャラクター)(?:\s+|[　]+)(?:グッズ\s+)?/,'').trim();
 // Only strip trailing dimensions with an explicit unit, and a structured
 // model code if confirmed by the source; never drop variants/set counts.
 t=t.replace(/\s+[HＨ]\s*\d+(?:\.\d+)?\s*[×xX＊*]\s*[WＷ]\s*\d+(?:\.\d+)?\s*[×xX＊*]\s*[DＤ]\s*\d+(?:\.\d+)?\s*(?:cm|mm)\s*$/i,'').trim();
 const model=String(row.model||'').trim();
 if(model&&t.endsWith(' '+model))t=t.slice(0,-model.length-1).trim();
 return t.length>=3?t:full;
}
const api={eligible,exact,rank,linkFor,compose,defaultBody,displayTitle,archivePhotos};
if(typeof module==='object'&&module.exports){module.exports=api;return;}
root.sphSanrioAmazon=api;
const $=id=>document.getElementById(id);
function node(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
function button(text,fn){const n=node('button',text,'small-btn');n.type='button';n.onclick=fn;return n;}
function anchor(text,href){const a=node('a',text,'small-btn link-btn');a.href=href;a.target='_blank';a.rel='noopener noreferrer'+(blogUrl(href)?'':' sponsored nofollow');return a;}
let host,notes,cards,editor,reference,referenceList,refreshBtn,checked=null,queryBusy=false,lastGet=0,rotation=0,openRow=null,history=[],renderSignature='';
const photoCache=new Map();let photoBusy=0;
function prepared(row){return archivePhotos(row,postIds).map(src=>photoCache.get(src)?.file).filter(Boolean);}
async function preparePhotos(row){
 const sources=archivePhotos(row,postIds);
 if(!sources.length||sources.some(src=>photoCache.get(src)?.file||photoCache.get(src)?.pending)||sources.every(src=>photoCache.has(src))||photoCache.size>=32||photoBusy>=3)return;
 photoBusy++;
 // Prepare at most one request per candidate per render, cap total storage.
 for(const src of sources){
  const cached=photoCache.get(src);if(cached){if(cached.file)break;continue;}
  if(photoCache.size>=32)break;
  photoCache.set(src,{pending:true});
  try{
   const blob=await imageBlob(src);
   const jpeg=await sharePhotoJpeg(blob);
   const file=new File([jpeg],'sanrio-'+row.asin+'.jpg',{type:'image/jpeg'});
   const objectUrl=URL.createObjectURL(file),img=new Image();
   try{img.src=objectUrl;await img.decode();if(Math.max(img.naturalWidth,img.naturalHeight)<600||Math.min(img.naturalWidth,img.naturalHeight)<250)throw Error('低解像度');}
   finally{URL.revokeObjectURL(objectUrl);}
   photoCache.set(src,{file,preview:URL.createObjectURL(file)});break;
  }catch{photoCache.set(src,{failed:true});}
 }
 photoBusy--;if(focus()&&!openRow)render();
}
const focus=()=>!document.hidden&&!$('todayHomePanel')?.hidden&&$('accountSanrio')?.getAttribute('aria-pressed')==='true'&&(!$('todayHomePanel')?.dataset.feed||$('todayHomePanel').dataset.feed==='focus'||$('todayHomePanel').dataset.emptyStock==='true');
function mount(){
 if(host||!$('todayDailyPipeline'))return;
 host=node('section');host.id='sanrioAmazonToday';host.style.cssText='margin-top:10px;min-width:0';
 const heading=node('div',null,'today-group-head'),headingText=node('h3','Amazon投稿候補（最大3件）','today-group-title');
 refreshBtn=button('次の2メーカーを確認',()=>load(true));refreshBtn.id='sanrioAmazonRefresh';heading.append(headingText,refreshBtn);
 notes=node('p','確認済みのAmazon候補を読み込み中…','backup-note');notes.id='sanrioAmazonStatus';notes.setAttribute('role','status');
 cards=node('div');cards.id='sanrioAmazonCards';reference=node('details',null,'san-am-reference');reference.id='sanrioAmazonReference';reference.append(node('summary','商品確認のみ（写真待ち）'));referenceList=node('div');reference.append(referenceList);reference.hidden=true;cards.append(reference);editor=node('div');editor.id='sanrioAmazonEditor';editor.hidden=true;
 const help=node('details',null,'today-selection-help');help.append(node('summary','Amazon候補の選び方'),node('p','メーカーと販売元を照合したAmazon新品（Amazon直販または運営会社の販売店IDを確認し、楽天同一商品をJAN・型番で照合した店舗）・取得時在庫ありの商品だけ。Amazon画像は商品確認専用です。同一商品の過去投稿写真を実際に取得できた候補だけを投稿候補にし、写真待ちは別枠にします。新作とは限りません。購入可能情報は30分まで、価格・在庫は購入先で再確認してください。ブログ既存記事を商品IDで識別できた場合はリンクを活用し、新規記事は自動作成しません。','backup-note'));
 host.append(heading,notes,cards,editor,help);$('todayDailyPipeline').after(host);
 const style=node('style',`
#todayHomePanel[data-feed]:not([data-feed="focus"]):not([data-empty-stock="true"]) #sanrioAmazonToday{display:none}
#sanrioAmazonToday textarea{width:100%;box-sizing:border-box;padding:10px;min-height:110px}
#sanrioAmazonToday h3{overflow-wrap:anywhere}
#sanrioAmazonEditor .san-am-file-preview{display:block;max-width:100%;max-height:260px;object-fit:contain;border-radius:8px;margin:5px auto}
#sanrioAmazonEditor .san-am-editor-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#sanrioAmazonEditor .san-am-editor-actions>*{min-height:44px;white-space:normal;overflow-wrap:anywhere}
#sanrioAmazonReference summary{color:var(--muted);font-weight:600}
#sanrioAmazonToday .san-am-card{display:block;min-width:0;padding:10px 0;margin:0}
#sanrioAmazonToday .san-am-overview{display:grid;grid-template-columns:90px minmax(0,1fr);gap:10px;align-items:start;min-width:0}
#sanrioAmazonToday .san-am-photo{display:block;width:100%;aspect-ratio:1;min-width:0;overflow:hidden;border:1px solid var(--line);border-radius:8px;box-sizing:border-box;background:#fff}
#sanrioAmazonToday .san-am-photo img{display:block;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain;box-sizing:border-box}
#sanrioAmazonToday .san-am-info{min-width:0;display:grid;gap:4px}
#sanrioAmazonToday .san-am-title{font-size:15px;line-height:1.35;margin:0;min-width:0;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
#sanrioAmazonToday .san-am-seller{margin:0;font-size:11px;color:var(--muted);line-height:1.35;overflow-wrap:anywhere}
#sanrioAmazonToday .san-am-state{display:flex;flex-wrap:wrap;align-items:center;gap:3px 4px;min-width:0;font-size:11px;margin:0;line-height:1.3}
#sanrioAmazonToday .san-am-chip{display:inline-block;border-radius:6px;padding:3px 5px;max-width:100%;overflow-wrap:anywhere;background:#f5eff2;color:#765966}
#sanrioAmazonToday .san-am-price{font-size:13px;font-weight:800;color:var(--text)}
#sanrioAmazonToday .san-am-stock{color:#30694c;background:#eaf4ed;font-weight:700}
#sanrioAmazonToday .san-am-time{color:var(--muted);font-size:11px}
#sanrioAmazonToday .san-am-reasons{display:flex;flex-wrap:wrap;gap:4px;margin:7px 0 0;min-width:0;font-size:11px;line-height:1.35}
#sanrioAmazonToday .san-am-primary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:8px}
#sanrioAmazonToday .san-am-primary>*,
#sanrioAmazonToday .san-am-extra>*{box-sizing:border-box;min-width:0;min-height:44px;padding:6px 4px;font-size:12px;line-height:1.25;white-space:normal;overflow-wrap:anywhere;display:flex;align-items:center;justify-content:center;text-align:center;margin:0;border-radius:12px}
#sanrioAmazonToday .san-am-primary button{background:#903e64;color:white;border-color:#903e64}
#sanrioAmazonToday .san-am-extra{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}
#sanrioAmazonToday .san-am-extra>*{flex:1 1 100px}
@media(max-width:360px){#sanrioAmazonToday .san-am-overview{grid-template-columns:74px minmax(0,1fr);gap:8px}}
`);
 document.head.append(style);
}
async function apiRequest(payload){
 const {url:base,key}=cloudSettings();if(!key)throw Error('同期キー未設定');
 const endpoint=new URL('amazon-creators.php?action=sanrio-stock',base);
 let r=await fetch(endpoint,{method:payload?'POST':'GET',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:payload?JSON.stringify(payload):undefined,cache:'no-store',signal:AbortSignal.timeout(50000)});
 const d=await r.json();if(!r.ok||!d.ok){const e=Error('Amazon API確認できず（HTTP '+r.status+'）');e.upstreamStatus=d.upstreamStatus;throw e;}return d;
}
document.addEventListener('sph-action-evidence',()=>{if(focus())render()});
function dailyArticle(row){
 // Only product identifiers or a validated source URL establish equality.
 return todayOps.blog({...row,productUrl:row.url,affiliateUrl:row.url});
}
function postIds(p){return revenueProductIds(p);}
function blocked(row){
 if(root.sphWork?.match({...row,productUrl:row.url,affiliateUrl:row.url}))return true;
 const blog=blogUrl(dailyArticle(row)?.url);
 return !!blog&&[...document.querySelectorAll('#todayDailyPipelineList a')].some(a=>blogUrl(a.href)===blog);
}
function placeReference(){
 if(!reference||!cards)return;
 const panel=$('todayHomePanel'),target=panel.dataset.emptyStock==='true'&&panel.dataset.feed!=='focus'?cards:$('todayMonitorSections')||cards;
 if(reference.parentElement!==target)target.append(reference);
}
root.sphSanrioAmazonPlaceReference=placeReference;
function clearRendered(){cards.replaceChildren();referenceList.replaceChildren();reference.hidden=true;renderSignature='';placeReference();}
function render(){
 mount();if(!host||openRow)return;
 if(!checked){clearRendered();root.sphActionInsights?.setCommerce([]);return;}
 const now=Date.now(),pool=list(checked.items),checks=list(checked.makerChecks).filter(v=>v.checkedAt>now/1000-TTL);
 if(!checked.configured){clearRendered();root.sphActionInsights?.setCommerce([]);notes.textContent='Amazon APIの設定が確認できません。楽天・通常の投稿候補は利用できます。';return;}
 let idx;try{idx=productRevenueIndex();}catch{idx=new Map();}
 const ranked=rank(pool,checked.partnerTag,history,{now,ids:postIds,reward:r=>idx.get('asin:'+r.asin)||0,rate:r=>root.sphRating?.rate(r),features:r=>root.sphRating?.features(r),demand:r=>root.sphActionInsights?.bonus(r),blocked});
 const ready=ranked.filter(r=>prepared(r).length>0),heldRows=ranked.filter(r=>!prepared(r).length);
 const pending=heldRows.filter(r=>archivePhotos(r,postIds).some(src=>!photoCache.has(src))&&!archivePhotos(r,postIds).some(src=>photoCache.get(src)?.pending)).slice(0,6);
 for(const r of pending)void preparePhotos(r);
 root.sphActionInsights?.setCommerce(ready.slice(0,3).map(r=>({id:'amazon:'+r.asin,item:r,title:displayTitle(r),reason:'Amazon・取得時在庫確認・'+r.price.toLocaleString('ja-JP')+'円'+(r.reasons?.length?' ／ '+r.reasons.join(' ／ '):''),available:true,photos:true,hasLink:true,done:false,expires:(r.checkedAt+TTL)*1000,productKeys:['asin:'+r.asin,...(r.jan?['gtin:'+r.jan]:[])],open:()=>open(r)})));
 const count=pool.filter(r=>eligible(r,checked.partnerTag,now)).length;
 const errors=checked.nextAt>now/1000;
 let statusText=checks.length?'取得時在庫確認 '+count+'件 ／ '+checks.length+'メーカー ／ 投稿準備OK '+Math.min(3,ready.length)+'件'+(errors?'（一部API確認保留）':''):errors?'Amazon API確認保留中。未確認商品は表示しません。':'在庫確認済みのAmazon商品はありません。';
 const held=checks.reduce((n,x)=>n+Number(x.marketHeld||0),0);if(held)statusText+=' ／ 同一商品未照合 '+held+'件保留';
 if(checks.length===0&&!errors&&lastGet)statusText+=' 次のメーカーを確認できます。';
 if(ready.length===0&&heldRows.length)statusText+=' ／ 投稿写真付き候補なし';
 if(notes.textContent!==statusText)notes.textContent=statusText;
 const visibleRows=[...ready.slice(0,3),...heldRows.slice(0,3)];
 const sig=JSON.stringify([heldRows.length,visibleRows.map(r=>[r.asin,r.title,r.url,r.maker,r.seller,r.checkedAt,r.price,r.image,r.reasons,r.rakutenMatch,r.sellerEvidence,linkFor(r,dailyArticle(r),todayAffiliateLinks),archivePhotos(r,postIds).map(src=>[src,photoCache.get(src)?.preview||''])])]);
 if(sig===renderSignature){reference.hidden=!heldRows.length;placeReference();return;}
 renderSignature=sig;
 cards.replaceChildren();referenceList.replaceChildren();
 for(const row of visibleRows){
  const isReady=prepared(row).length>0;
  const article=dailyArticle(row),card=node('article',null,'flow-card san-am-card');card.dataset.asin=row.asin;
  const overview=node('div',null,'san-am-overview'),preview=anchor('',row.url),img=node('img');
  preview.className='san-am-photo';preview.setAttribute('aria-label',isReady?'同一商品の写真・Amazon商品情報':'Amazonの商品確認用画像を開く');
  const readySrc=isReady?archivePhotos(row,postIds).find(src=>photoCache.get(src)?.file):'';img.src=(readySrc&&photoCache.get(readySrc)?.preview)||row.image;img.alt=isReady?'同一商品の過去投稿写真':'Amazon商品確認用画像';img.loading='lazy';img.referrerPolicy='no-referrer';preview.append(img);
  const info=node('div',null,'san-am-info'),title=node('h3',displayTitle(row),'san-am-title');title.title=row.title;
  const seller=node('p',row.maker+' ／ '+row.seller,'san-am-seller'),state=node('div',null,'san-am-state');
  state.append(node('span','取得時 '+row.price.toLocaleString('ja-JP')+'円','san-am-chip san-am-price'),
   node('span','在庫あり','san-am-chip san-am-stock'),
   node('span',new Date(row.checkedAt*1000).toLocaleTimeString('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'})+'確認','san-am-time'));
  info.append(title,seller,state);overview.append(preview,info);card.append(overview);
  const reasons=node('div',null,'san-am-reasons');
  if(row.price<=1000)reasons.append(node('span','1,000円以下','san-am-chip'));
  for(const reason of row.reasons)reasons.append(node('span',reason,'san-am-chip'));
  if(!isReady)reasons.append(node('span','写真待ち・新作未確認','san-am-chip'));else reasons.append(node('span','同一商品・写真あり','san-am-chip'));
  card.append(reasons);
  const actions=node('div',null,'san-am-primary');actions.append(button(isReady?'投稿準備':'写真・本文を準備',()=>open(row)),anchor('Amazonで確認',row.url));card.append(actions);
  const extra=node('div',null,'san-am-extra');const manufacturer=makerReference(row);if(manufacturer)extra.append(anchor('メーカー商品情報',manufacturer));
  if(article&&blogUrl(article.url))extra.append(anchor('既存ブログ',article.url));
  if(row.rakutenMatch)extra.append(anchor('楽天同一'+row.rakutenMatch.kind+'照合',row.rakutenMatch.url),anchor('販売店運営元確認',row.sellerEvidence));
  if(extra.childElementCount)card.append(extra);
  if(isReady){card.dataset.postingReady='Amazon販売確認';cards.append(card);globalThis.sphTodayBoard?.track(card,row,'amazon');}else referenceList.append(card);
 }
 reference.querySelector('summary').textContent='商品確認のみ・写真待ち '+heldRows.length+'件（最大3件表示）';
 reference.hidden=!heldRows.length;
 placeReference();
}
async function load(manual=false){
 mount();if(!host||(!manual&&!focus())||queryBusy||openRow)return;
 if(!cloudSettings().key){notes.textContent='同期キーを設定すると、在庫確認済みのAmazon商品を表示できます。';return;}
 if(!manual&&Date.now()-lastGet<5*60*1000){render();return;}
 queryBusy=true;refreshBtn.disabled=true;lastGet=Date.now();
 try{
  await todayOps.loadBlog();
  if(!focus())return;
  checked=await apiRequest();
  try{history=await dbGetAll();}catch{history=[];}
  const checks=list(checked.makerChecks),now=Date.now()/1000;
  render(); // Show verified cache immediately, while broadening maker coverage.
  const freshMakers=new Set(checks.filter(x=>x.checkedAt>now-TTL).map(x=>x.maker));
  if(focus()&&checked.configured&&!(checked.nextAt>now)&&(manual||freshMakers.size<2)){
   const day=Math.floor((Date.now()+32400000)/DAY);
   const tried=freshMakers;
   const makers=MAKERS.map((_,i)=>MAKERS[(day+rotation+i)%MAKERS.length]);
   const selected=makers.filter(v=>!tried.has(v)).slice(0,manual?2:Math.max(0,2-tried.size));
   for(const [i,maker] of selected.entries()){
    if(i){await new Promise(resolve=>setTimeout(resolve,5500));if(!focus()||checked.nextAt>Date.now()/1000)break;}
    rotation=(MAKERS.indexOf(maker)-day%MAKERS.length+MAKERS.length+1)%MAKERS.length;
    notes.textContent=maker+' のAmazon販売状況を確認中…';try{await apiRequest({maker});}
    catch(e){notes.textContent=e.message;checked=await apiRequest();render();if(!(checked.nextAt>now))notes.textContent+=' ／ '+e.message;return;}
    checked=await apiRequest();
   }
  }
  render();
 }catch(e){render();notes.textContent='Amazon API確認に失敗しました。未確認商品は追加していません。';}
 finally{queryBusy=false;refreshBtn.disabled=false;}
}
function open(row){
 if(!eligible(row,checked?.partnerTag)){notes.textContent='取得から30分以上経過しました。販売状況を再確認してください。';render();return;}
 openRow=row;for(let p=editor.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;reference.hidden=true;cards.hidden=true;editor.hidden=false;refreshBtn.disabled=true;editor.replaceChildren();
 const article=dailyArticle(row),link=linkFor(row,article,todayAffiliateLinks),draftKey='sanrio-amazon-today:'+row.asin;
 const saved=root.sphWork?.values('draft')?.[draftKey];
 const chosen=saved&&((ownLink(saved.link)&&(!asin(saved.link)||asin(saved.link)===row.asin))||blogUrl(saved.link)===blogUrl(article?.url)&&blogUrl(saved.link))?saved.link:link;
 const text=node('textarea');text.id='sanrioAmazonDraft';text.rows=4;text.value=typeof saved?.body==='string'?saved.body:defaultBody(row);
 const dest=node('p',chosen,'backup-note');dest.style.overflowWrap='anywhere';
 const status=node('p','Amazonの商品確認用画像は投稿に使いません。','backup-note');status.id='sanrioAmazonDraftStatus';status.setAttribute('role','status');
 const preview=node('textarea');preview.id='sanrioAmazonFinal';preview.readOnly=true;preview.rows=5;
 const composeSafe=()=>{const raw=text.value.trim();if(!raw||/https?:\/\/|#pr\b|#サンリオ/i.test(raw)){preview.value='';status.textContent='本文欄ではリンクと広告表記を入れず、下の完成文をご利用ください。';return '';}
  const value=compose(raw,chosen);preview.value=value;if(weighted(value)>280){status.textContent='X換算280文字を超えています。本文を短くしてください。';return '';}return value;};
 function persist(){root.sphWork?.put('draft',draftKey,{body:text.value,link:chosen,time:Date.now()});}
 const fileUrls=[];let files=prepared(row).slice(0,4);
 const photoBox=node('div');photoBox.id='sanrioAmazonPostPhotos';
 const fileStatus=node('p',null,'backup-note');fileStatus.id='sanrioAmazonPhotoStatus';
 const picker=node('input');picker.type='file';picker.accept='image/jpeg,image/png,image/webp';picker.multiple=true;picker.id='sanrioAmazonPhotoPicker';
 const fileLabel=node('label','投稿写真を選び直す（任意）');fileLabel.htmlFor=picker.id;
 const refreshPhotos=()=>{for(const u of fileUrls.splice(0))URL.revokeObjectURL(u);photoBox.replaceChildren();for(const f of files){const img=node('img');const u=URL.createObjectURL(f);fileUrls.push(u);img.src=u;img.alt='投稿用写真';img.className='san-am-file-preview';photoBox.append(img);}fileStatus.textContent=files.length?files.length+'枚の投稿用写真を準備済み。商品・柄を確認してください。':'投稿用写真なし（本文だけ共有できます）';sharePhotos.disabled=savePhotos.disabled=!files.length;shareText.textContent=files.length?'本文・写真を共有':'本文だけ共有';};
 const close=()=>{for(const u of fileUrls.splice(0))URL.revokeObjectURL(u);editor.hidden=true;cards.hidden=false;openRow=null;refreshBtn.disabled=false;editor.replaceChildren();render();};
 text.oninput=()=>composeSafe();
 const save=button('本文保存',()=>{if(composeSafe()){persist();status.textContent='本文を保存しました。';}});
 const copy=button('投稿文コピー',()=>{const value=composeSafe();if(!value)return;if(!eligible(row,checked?.partnerTag)){status.textContent='在庫確認から30分経過しました。戻って最新の販売状況を確認してください。';return;}persist();copyTextFromClick(value,copy,'コピーしました');});
 function share(value,onlyPhotos=false){
  if(!eligible(row,checked?.partnerTag)){status.textContent='販売状況を再確認してください。';return;}
  if(!value&&!onlyPhotos)return;
  const data=onlyPhotos?{files}:files.length?{files,text:value}:{text:value};
  let supported=false;try{supported=!!navigator.share&&(!navigator.canShare||navigator.canShare(data));}catch{}
  if(!supported){if(value)copyTextFromClick(value,copy,'コピーしました');status.textContent='共有非対応です。本文コピーと写真保存をご利用ください。';return;}
  if(value)persist();
  // Share synchronously in the click event. No automatic publishing.
  try{Promise.resolve(navigator.share(data)).then(()=>{status.textContent='共有先で投稿内容を確認してください。';}).catch(e=>{status.textContent=e?.name==='AbortError'?'共有をキャンセルしました。':'共有できませんでした。本文コピーと写真保存をご利用ください。';});}catch{status.textContent='共有できませんでした。';}
 }
 const shareText=button('本文・写真を共有',()=>share(composeSafe()));
 const sharePhotos=button('写真だけ共有',()=>share('',true));
 const xText=button('Xで本文を開く',()=>{const value=composeSafe();if(!value||!eligible(row,checked?.partnerTag)){status.textContent='本文と販売状況を確認してください。';return;}persist();const u=new URL('https://twitter.com/intent/tweet');u.searchParams.set('text',value);window.open(u.href,'_blank','noopener,noreferrer');});
 const savePhotos=button('写真を保存',()=>{for(const f of files){const a=node('a');const u=URL.createObjectURL(f);a.href=u;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);}});
 picker.onchange=async()=>{const selected=Array.from(picker.files||[]).slice(0,4);if(!selected.length)return;const valid=[];for(const f of selected){if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>15000000)continue;const u=URL.createObjectURL(f);try{const img=new Image();img.src=u;await img.decode();if(img.naturalWidth&&img.naturalHeight)valid.push(f);}catch{}finally{URL.revokeObjectURL(u);}}if(openRow!==row)return;if(valid.length){files=valid;refreshPhotos();}else fileStatus.textContent='写真を読み込めませんでした。';picker.value='';};
 const posted=button('投稿済みにする',()=>{if(composeSafe())persist();root.sphWork?.mark({...row,productUrl:row.url,affiliateUrl:chosen},'done','sanrio-amazon-today');close();});
 const skip=button('見送る',()=>{if(composeSafe())persist();root.sphWork?.mark({...row,productUrl:row.url,affiliateUrl:chosen},'skip','sanrio-amazon-today');close();});
 const actionBox=node('div',null,'san-am-editor-actions');actionBox.append(shareText,sharePhotos,xText,savePhotos,copy,save,posted,skip,button('一覧へ戻る',close));
 editor.append(node('h3',row.title),anchor('Amazonで商品・販売状況を確認',row.url));const manufacturer=makerReference(row);if(manufacturer)editor.append(anchor('メーカー商品情報',manufacturer));editor.append(node('p',article?'既存ブログへ誘導します（保存済みリンクがある場合は保持）。':'販売先へのリンクを用意しました。','backup-note'),dest,text,preview,status,fileStatus,photoBox,fileLabel,picker,actionBox);
 refreshPhotos();composeSafe();editor.scrollIntoView({block:'start'});
}
document.addEventListener('DOMContentLoaded',()=>{mount();void load();});
root.sphSanrioAmazonFallback=()=>{if(checked)render();void load();};
document.addEventListener('sph-today',()=>void load());
document.addEventListener('sph-ratings-ready',()=>render());
document.addEventListener('sph-work-sync',()=>render());
document.addEventListener('sph-work-change',()=>render());
$('accountSanrio')?.addEventListener('click',()=>void load());
setInterval(()=>{if(focus())void load();},5*60*1000);
})(globalThis);
