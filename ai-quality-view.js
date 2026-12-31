(()=>{
 const details=document.getElementById('sphAiQuality'),status=document.getElementById('sphAiQualityStatus'),refresh=document.getElementById('sphAiQualityRefresh');if(!details||!status||!refresh)return;
 const labels={productVariants:'商品投稿3案',legacyProduct:'商品投稿',news:'ニュース',batch:'まとめ生成',gemini:'Gemini',chiikawa:'ちいかわ'};
 const repeat=document.getElementById('sphAiRepeatFailures'),localKey='sphAiRepeatFailures1';
 const safeTitle=value=>String(value||'').replace(/https?:\/\/\S+|[\r\n\t]/gu,' ').trim().slice(0,120);
 let local=[];const cutoff=()=>Date.now()-7*86400000;
 try{local=JSON.parse(localStorage.getItem(localKey)||'[]').filter(x=>x&&['sanrio','chiikawa'].includes(x.scope)&&typeof x.title==='string'&&typeof x.ok==='boolean'&&Number.isFinite(x.at)&&x.at>=cutoff()).slice(-100);}catch{}
 function drawRepeat(){if(!repeat)return;const rows=new Map();for(const e of local.filter(x=>x.at>=cutoff())){const k=e.scope+' '+e.title;const q=rows.get(k)||{...e,failures:0};if(e.ok)q.failures=0;else q.failures++;q.at=e.at;rows.set(k,q);}const out=[...rows.values()].filter(v=>v.failures>=2).sort((a,b)=>b.failures-a.failures||b.at-a.at).slice(0,5);repeat.replaceChildren(...(out.length?out:[{title:'該当する商品はまだありません。'}]).map(v=>{const li=document.createElement('li');li.textContent=v.failures?(v.scope==='sanrio'?'サンリオ':'ちいかわ')+'：'+safeTitle(v.title)+'（連続 '+v.failures+'回）':v.title;return li;}));}
 window.sphAiProductResult=(scope,title,ok)=>{try{title=safeTitle(title);if(!title||!['sanrio','chiikawa'].includes(scope))return;local=local.filter(x=>x.at>=cutoff()).slice(-99);local.push({scope,title,ok:!!ok,at:Date.now()});try{localStorage.setItem(localKey,JSON.stringify(local))}catch{}drawRepeat();}catch{}};
 drawRepeat();
 let busy=false;
 const n=(value)=>Number.isSafeInteger(value)&&value>=0?value:null;
 async function load(){if(busy)return;busy=true;refresh.disabled=true;status.textContent='生成品質を取得中…';try{
  const {key}=cloudSettings();if(!key)throw Error('同期キーを設定してください。');
  const r=await fetch(newsApiUrl('ai-quality-status'),{headers:{Authorization:'Bearer '+key},cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('生成品質の取得に失敗しました。');const d=await r.json();if(d.ok!==true||d.available!==true||!d.totals)throw Error('生成品質データを取得できませんでした。');const c=d.totals;
  if(!d.recordedSince||n(c.requests)===0){status.textContent='まだ生成品質の記録がありません。生成後に集計されます。';return;}
  const fmt=v=>n(v)===null?'未取得':String(v)+'件';const ok=n(c.success),partial=n(c.partial),fail=n(c.failure);const denominator=ok!==null&&partial!==null&&fail!==null?ok+partial+fail:0;
  const lines=[`${d.startDate||''} ～ ${d.endDate||''}（日本時間）`,`生成要求 ${fmt(c.requests)}　全案成功 ${fmt(c.success)}　部分成功 ${fmt(c.partial)}　失敗 ${fmt(c.failure)}`,`有効案を得た割合：${denominator?Math.round((ok+partial)/denominator*100)+'%':'未集計'}（未設定を除く。キャッシュを含む）`,`自動修復 ${fmt(c.repairAttempts)} ／ 回復 ${fmt(c.repairRecovered)}　キャッシュ ${fmt(c.cached)} ／ AI呼出あり ${fmt(c.live)}`];
  if(n(c.unconfigured)>0)lines.push('未設定 '+fmt(c.unconfigured));const reasons=d.failureReasons||{};const reasonLabels={quota:'利用上限',busy:'混雑',auth:'認証',timeout:'時間切れ',network:'通信',provider:'AI接続',response_format:'形式不正',validation:'資料・出力の検証',audit:'内容照合',invalid_input:'入力不足',unknown:'その他'};for(const [k,v] of Object.entries(reasons))if(n(v)>0)lines.push((reasonLabels[k]||'その他の分類')+' '+fmt(v));
  for(const [k,v] of Object.entries(d.flows||{})){const q=v?.counts;if(q&&n(q.requests)>0)lines.push((labels[k]||'その他の生成')+'：'+fmt(q.requests)+'／失敗 '+fmt(q.failure));}
  status.textContent=lines.join('\n');
 }catch(e){status.textContent=e.message||'生成品質を取得できませんでした。';}finally{busy=false;refresh.disabled=false;}}
 details.addEventListener('toggle',()=>{if(details.open)load();});refresh.addEventListener('click',load);
})();
