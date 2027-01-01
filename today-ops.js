/* Sanrio Today only. Local availability observations never modify archive/drafts. */
const todayOps=(()=>{
 'use strict';
 const KEY='sphTodayAvailabilityV1',DAY=86400000;
 let rawCache=null,dataCache={},statusCache=new WeakMap();
 const read=()=>{try{const raw=localStorage.getItem(KEY)||'{}';if(raw!==rawCache){rawCache=raw;dataCache=globalThis.sphWork?.loadMap("stock")||JSON.parse(raw)||{};statusCache=new WeakMap();}return dataCache;}catch{return {};}};
 globalThis.document?.addEventListener?.("sph-work-sync",()=>{rawCache=null;statusCache=new WeakMap()});
 const ids=item=>[...new Set([...(typeof revenueProductIds==='function'?revenueProductIds(item):[]),...(item.id&&typeof archiveLinkMap!=='undefined'?archiveLinkMap.watchIds(item):[])])];
 const links=item=>typeof todayAffiliateLinks==='function'?todayAffiliateLinks(item).filter(l=>l.kind==='amazon'||l.kind==='rakuten'):[];
 const identity=item=>JSON.stringify([ids(item).sort(),links(item).map(l=>l.url).sort()]);
 const key=item=>String(item.id);
 function observation(item,now=Date.now()){
  const r=read()[key(item)];
  if(!r||!Number.isFinite(r.at)||r.at>now)return null;
  if(r.state==='waiting')return r; // Affiliate link edits must not silently clear a restock hold.
  if(r.identity!==identity(item))return null;
  if(r.state==='ended')return r;
  return now-r.at<DAY?r:null;
 }
 function save(item,state,source='手動',now=Date.now()){
  try{const data=read(),prior=data[key(item)];data[key(item)]={state,source,identity:identity(item),at:now,...(state==="waiting"?{title:title(item).slice(0,48),clicks:Number(String(item.urlClicks??item.clicks??0).replace(/,/g,""))||0}:{}),...(state==='available'&&prior?.state==='waiting'?{restocked:true}:state==='available'&&prior?.restocked?{restocked:true}:{})};
   const entries=Object.entries(data).sort((a,b)=>Number(b[1].state==='waiting')-Number(a[1].state==='waiting')||b[1].at-a[1].at).slice(0,1500);
   globalThis.sphWork?sphWork.saveMap('stock',Object.fromEntries(entries)):localStorage.setItem(KEY,JSON.stringify(Object.fromEntries(entries)));rawCache=null;statusCache=new WeakMap();return true;
  }catch{rawCache=null;dataCache={};statusCache=new WeakMap();return false;}
 }
 function expiredSale(item,now=Date.now()){
  const text=String(item.title||'')+'\n'+String(item.text||'');
  if(!/セール|特価|割引|値下げ|クーポン/.test(text))return false;
  const posted=new Date(postedTime(item));if(!Number.isFinite(+posted)||!+posted)return false;
  for(const line of text.split(/[。！？\n]/)){
   if(!/セール|割引|クーポン|特価/.test(line)||!/終了|締切|まで|期間/.test(line))continue;
   // Only an explicit, complete end date; relative/ambiguous dates never exclude.
   const match=[...line.normalize('NFKC').matchAll(/(20\d{2})[年/-](\d{1,2})[月/-](\d{1,2})日?/g)].at(-1);
   if(!match||!/まで|終了|締切/.test(line.slice(match.index+match[0].length)))continue;
   const date=match[1]+'-'+match[2].padStart(2,'0')+'-'+match[3].padStart(2,'0');
   if(domesticCandidates.day(date)&&date<domesticCandidates.today(now))return true;
  }
  return false;
 }
 function oldPromo(item){return Date.now()-postedTime(item)>30*DAY&&/セール|特価|割引|値下げ|クーポン/.test(String(item.title||'')+' '+String(item.text||''));}
 // Reuse the existing authenticated server monitor's exact, recent results.
 // No extra provider requests, no persistent stock writes, no search-link inference.
 let monitorChecks={},monitorSignature='';
 function setMonitorChecks(data){
  const now=Date.now(),next={};
  if(data?.ok===true&&Number.isFinite(data.checked)&&data.checked*1000<=now&&now-data.checked*1000<2700000){
   for(const [k,v] of Object.entries(data.checks||{})){
    if(!/^(?:asin:[A-Z0-9]{10}|rakuten:[\w-]+:[\w.-]{2,80})$/.test(k)||!Number.isFinite(v?.at)||v.at*1000>now||now-v.at*1000>=3600000||!['在庫あり','在庫なし'].includes(v.result))continue;
    next[k]={at:v.at*1000,available:v.result==='在庫あり'};
   }
  }
  const signature=JSON.stringify(Object.entries(next).sort());
  if(signature===monitorSignature)return;monitorSignature=signature;monitorChecks=next;statusCache=new WeakMap();
  globalThis.document?.dispatchEvent(new Event('sph-today-availability'));
 }
 function monitorEvidence(item,now=Date.now()){
  if(!monitorSignature||monitorSignature==='[]')return [];
  const evidence=[];
  for(const kind of ['amazon','rakuten']){
   const products=exactProducts(item,kind);if(products.length!==1)continue;
   const k=products[0],link=exactPriceLink(item,k),v=monitorChecks[k];
   if(!link||!v||v.at>now||now-v.at>=3600000)continue;
   evidence.push({...v,link,kind,key:k});
  }
  return evidence;
 }
 const monitorTime=at=>new Date(at).toLocaleString('ja-JP',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tokyo'});
 function checkStatus(item){
  read();const stamp=Math.floor(Date.now()/60000),cached=statusCache.get(item);
  if(cached?.stamp===stamp&&cached.amazon===item.amazon&&cached.rakuten===item.rakuten&&cached.text===item.text&&cached.affiliateUrl===item.affiliateUrl)return cached.value;
  const memo=value=>{statusCache.set(item,{stamp,value,amazon:item.amazon,rakuten:item.rakuten,text:item.text,affiliateUrl:item.affiliateUrl});return value;};
  const record=observation(item);
  if(record?.state==='ended'||expiredSale(item))return memo({kind:'ended',label:'終了確認済み・期限経過'});
  if(record?.state==='waiting')return memo({kind:'waiting',label:'在庫切れ・再入荷待ち'});
  const evidence=monitorEvidence(item);
  const newer=evidence.filter(v=>!record||record.state==='listed'||v.at>=record.at);
  const stocked=newer.filter(v=>v.available).sort((a,b)=>b.at-a.at)[0];
  if(stocked)return memo({kind:'available',label:(stocked.kind==='amazon'?'Amazon':'楽天')+'在庫確認（'+monitorTime(stocked.at)+'）'});
  const noStock=newer.filter(v=>!v.available);
  if(noStock.length){
   const allChecked=links(item).every(l=>noStock.some(v=>v.link===l.url));
   const newest=noStock.sort((a,b)=>b.at-a.at)[0];
   if(allChecked)return memo({kind:'unavailable',label:'在庫なし確認（'+monitorTime(newest.at)+'）'});
   return memo({kind:'review',label:(newest.kind==='amazon'?'Amazon':'楽天')+'在庫なし・他の購入先要確認'});
  }

  if(record?.state==='listed')return memo({kind:'review',label:'Amazon掲載確認・在庫要確認'});
  if(record?.state==='available')return memo({kind:'available',label:(typeof archiveLinkMap!=='undefined'&&archiveLinkMap.watchIds(item).length?'監視商品・':'')+(record.restocked?'再入荷確認済み':record.source==='楽天API'?'楽天購入可能商品掲載':'販売確認済み')+'（'+new Date(record.at).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tokyo'})+'）'});
  return memo({kind:'review',label:oldPromo(item)?'過去のセール・条件を要確認':'販売状況を要確認'});
 }
 function restore(item,record=null){
  try{const data={...read()};if(record)data[key(item)]=record;else delete data[key(item)];globalThis.sphWork?sphWork.saveMap('stock',data):localStorage.setItem(KEY,JSON.stringify(data));rawCache=null;statusCache=new WeakMap();return true;}catch{return false;}
 }
 function exactProducts(item,kind){return [...new Set(ids(item).filter(id=>id.startsWith(kind==='amazon'?'asin:':'rakuten:')))];}
 async function checkAmazon(item){
  const products=exactProducts(item,'amazon');if(products.length!==1||!links(item).some(l=>l.kind==='amazon')||!cloudSettings().key||typeof window.sphAmazonCreatorRequest!=='function')return false;
  const asin=products[0].slice(5),data=await window.sphAmazonCreatorRequest('search',{keywords:asin,page:1});
  if(data.ok!==true||!Array.isArray(data.items)||!data.items.some(row=>ids({amazon:row.url}).includes('asin:'+asin)))return false;
  // Existing Creators search returns product listings, not inventory. Never call this available.
  if(['ended','available','waiting'].includes(observation(item)?.state))return false;
  return save(item,'listed','Amazon API');
 }
 let checking=false,lastAuto=0,attempted=new Set(),holdAttempts=new Map();
 async function checkBoth(item){
  if(checking)return {changed:false,busy:true};
  checking=true;let changed=false;
  try{
   if(exactProducts(item,'rakuten').length===1){try{changed=await checkRakuten(item)||changed;}catch{}}
   if(checkStatus(item).kind!=='available'&&exactProducts(item,'amazon').length===1){try{changed=await checkAmazon(item)||changed;}catch{}}
  }finally{checking=false;if(changed)document.dispatchEvent(new Event('sph-today-availability'));}
  return {changed,busy:false};
 }

 async function checkRakuten(item){
  const products=ids(item).filter(id=>id.startsWith('rakuten:'));
  if(products.length!==1||!cloudSettings().key||!links(item).some(l=>l.kind==='rakuten'))return false;
  const code=products[0].slice(8),keyword=code.split(':')[1];
  if(!/^[^:]+:[^:]+$/.test(code)||keyword.length<2||keyword.length>80)return false;
  const endpoint=new URL((cloudSettings().url||DEFAULT_CLOUD_API_URL).replace(/\/api[0-9]*\.php(?:\?.*)?$/,'/product-flow.php'));
  endpoint.searchParams.set('action','affiliate-search');
  const r=await fetch(endpoint.href,{method:'POST',headers:{Authorization:'Bearer '+cloudSettings().key,'Content-Type':'application/json'},body:JSON.stringify({keywords:keyword,page:1}),cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(!r.ok)return false;const d=await r.json();
  // Backend searches availability=1. No exact match is NOT proof of sold out.
  if(d.ok!==true||!Array.isArray(d.items)||!d.items.some(row=>String(row.code||'').split(':')[0]===code.split(':')[0]&&ids({rakuten:row.url}).includes('rakuten:'+code)))return false;
  const prior=observation(item);
  if(prior?.state==='ended')return false;
  if(prior?.state==='waiting'&&prior.identity!==identity(item)){
   // Accept an initial binding only for the exact unchanged link set.
   if(prior.identity!==JSON.stringify([[],links(item).map(l=>l.url).sort()])||links(item).filter(l=>l.kind==='rakuten').length!==1)return false;
  }
  return save(item,'available','楽天API');
 }
 async function autoCheck(items,waiting=[]){
  if(checking||Date.now()-lastAuto<120000||document.hidden||!cloudSettings().key)return;
  checking=true;lastAuto=Date.now();let changed=false;
  try{
   const readyToCheck=x=>{const k=exactProducts(x,'rakuten');return k.length===1&&!!exactPriceLink(x,k[0])&&!attempted.has('rk:'+identity(x))&&!monitorEvidence(x).some(v=>v.key===k[0]);};
   const held=waiting.filter(x=>checkStatus(x).kind==='waiting'&&exactProducts(x,'rakuten').length===1&&(!holdAttempts.has(identity(x))||Date.now()-holdAttempts.get(identity(x))>=6*3600000 )).slice(0,2);
   const rk=[...held,...items.filter(x=>checkStatus(x).kind==='review'&&readyToCheck(x))].slice(0,3);
   for(const [i,item] of rk.entries()){if(i)await new Promise(resolve=>setTimeout(resolve,1100));if(checkStatus(item).kind==='waiting')holdAttempts.set(identity(item),Date.now());else attempted.add('rk:'+identity(item));try{if(await checkRakuten(item))changed=true;}catch{}}
   if(attempted.size>400)attempted.clear();
  }finally{checking=false;if(changed)document.dispatchEvent(new Event('sph-today-availability'));}
 }
 function urlKey(raw){
  try{const u=new URL(String(raw).replace(/[。、,）】」』]+$/g,''));if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
   u.hash='';u.pathname=u.pathname.replace(/\/$/,'')||'/';
   for(const name of [...u.searchParams.keys()])if(/^utm_|^tag$|^s-id$|^scid$/i.test(name))u.searchParams.delete(name);
   u.searchParams.sort();return u.href;
  }catch{return '';}
 }
 let articles=[],blogPromise=null;
 function loadBlog(){
  if(!blogPromise)blogPromise=fetch('./data/today-blog-articles.json',{cache:'no-cache',signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null).then(d=>{
   articles=Array.isArray(d?.articles)?d.articles.filter(a=>urlKey(a.url)?.startsWith('https://sanrio-fan.site/')&&typeof a.title==='string'&&Array.isArray(a.sources)&&Array.isArray(a.codes)):[];
   if(articles.length)document.dispatchEvent(new Event('sph-today-blog'));
  }).catch(()=>{});
  return blogPromise;
 }
 function blog(item){
  const raw=[item.sourceUrl,item.productUrl,item.amazon,item.rakuten,item.affiliateUrl,item.blogUrl,item.text,item.replyText].filter(v=>typeof v==='string').join('\n');
  const sourceKeys=new Set((raw.match(/https?:\/\/[^\s<>"'「」]+/g)||[]).map(urlKey).filter(Boolean));
  const tokens=new Set(ids(item));
  for(const v of [item.jan,item.productInfo?.jan,...(Array.isArray(item.productIds)?item.productIds.filter(v=>String(v).startsWith('jan:')).map(v=>String(v).slice(4)):[])])if(/^\d{13}$/.test(String(v||'')))tokens.add('jan:'+v);
  // Exact URL or structured identifier only; never guess from article titles.
  const matches=articles.filter(a=>sourceKeys.has(urlKey(a.url))||a.sources.some(u=>sourceKeys.has(urlKey(u)))||a.codes.some(c=>tokens.has((/^\d{13}$/.test(c)?'jan:':'asin:')+c)));
  return matches.length===1?matches[0]:null;
 }
 const cleanName=value=>String(value||'').replace(/https?:\/\/[^\s<>]+/gu,'').replace(/[\p{Extended_Pictographic}\uFE0F\u200D♡♥☆★✦]/gu,'').replace(/\s+/gu,' ').trim();
 function productName(item){
  const structured=[item.productName,item.productInfo?.name,item.productInfo?.title,item.manufacturerInfo?.productName].map(cleanName).find(v=>v.length>=4&&v.length<=120);if(structured)return {name:structured,precise:true};
  const source=[item.title,item.text].filter(Boolean).join('\n');
  const quoted=[...source.matchAll(/[「『]([^」』\n]{4,95})[」』]/gu)].map(m=>cleanName(m[1])).filter(v=>v.length>=4&&!/^(?:詳細|新作|発売|人気|予約|セール|商品情報|サンリオ|はぴだんぶい|PEZ|ペッツ)$/i.test(v)&&!/https?:|クリック|こちら|税込|[0-9,]+円/.test(v));
  const product=quoted.find(v=>/マスコット|ぬいぐるみ|スタンド|チャーム|フィギュア|ポーチ|バッグ|ケース|キーホルダー|セット|ドール|グッズ|ステッカー|シール|ゲーム|キット|シリーズ|コレクション|マグ|リュック|タオル|モバイル|ペン|クリップ|Hug|イヤホン|キーボード|コントローラー/i.test(v));
  if(product){const maker=source.match(/(グルマンディーズ|バンダイ|タカラトミー|リーメント|粧美堂|サンスター文具|ティーズファクトリー|ナカジマコーポレーション|スケーター|サンアート|エンスカイ|HORI)(?:より|から|の|が|公式|×|\s)/i)?.[1];
   return {name:maker&&!product.includes(maker)?maker+' '+product:product,precise:true};
  }
  const collab=source.match(/【([^】\n]{3,90}×[^】\n]{1,90})】/u)?.[1];
  if(collab){const label=cleanName(collab).replace(/(?:新作登場|新発売|発売決定|新作|予約開始|販売開始|発売中|再入荷)[！!。\s]*$/u,'').trim();if(label.length>=4&&label.length<=70)return {name:label,precise:false};}
  let raw=cleanName(item.title||String(item.text||'').split('\n')[0]);
  raw=raw.replace(/^\s*(?:\d{1,2}月(?:\d{1,2}日|上旬|中旬|下旬)?|\d{1,2}\/\d{1,2})\s*(?:発売|予約|予定|登場|より|から)?\s*/u,'')
   .replace(/【\s*(?:発売中|新発売|再入荷|再販|新作|セール情報|商品紹介|人気商品ピックアップ|国内人気商品|速報)[^】]{0,11}】/gu,'')
   .replace(/^[\s＼\/／]+|[\s＼\/／]+$/gu,'')
   .replace(/(?:より|から)?(?:好評発売中|新作登場|新発売|予約受付中|販売中|再入荷しました|発売決定|発売予定)[のがを！!。]*$/gu,'')
   .replace(/【\s*([^】]+?)\s*】/gu,'$1').replace(/\s+/g,' ').trim();
  return {name:raw||'サンリオグッズ',precise:false};
 }
 function title(item){
  const base=productName(item);
  if(base.precise){
   if(base.name==='マスコットコレクション')return globalThis.sphProductGroup?.collectionLabel(item,base.name)||base.name;
   return base.name;
  }
  const generic=/ラインナップが|詳細は公式|ご覧下さ|ご覧くだ|まとめてみました|こんな作品|収録内容|チェックして|^サンリオグッズ$/;
  const maker=cleanName(item.maker||item.manufacturer||item.manufacturerInfo?.name||'');
  const character=typeof singleCandidateCharacter==='function'?singleCandidateCharacter(item):'';
  const prefix=[maker,character].filter(v=>v&&v.length<24&&!v.includes('object Object'));
  if(generic.test(base.name)){
   const lines=String(item.text||'').split('\n').map(cleanName);
   const name=lines.find(v=>v.length>=4&&v.length<=50&&!generic.test(v)&&!/円|発売|販売中|予約|こちら|[!?！？]/.test(v)&&/マスコット|キーホルダー|シール|バッグ|ポーチ|ケース|ぬいぐるみ|スタンド|シリーズ|コレクション|グッズ|チャーム|編み物|手芸|図案|ムック|キーボード|ヘッドセット/.test(v));
   if(name)return [...prefix.filter(v=>!name.includes(v)),name].join(' ');
   if(/Razer/i.test(base.name)&&/サンリオ/.test(base.name))return 'Razer × サンリオ コラボ商品まとめ';
   if(prefix.length)return prefix.join(' ')+' 関連商品';
   return '商品名未確認｜'+base.name;
  }
  if(/^(マスコットコレクション|ぬいぐるみ|ミニポーチ|キーホルダー|アクリルスタンド)$/.test(base.name))return [...prefix,base.name].join(' ');
  return base.name;
 }
 function weighted(text){let n=0;const rest=String(text).replace(/https?:\/\/[^\s<>]+/gu,()=>{n+=23;return ''});for(const c of rest){const p=c.codePointAt(0);n+=(p<=4351||(p>=8192&&p<=8205)||(p>=8208&&p<=8223)||(p>=8242&&p<=8247))?1:2}return n;}
 function tagLast(text,affiliate=false){
  const tags=[],body=String(text||'').replace(/https?:\/\/[^\s<>]+|[#＃][\p{L}\p{N}_]+/gu,token=>{
   if(/^https?:/i.test(token))return token;
   const tag='#'+token.slice(1);if(!tags.some(t=>t.toLowerCase()===tag.toLowerCase()))tags.push(tag);return '';
  }).replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
  const pr=affiliate||tags.some(t=>t.toLowerCase()==='#pr');const ordinary=tags.filter(t=>t.toLowerCase()!=='#pr');
  if(!ordinary.length)ordinary.push('#サンリオ');
  if(pr)ordinary.push('#pr');
  return body+'\n\n'+ordinary.join(' ');
 }
 function exactPriceLink(item,key){
  const amazon=key.startsWith('asin:');
  for(const l of links(item)){
   if(l.kind!==(amazon?'amazon':'rakuten'))continue;
   try{
    let u=new URL(l.url);
    if(u.protocol!=='https:'||u.username||u.password||u.port)continue;
    const shortHosts=amazon?['amzn.to','amzn.asia','a.co','link.amazon']:['a.r10.to','r10.to'];
    if(shortHosts.includes(u.hostname)){
     // Watch-only targets intentionally attached to search/summary links
     // are not evidence of an affiliate link pointing to that exact product.
     if(archiveLinkMap.id(l.url)===key&&!archiveLinkMap.ignored(l.url))return l.url;
     continue;
    }
    if(!amazon&&['hb.afl.rakuten.co.jp','hbb.afl.rakuten.co.jp'].includes(u.hostname)){
     const pc=u.searchParams.get('pc');if(!pc)continue;u=new URL(pc);
    }
    if(u.protocol!=='https:'||u.username||u.password||u.port)continue;
    if(amazon&&['amazon.co.jp','www.amazon.co.jp','m.amazon.co.jp'].includes(u.hostname)){
     const m=u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:\/|$)/i);
     if(m&&key==='asin:'+m[1].toUpperCase())return l.url;
    }else if(!amazon&&u.hostname==='item.rakuten.co.jp'&&!u.searchParams.has('variantId')&&!u.searchParams.has('sku')){
     const m=u.pathname.match(/^\/([\w-]+)\/([\w-]+)\/?$/);
     if(m&&key==='rakuten:'+m[1]+':'+m[2])return l.url;
    }
   }catch{}
  }
  return '';
 }
 const draftLinks=item=>links(item).filter(l=>candidateLinkKind(l.url)===l.kind);
 function linkLines(item){return [...new Map(draftLinks(item).map(l=>[l.url,l])).values()].map(l=>'🛍️ '+(l.kind==='amazon'?'Amazon':'楽天')+'\n'+l.url);}
 function draft(item){
  const p=productName(item),name=p.name.replace(/(?:好評発売中|新作登場|新発売|予約受付中|販売中|再入荷しました|発売決定|発売予定|本日発売)[のがを！!。]*/gu,'').trim()||'サンリオグッズ';
  // Archived product name is a reference; never reuse historic prices, promotion or availability text.
  const stripped=name.replace(/(?:価格|税込|税抜|[0-9,]+円|セール|特価|割引|値下げ|クーポン|本日|明日|今日|\d{1,2}月\d{1,2}日)[^\n]*$/gu,'').trim();
  const safeName=(!p.precise&&/好評|話題|人気|限定|売り切れ|売切れ|完売|予約|再販|再入荷|発売|開催|販売|登場|終了|受付|大注目|最安/.test(stripped)?'':stripped)||'サンリオグッズ';
  let dateLine='';try{const match=domesticCandidates.reuse([item])[0];if(match?.evidence?.verified){const dates=domesticCandidates.upcomingDates(match.evidence);const date=dates.reservation||dates.release;if(date)dateLine='🗓️ 公式案内：'+date.slice(5).replace('-','/')+' '+(dates.reservation?'予約開始予定':'発売予定');}}catch{}
  const hook=linkLines(item).length?'気になる方はリンク先で商品情報をご確認ください🛍️':'お気に入りのアイテムをチェック💕';
  const isRestock=checkStatus(item).kind==='available'&&observation(item)?.restocked;
  const body=[isRestock?'🎀💖【再入荷情報】💖🎀':'🎀💖【サンリオグッズ紹介】💖🎀',safeName,dateLine,hook,...linkLines(item)].filter(Boolean).join('\n\n');
  return tagLast(body+'\n#サンリオ',draftLinks(item).length>0);
 }
 function reapplyLinks(text,item,previous=[]){
  // Replace only the previously saved or current candidate URLs, never unrelated user-entered URLs.
  const replace=new Set([...previous,...draftLinks(item).map(l=>l.url)]);
  const rows=String(text||'').split(/\r?\n/),out=[];
  for(const line of rows){
   const label=/^(?:🛍️\s*)?(?:Amazon|楽天)(?:\s*[:：])?\s*$/i;
   if(label.test(line.trim()))continue;
   const clean=line.replace(/https?:\/\/[^\s<>"']+/gu,url=>replace.has(url)?'':url).trimEnd();
   if(clean.trim()&&!label.test(clean.trim()))out.push(clean);
  }
  return tagLast([...out,...linkLines(item)].join('\n\n'),draftLinks(item).length>0);
 }
 const counts={dates:null,flash:null,reuse:null};
 function setCount(kind,n,label=''){counts[kind]=Number.isInteger(n)?{n,label}:null;const box=document.getElementById('todayTaskCounts');if(!box)return;
  box.textContent=[['dates','発売等'],['flash','速報（投稿準備）'],['reuse','再投稿（準備OK）']].map(([k,t])=>counts[k]?t+' '+counts[k].n+'件'+(counts[k].label?'（'+counts[k].label+'）':''):t+' 確認中').join(' ／ ');
 }
 function revenueScore(item,index){
  const clicks=metricNumber(item.urlClicks??item.clicks),imps=metricNumber(item.impressions);
  const rate=imps>=1000?Math.min(clicks/imps,.2):0;
  const reward=index?matchedProductRevenue(item,index):0;
  return Math.log1p(clicks)*6+rate*140+Math.log1p(reward)*12+(globalThis.sphActionInsights?.bonus(item).bonus||0);
 }
 function blogCopy(article){
  const title=article.title.split('｜')[0].slice(0,65);
  return '🎀💖【サンリオグッズ情報】💖🎀\n'+title+'をご紹介✨\n\n商品情報・購入先はブログでまとめました🛍️\n'+article.url+'\n\n#サンリオ #pr';
 }
 return {observation,save,restore,expiredSale,oldPromo,checkStatus,autoCheck,checkRakuten,checkAmazon,checkBoth,productName,title,weighted,tagLast,draft,reapplyLinks,draftLinks,exactPriceLink,identity,setMonitorChecks,monitorEvidence,setCount,counts:()=>({...counts}),revenueScore,blog,loadBlog,blogCopy};
})();
