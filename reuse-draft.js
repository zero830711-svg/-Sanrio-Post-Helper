// Free, local draft. Never changes archive text, existing candidate links or selected media.
(()=>{
 'use strict';
 const el=id=>document.getElementById(id), drafts=new Map();
 let active=null,undo=null;
 const fingerprint=item=>JSON.stringify(todayOps.draftLinks(item).map(l=>l.url).sort());
 const id=item=>canonicalPostKey(item);
 const text=el('detailReuseText'),note=el('detailReuseNote');
 const current=()=>active&&detailCurrentItem&&id(active.item)===id(detailCurrentItem);
 function count(){
  const n=todayOps.weighted(text.value);
  el('detailReuseCount').textContent=n+' / 280（X換算）'+(n>280?' ・ 280を超えています':'');
  el('detailReuseCount').classList.toggle('over',n>280);
 }
 function renderStock(item){
  const state=todayOps.checkStatus(item),record=todayOps.observation(item);
  el('detailStockStatus').textContent=state.label;
  el('detailStockStatus').className='today-state '+state.kind;
  el('detailStockReset').hidden=!record;
  el('detailStockWait').hidden=state.kind==='waiting';
  el('detailStockWaiting').hidden=state.kind==='waiting';
  el('detailStockAvailable').textContent=state.kind==='waiting'?'再入荷を確認した':'販売確認済み';
 }
 function save(){
  if(!current())return;
  const item=active.item,entry={text:text.value,edited:active.edited,signature:active.signature,updatedAt:Date.now()};
  drafts.set(id(item),entry);
  // IndexedDB writes are scoped to candidate-edits, not the archive.
  candidateWriteEdit(item,{reuseDraft:entry}).catch(()=>{if(current()&&id(active.item)===id(item))note.textContent='端末に下書きを保存できませんでした。閉じる前にコピーしてください。';});
 }
 function open(item){
  const stored=drafts.get(id(item))||candidateEditCache.get(id(item))?.reuseDraft;
  active={item,edited:!!stored?.edited,signature:stored?.signature||fingerprint(item)};
  el('detailReuseEditor').open=false;el('detailStockControls').open=false;el('detailStockNote').textContent='Amazon・楽天は上のリンクで確認。検索結果・短縮リンクは在庫を断定しません。';
  text.value=stored?.edited?String(stored.text??''):todayOps.draft(item);
  if(!active.edited)active.signature=fingerprint(item);
  note.textContent='';
  if(active.edited&&active.signature!==fingerprint(item))note.textContent='紹介リンクが更新されています。「現在のリンクを反映」で再紹介案に適用できます。';
  renderStock(item);count();
 }
 function refresh(item){
  if(!active||id(active.item)!==id(item)){open(item);return;}
  active.item=item;
  if(!active.edited){text.value=todayOps.draft(item);active.signature=fingerprint(item);}
  else if(active.signature!==fingerprint(item)){note.textContent='紹介リンクが更新されています。「現在のリンクを反映」で再紹介案に適用できます。';}
  renderStock(item);count();
 }
 text.addEventListener('input',()=>{if(!current())return;active.edited=true;count();save();});
 el('detailReuseRegenerate').onclick=()=>{
  if(!current())return;
  if(active.edited&&!confirm('編集した再紹介案を作り直しますか？ 元投稿と保存済みリンクは変わりません。'))return;
  active.edited=false;active.signature=fingerprint(active.item);text.value=todayOps.draft(active.item);note.textContent='無料の再紹介案を作成しました。';count();save();
 };
 el('detailReuseApplyLinks').onclick=()=>{
  if(!current())return;
  let previous=[];try{previous=JSON.parse(active.signature)||[];}catch{}
  text.value=todayOps.reapplyLinks(text.value,active.item,Array.isArray(previous)?previous:[]);
  active.signature=fingerprint(active.item);active.edited=true;note.textContent='現在の紹介リンクを末尾のハッシュタグの前に反映しました。';count();save();
 };
 el('detailReuseCopy').onclick=()=>{
  if(!current()||!text.value.trim())return;
  if(active.edited&&active.signature!==fingerprint(active.item)){
   el('detailReuseEditor').open=true;note.textContent='以前のリンクが残っている可能性があります。「現在のリンクを反映」してからコピーしてください。';return;
  }
  const output=todayOps.tagLast(text.value,todayOps.draftLinks(active.item).length>0);
  text.value=output;count();copyTextFromClick(output,el('detailReuseCopy'),'コピーしました');save();
 };
 function offerUndo(item,prior){
  undo={item,prior};const b=el('todayStockUndo');b.hidden=false;b.textContent='販売状況の記録を取り消す';
 }
 el('todayStockUndo').onclick=()=>{
  if(!undo)return;
  if(!todayOps.restore(undo.item,undo.prior)){alert('記録を戻せませんでした。');return;}
  undo=null;el('todayStockUndo').hidden=true;renderToday();
 };
 function record(state){
  if(!current())return;
  const item=active.item,prior=todayOps.observation(item);
  if(state==='available'&&!confirm('同じ商品の販売状況を購入先で確認しましたか？'))return;
  if(state==='ended'&&!confirm('販売終了を確認しましたか？ 元投稿は削除されません。'))return;
  const ok=state==='reset'?todayOps.restore(item):todayOps.save(item,state);
  if(!ok){note.textContent='端末に確認記録を保存できませんでした。';return;}
  offerUndo(item,prior);renderStock(item);if(state==='waiting')closeTodayDetail();renderToday();
 }
 el('detailStockWait').onclick=()=>record('waiting');
 el('detailStockWaiting').onclick=()=>record('waiting');
 el('detailStockAvailable').onclick=()=>record('available');
 el('detailStockEnded').onclick=()=>record('ended');
 el('detailStockReset').onclick=()=>record('reset');
 el('detailStockCheck').onclick=async()=>{
  if(!current())return;
  const item=active.item,button=el('detailStockCheck');button.disabled=true;el('detailStockNote').textContent='商品IDを照合中…';
  try{
   const r=await todayOps.checkBoth(item);
   if(current()&&active.item===item){
    renderStock(item);el('detailStockNote').textContent=r.changed?todayOps.checkStatus(item).label:r.busy?'別の商品を確認中です。少し待ってください。':'完全一致を確認できませんでした。上のリンクで商品と販売状況をご確認ください。';
   }
  }finally{button.disabled=false;}
 };
 window.sphReuseDraft={open,refresh,offerUndo};
})();
