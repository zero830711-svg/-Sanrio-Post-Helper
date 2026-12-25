(()=> {
 'use strict';
 const $=id=>document.getElementById(id);
 const panel=$('recallPanel');if(!panel)return;
 const key='sphRecallV1',dayMs=86400000;
 const today=now=>new Date(now+9*3600000).toISOString().slice(0,10);
 const url=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:'';}catch{return '';}};
 const day=value=>{if(!/^20\d\d-\d\d-\d\d$/.test(value||''))return '';const d=new Date(value+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value?value:'';};
 const stage=(offset,ending)=>offset===0?(ending?'本日締切':'本日'):offset===1?(ending?'明日締切':'明日'):offset>=2&&offset<=14?'予告':'';
 let state={marks:{},drafts:{},manual:[]},storageError=false;
 const valid=s=>s&&s.marks&&s.drafts&&Array.isArray(s.manual);
 try{const s=JSON.parse(localStorage.getItem(key)||'null');if(valid(s))state=s;}catch{}
 function idb(value){
  return new Promise((resolve,reject)=>{
   let request;try{request=indexedDB.open('sphRecallStoreV1',1);}catch(e){reject(e);return;}
   request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('state'))request.result.createObjectStore('state');};
   request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new Error('blocked'));
   request.onsuccess=()=>{const db=request.result;try{const tx=db.transaction('state',value===undefined?'readonly':'readwrite'),store=tx.objectStore('state'),q=value===undefined?store.get(key):store.put(value,key);tx.oncomplete=()=>{db.close();resolve(q.result);};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error);};}catch(e){db.close();reject(e);}};
  });
 }
 const ready=idb().then(s=>{if(valid(s))state=s;}).catch(()=>{});
 let writes=Promise.resolve(true);

 let rows=[],filter='pending',category='all',active=null,files=[],loadRun=0,editorRun=0,photoRun=0,refreshFailed=false,affiliate={fields:{amazon:'',rakuten:''},applied:{amazon:'',rakuten:''},placement:'',block:''};
 let gallery=[],selected=[],photoMode=0,generated=[],objectUrls=[],detailCache=new Map(),detailPending=new Map(),draftStyle='simple',previewStyle='simple',aiPreview='',previewRun=0;
 function persist(){const snapshot=JSON.parse(JSON.stringify(state));writes=writes.then(async()=>{try{await idb(snapshot);}catch{try{localStorage.setItem(key,JSON.stringify(snapshot));}catch{storageError=true;$('recallStatus').textContent='端末に保存できません。ブラウザの保存設定を確認してください。';$('recallEditorStatus').textContent='端末に保存できません。';return false;}}storageError=false;return true;});return writes;}
 function add(map,item,date,kind,phase,label,now){
  const link=url(item.url),dateKey=day(date),title=String(item.title||'').trim();
  if(!link||!dateKey||!title||!phase)return;
  if(item.source!=='手動登録'&&window.sphRecallRelevant&&!window.sphRecallRelevant(item))return;
  if(item.source!=='手動登録'&&/しろたん|リラックマ|すみっコぐらし|ミッフィー|スヌーピー|ちいかわ/.test(title)&&!(/サンリオ|sanrio|ハローキティ|マイメロ|クロミ|シナモロール|ポムポムプリン|ポチャッコ|ハンギョドン|マイスウィートピアノ/i.test(title)))return;
  const canonical=new URL(link);canonical.hash='';canonical.pathname=canonical.pathname.replace(/\/$/,'')||'/';
  const id=JSON.stringify([canonical.href,kind,dateKey,phase]);
  if(!map.has(id))map.set(id,{id,title,link,date:dateKey,kind,phase,label:String(label||''),source:String(item.source||''),image:url(item.images?.[0]||item.image||item.thumbnail||''),item,offset:Math.round((Date.parse(dateKey)-Date.parse(today(now)))/dayMs)});
 }
 function candidates(input,manual,now){
  const data=new Map(),dateNow=Date.parse(today(now));
  for(const e of input.dates||[]){
   if(!['発売','登場','展開開始','予約開始','予約締切','セール終了'].includes(e.kind))continue;
   const offset=(Date.parse(e.day)-dateNow)/dayMs;
   add(data,e.item,e.day,e.kind,stage(offset,e.kind==='予約締切'||e.kind==='セール終了'),e.label,now);
  }
  for(const item of input.news||[]){
   const raw=String(item.date||item.publishedAt||'').match(/^(20\d\d)[/-](\d{1,2})[/-](\d{1,2})/);
   if(!raw)continue;const d=day(raw[1]+'-'+raw[2].padStart(2,'0')+'-'+raw[3].padStart(2,'0'));
   const offset=(Date.parse(d)-dateNow)/dayMs;
   if(offset<=0&&offset>=-3)add(data,item,d,'再入荷情報','掲載情報','公式掲載日（在庫は要確認）',now);
  }
  for(const entry of manual){
   const offset=(Date.parse(entry.date)-dateNow)/dayMs;
   const ending=entry.kind==='セール終了'||entry.kind==='予約締切';
   if(!['セール終了','予約締切','再入荷'].includes(entry.kind))continue;
   add(data,{title:entry.title,url:entry.url,source:'手動登録'},entry.date,entry.kind,stage(offset,ending),'登録した日程（情報元を確認）',now);
  }
  return mergeCandidates([...data.values()]).sort((a,b)=>priority(a)-priority(b)||Math.abs(a.offset)-Math.abs(b.offset)||Number(ending(b))-Number(ending(a))||Number(!!b.item.recallArchive)-Number(!!a.item.recallArchive)||(b.item.recallArchive?.impressions||0)-(a.item.recallArchive?.impressions||0)||a.title.localeCompare(b.title,'ja'));
 }
 const launchKinds=['発売','登場','展開開始'];
 const family=r=>launchKinds.includes(r.kind)?'launch':r.kind;
 const ending=r=>['予約締切','セール終了'].includes(r.kind);
 const exactTitle=t=>String(t||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
 function rowKeys(r){return r.keys||[r.id];}
 function rowMark(r){const values=rowKeys(r).map(k=>state.marks[k]);return values.includes('done')?'done':values.includes('skip')?'skip':'';}
 function mergeCandidates(input){
  const groups=new Map();
  for(const r of input){
   // Same source, exact complete title, day and phase; never fuzzy-match distinct variants.
   const hostname=new URL(r.link).hostname;
   const k=JSON.stringify([hostname,r.source,exactTitle(r.title),r.date,r.phase,family(r)]);
   const g=groups.get(k)||[];g.push(r);groups.set(k,g);
  }
  return [...groups.entries()].map(([key,group])=>{
   group.sort((a,b)=>(launchKinds.indexOf(a.kind)-launchKinds.indexOf(b.kind))||Number(!!b.image)-Number(!!a.image)||a.id.localeCompare(b.id));
   const first=group[0],keys=[...new Set([first.id,...group.map(r=>r.id),'recall-group:'+key,...(family(first)==='launch'?group.flatMap(r=>launchKinds.map(kind=>JSON.stringify([keyUrl(r.link),kind,r.date,r.phase]))):[])])];
   const saved=keys.filter(k=>state.drafts[k]).sort((a,b)=>Number(!!state.drafts[b].edited)-Number(!!state.drafts[a].edited)||(state.drafts[b].savedAt||0)-(state.drafts[a].savedAt||0))[0];
   const archive=group.map(r=>r.item.recallArchive).filter(Boolean).sort((a,b)=>b.impressions-a.impressions)[0]||null;
   return {...first,id:saved||first.id,keys,item:{...first.item,recallArchive:archive},mergedCount:group.length};
  });
 }
 function priority(r){return r.offset===0&&r.phase!=='掲載情報'?0:r.offset===1?1:r.phase==='掲載情報'?2:3;}
 function relativeDate(r){return r.phase==='掲載情報'?(r.offset===0?'本日掲載':Math.abs(r.offset)+'日前掲載'):r.offset===0||r.offset===1?r.phase:'あと'+r.offset+'日';}
 function inCategory(r){return category==='all'||category==='soon'&&r.offset>=0&&r.offset<=1&&r.phase!=='掲載情報'||category==='future'&&r.offset>=2||category==='ending'&&['予約締切','セール終了'].includes(r.kind)||category==='restock'&&['再入荷','再入荷情報'].includes(r.kind);}
 const compact=v=>String(v||'').replace(/\s+/g,' ').trim();
 const keyUrl=v=>{const u=url(v);if(!u)return '';const parsed=new URL(u);parsed.hash='';parsed.pathname=parsed.pathname.replace(/\/$/,'')||'/';return parsed.href;};
 function detailImages(item){return [...new Set([...(Array.isArray(item.images)?item.images:[]),item.image||item.thumbnail].map(url).filter(Boolean))].slice(0,40);}
 // Two dated official records checked on 2026-12-25; only match the exact URL and release date.
 const reviewed={"https://toy.bandai.co.jp/ja/item/01_21091":{"date":"2026-12-26","postTitle":"ぷちとも Sanrio characters みんなでにっぽん","recallHighlights":["着物やだるま、抹茶プリン姿のサンリオキャラクターズがかわいすぎる","全19種（シークレット含む）・約40mmのふわふわフロッキードール"],"facts":[{"kind":"price","text":"770円（税込）"}],"images":["https://bandai-a.akamaihd.net/bc/img/model/xl/1000256423_1.jpg","https://bandai-a.akamaihd.net/bc/img/model/xl/1000256423_2.jpg"]},"https://prtimes.jp/main/html/rd/p/000001423.000036659.html":{"date":"2027-01-01","postTitle":"Maison de FLEUR × マイスウィートピアノ","recallHighlights":["ひつじ年にぴったり！ベビーピンクとリボンでおめかし","ふわふわお顔バッグ、ポーチ、チャームなど全6型"],"recallTime":"公式通販 STRIPE CLUB：1/1 12時〜／店舗は各店の初売りから","images":["https://prcdn.freetls.fastly.net/release_image/36659/1423/36659-1423-7946f9b6a5aec958bd9967ae97b3cc77-1100x550.jpg?format=jpeg&width=1600&fit=bounds","https://prcdn.freetls.fastly.net/release_image/36659/1423/36659-1423-fc00d92123c04d915a25c2f421133205-1500x1800.jpg?format=jpeg&width=1600&fit=bounds","https://prcdn.freetls.fastly.net/release_image/36659/1423/36659-1423-e21ef37c85ab7529c21e46e777fe601d-1500x1800.jpg?format=jpeg&width=1600&fit=bounds","https://prcdn.freetls.fastly.net/release_image/36659/1423/36659-1423-e9fd2f4b0ce2e2e15fcd1976afc8ffc7-1500x1800.jpg?format=jpeg&width=1600&fit=bounds","https://prcdn.freetls.fastly.net/release_image/36659/1423/36659-1423-e36bd47be6c2d483b3dbd1e1c34ebebc-1500x1800.jpg?format=jpeg&width=1600&fit=bounds","https://prcdn.freetls.fastly.net/release_image/36659/1423/36659-1423-0a371e64d3c1ea7b9ca112aac20972f8-1500x1800.jpg?format=jpeg&width=1600&fit=bounds","https://prcdn.freetls.fastly.net/release_image/36659/1423/36659-1423-b282eea8eac51ce999e6cbc0c1efe2eb-1500x1800.jpg?format=jpeg&width=1600&fit=bounds"]}};
 function reviewedFor(r){const v=reviewed[keyUrl(r.link)];return r.kind==='発売'&&v?.date===r.date?v:null;}
 function verifiedDetails(r){return detailCache.get(keyUrl(r.link))||null;}
 async function obtain(r,force=false){
  const k=keyUrl(r.link);if(!force&&detailCache.has(k))return detailCache.get(k);
  if(detailPending.has(k))return detailPending.get(k);
  const pending=(async()=>{
   try{
    const d=(await newsRequest('detail',r.link)).item;
    if(!d||keyUrl(d.url)!==k||!d.title||(!window.sphRecallRelevant?.(d)&&r.source!=='手動登録'))throw Error('情報元が一致しません');
    const v=reviewedFor(r),fromApi=detailImages(d),reviewedImages=v?fromApi.filter(u=>v.images.some(known=>new URL(known).pathname===new URL(u).pathname)):fromApi;const result={...r.item,...d,postTitle:v?.postTitle,recallHighlights:v?.recallHighlights,recallTime:v?.recallTime,facts:(d.facts||[]).length?d.facts:v?.facts||[],images:reviewedImages.length?reviewedImages:detailImages(v||{}),apiImages:Array.isArray(d.images)?d.images:[],verified:true};
    detailCache.set(k,result);return result;
   }catch{
    const v=reviewedFor(r),fallback={...r.item,...(v||{}),images:detailImages(v||r.item||{}),verified:false,reviewed:!!v};
    detailCache.set(k,fallback);return fallback;
   }finally{detailPending.delete(k);}
  })();
  detailPending.set(k,pending);return pending;
 }
 function titleFor(r,d){
  let t=compact(d?.postTitle||d?.title||r.title);
  const collab=t.match(/^【([^】]+)】[「『]([^」』]+)[」』]/);
  if(collab&&/コラボ/.test(t))return collab[1]+' × '+collab[2];
  return t.replace(/(?:20\d{2}年)?\d{1,2}月\d{1,2}日(?:[（(][月火水木金土日][）)])?(?:から|より)?(?:発売|登場)(?:予定)?[！!。]?$/,'').replace(/[！!。\s]+$/,'')||t;
 }
 function factsFor(r,d){
  const all=[...(d?.paragraphs||[]),...(d?.facts||[]).map(f=>f.text),...(d?.evidence||[]),d?.price||''].map(compact).filter(Boolean);
  const prices=[...(d?.facts||[]).filter(f=>f.kind==='price').map(f=>compact(f.text)),compact(d?.price),...all.filter(t=>/^価格[：:]?/.test(t))].filter(t=>t&&/[\d０-９][\d０-９,，]*円/.test(t)&&t.length<=75&&!/送料|購入特典|以上購入/.test(t));
  const price=prices[0]||'';
  const lineup=all.find(t=>/全[0-9０-９]+(?:種|型|種類)/.test(t)&&t.length<=100&&!/価格|購入|注意|受付|発売日/.test(t))||'';
  const detail=typeof newsHighlight==='function'?newsHighlight({...d,title:titleFor(r,d),paragraphs:all}):'';
  const sent=all.flatMap(t=>t.split(/(?<=[。！？])|\n/)).map(compact).filter(t=>t.length>=8&&t.length<=120&&!/発売日|予約締切|価格|税込|税抜|購入|問い合わせ|お問い合わせ|購入特典|キャンペーン|公式サイト|株式会社|著作権|https?:|ください|^※|住所|会社概要/.test(t));
  const score=t=> (/全[0-9０-９]+(?:種類|種|型)|[0-9０-９]+(?:mm|cm|個|色|タイプ|種類|種|型)/i.test(t)?14:0)+(/ラインナップ|衣装|着ぐるみ|セット内容|キャラクター|シリーズ|フロッキー|ぬいぐるみ|マスコット|フィギュア|ドール|チャーム/.test(t)?6:0)+(/素材|サイズ|仕様|モチーフ|刺繍|リボン|ふわふわ|カラー|デザイン/.test(t)?4:0)-(/楽しむことができます|楽しんで|おすすめ|いかが|ぜひ|お出かけ先|工夫で/.test(t)?9:0);
  const titleKey=exactTitle(titleFor(r,d));
  const highlights=[...sent,lineup,detail].filter(Boolean).filter(t=>!titleKey.includes(exactTitle(t.replace(/[。！？]/g,'')))&&score(t)>0).sort((a,b)=>score(b)-score(a)||a.length-b.length).filter((t,i,a)=>!a.slice(0,i).some(v=>v.includes(t)||t.includes(v))).slice(0,2);
  const time=all.find(t=>/公式WEBストア|公式オンラインストア|ECサイト|各店の初売り|販売店舗/.test(t)&&/発売|販売/.test(t)&&t.length<=160);
  return {price,highlights:d?.recallHighlights||highlights,time:d?.recallTime||time||''};
 }
 function dateLabel(r){return Number(r.date.slice(5,7))+'/'+Number(r.date.slice(8));}
 function visibleLength(text){return Array.from(String(text).replace(/https?:\/\/[^\s]+/g,'x'.repeat(23))).length;}
 function defaultText(r,d=r.item,style='simple'){
  const date=dateLabel(r),time=r.phase==='掲載情報'?'再入荷・再販情報':r.phase.endsWith('締切')?r.phase+' '+(r.kind==='セール終了'?'セール':'予約'):r.phase+' '+r.kind+'情報';
  const f=factsFor(r,d),title=titleFor(r,d);
  const dateLine=r.phase==='掲載情報'?'🗓️ '+date+' 公式掲載（販売状況は要確認）':'🗓️ '+date+' '+r.kind+'予定';
  const price=f.price?'💰 '+f.price.replace(/^価格[：:]?\s*/,''):'';
  const shop=f.time&&Array.from(f.time).length<=110?'🛍️ '+f.time:'';
  const highlights=f.highlights.map(t=>compact(t).replace(/^[・●■]+\s*/,'').replace(/[。✨]+$/u,'')).filter(Boolean);
  const tags='#サンリオ',decoration='💖✨💖';
  if(style==='fancy')return ['🌟💖【'+time+'】💖🌟',title,'',...highlights.map(t=>'💖 '+t),...(highlights.length?['',decoration]:[]),dateLine,price,shop,'',tags].filter((t,i,a)=>t||i>0&&a[i-1]).join('\n').replace(/\n{3,}/g,'\n\n');
  if(style==='cute')return ['🎀💖【'+time+'】💖🎀',title,'',...(highlights.length?[highlights[0]+'✨',...highlights.slice(1).map(t=>'💕 '+t)]:[]),'推しが気になる方はチェックしてみてくださいね🥰','',dateLine,price,shop,'',tags].filter((t,i,a)=>t||i>0&&a[i-1]).join('\n').replace(/\n{3,}/g,'\n\n');
  const heading='🎀💖【'+time+'】💖🎀\n'+title;
  const required=[dateLine,price].filter(Boolean);
  let middle=[];
  for(const t of [...highlights.map(t=>t+'✨'),shop].filter(Boolean)){
   const next=[...middle,t];
   if(visibleLength([heading,'',...next,'',...required,'',tags].join('\n'))<=200)middle=next;
  }
  return [heading,...(middle.length?['',...middle]:[]),'',...required,'',tags].join('\n');
 }
 function composePreview(style=previewStyle){
  if(!active)return;previewStyle=style;
  const base=style==='ai'?aiPreview:defaultText(active,verifiedDetails(active)||reviewedFor(active)||active.item,style);
  const links=affiliate.placement==='body'?affiliateLines(affiliate.applied):[];
  const body=base.replace(/\n*#pr\s*$/i,'').trimEnd(),missing=links.filter(line=>!body.includes(line.split('\n').at(-1)));
  const block=links.length?[...missing,'#pr'].join('\n\n'):'';
  $('recallDraftPreview').value=body+(block?'\n\n'+block:'');
  $('recallDraftPreviewCount').textContent=visibleLength($('recallDraftPreview').value)+'文字'+(style==='simple'&&visibleLength($('recallDraftPreview').value)>200?'（紹介リンクを返信にすると短くできます）':'')+'（URLは23文字換算）';
  for(const b of $('recallDraftModes').querySelectorAll('button[data-style]'))b.setAttribute('aria-pressed',String(b.dataset.style===style));
  $('recallDraftOptions').hidden=false;
 }
 function applyPreview(){
  if(!active||$('recallDraftOptions').hidden)return;
  const next=$('recallDraftPreview').value.trim();if(!next)return;
  // Only the explicit apply button replaces the editable body; sharing photos and reply remain unchanged.
  if(affiliate.placement==='body'){
   const links=affiliateLines(affiliate.applied);affiliate.block=links.length?[...links,'#pr'].join('\n\n'):'';
  }
  $('recallText').value=next;draftStyle=previewStyle==='ai'?'simple':previewStyle;saveDraft(true);
  $('recallDraftOptions').hidden=true;$('recallEditorStatus').textContent='選択した投稿案を本文に反映しました。';
 }
 async function manualAi(){
  if(!active||$('recallAiGenerate').disabled)return;
  const r=active,d=verifiedDetails(r)||reviewedFor(r);if(!d||!(d.verified||d.reviewed||reviewedFor(r))){$('recallAiStatus').textContent='公式の商品情報を再取得してからお試しください。';return;}
  const run=++previewRun,seq=editorRun,base=defaultText(r,d,'fancy');
  $('recallAiGenerate').disabled=true;$('recallAiStatus').textContent='設定済みの文章AIで作成中…（本文へは自動反映しません）';
  try{
   const response=await newsAiPost('post-ai-draft',{mode:'product',title:titleFor(r,d),text:base,links:[]});
   if(run!==previewRun||seq!==editorRun||active?.id!==r.id)return;
   if(!response.configured)throw Error('既存の文章AI設定を確認してください。');
   let result=String(response.drafts?.[1]?.text||response.text||'').replace(/\n*#pr\s*$/i,'').trim();
   if(!result||/https?:\/\//i.test(result))throw Error('確認できないリンクが含まれています。');
   const numbers=t=>new Set((String(t).normalize('NFKC').match(/\d+(?:[,.]\d+)*/g)||[]).map(v=>v.replace(/,/g,'')));
   const allowed=numbers(base),actual=numbers(result);
   if([...actual].some(v=>!allowed.has(v))||!result.includes(dateLabel(r)))throw Error('日程・数値を元情報と照合できませんでした。');
   aiPreview=result;composePreview('ai');$('recallAiStatus').textContent='AI案を確認できます。価格・日程・商品内容を掲載元と確認してから反映してください。';
  }catch(e){if(run===previewRun&&seq===editorRun)$('recallAiStatus').textContent='AI案を作成できませんでした。無料の3案をご利用ください。'+(e?.message?'（'+e.message+'）':'');}
  finally{if(run===previewRun&&seq===editorRun)$('recallAiGenerate').disabled=false;}
 }
 function preserveLegacy(r,stored){if(!stored?.text||stored.edited!==undefined)return;const date=r.date.slice(5).replace('-','/'),timing=r.phase==='掲載情報'?'再入荷・再販情報':r.phase+' '+r.kind+'情報';const old=['🎀【'+timing+'】🎀',r.title,'',r.phase==='掲載情報'?'🗓️ '+date+' 公式掲載':'🗓️ '+date+' '+r.kind+'予定','詳細・販売状況は掲載元をご確認ください。',r.link,'#サンリオ'].join('\n');stored.edited=stored.text!==old;}
 function count(){const t=$('recallText').value;$('recallCount').textContent='本文：'+Array.from(t.replace(/https?:\/\/[^\s]+/g,'x'.repeat(23))).length+'文字（URLは23文字換算）';}
 function fieldValues(){return {amazon:$('recallAffiliateAmazon').value.trim(),rakuten:$('recallAffiliateRakuten').value.trim()};}
 function affiliateLines(links){return [links.amazon?'🛍️ Amazon\n'+links.amazon:'',links.rakuten?'🛍️ 楽天\n'+links.rakuten:''].filter(Boolean);}
 function renderReply(){if(!active)return;const lines=['🔎 詳細はこちら\n'+active.link];if(affiliate.placement==='reply'){const links=affiliateLines(affiliate.applied);if(links.length)lines.push(...links,'#pr');}$('recallReply').value=lines.join('\n\n');}
 function restoreAffiliate(stored){
  affiliate={fields:{amazon:'',rakuten:'',...(stored?.affiliateLinks||{})},applied:{amazon:'',rakuten:'',...(stored?.appliedLinks||{})},placement:stored?.affiliatePlacement||'',block:stored?.affiliateBlock||''};
  if(stored?.affiliate&&!stored.affiliateLinks){const legacy=String(stored.affiliate).trim();for(const kind of ['amazon','rakuten'])if(legacy&&newsValidAffiliate(legacy,kind)){
   affiliate.fields[kind]=legacy;
   const prior='🛍️ '+legacy+'\n#pr';
   if(String(stored.text||'').includes(prior)){affiliate.applied[kind]=legacy;affiliate.placement='body';affiliate.block=prior;}
  }}
  $('recallAffiliateAmazon').value=affiliate.fields.amazon;$('recallAffiliateRakuten').value=affiliate.fields.rakuten;renderReply();
 }
 function updateRecallSearch(){
  if(!active)return;const value=$('recallSearchQuery').value.trim()||newsSearchPhrase(titleFor(active,active.item));
  const q=encodeURIComponent(value);newsExternalAnchor($('recallAmazonSearch'),'https://www.amazon.co.jp/s?k='+q+'&nodl=1','Amazonで探す');newsExternalAnchor($('recallRakutenSearch'),'https://search.rakuten.co.jp/search/mall/'+q+'/','楽天で探す');
 }
 function saveDraft(edited=false){if(!active)return;const old=state.drafts[active.id]||{};affiliate.fields=fieldValues();state.drafts[active.id]={...old,text:$('recallText').value,affiliateLinks:{...affiliate.fields},appliedLinks:{...affiliate.applied},affiliatePlacement:affiliate.placement,affiliateBlock:affiliate.block,searchQuery:$('recallSearchQuery').value,edited:edited||!!old.edited,style:draftStyle,savedAt:Date.now(),selected:gallery.length?selected.map(i=>gallery[i]?.url).filter(Boolean):old.selected,photoMode};count();renderReply();persist();}
 function applyAffiliate(placement){
  if(!active)return;const fields=fieldValues();
  for(const kind of ['amazon','rakuten'])if(fields[kind]&&!newsValidAffiliate(fields[kind],kind)){$('recallEditorStatus').textContent=(kind==='amazon'?'Amazon':'楽天')+'の紹介リンクを確認してください。';return;}
  const input=$('recallText');let text=input.value;
  if(affiliate.block&&text.includes(affiliate.block))text=text.replace(affiliate.block,'').trimEnd();
  affiliate={fields,applied:{...fields},placement,block:''};
  if(placement==='body'){
   const existingUrls=new Set(text.match(/https?:\/\/[^\s]+/g)||[]);const missing=affiliateLines(fields).filter(line=>!existingUrls.has(line.split('\n').at(-1)));
   if(Object.values(fields).some(Boolean)&&!/#pr\b/i.test(text))missing.push('#pr');
   if(missing.length){affiliate.block=missing.join('\n\n');text=text.trimEnd()+'\n\n'+affiliate.block;}
  }
  input.value=text;saveDraft(true);
  $('recallEditorStatus').textContent=Object.values(fields).some(Boolean)?(placement==='body'?'紹介リンクを本文に反映しました。':'紹介リンクを返信用に反映しました。'):'入力済みの紹介リンクを解除しました。';
 }
 let marking=false;
 async function setRowMark(r,kind){const previous=rowKeys(r).map(k=>[k,state.marks[k]]);for(const [k] of previous){if(kind)state.marks[k]=kind;else delete state.marks[k];}if(await persist())return true;for(const [k,v] of previous){if(v)state.marks[k]=v;else delete state.marks[k];}return false;}
 async function changeMark(kind){if(!active||marking)return;marking=true;const r=active;try{if(!await setRowMark(r,kind))return;if(active?.id===r.id)back();render();}finally{marking=false;}}
 function releaseUrls(){for(const u of objectUrls)URL.revokeObjectURL(u);objectUrls=[];}
 function objectUrl(f){const u=URL.createObjectURL(f);objectUrls.push(u);return u;}
 function back(){active=null;editorRun++;photoRun++;previewRun++;files=[];gallery=[];selected=[];generated=[];releaseUrls();$('recallEditor').hidden=true;$('recallList').hidden=false;$('recallManual').hidden=false;}
 async function photoFile(entry,r){
  if(entry.file)return entry.file;
  // Exact source gallery index via the same image endpoint as the News tab.
  if(entry.detail&&entry.index>=0)try{return await newsRequest('image',r.link,entry.index);}catch{}
  if(!entry.url)throw Error('取得不可');
  const response=await fetch(entry.url,{credentials:'omit',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('image');
  const b=await response.blob();if(!/^image\/(jpeg|png|webp)$/.test(b.type))throw Error('type');
  const png=await sharePhotoPng(b);return new File([png],'recall-'+(entry.index+1)+'.png',{type:'image/png'});
 }
 function drawGallery(){
  releaseUrls();const host=$('recallPreview');host.replaceChildren();
  for(let i=0;i<gallery.length;i++){
   const g=gallery[i],label=document.createElement('label');label.className='recall-photo';label.dataset.selected=String(selected.includes(i));
   const img=new Image();img.alt='掲載元の写真 '+(i+1);img.referrerPolicy='no-referrer';img.src=g.file?objectUrl(g.file):g.url;img.loading='lazy';
   img.onerror=()=>{img.alt='取得できません';};
   const ch=document.createElement('input');ch.type='checkbox';ch.checked=selected.includes(i);ch.setAttribute('aria-label','写真 '+(i+1)+' を選択');
   ch.onchange=()=>{if(ch.checked){if(selected.length>=20){ch.checked=false;return;}selected.push(i);}else selected=selected.filter(n=>n!==i);saveDraft();drawGallery();preparePhotos();};
   const caption=document.createElement('span');caption.textContent=(selected.includes(i)?selected.indexOf(i)+1+'枚目':'選択')+(g.error?'・取得不可':'');
   label.append(img,ch,caption);host.append(label);
  }
  for(const b of $('recallPhotoModes').querySelectorAll('button'))b.setAttribute('aria-pressed',String(Number(b.dataset.size)===photoMode));
  $('recallSelectAll').disabled=!gallery.length;$('recallClearPhotos').disabled=!selected.length;
 }
 async function recallCollageFallback(originals,size){
  const output=[];
  for(let start=0;start<originals.length;start+=size){
   const group=originals.slice(start,start+size);if(group.length===1){output.push(group[0]);continue;}
   const imgs=await Promise.all(group.map(file=>new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onerror=()=>reject(Error('読込失敗'));reader.onload=()=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('画像形式エラー'));im.src=String(reader.result);};reader.readAsDataURL(file);
   })));
   const cols=size===2?1:2,cell=cols===1?960:640,rows=Math.ceil(imgs.length/cols),canvas=document.createElement('canvas');
   canvas.width=cols*cell;canvas.height=rows*cell;const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
   imgs.forEach((im,i)=>{const scale=Math.min(cell/im.naturalWidth,cell/im.naturalHeight),w=im.naturalWidth*scale,h=im.naturalHeight*scale;ctx.drawImage(im,(i%cols)*cell+(cell-w)/2,Math.floor(i/cols)*cell+(cell-h)/2,w,h);});
   const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('合成失敗')),'image/png'));
   output.push(new File([blob],'recall-collage-'+(Math.floor(start/size)+1)+'.png',{type:'image/png'}));canvas.width=canvas.height=0;
  }
  return output;
 }
 async function preparePhotos(){
  const seq=++photoRun,r=active,targets=selected.map(i=>gallery[i]).filter(Boolean);generated=[];$('recallShare').disabled=true;$('recallCollagePreview').replaceChildren();
  if(!targets.length){$('recallPhotoStatus').textContent=gallery.length?'写真を選んでください。':'掲載元の写真が取得できません。元情報を確認して手動で添付できます。';return;}
  $('recallPhotoStatus').textContent=targets.length+'枚を共有用に準備中…';
  for(const g of targets){
   if(!g.file)try{g.file=await photoFile(g,r);g.error=false;}catch{g.error=true;}
   if(seq!==photoRun||active?.id!==r?.id)return;
  }
  const originals=targets.map(g=>g.file).filter(Boolean);
  if(originals.length!==targets.length){drawGallery();$('recallPhotoStatus').textContent=(targets.length-originals.length)+'枚の取得に失敗しました。選択を外すか、手元の写真を添付してください。';return;}
  try{
   let out=originals;if(photoMode){try{out=await newsCollageFiles(originals,photoMode,true);}catch{out=await recallCollageFallback(originals,photoMode);}}
   if(seq!==photoRun||active?.id!==r?.id)return;generated=out;drawGallery();
   if(photoMode)for(const f of generated){const im=new Image();im.src=objectUrl(f);im.alt='共有用まとめ画像';$('recallCollagePreview').append(im);}
   $('recallPhotoStatus').textContent=originals.length+'枚から共有用 '+out.length+'枚を準備しました。掲載元の利用条件をご確認ください。';$('recallShare').disabled=false;
  }catch(error){if(seq===photoRun){console.warn('Recall collage:',error?.message||'unknown');$('recallPhotoStatus').textContent='写真をまとめられませんでした。個別写真でお試しください。';}}
 }
 function applyDetail(r,d,seq){
  if(seq!==editorRun||active?.id!==r.id)return;
  const urls=detailImages(d);const old=gallery,oldSelection=selected.map(i=>old[i]?.url).filter(Boolean),stored=state.drafts[r.id];
  const list=urls.map(u=>({url:u,index:(d.apiImages||[]).indexOf(u),detail:d.verified,file:old.find(g=>g.url===u)?.file}));gallery=[...list,...old.filter(g=>g.manual)];
  const saved=stored?.selected||oldSelection;
  selected=saved.length?saved.map(u=>gallery.findIndex(g=>g.url===u)).filter(i=>i>=0):gallery.slice(0,4).map((_,i)=>i);
  if(stored&&Array.isArray(stored.selected)&&!stored.selected.length)selected=[];
  if(!stored?.edited&&affiliate.placement!=='body'){$('recallText').value=defaultText(r,d,draftStyle);count();}
  if(!$('recallDraftOptions').hidden&&previewStyle!=='ai')composePreview(previewStyle);
  $('recallTitle').textContent=titleFor(r,d);
  $('recallDetailStatus').textContent=d.loading?'公式情報・写真を表示中。最新の掲載元を確認しています。':d.verified?'公式ページの商品情報を取得しました。':d.reviewed?'12/25確認済みの公式情報・写真を表示中（再取得はできませんでした）。':'詳細を取得できませんでした。取得済みの日程と写真のみ表示しています。';
  $('recallDetailRetry').disabled=!!d.loading;drawGallery();preparePhotos();
 }
 async function open(r){active=r;files=[];gallery=[];selected=[];generated=[];releaseUrls();const seq=++editorRun;
  $('recallList').hidden=true;$('recallManual').hidden=true;$('recallEditor').hidden=false;
  $('recallTitle').textContent=titleFor(r,r.item);$('recallEvidence').textContent=[r.phase==='掲載情報'?'掲載 '+r.date:r.date+' '+r.kind,r.source].filter(Boolean).join(' ／ ');
  $('recallSource').href=r.link;$('recallPreview').replaceChildren();$('recallCollagePreview').replaceChildren();$('recallShare').disabled=true;
  const stored=state.drafts[r.id];preserveLegacy(r,stored);draftStyle=['simple','fancy','cute'].includes(stored?.style)?stored.style:'simple';previewStyle=draftStyle;aiPreview='';previewRun++;$('recallDraftOptions').hidden=true;$('recallAiGenerate').disabled=false;$('recallAiStatus').textContent='';photoMode=[2,4,6].includes(stored?.photoMode)?stored.photoMode:0;
  $('recallText').value=stored?.edited||stored?.affiliate||stored?.affiliatePlacement==='body'?stored.text:defaultText(r,r.item,draftStyle);restoreAffiliate(stored);$('recallPhotos').value='';
  $('recallEditorStatus').textContent='';$('recallDetailStatus').textContent='掲載元の商品情報・写真を確認中…';$('recallPhotoStatus').textContent='写真を確認中…';$('recallDetailRetry').disabled=true;
  $('recallSearchQuery').value=stored?.searchQuery??newsSearchPhrase(titleFor(r,reviewedFor(r)||r.item));updateRecallSearch();
  count();$('recallEditor').scrollIntoView({block:'start'});
  const known=reviewedFor(r),cached=verifiedDetails(r);if(!cached&&known)applyDetail(r,{...r.item,...known,reviewed:true,loading:true},seq);
  const d=await obtain(r);applyDetail(r,d,seq);
 }
 function button(label,fn){const b=document.createElement('button');b.type='button';b.className='small-btn';b.textContent=label;b.onclick=fn;return b;}
 function render(){
  const options={pending:'未投稿',all:'すべて',done:'投稿済み',skip:'見送り'};
  $('recallFilters').replaceChildren(...Object.entries(options).map(([v,label])=>{const b=button(label,()=>{back();filter=v;render();});b.setAttribute('aria-pressed',String(filter===v));return b;}));
  if(active)return;
  const buckets={all:'全日程',soon:'今日・明日',future:'予告',ending:'締切',restock:'再入荷・再販'};
  $('recallCategories').replaceChildren(...Object.entries(buckets).map(([v,label])=>{const b=button(label,()=>{category=v;render();});b.setAttribute('aria-pressed',String(category===v));return b;}));
  const host=$('recallList');host.replaceChildren();
  const visible=rows.filter(r=>(filter==='all'||(filter==='pending'?!rowMark(r):rowMark(r)===filter))&&inCategory(r));
  $('recallStatus').textContent=(storageError?'保存できない状態です。 ':'')+visible.length+'件（14日以内・直近の再販情報）'+(refreshFailed?' ／ 更新できず保存済み情報を表示':'');
  for(const r of visible){const card=document.createElement('article');card.className='recall-row';const content=document.createElement('div');const h=document.createElement('h3');h.textContent=titleFor(r,verifiedDetails(r)||reviewedFor(r)||r.item);const p=document.createElement('p');p.className='backup-note';p.textContent=[relativeDate(r),dateLabel(r),r.kind,r.source,rowMark(r)?options[rowMark(r)]:''].filter(Boolean).join(' ／ ');content.append(h,p);const d=verifiedDetails(r),pic=detailImages(d||reviewedFor(r)||r.item)[0]||r.image;if(pic){const img=new Image();img.className='recall-thumb';img.alt='';img.src=pic;img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>{img.remove();};content.prepend(img);}const note=document.createElement('p');note.className='backup-note';note.textContent=d?((d.verified||d.reviewed)?(detailImages(d).length?'公式写真 '+detailImages(d).length+'枚':'写真未取得')+'・'+(factsFor(r,d).price||'商品情報あり'):'詳細未取得・元情報確認'):'商品情報・写真確認中';if(r.item.recallArchive){note.textContent+=' ／ 過去投稿一致'+(r.item.recallArchive.impressions?' '+r.item.recallArchive.impressions.toLocaleString('ja-JP')+'表示':'');}content.append(note);
   const action=rowMark(r)?button('未投稿に戻す',async()=>{await setRowMark(r,'');render();}):button('投稿準備',()=>open(r));card.append(content,action);host.append(card);}
  if(!visible.length){const p=document.createElement('p');p.className='backup-note';p.textContent='該当する確定日程がありません。ニュース・新着タブの情報を更新すると候補が増えます。';host.append(p);}
 }
 async function load(refresh=false){const run=++loadRun;if(active)return;try{await ready;if(refresh)$('recallStatus').textContent='情報を更新中…';const now=Date.now(),data=await window.sphRecallSource(now,refresh);if(run!==loadRun)return;refreshFailed=!!data.refreshFailed;rows=candidates(data,state.manual,now);render();const pending=rows.filter(r=>!rowMark(r)&&!verifiedDetails(r)).slice(0,20);for(let i=0;i<pending.length;i+=3){await Promise.all(pending.slice(i,i+3).map(r=>obtain(r)));if(run!==loadRun||active)return;render();}}catch{$('recallStatus').textContent='日程の読み込みができませんでした。再表示してください。';}}
 function copy(){const input=$('recallText');if(navigator.clipboard?.writeText)return navigator.clipboard.writeText(input.value);input.focus();input.select();if(!document.execCommand('copy'))throw Error('copy');return Promise.resolve();}
 $('recallCopy').onclick=async()=>{try{await copy();$('recallEditorStatus').textContent='本文をコピーしました。';}catch{$('recallEditorStatus').textContent='コピーできません。本文を長押ししてコピーしてください。';}};
 async function share(withPhotos){
  const text=$('recallText').value.trim();if(!text)return;
  const chosen=withPhotos?generated:[];if(withPhotos&&!chosen.length)return;
  try{const data={text,...(chosen.length?{files:chosen}:{})};if(navigator.share&&(!chosen.length||navigator.canShare?.(data))){await navigator.share(data);$('recallEditorStatus').textContent='共有先で本文・写真を確認して投稿してください。完了後に「投稿済み」を押してください。';}
   else $('recallEditorStatus').textContent='共有に対応していません。本文コピーと掲載元の写真をお使いください。';
  }catch(e){if(e.name!=='AbortError')$('recallEditorStatus').textContent='共有できませんでした。本文コピーをお使いください。';}
 }
 $('recallShare').onclick=()=>share(true);$('recallShareText').onclick=()=>share(false);
 $('recallCopyReply').onclick=async()=>{if(!active)return;try{await navigator.clipboard.writeText($('recallReply').value);$('recallEditorStatus').textContent='返信用をコピーしました。';}catch{$('recallReply').focus();$('recallReply').select();if(document.execCommand('copy'))$('recallEditorStatus').textContent='返信用をコピーしました。';else $('recallEditorStatus').textContent='返信用を長押ししてコピーしてください。';}};
 $('recallDetailRetry').onclick=async()=>{if(!active)return;const r=active,seq=++editorRun;$('recallDetailRetry').disabled=true;$('recallDetailStatus').textContent='掲載元を再確認中…';applyDetail(r,await obtain(r,true),seq);};
 $('recallPhotoModes').onclick=e=>{const b=e.target.closest('button[data-size]');if(!b||!active)return;photoMode=Number(b.dataset.size);saveDraft();drawGallery();preparePhotos();};
 $('recallSelectAll').onclick=()=>{selected=gallery.slice(0,20).map((_,i)=>i);saveDraft();drawGallery();preparePhotos();};
 $('recallClearPhotos').onclick=()=>{selected=[];saveDraft();drawGallery();preparePhotos();};
 $('recallPhotos').onchange=e=>{for(const file of Array.from(e.target.files).filter(f=>/^image\/(jpeg|png|webp)$/.test(f.type)).slice(0,20)){if(selected.length>=20)break;gallery.push({file,manual:true});selected.push(gallery.length-1);}drawGallery();preparePhotos();e.target.value='';};
 for(const b of $('recallDraftModes').querySelectorAll('button[data-style]'))b.onclick=()=>composePreview(b.dataset.style);
 $('recallDraftUse').onclick=applyPreview;$('recallDraftCancel').onclick=()=>{$('recallDraftOptions').hidden=true;};$('recallAiGenerate').onclick=manualAi;
 $('recallAddLink').onclick=()=>applyAffiliate('body');
 $('recallAddReply').onclick=()=>applyAffiliate('reply');
 $('recallText').oninput=()=>saveDraft(true);$('recallSearchQuery').oninput=()=>{updateRecallSearch();saveDraft();};
 for(const id of ['recallAmazonSearch','recallRakutenSearch'])$(id).addEventListener('click',()=>saveDraft());
 $('recallCopyReplyBottom').onclick=$('recallCopyReply').onclick;
 for(const kind of ['Amazon','Rakuten'])$('recallAffiliate'+kind).oninput=()=>saveDraft(false);
 $('recallDone').onclick=()=>changeMark('done');$('recallSkip').onclick=()=>changeMark('skip');
 $('recallBack').onclick=$('recallBackTop').onclick=()=>{saveDraft();back();render();};
 $('recallReload').onclick=()=>{if(active)saveDraft();back();detailCache.clear();load(true);};
 for(const el of $('recallJump').querySelectorAll('button[data-target]'))el.onclick=()=>$(el.dataset.target).scrollIntoView({block:'start',behavior:'auto'});
 $('recallManualForm').onsubmit=async e=>{e.preventDefault();const entry={title:$('recallManualTitle').value.trim(),kind:$('recallManualKind').value,date:day($('recallManualDay').value),url:url($('recallManualUrl').value)};if(!entry.title||!entry.date||!entry.url){$('recallStatus').textContent='商品名・日付・HTTPSの情報元URLを確認してください。';return;}const before=state.manual;state.manual=[...before.filter(m=>!(m.url===entry.url&&m.date===entry.date&&m.kind===entry.kind)),entry];if(!await persist()){state.manual=before;return;}e.target.reset();$('recallManual').open=false;load();};
 document.addEventListener('sph-recall-tab',()=>load());
 document.addEventListener('sph-domestic-evidence',()=>{if(!panel.hidden&&!active)load();});
})();
