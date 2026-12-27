/* Archive guidance. All photo selections are temporary editor copies. */
globalThis.sphPlus=(()=>{
 const byId=id=>document.getElementById(id);
 const node=(tag,label)=>{const n=document.createElement(tag);n.textContent=label;return n};
 function button(label,fn){const b=node('button',label);b.type='button';b.className='small-btn';b.onclick=fn;return b}
 let history=new Map(),archive=[],rewards=new Map(),newsRows=[];
 const ids=x=>revenueProductIds(x).filter(k=>/^(asin|rakuten|gtin):/.test(k));
 const photos=x=>mediaArray(x.images||(x.image?[x.image]:[]));
 function photoKey(src){
  const m=src.match(/\/media\/\d+\/([a-f0-9]{64})\./i);if(m)return m[1];
  return /^https:\/\/pbs\.twimg\.com\/media\//i.test(src)?src.split('?')[0].replace(/\.(png|jpe?g|webp)$/i,''):src;
 }
 function pool(x,members){
  const group=members||history.get(String(x.id))||[x],keys=ids(x);
  const safe=group.filter(y=>String(y.id)===String(x.id)||(!separatedProductIds.has(String(x.id))&&!separatedProductIds.has(String(y.id))&&todayProductVariants(x)===todayProductVariants(y)&&keys.some(k=>ids(y).includes(k))&&!todayConflictingProductIds(keys,ids(y))));
  return safe.length?safe:[x];
 }
 function photoOptions(item,members){
  const selected=photos(item),items=pool(item,members).slice().sort((a,b)=>postedTime(b)-postedTime(a));
  const last=new Set(photos(items[0]).map(photoKey)),map=new Map();
  for(const x of [item,...items]){
   const score=metricNumber(x.urlClicks??x.clicks)+metricNumber(x.bookmarks)*.3;
   for(const src of photos(x)){
    const key=photoKey(src),prev=map.get(key);
    map.set(key,{src:prev?.src||src,score:Math.max(prev?.score||0,score),fresh:!last.has(key)});
   }
  }
  const ranked=[...map.values()].sort((a,b)=>b.score-a.score||Number(b.fresh)-Number(a.fresh));
  const extra=ranked.filter(y=>!selected.some(src=>photoKey(src)===photoKey(y.src))).slice(0,12);
  const images=[...selected,...extra.map(y=>y.src)];
  const order=ranked.map(y=>images.indexOf(y.src)).filter(i=>i>=0);
  return {images,order,fresh:order.filter(i=>!last.has(photoKey(images[i])))};
 }
 function editor(item,options){
  const box=byId('plusPhotos');const previous=box.querySelector('a');if(previous)URL.revokeObjectURL(previous.href);box.replaceChildren();box.hidden=!options.order.length;
  let page=0;
  const choose=indices=>{if(item!==detailCurrentItem)return;detailPhotoSelection=indices.slice(0,4);keepDetailPhotoChoice()};
  box.append(node('p','重複除外 '+options.order.length+'枚・直近の投稿にない写真 '+options.fresh.length+'枚（掲載投稿のクリック・保存実績順）'),button('おすすめ4枚',()=>{page=0;choose(options.order)}));
  if(options.order.length>4)box.append(button('別の写真',()=>{page=(page+4)% (Math.ceil(options.order.length/4)*4);choose(options.order.slice(page))}));
  if(options.fresh.length)box.append(button('直近未使用',()=>choose(options.fresh)));
  const combine=button('選択写真を1枚に合成',async()=>{
   const indices=detailPhotoSelection.slice();
   if(!indices.length||indices.length>4){combine.textContent='1〜4枚を選んで合成';return}
   combine.disabled=true;
   try{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1600;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,1600,1600);
    for(const [i,idx] of indices.entries()){
     const blob=await imageBlob(options.images[idx]),img=new Image(),url=URL.createObjectURL(blob);
     try{img.src=url;await img.decode();
      const w=indices.length===1||indices.length===3&&i===0?1600:800,h=indices.length<=2?1600:800;
      const scale=Math.min((w-12)/img.naturalWidth,(h-12)/img.naturalHeight);
      const dw=img.naturalWidth*scale,dh=img.naturalHeight*scale;
      ctx.drawImage(img,(indices.length===3?(i===2?800:0):i%2*800)+(w-dw)/2,(indices.length===3?(i?800:0):Math.floor(i/2)*800)+(h-dh)/2,dw,dh);
     }finally{URL.revokeObjectURL(url)}
    }
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(detailCurrentItem!==item||!blob)return;
    const link=node('a','合成写真を保存');link.download='sanrio-photos.png';link.href=URL.createObjectURL(blob);
    const img=document.createElement('img');img.src=link.href;img.style='display:block;width:150px;max-width:100%';link.prepend(img);
    const old=box.querySelector('a');if(old){URL.revokeObjectURL(old.href);old.remove()}box.append(link);
   }catch{combine.textContent='画像を読み込めません。再試行'}finally{combine.disabled=false}
  });box.append(combine);
  const field=byId('detailReuseText'),note=byId('plusSimilarity');
  const clean=s=>String(s||'').normalize('NFKC').replace(/https?:\/\/\S+|#[^\s]+|[\s\p{P}]/gu,'');
  const grams=s=>new Set(Array.from({length:Math.max(0,s.length-2)},(_,i)=>s.slice(i,i+3)));
  function check(){
   if(detailCurrentItem!==item)return;
   const text=field.value.trim(),first=text.split('\n')[0],emojis=v=>(v.match(/\p{Extended_Pictographic}/gu)||[]).slice(0,5).join('');
   const a=grams(clean(text)),warnings=new Set();let max=0;
   for(const x of [...pool(item),...archive.slice(0,30)]){
    const old=String(x.text||'').trim();if(!old)continue;
    const b=grams(clean(old));let hit=0;for(const k of a)if(b.has(k))hit++;
    if(a.size>=10&&b.size>=10)max=Math.max(max,2*hit/(a.size+b.size));
    if(first.length>=5&&first===old.split('\n')[0])warnings.add('同じタイトル');
    if(clean(text).length>=12&&clean(text).slice(0,12)===clean(old).slice(0,12))warnings.add('同じ書き出し');
    if([...emojis(text)].length>=3&&emojis(text)===emojis(old))warnings.add('絵文字の並びが同じ');
   }
   if(max>=.65)warnings.add('本文の類似度 '+Math.round(max*100)+'%');
   note.textContent=text&&warnings.size?[...warnings].join(' ／ ')+'。冒頭を変えてみませんか？':'';
  }
  field.addEventListener('input',check,{signal:editorAbort.signal});check();
 }
 let editorAbort=new AbortController();
 function today(all,groups,plans,index){
  archive=all.slice().sort((a,b)=>postedTime(b)-postedTime(a));rewards=index;history=new Map();
  for(const g of groups.values())for(const x of g)history.set(String(x.id),g);
  const box=byId('plusBlog');box.replaceChildren();
  const picks=[],series=new Map();
  for(const g of groups.values()){
   const x=g[0],plan=plans.get(String(x.id));if(!plan||todayOps.oldPromo(x)&&!todayOps.observation(x)?.restocked)continue;
   const reward=Math.max(0,...g.map(y=>matchedProductRevenue(y,index)));
   if(!(plan.total>0||reward>0||todayOps.observation(x)?.restocked))continue;
   const seriesName=String(x.seriesName||x.productInfo?.series||x.series||'').trim();
   if(seriesName.length>=4&&seriesName.length<65&&seriesName!=='[object Object]'&&ids(x).length){
    if(!series.has(seriesName))series.set(seriesName,new Map());
    series.get(seriesName).set(ids(x)[0],x);
   }
   const article=pool(x).map(y=>todayOps.blog(y)).find(Boolean);
   const label=article?(todayOps.observation(x)?.restocked?'再入荷・記事更新':'既存記事へ再誘導'):'新規記事候補・既存記事の一致なし';
   picks.push({x,article,label,score:plan.score+(article?3:0)+(todayOps.observation(x)?.restocked?20:0),reason:plan.total+'クリック'+(reward?'・報酬実績あり':'')+(plan.reason?' ／ '+plan.reason:'')});
  }
  const seen=new Set();
  for(const p of picks.sort((a,b)=>b.score-a.score)){
   const seriesKey=String(p.x.seriesName||p.x.productInfo?.series||p.x.series||'').trim();
   const key=p.article?.url||(series.get(seriesKey)?.size>1?'series:'+seriesKey:p.x.id);if(seen.has(key))continue;seen.add(key);
   const seriesName=String(p.x.seriesName||p.x.productInfo?.series||p.x.series||'').trim();
   const siblings=[...(series.get(seriesName)?.values()||[])].slice(0,6);
   const bundle=siblings.length>1&&!p.article;
   if(bundle)p.label='シリーズまとめ候補・'+siblings.length+'商品';
   const row=node('div','');row.append(node('strong',p.label+'｜'+todayOps.title(p.x)),node('p',p.reason),button('投稿準備',()=>showTodayDetail(p.x)));
   if(p.article){const link=node('a','記事を確認');link.href=p.article.url;link.target='_blank';link.rel='noopener';row.append(link,button('誘導文コピー',e=>copyTextFromClick(todayOps.blogCopy(p.article),e.currentTarget,'コピー済み')))}
   row.append(button('記事用の依頼文',e=>copyTextFromClick((p.article?'既存記事を確認して更新案を作成 '+p.article.url+'\n':'既存記事の重複を確認してください。\n')+(bundle?'同一シリーズか確認してまとめ記事にしてください。\n'+siblings.map(y=>buildBlogPrompt(y)).join('\n'):buildBlogPrompt(p.x)),e.currentTarget,'コピー済み')));box.append(row);
   if(seen.size===3)break;
  }
  box.parentElement.hidden=!seen.size;
  if(newsRows.length)sources(newsRows);
 }

 function day(m){
  const raw=String(m.date||'').replaceAll('/','-').slice(0,10);
  return /^\d{4}-\d\d-\d\d$/.test(raw)?Date.parse(raw+'T00:00:00+09:00'):NaN;
 }
 function surge(g){
  const now=Date.now(),today=Math.floor((now+32400000)/86400000);
  const sources=new Set((g.members||[]).filter(m=>!m._newsStale&&day(m)<=now&&today-Math.floor((day(m)+32400000)/86400000)<3).map(m=>m.publisher||m.source).filter(Boolean));
  return sources.size>=2?sources.size:0;
 }
 function sources(groups){
  newsRows=groups;
  const box=byId('plusSources');if(!box)return;
  box.replaceChildren();
  const stats=new Map(),postByUrl=new Map();
  for(const x of archive)for(const url of [x.sourceUrl,x.productUrl,x.xUrl,...(String(x.text||'').match(/https?:\/\/[^\s「」]+/g)||[])]){
   if(url&&!postByUrl.has(url))postByUrl.set(url,x);
  }
  for(const g of groups)for(const m of g.members){
   const name=m.publisher||m.source;if(!name)continue;
   if(!stats.has(name))stats.set(name,{name,n:0,used:0,posts:new Map(),latest:0});
   const r=stats.get(name),mark=newsState.marks?.[m.url];
   r.n++;if(mark?.kind==='done')r.used++;
   if(day(m)<=Date.now())r.latest=Math.max(r.latest,day(m));
   const x=postByUrl.get(mark?.xUrl)||postByUrl.get(m.url);
   if(x)r.posts.set(canonicalPostKey(x),x);
  }
  for(const r of stats.values()){
   const posts=[...r.posts.values()];
   const avg=k=>{const a=posts.filter(x=>x[k]!=null&&String(x[k]).trim());return a.length?Math.round(a.reduce((s,x)=>s+metricNumber(x[k]),0)/a.length):'未取得'};
   r.clicks=avg('urlClicks');r.views=avg('impressions');r.reward=Math.max(0,...posts.map(x=>matchedProductRevenue(x,rewards)));
  }
  for(const r of [...stats.values()].sort((a,b)=>b.reward-a.reward||(Number(b.clicks)||0)-(Number(a.clicks)||0)||b.used/b.n-a.used/a.n)){
   const p=node('p','');p.append(node('strong',r.name),node('br',''),document.createTextNode('投稿済み '+r.used+'/'+r.n+'件（'+Math.round(100*r.used/r.n)+'%）・直近の掲載 '+(r.latest?new Date(r.latest+32400000).toISOString().slice(0,10):'不明')+' ／ 照合 '+r.posts.size+'件・平均表示 '+r.views+'・平均クリック '+r.clicks+'・商品別最高報酬 '+(r.reward?r.reward.toLocaleString()+'円':'未確認')));box.append(p);
  }
  box.parentElement.hidden=!stats.size;
 }
 return {today,photoOptions,register(groups){history=new Map();for(const g of groups.values())for(const x of g)history.set(String(x.id),g)},editor:(x,o)=>{editorAbort.abort();editorAbort=new AbortController();editor(x,o)},sources,surge};
})();
