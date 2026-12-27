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
