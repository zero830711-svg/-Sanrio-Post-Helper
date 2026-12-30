/* Read-only private daily theme. No automatic posting or retailer image reuse. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id),root=el('todayThemeShelf');
 if(!root)return;
 const labels={budget:'1,000円以下のグッズ',practical:'毎日使いたい実用品',adult:'大人の持ち物にも選びたい小物',unexpected:'意外な実用品'};
 let theme=null,session=null,runId=0,pendingText=null;
 const jst=(iso)=>new Date(iso).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
 const today=()=>new Date(Date.now()+32400000).toISOString().slice(0,10);
 const urls=text=>String(text||'').match(/https?:\/\/[^\s<>]+/gu)||[];
 const blog=url=>{try{const u=new URL(url);return u.origin==='https://sanrio-fan.site'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/[a-z0-9][a-z0-9_-]{1,160}\/$/.test(u.pathname);}catch{return false;}};
 const product=url=>{try{const u=new URL(url);return u.origin==='https://item.rakuten.co.jp'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/(?:sanrio|thank-you-mart|gourmandise)\/[a-zA-Z0-9_-]{2,80}\/$/.test(u.pathname);}catch{return false;}};
 function itemSafe(x){
  if(!x||!product(x.url)||!Number.isInteger(x.price)||x.price<1||x.price>=100000||typeof x.displayTitle!=='string'||!x.displayTitle.trim()||x.displayTitle.length>180||x.photoUse!=='review-only')return false;
  if(typeof x.code!=='string'||x.code.split(':')[0]!==new URL(x.url).pathname.split('/')[1]||!/^[\w-]+:[\w-]+$/.test(x.code))return false;
  try{
   const a=new URL(x.affiliate),image=new URL(x.image);
   if(a.origin!=='https://hb.afl.rakuten.co.jp'||a.username||a.password||!/^\/hgc\/[a-zA-Z0-9._-]{8,128}\/?$/.test(a.pathname)||a.hash)return false;
   const pc=a.searchParams.get('pc');if(pc?pc.replace(/\/$/,'')!==x.url.replace(/\/$/,''):x.affiliateVerified!==true)return false;
   if(image.protocol!=='https:'||image.username||image.password||image.port||(!/(^|\.)rakuten\.co\.jp$|(^|\.)r10s\.jp$/.test(image.hostname))||!image.pathname.startsWith('/'+x.code.split(':')[0]+'/'))return false;
   if(x.blogUrl&&!blog(x.blogUrl))return false;
   return true;
  }catch{return false;}
 }
 function allowedLinks(t){return t.items.map(x=>x.blogUrl||x.affiliate);}
 function draftValid(text,t,rows=null){
  if(typeof text!=='string'||!text.trim()||text.length>16000)return false;
  const expected=allowedLinks(t),found=urls(text);
  if(found.length!==expected.length||expected.some((s,i)=>found[i]!==s)||found.some((s,i)=>s!==expected[i]))return false;
  if((text.match(/(?:^|\s)#pr\b/giu)||[]).length!==1||!/#pr\s*$/iu.test(text))return false;
  // Generated claims are bounded. Edited copy still needs exact permitted URLs and no unverified launch/promotion.
  const body=text.replace(/https?:\/\/[^\s<>]+/gu,'');
  if(/大人気|最安値?|新作|新発売|再入荷|限定|現在販売中|在庫あり|完売|割引|先着|残りわずか/u.test(body))return false;
  if(rows){
   // A price must belong to the exact following product link, not another
   // member of the roundup. Omitting a price in manual copy remains allowed.
   let cursor=0;
   for(const [i,url] of expected.entries()){
    const pos=text.indexOf(url,cursor);let segment=text.slice(cursor,pos).normalize('NFKC');
    if(i===0&&t.kind==='budget')segment=segment.replace('1,000円以下のグッズ','');
    for(const m of segment.matchAll(/([0-9][0-9,]*)\s*円/g))if(Number(m[1].replace(/,/g,''))!==rows[i].currentPrice)return false;
    cursor=pos+url.length;
   }
   if(/\d[\d,]*\s*円/u.test(text.slice(cursor).normalize('NFKC')))return false;
  }
  return true;
 }
 function valid(raw){
  if(!raw||raw.day!==today()||raw.id!=='theme:'+raw.day||raw.title!==labels[raw.kind]||!Array.isArray(raw.items)||raw.items.length<3||raw.items.length>4||!raw.items.every(itemSafe))return null;
  if(new Set(raw.items.map(x=>x.code)).size!==raw.items.length||new Set(raw.items.map(x=>x.url)).size!==raw.items.length||new Set(allowedLinks(raw)).size!==raw.items.length)return null;
  const times=[raw.checkedAt,...raw.items.map(x=>x.checkedAt)].map(Date.parse),now=Date.now();
  if(times.some(t=>!Number.isFinite(t)||t>now+5000||now-t>24*3600000))return null;
  if(raw.kind==='budget'&&raw.items.some(x=>x.price>1000))return null;
  if(!draftValid(raw.draft,raw))return null;
  return raw;
 }
 function fingerprint(t){return JSON.stringify([t.id,t.kind,...t.items.map(x=>[x.code,x.url,x.blogUrl||x.affiliate])]);}
 function draftKey(t){return 'theme:'+fingerprint(t);}
 function marked(t){return globalThis.sphWork?.values('used')?.[t.id]||null;}
 function make(tag,text='',cls=''){const x=document.createElement(tag);if(text)x.textContent=text;if(cls)x.className=cls;return x;}
 function btn(text,fn){const x=make('button',text,'small-btn');x.type='button';x.onclick=fn;return x;}
 function link(text,href){const a=make('a',text,'small-btn link-btn');a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;}
 function set(t){
  const next=valid(t);
  if(next&&theme&&fingerprint(next)===fingerprint(theme)&&next.checkedAt===theme.checkedAt&&next.draft===theme.draft)return;
  theme=next;session=null;pendingText=null;render();
 }
 function render(){
  root.replaceChildren();root.hidden=!theme;
  if(!theme)return;
  const mark=marked(theme),heading=make('h3','今日の特集（'+theme.items.length+'商品）','today-board-label');
  root.append(heading);
  if(mark?.reason){root.append(make('p',mark.reason==='used'?'特集投稿済み':'今日は見送り','backup-note'));root.append(btn('記録を戻す',()=>{sphWork.put('used',theme.id,null);if(mark.reason==='used')for(const x of theme.items)sphWork.mark(x,null,'theme');render();}));return;}
  const details=make('details');const summary=make('summary',theme.title+' '+theme.items.length+'選');details.append(summary);
  const state=make('p',jst(theme.checkedAt)+'取得・投稿前に在庫と価格を再確認します。','backup-note');details.append(state);
  const cards=make('div');
  for(const x of theme.items){
   const card=make('article','','flow-card flow-source-card has-image'),img=make('img');img.src=x.image;img.loading='lazy';img.referrerPolicy='no-referrer';img.alt=x.displayTitle+'の商品確認用画像';
   const head=make('h3',x.displayTitle),meta=make('p',x.price.toLocaleString('ja-JP')+'円・'+x.shopLabel,'backup-note'),actions=make('div','','flow-source-actions');
   actions.append(link('商品・画像元を確認',x.url),link(x.blogUrl?'公開ブログ':'紹介リンク',x.blogUrl||x.affiliate));card.append(img,head,meta,actions);cards.append(card);
  }
  details.append(cards,make('p','画像は商品照合用です。投稿時は利用できる写真をご自身で選択してください。','backup-note'));
  const open=btn('特集の投稿準備',()=>openEditor(details,theme));details.append(open);root.append(details);
  // A single compact summary is enough; editing expands deliberately.
  details.open=false;
 }
 async function openEditor(host,t){
  if(!theme||fingerprint(theme)!==fingerprint(t))return;
  host.querySelector('#themeEditor')?.remove();const generation=++runId;
  const panel=make('section');panel.id='themeEditor';
  const text=make('textarea');text.rows=7;text.id='themePostText';text.setAttribute('aria-label','特集投稿文');
  const status=make('p','現在の在庫・価格を確認します。','backup-note');status.id='themeStockStatus';status.setAttribute('role','status');
  const count=make('p','','backup-note');count.id='themePostCount';
  const check=btn('在庫・価格を今確認',()=>recheck(s));check.id='themeStockCheck';
  const reset=btn('最新確認価格で作り直す',()=>resetDraft(s));reset.id='themePostReset';
  const copy=btn('投稿文をコピー',()=>copyText(s,copy));copy.id='themePostCopy';
  const share=btn('Xへ本文を共有',()=>shareText(s));share.id='themePostShare';
  const close=btn('閉じる',()=>{session=null;panel.remove();});close.id='themeEditorClose';
  const done=btn('特集投稿済み',()=>mark(s,'used'));done.id='themeDone';
  const skip=btn('見送る',()=>mark(s,'skip'));skip.id='themeSkip';
  const footer=make('div','','flow-source-actions');footer.append(check,reset,copy,share,done,skip,close);
  panel.append(text,count,status,footer);host.append(panel);
  const s=session={generation,theme:t,panel,text,status,count,check,rows:[],at:0,checking:false,changed:false,edited:false,reviewed:false,currentDraft:t.draft};
  const saved=await dailyPostStorage.readDraft(draftKey(t)).catch(()=>null);
  if(session!==s)return;
  s.edited=!!saved?.postEdited;
  text.value=s.edited&&typeof saved.postText==='string'?saved.postText:t.draft;
  text.oninput=()=>{s.edited=true;updateCount(s);void save(s);};
  updateCount(s);void recheck(s);text.focus({preventScroll:true});
 }
 function updateCount(s){const n=todayOps.weighted(s.text.value);s.count.textContent=n+' / 280（X換算）'+(n>280?'・Xプレミアム向けの長文です':'');}
 async function save(s){if(!s?.edited)return;try{await dailyPostStorage.writeDraft(draftKey(s.theme),{postText:s.text.value,postEdited:true,draftSavedAt:Date.now()});}catch{s.status.textContent='下書きの保存ができませんでした。本文をコピーしてください。';}}
 function fresh(s){return s?.rows?.length===s.theme.items.length&&s.rows.every(x=>x.status==='in_stock'&&x.currentPrice>0)&&Date.now()-s.at<60000&&!(s.theme.kind==='budget'&&s.rows.some(x=>x.currentPrice>1000));}
 function createText(s){
  const at=jst(s.at||s.theme.checkedAt);
  const lines=s.theme.items.map((x,i)=>'💗 '+x.displayTitle+'　'+Number(s.rows?.[i]?.currentPrice||x.price).toLocaleString('ja-JP')+'円\n'+(x.blogUrl||x.affiliate));
  return ['🎀💖【サンリオ '+s.theme.title+s.theme.items.length+'選】💖🎀',...lines,'🗓️ '+at+'確認。価格・在庫は変動します。送料・購入条件は販売先でご確認ください。','#サンリオ #pr'].join('\n\n');
 }
 function resetDraft(s){
  if(!s||session!==s||!fresh(s)){s?.status&&(s.status.textContent='在庫・価格を今確認してから作り直してください。');return;}
  if(s.edited&&!confirm('編集した特集案を最新価格で作り直しますか？ 元の商品リンクと投稿履歴は変わりません。'))return;
  s.text.value=createText(s);s.reviewed=true;s.edited=true;s.currentDraft=s.text.value;updateCount(s);void save(s);
 }
 async function recheck(s){
  if(!s||session!==s||s.checking)return;
  s.checking=true;s.at=0;s.check.disabled=true;s.status.textContent='全商品の在庫・価格を確認中…';
  try{
   const {url,key}=cloudSettings();if(!key)throw Error();
   const result=await fetch(new URL('daily-stock-check.php',url||DEFAULT_CLOUD_API_URL),{method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({items:s.theme.items.map(x=>({url:x.url,code:x.code}))}),signal:AbortSignal.timeout(50000)});
   if(!result.ok)throw Error();const d=await result.json();if(session!==s)return;
   if(!d.ok||!Array.isArray(d.items)||d.items.length!==s.theme.items.length)throw Error();
   const now=Date.now();
   const rows=s.theme.items.map(x=>{
    const found=d.items.filter(r=>r.url===x.url),r=found[0];const at=Number(r?.checkedAt)*1000;
    if(found.length!==1||!Number.isFinite(at)||at>now+5000||now-at>60000)return {...x,status:'unknown'};
    if(r.status==='out_of_stock')return {...x,status:r.status,at};
    if(r.status!=='in_stock'||!Number.isInteger(r.price)||r.price<1)return {...x,status:'unknown'};
    return {...x,status:'in_stock',at,currentPrice:r.price};
   });
   s.rows=rows;
   if(rows.some(r=>r.status!=='in_stock')){s.status.textContent=rows.filter(r=>r.status!=='in_stock').map(r=>r.displayTitle+'：'+(r.status==='out_of_stock'?'在庫切れ':'確認できません')).join(' ／ ')+'。特集共有は保留します。';return;}
   s.at=Math.min(...rows.map(r=>r.at));
   if(s.theme.kind==='budget'&&rows.some(r=>r.currentPrice>1000)){s.status.textContent='1,000円を超えた商品があるため、この特集の共有を保留しました。';return;}
   const current=JSON.stringify(rows.map(r=>r.currentPrice));
   if((rows.some(r=>r.price!==r.currentPrice)||s.priceSignature&&s.priceSignature!==current)&&s.priceSignature!==current){s.changed=true;s.reviewed=false;}
   s.priceSignature=current;
   if(!s.edited){s.text.value=createText(s);s.reviewed=true;s.currentDraft=s.text.value;updateCount(s);}
   s.status.textContent='全'+rows.length+'商品を直前確認：'+rows.map(r=>r.currentPrice.toLocaleString('ja-JP')+'円').join(' ／ ')+(s.changed&&!s.reviewed?'。価格に変更があります。「最新確認価格で作り直す」を押してください。':'。共有できます。');
  }catch{if(session===s){s.rows=[];s.status.textContent='在庫・価格を確認できませんでした。再試行してください。共有は保留です。';}}
  finally{s.checking=false;if(session===s)s.check.disabled=false;}
 }
 function ready(s){
  if(session!==s||!fresh(s)){if(s&&!s.checking)void recheck(s);if(s)s.status.textContent='在庫・価格を確認後、もう一度押してください。';return false;}
  if(s.changed&&!s.reviewed){s.status.textContent='価格に変更があります。「最新確認価格で作り直す」を押してください。';return false;}
  if(!draftValid(s.text.value,s.theme,s.rows)){s.status.textContent='本文の価格・紹介リンク・広告表記を確認してください。リンクは元の順序で、末尾に #pr を1回入れます。';return false;}
  return true;
 }
 function copyText(s,b){if(ready(s))copyTextFromClick(s.text.value,b,'投稿文をコピーしました');}
 function shareText(s){
  if(!ready(s))return;
  if(navigator.share){navigator.share({text:s.text.value}).then(()=>{s.status.textContent='共有画面を開きました。Xで確認して手動投稿してください。';}).catch(e=>{if(e.name!=='AbortError')s.status.textContent='共有できませんでした。投稿文をコピーしてください。';});}
  else window.open('https://twitter.com/intent/tweet?text='+encodeURIComponent(s.text.value),'_blank','noopener,noreferrer');
 }
 async function mark(s,reason){
  if(session!==s)return;await save(s);
  if(reason==='used'&&!confirm('この特集は投稿済みですか？ 掲載した各商品も今日の投稿済みとして記録します。'))return;
  sphWork.put('used',s.theme.id,{reason,time:Date.now()});
  if(reason==='used')for(const x of s.theme.items)sphWork.mark(x,'used','theme');
  session=null;render();
 }
 document.addEventListener('sph-work-sync',()=>{if(theme&&marked(theme)?.reason){session=null;render();}});
 window.sphThemeSet=set;
})();
