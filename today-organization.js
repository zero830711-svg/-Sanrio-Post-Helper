/* The Today board groups presentation only. No post marks, links, drafts or
 * article data are changed. A lower-priority card is still individually
 * available via the duplicate toggle, including its original controls. */
((root)=>{
 'use strict';
 const doc=root.document;
 const priority={blog:0,recall:1,flash:2,restock:3,price:4,new:5,amazon:6,reuse:7,extra:8};
 const labels={recall:'発売・予約・再入荷情報',flash:'速報',restock:'再入荷確認',price:'値下げ情報',new:'本日の新着',amazon:'Amazon候補',reuse:'再投稿候補',extra:'実績候補',blog:'今日のブログ'};
 const records=new WeakMap();
 const text=v=>typeof v==='string'?v:'';
 const gtin=v=>{const s=text(v).replace(/[ -]/g,'');return /^\d{13}$/.test(s)&&new Set(s).size>1&&[...s].reduce((n,x,i)=>n+Number(x)*(i%2?3:1),0)%10===0?s:''};
 const norm=v=>text(v).normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
 // Do not use search URLs, short URLs, generic titles, or image similarity as
 // product identity. Preserve any unknown parameter as a variant discriminator.
 function exactUrl(value,depth=0){
  if(!value||depth>2)return '';
  try{
   const u=new URL(value);
   if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port)return '';
   if(/^(?:hb|hbb)\.afl\.rakuten\.co\.jp$/i.test(u.hostname)){
    return exactUrl(u.searchParams.get('pc')||u.searchParams.get('m')||'',depth+1);
   }
   if(/^(?:www\.|m\.)?amazon\.co\.jp$/i.test(u.hostname)){
    const m=u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:\/|$)/i);
    if(!m)return '';
    return 'asin:'+m[1].toUpperCase();
   }
   if(u.hostname==='item.rakuten.co.jp'){
    const m=u.pathname.match(/^\/([a-z0-9_-]+)\/([a-zA-Z0-9_-]+)\/?$/);
    if(!m||m[2]==='c'||m[2]==='category')return '';
    // Different selector parameters, including variantId, must stay separate.
    for(const k of [...u.searchParams.keys()])if(/^(?:scid|s-id|iasid|icm_cid|icm_agid|icm_acid|rafcid|l-id|ref|utm_.*)$/i.test(k))u.searchParams.delete(k);
    u.searchParams.sort();
    return 'rk:'+m[1]+'/'+m[2]+(u.search||'');
   }
  }catch{}
  return '';
 }
 function identities(item){
  if(!item||item.comparison?.length>1)return {keys:[],variants:'',multi:true};
  const keys=new Set();
  const add=v=>{if(v)keys.add(v)};
  const info=item.productInfo||{};
  for(const v of [item.url,item.productUrl,item.amazon,item.rakuten,item.affiliate,item.affiliateUrl,item.ownAmazon,item.ownRakuten,info.url,...(Array.isArray(item.products)?item.products.map(p=>p.url):[])]){
   add(exactUrl(v));
  }
  for(const v of text(item.text||item.body).match(/https?:\/\/[^\s<>"'「」【】、。]+/gu)||[])add(exactUrl(v.replace(/[.,)，）]+$/gu,'')));
  const asin=text(item.asin||info.asin);
  if(/^[A-Z0-9]{10}$/i.test(asin))add('asin:'+asin.toUpperCase());
  // An API's itemCode can differ from its public URL slug. Do not conflate
  // namespaces or use a store-level code to bridge a selected variant.
  const code=text(info.itemCode||item.productCode||item.code);
  if(/^[a-z0-9_-]+:[a-zA-Z0-9_-]+$/.test(code)&&[...keys].some(k=>k.startsWith('rk:'))&&![...keys].some(k=>k.startsWith('rk:')&&k.includes('?')))add('rkc:'+code);
  for(const value of [item.jan,item.janCode,item.gtin,info.jan]){const s=gtin(value);if(s)add('gtin:'+s)}
  const raw=norm(item.title||info.title);
  const charTags=[['kitty',/ハローキティ|キティ|hello\s*kitty/],['mymelody',/マイメロディ|マイメロ|my\s*melody/],['kuromi',/クロミ|kuromi/],['cinnamoroll',/シナモロール|シナモンロール|cinnamoroll/],['pompompurin',/ポムポムプリン|pompompurin/],['pochacco',/ポチャッコ|pochacco/],['hangyodon',/ハンギョドン|hangyodon/],['kiki',/リトルツインスターズ|キキララ|little\s*twin\s*stars/],['usahana',/ウサハナ|usahana/],['sam',/タキシードサム|tuxedo\s*sam/],['badtz',/バッドばつ丸|ばつ丸|badtz/],['keroppi',/けろけろけろっぴ|keroppi/],['piano',/マイスウィートピアノ|my\s*sweet\s*piano/],['sugar',/シュガーバニーズ|sugar\s*bunnies/]].filter(([,re])=>re.test(raw)).map(([code])=>code);
  const colors=[...new Set(raw.match(/ピンク|ブルー|レッド|ホワイト|ブラック|グリーン|イエロー|パープル|オレンジ|ベージュ|グレー|ブラウン|pink|blue|red|white|black|green|yellow|purple|orange|beige|gray|brown/gu)||[])].sort();
  const variants=[...(root.sphProductGroup?.identity(item,item.title)?.variants||[]),...charTags,...colors].join('|');
  const all=[...keys],namespaces=[...new Set(all.map(k=>k.split(':')[0]))];
  const multi=namespaces.some(ns=>all.filter(k=>k.startsWith(ns+':')).length>1);
  return {keys:multi?[]:all,variants,multi};
 }
 function exactPair(a,b){
  if(a.multi||b.multi||a.variants!==b.variants||!a.keys.some(k=>b.keys.includes(k)))return false;
  // An identical retailer listing plus conflicting exact JAN/ASIN is not
  // enough. A known selected variant cannot be bridged by the base item code.
  const sameJan=a.keys.some(k=>k.startsWith('gtin:')&&b.keys.includes(k));
  return !a.keys.some(k=>b.keys.some(v=>{
   if(v.split(':')[0]!==k.split(':')[0]||v===k)return false;
   if(sameJan&&(k.startsWith('rkc:')||k.startsWith('rk:')&&!k.includes('?')&&!v.includes('?')&&k.split('/')[0]!==v.split('/')[0]))return false;
   return true;
  }));
 }
 function sourceKey(kind,item){
  if(!['new','flash','recall'].includes(kind))return '';
  try{
   const u=new URL(item.url);if(u.protocol!=='https:'||u.username||u.password||u.port||!u.pathname.match(/\/(?:news|press|release|item|product|goods|detail)\//i)||/search|category|\/list(?:\/|$)/i.test(u.pathname))return '';
   // Only the same specific original article and same title; never interpret
   // unrelated news mentioning a product similarly as the same SKU.
   for(const k of [...u.searchParams.keys()])if(/^utm_/i.test(k))u.searchParams.delete(k);
   u.hash='';u.searchParams.sort();
   return u.href+'|'+norm(item.title);
  }catch{return '';}
 }
 function identity(item,kind,group){
  const own=identities(item);
  const groupIds=['reuse','restock','price','extra'].includes(kind)?[...new Set((group?.length?group:[item]).map(v=>text(String(v.id||v.postId||''))).filter(Boolean))]:[];
  const members=group?.length>1?group.map(identities):[own];
  return {kind,own,members,groupIds,source:sourceKey(kind,item),label:text(item.label)};
 }
 function matches(a,b){
  // The archive grouping stage has already verified these original posts and
  // the user's manual split preferences. Sharing an original ID is a direct
  // group overlap, not a new guess based on the title.
  if(a.groupIds.some(id=>b.groupIds.includes(id)))return true;
  if(a.source&&a.source===b.source&&!(a.kind===b.kind&&a.kind==='recall'&&a.label!==b.label))return true;
  // Every member of a group must match the other card. A different character
  // or SKU in a group stays visible; comparisons never bridge two products.
  return a.members.every(x=>b.members.every(y=>exactPair(x,y)));
 }
 if(typeof module!=='undefined')module.exports={exactUrl,identities,exactPair,matches,identity};
 if(!doc)return;
 const panel=doc.getElementById('todayHomePanel'),toggle=doc.getElementById('todayDuplicateToggle');
 if(!panel||!toggle)return;
 let queued=false,showAll=false;
 function schedule(){
  if(queued)return;queued=true;
  root.requestAnimationFrame(()=>{queued=false;reconcile()});
 }
 function track(card,item,kind,opts={}){
  if(!card||!item||!Object.hasOwn(priority,kind))return card;
  // Respect manually-separated archive originals: don't allow a newly
  // generated exact product key to re-group a user's split.
  try{
   if(['reuse','restock','price','extra'].includes(kind)&&typeof separatedProductIds!=='undefined'&&(opts.group||[item]).some(x=>separatedProductIds.has(String(x.id))))return card;
  }catch{}
  records.set(card,identity(item,kind,opts.group));card.setAttribute('data-today-card',kind);schedule();return card;
 }
 function collapsed(card){
  for(let n=card.parentElement;n&&n!==panel;n=n.parentElement)if(n.hidden||(n.tagName==='DETAILS'&&!n.open))return true;
  return card.hidden;
 }
 function reveal(card){
  showAll=true;reconcile();
  for(let n=card.parentElement;n&&n!==panel;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;
  card.scrollIntoView({block:'center'});
  const target=card.querySelector('button:not([disabled]),a[href]');target?.focus({preventScroll:true});
 }
 function reference(card,targets){
  const old=card.querySelector(':scope > .today-same-reference');
  const urgent=targets.filter(v=>['recall','flash','restock','price'].includes(v.r.kind));
  // Keep all published blog cards visible; if an urgent candidate is the exact
  // same item, retain its information and direct path without a second full card.
  if(!urgent.length){old?.remove();return;}
  if(old&&old._todayTargets?.length===urgent.length&&old._todayTargets.every((el,i)=>el===urgent[i].card))return;
  old?.remove();
  const ref=doc.createElement('div');ref.className='today-same-reference';ref._todayTargets=urgent.map(v=>v.card);
  for(const v of urgent){const b=doc.createElement('button');b.type='button';b.className='small-btn';b.textContent=labels[v.r.kind]+'も確認';b.addEventListener('click',()=>reveal(v.card));ref.append(b)}
  card.append(ref);
 }
 function reconcile(){
  const all=[...panel.querySelectorAll('[data-today-card]')].map(card=>({card,r:records.get(card)})).filter(x=>x.r);
  const focus=(panel.dataset.feed||'focus')==='focus';
  const chosen=[],byPrimary=new Map(),urgentNotes=new Map();let count=0;
  for(const v of all.sort((a,b)=>priority[a.r.kind]-priority[b.r.kind])){
   let match=null;
   if(focus&&v.r.kind!=='blog'&&!collapsed(v.card))match=chosen.find(x=>matches(x.r,v.r));
   if(match){
    count++;if(!byPrimary.has(match.card))byPrimary.set(match.card,[]);
    byPrimary.get(match.card).push(v);
    v.card.setAttribute('data-today-secondary','true');
    if(['recall','flash','restock','price'].includes(v.r.kind))urgentNotes.set(v.card,{v,match});
   }else{
    v.card.removeAttribute('data-today-secondary');
    if(focus&&!collapsed(v.card))chosen.push(v);
   }
  }
  panel.classList.toggle('today-show-secondary',showAll);
  // Keep a compact line in urgent sections so a count never appears to have
  // no candidates. This expands the exact original card, not a recreated post.
  for(const note of panel.querySelectorAll('.today-duplicate-note')){
   const current=urgentNotes.get(note._todayDuplicateCard);
   if(!current||current.match.card!==note._todayPrimaryCard)note.remove();
   else urgentNotes.delete(note._todayDuplicateCard);
  }
  for(const [card,{v,match}] of urgentNotes){
   const note=doc.createElement('div');note.className='today-duplicate-note';note._todayDuplicateCard=card;note._todayPrimaryCard=match.card;
   const b=doc.createElement('button');b.type='button';b.className='small-btn';b.textContent=labels[v.r.kind]+'：'+labels[match.r.kind]+'と同じ商品（詳細）';
   b.addEventListener('click',()=>reveal(card));note.append(b);card.after(note);
  }
  for(const v of all)reference(v.card,byPrimary.get(v.card)||[]);
  toggle.hidden=!focus||!count;
  toggle.setAttribute('aria-expanded',String(showAll));
  const label=showAll?'重複候補 '+count+'件を折りたたむ':'同じ商品・元投稿 '+count+'件も表示';
  if(toggle.textContent!==label)toggle.textContent=label;
 }
 toggle.addEventListener('click',()=>{showAll=!showAll;reconcile()});
 panel.addEventListener('toggle',schedule,true);
 new MutationObserver(schedule).observe(panel,{childList:true,subtree:true});
 root.sphTodayBoard={track,reconcile,identities,exactUrl};
})(typeof window!=='undefined'?window:globalThis);
