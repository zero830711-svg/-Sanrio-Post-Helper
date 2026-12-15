(()=>{
 const box=$('flashBox'),status=$('flashStatus'),list=$('flashRows'),button=$('flashRefresh');
 let last=0,snapshot;
 const sourceLabel=s=>s==='IP4'?'IP4（カプセルトイ）':s;
 const clock=t=>new Date(t).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tokyo'});
 function render(){
  if(!snapshot)return;
  const {checked,active,rows,sourceCount=8}=snapshot;
  const items=rows.filter(x=>Date.now()-x.at<86400000&&!newsState.marks[x.url]&&/^https:\/\//.test(x.url));
  const stale=Date.now()-checked>1200000;
  status.textContent=(stale?'更新遅れ・前回 '+items.length+'件':items.length+'件')+'・'+clock(checked)+' 確認';
  if(stale)button.title='公開済みの速報データを再読み込みします';
  else button.removeAttribute('title');
  $('flashDetail').textContent='5分ごとに確認予定（遅延あり）。直近24時間に初めて検出した記事を表示。時刻は検出時刻です。今回取得できた情報元 '+active.length+'/'+sourceCount+'件　'+active.map(sourceLabel).join('、');
  list.replaceChildren();
  if(stale){
   const note=document.createElement('p');note.className='backup-note';
   note.textContent='自動巡回の最新結果をまだ受信していません。前回の結果を表示しています。';
   list.append(note);
  }
  const more=document.createElement('details'),label=document.createElement('summary');
  label.textContent='残り'+(items.length-3)+'件を見る';more.append(label);
  items.forEach((x,i)=>{
   const row=document.createElement('div'),link=document.createElement('a'),go=document.createElement('button');
   row.style.cssText='display:flex;gap:6px;align-items:center;border-bottom:1px solid #ebdfe6;padding:6px 0;font-size:13px';
   link.style.cssText='flex:1;color:inherit;overflow-wrap:anywhere';
   link.href=x.url;link.target='_blank';link.rel='noopener noreferrer';
   link.textContent=clock(x.at)+' '+sourceLabel(x.source)+'　'+(x.schedule?x.schedule+'　':'')+x.title;
   go.type='button';go.className='small-btn';go.textContent='投稿準備';
   go.onclick=()=>{setHomeView('news');newsPrepare(x.url)};
   row.append(link,go);(i<3?list:more).append(row);
  });
  if(items.length>3)list.append(more);
 }
 async function refresh(force=false){
  if(document.hidden||button.disabled||(!force&&Date.now()-last<60000))return;
  last=Date.now();box.hidden=false;button.disabled=true;
  if(!snapshot)status.textContent='確認中…';
  try{
   const options={cache:'no-store',signal:AbortSignal.timeout(12000)};
   let r=await fetch(new URL('flash-push.php?action=snapshot',DEFAULT_CLOUD_API_URL),options);
   if([404,405].includes(r.status)){
    r=await fetch('https://raw.githubusercontent.com/zero830711-svg/-Sanrio-Post-Helper/refs/heads/news-flash/flash.json?t='+Math.floor(last/60000),options);
   }
   if(!r.ok)throw Error();
   const next=await r.json();
   if(!Number.isFinite(next.checked)||!Array.isArray(next.active)||!Array.isArray(next.rows))throw Error();
   snapshot=next;render();
   document.dispatchEvent(new CustomEvent('sph-flash-updated',{detail:next.rows}));
  }catch{status.textContent=snapshot?'取得失敗・前回分を表示':'速報を取得できませんでした'}
  finally{button.disabled=false}
 }
 button.onclick=()=>refresh(true);
 document.addEventListener('sph-today',()=>{render();refresh()});
 document.addEventListener('visibilitychange',()=>refresh());
 setInterval(()=>refresh(),60000);refresh();
})();
