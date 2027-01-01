// Candidate-specific edits stay separate from the imported archive.
const candidateEditCache=new Map();
let candidateEditOpenSeq=0;
function candidateEditDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open('sanrioCandidateEdits',1);req.onupgradeneeded=()=>req.result.createObjectStore('edits',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function candidateReadEdit(id){if(candidateEditCache.has(id))return candidateEditCache.get(id);const db=await candidateEditDB();try{return await new Promise((resolve,reject)=>{const req=db.transaction('edits').objectStore('edits').get(id);req.onsuccess=()=>{candidateEditCache.set(id,req.result||null);resolve(req.result||null);};req.onerror=()=>reject(req.error);});}finally{db.close();}}
async function candidateWriteEdit(item,patch){
 const id=canonicalPostKey(item),db=await candidateEditDB();
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('edits','readwrite'),store=tx.objectStore('edits');
   const request=store.get(id);
   let edit;
   request.onsuccess=()=>{
    edit={...request.result,...patch,id,updatedAt:Date.now()};
    store.put(edit);
   };
   tx.oncomplete=()=>{candidateEditCache.set(id,edit);resolve(edit);};
   tx.onerror=tx.onabort=()=>reject(tx.error||new Error('保存できませんでした'));
  });
 }finally{db.close();}
}
function candidateLinkKind(raw){if(/\s/.test(raw))return '';let u;try{u=new URL(raw);}catch{return '';}
 if(u.protocol!=='https:'||u.username||u.password)return '';
 const host=u.hostname.toLowerCase();if(/^(?:[a-z0-9-]+\.)*(?:amazon\.(?:co\.jp|com|jp|co\.uk|de|fr|it|es|ca|com\.au)|amzn\.(?:to|asia)|link\.amazon|a\.co)$/.test(host))return 'amazon';if(/^(?:[a-z0-9-]+\.)*rakuten\.(?:co\.jp|com)$/.test(host)||host==='r10.to'||host==='a.r10.to')return 'rakuten';return '';
}
function candidateReplaceLinks(item,updates){
 const replacements=new Map(todayAffiliateLinks(item)
  .filter(link=>updates[link.kind]).map(link=>[link.url,link.kind]));
 const replaceUrls=(value,keepReplacement)=>{
  const used=new Set();
  return String(value||'').replace(/https?:\/\/[^\s<>"']+/gi,raw=>{
   const end=raw.match(/[.,!?。，！？;；:：)）\]】」』]+$/)?.[0]||'';
   const url=end?raw.slice(0,-end.length):raw;
   const kind=replacements.get(url);
   if(!kind)return raw;
   if(!keepReplacement||used.has(kind))return '';
   used.add(kind);
   return updates[kind]+end;
  });
 };
 return {
  text:replaceUrls(item.text,true),
  amazon:updates.amazon||item.amazon,
  rakuten:updates.rakuten||item.rakuten,
  affiliateUrl:replaceUrls(item.affiliateUrl,false)
 };
}
function candidateApplyEdit(item,edit){const original=item._candidateOriginalText??item.text??'';if(!edit)return {...item,_candidateOriginalText:original};const additions=Array.isArray(edit.photos)?edit.photos:[];const base=mediaArray(item._candidateBaseImages||item.images||(item.image?[item.image]:[]));
 return {...item,...(edit.links||{}),_candidateOriginalText:original,image:'',images:[...base,...additions],_candidateBaseImages:base,_candidateAddedPhotos:additions};}
async function candidateLoadItem(item){try{return candidateApplyEdit(item,await candidateReadEdit(canonicalPostKey(item)));}catch{candidateEditCache.delete(canonicalPostKey(item));return item;}}
function candidateEditRender(){
 $('candidateLinkEditor').open=false;
 candidateShopReset(detailCurrentItem);
 $('candidateAmazonLink').value='';
 $('candidateRakutenLink').value='';
 $('candidateEditStatus').textContent='';
 $('candidatePhotoStatus').textContent='';
}
async function candidateRefresh(item,edit,selection){if(detailCurrentItem!==item)return;const next=candidateApplyEdit(item,edit);await showTodayDetail(next,true);if(selection&&detailCurrentItem&&canonicalPostKey(detailCurrentItem)===canonicalPostKey(item)){const imgs=mediaArray(detailCurrentItem.images).slice();detailPhotoSelection=selection.map(src=>{const i=imgs.indexOf(src);if(i>=0)imgs[i]=null;return i}).filter(i=>i>=0);keepDetailPhotoChoice();}}
$('candidateLinkForm').addEventListener('submit',async event=>{
 event.preventDefault();
 const item=detailCurrentItem,button=$('candidateLinksSave');
 if(!item||button.disabled)return;
 const amazon=$('candidateAmazonLink'),rakuten=$('candidateRakutenLink'),status=$('candidateEditStatus');
 const updates={amazon:amazon.value.trim(),rakuten:rakuten.value.trim()};
 if(!updates.amazon&&!updates.rakuten){status.textContent='保存済みのリンクを使います。';return;}
 for(const [kind,input,label] of [['amazon',amazon,'Amazon'],['rakuten',rakuten,'楽天']]){
  if(updates[kind]&&candidateLinkKind(updates[kind])!==kind){
   status.textContent=label+'のHTTPSリンクを入力してください。';
   input.focus();
   return;
  }
 }
 button.disabled=true;
 try{
  const links=candidateReplaceLinks(item,updates);
  await candidateWriteEdit(item,{links});
  if(detailCurrentItem!==item)return;
  Object.assign(item,links);
  renderTodayDetailLinks(item);
  amazon.value='';rakuten.value='';
  status.textContent='リンクを更新しました。コピー・共有に反映済みです。';
 }catch(error){
  if(detailCurrentItem===item)status.textContent=error.message||'リンクを保存できませんでした。';
 }finally{button.disabled=false;}
});
function candidateDataURL(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});}
$('candidatePhotos').addEventListener('change',async()=>{const item=detailCurrentItem,files=Array.from($('candidatePhotos').files||[]);$('candidatePhotos').value='';if(!item||!files.length)return;$('candidatePhotos').disabled=true;
 try{const existing=item._candidateAddedPhotos||[];if(existing.length+files.length>X_PHOTO_LIMIT)throw new Error('追加写真は20枚までです。');const photos=[];for(const file of files){if(!file.type.startsWith('image/'))throw new Error('写真ファイルを選んでください。');if(file.size>15*1024*1024)throw new Error('写真は1枚15MB以下にしてください。');photos.push(await candidateDataURL(await sharePhotoPng(file)));}
 const base=mediaArray(item.images||(item.image?[item.image]:[]));const selected=detailPhotoSelection.map(i=>base[i]);for(const photo of photos)if(selected.length<X_PHOTO_LIMIT)selected.push(photo);
 const edit=await candidateWriteEdit(item,{photos:[...existing,...photos]});await candidateRefresh(item,edit,selected);if(detailCurrentItem&&canonicalPostKey(detailCurrentItem)===canonicalPostKey(item))$('candidatePhotoStatus').textContent=photos.length+'枚追加して保存しました。使う写真を20枚まで選んでください。';
 }catch(e){$('candidatePhotoStatus').textContent=e.message||'写真を保存できませんでした。';}finally{$('candidatePhotos').disabled=false;}});


// On-demand search only: use the configured affiliate APIs, never invent a product
// match or modify the original archive. Every chosen result uses the existing save form.
let candidateShopJob=null,candidateShopLink=null;
function candidateSearchPhrase(item){
 const jan=[item?.jan,item?.productInfo?.jan].find(v=>/^\d{13}$/.test(String(v||'')));
 if(jan)return String(jan);
 let raw=String(todayOps.title(item)||'').replace(/^商品名未確認[｜|]\s*/,'').replace(/https?:\/\/\S+/g,'').replace(/[#＃][\p{L}\p{N}_]+/gu,'');
 raw=raw.split(/[、。！!？?\n]/)[0].replace(/^(サンリオ|ちいかわ)の(?=\S)/,'$1 ').replace(/\s+/g,' ').trim();
 return [...raw].slice(0,80).join('');
}
function candidateShopWeb(k,q){
 return k==='amazon'?'https://www.amazon.co.jp/s?k='+encodeURIComponent(q)+'&nodl=1':'https://search.rakuten.co.jp/search/mall/'+encodeURIComponent(q)+'/';
}
function candidateShopUpdateWeb(){
 const q=$('candidateShopQuery').value.trim();
 const iosChrome=/iPad|iPhone|iPod/.test(navigator.userAgent||'')||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 for(const [k,id] of [['amazon','candidateShopAmazonWeb'],['rakuten','candidateShopRakutenWeb']]){
  const a=$(id),url=candidateShopWeb(k,q);
  // Explicit Chrome scheme avoids iOS universal-link activation of the shopping app.
  a.href=iosChrome?url.replace(/^https:/,'googlechromes:'):url;
  if(iosChrome){a.removeAttribute('target');a.title='Chromeで開く';}
  else{a.setAttribute('target','_blank');a.title='ブラウザで開く';}
 }
}
function candidateShopClear(){
 candidateShopJob?.abort();candidateShopJob=null;candidateShopLink=null;
 $('candidateShopResults').replaceChildren();$('candidateShopUseSearch').hidden=true;
 $('candidateShopStatus').textContent='';
 $('candidateShopAmazon').disabled=false;$('candidateShopRakuten').disabled=false;
}
function candidateShopReset(item){
 candidateShopClear();
 $('candidateShopQuery').value=item?candidateSearchPhrase(item):'';
 candidateShopUpdateWeb();
}
function candidateRenderMissing(item){
 const kinds=new Set(todayOps.draftLinks(item).map(l=>l.kind)),b=$('candidateFindMissing');
 b.hidden=kinds.has('amazon')&&kinds.has('rakuten');
 b.textContent=kinds.has('amazon')?'楽天の紹介リンクを探す':kinds.has('rakuten')?'Amazonの紹介リンクを探す':'Amazon・楽天の紹介リンクを探す';
}
$('candidateFindMissing').onclick=()=>{
 $('candidateLinkEditor').open=true;
 $('candidateShopSearch').scrollIntoView({block:'nearest'});
};
$('candidateShopQuery').addEventListener('input',()=>{candidateShopClear();candidateShopUpdateWeb();});
function candidateShopTagged(k,value,tag=''){
 if(typeof value!=='string'||value.length>2400||candidateLinkKind(value)!==k)return false;
 const u=new URL(value);
 if(u.port||u.pathname==='/')return false;
 if(k==='amazon')return ['www.amazon.co.jp','amazon.co.jp'].includes(u.hostname)&&/^[a-z0-9_-]{1,80}-22$/i.test(tag)&&u.searchParams.getAll('tag').length===1&&u.searchParams.get('tag')===tag;
 return u.hostname==='hb.afl.rakuten.co.jp'&&/^\/hgc\/[a-z0-9._-]{8,128}\/?$/i.test(u.pathname);
}
function candidateShopImage(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['r10s.jp','rakuten.co.jp','m.media-amazon.com','images-na.ssl-images-amazon.com','images-fe.ssl-images-amazon.com'].some(h=>u.hostname===h||u.hostname.endsWith('.'+h))?u.href:'';}catch{return '';}
}
function candidateShopChoose(owner,k,url,mode){
 if(detailCurrentItem!==owner||$('candidateLinksSave').disabled)return;
 const input=$(k==='amazon'?'candidateAmazonLink':'candidateRakutenLink');
 if(input.value.trim()&&input.value.trim()!==url&&!confirm('入力中の紹介リンクを選択したリンクに変更しますか？'))return;
 input.value=url;
 // Existing seller link is overwritten only through an explicit result-selection click.
 $('candidateEditStatus').textContent=(mode==='search'?'検索結果の紹介リンク':'選んだ商品の紹介リンク')+'を入力しました。「リンクを更新」で保存します。';
 input.scrollIntoView({block:'nearest'});
}
function candidateShopRender(item,k,data,q){
 const host=$('candidateShopResults');host.replaceChildren();
 const name=k==='amazon'?'Amazon':'楽天';let count=0;
 const used=new Set();
 for(const row of (Array.isArray(data?.items)?data.items:[]).slice(0,12)){
  const url=k==='amazon'?row?.url:row?.affiliate;
  if(!row?.title||!candidateShopTagged(k,url,data.partnerTag)||used.has(url))continue;
  used.add(url);count++;
  const card=document.createElement('article');card.className='candidate-shop-result';
  const src=candidateShopImage(row.image);
  if(src){const img=document.createElement('img');img.src=src;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();card.append(img);}
  else{const blank=document.createElement('span');card.append(blank);}
  const info=document.createElement('div'),title=document.createElement('p');title.textContent=String(row.title);info.append(title);
  const note=document.createElement('p');note.className='backup-note';note.textContent=[row.shop||'', '商品・色柄・セット内容は要確認'].filter(Boolean).join(' ・ ');info.append(note);
  const actions=document.createElement('div');actions.className='candidate-shop-actions';
  const view=document.createElement('a');view.className='small-btn link-btn';view.href=url;view.target='_blank';view.rel='sponsored nofollow noopener noreferrer';view.textContent='商品を確認';
  const btn=document.createElement('button');btn.type='button';btn.className='small-btn';btn.textContent='この紹介リンクを選ぶ';btn.onclick=()=>candidateShopChoose(item,k,url,'product');
  actions.append(view,btn);info.append(actions);card.append(info);host.append(card);
 }
 let search=data.searchAffiliate||'';
 if(k==='amazon'&&/^[a-z0-9_-]{1,80}-22$/i.test(data.partnerTag||'')){
  const u=new URL(candidateShopWeb(k,q));u.searchParams.set('tag',data.partnerTag);search=u.href;
 }
 candidateShopLink=candidateShopTagged(k,search,data.partnerTag)?{owner:item,k,url:search}:null;
 const b=$('candidateShopUseSearch');b.hidden=!candidateShopLink;b.textContent=name+'の検索結果紹介リンクを選ぶ';
 $('candidateShopStatus').textContent=count?name+'の候補 '+count+'件。元の写真と商品を照合して選んでください。':name+'の商品候補は未確認。'+(candidateShopLink?'検索結果の紹介リンクも選べます。':'検索語を変更するかブラウザで探せます。');
}
$('candidateShopUseSearch').onclick=()=>{const link=candidateShopLink;if(link)candidateShopChoose(link.owner,link.k,link.url,'search');};
async function candidateShopRequest(k,action,body,signal){
 const s=cloudSettings();if(!s.key)throw Error('同期キーが未設定です。');
 const endpoint=new URL(k==='amazon'?'amazon-creators.php':'product-flow.php',s.url||DEFAULT_CLOUD_API_URL);
 endpoint.searchParams.set('action',action);
 const r=await fetch(endpoint.href,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+s.key,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',signal});
 const d=await r.json();if(!r.ok||d.ok!==true)throw Error('検索できませんでした。');return d;
}
async function candidateShopFind(k){
 const item=detailCurrentItem,q=$('candidateShopQuery').value.trim();
 if(!item||candidateShopJob)return;
 if([...q].length<2||[...q].length>80){$('candidateShopStatus').textContent='商品名を2〜80文字で入力してください。';return;}
 candidateShopClear();const job=new AbortController();candidateShopJob=job;
 const current=()=>detailCurrentItem===item&&candidateShopJob===job&&$('candidateShopQuery').value.trim()===q;
 const timer=setTimeout(()=>job.abort(),22000);
 $('candidateShopAmazon').disabled=true;$('candidateShopRakuten').disabled=true;
 $('candidateShopStatus').textContent=(k==='amazon'?'Amazon':'楽天')+'の商品を検索中…';
 try{
  let data;
  try{data=await candidateShopRequest(k,k==='amazon'?'search':'affiliate-search',{keywords:q,page:1},job.signal);}
  catch(error){
   if(job.signal.aborted||!current())throw error;
   data=await candidateShopRequest(k,k==='amazon'?'settings':'affiliate-search-link',k==='amazon'?null:{keywords:q},job.signal);
  }
  if(current())candidateShopRender(item,k,data,q);
 }catch{if(current())$('candidateShopStatus').textContent='APIで商品を確認できませんでした。ブラウザで探し、自分の紹介リンクを貼り付けてください。';}
 finally{clearTimeout(timer);if(candidateShopJob===job){candidateShopJob=null;$('candidateShopAmazon').disabled=false;$('candidateShopRakuten').disabled=false;}}
}
$('candidateShopAmazon').onclick=()=>candidateShopFind('amazon');
$('candidateShopRakuten').onclick=()=>candidateShopFind('rakuten');
