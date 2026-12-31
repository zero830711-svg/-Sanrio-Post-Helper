/* Compact view: move the original controls, never copy draft inputs or share actions. */
(()=>{
 'use strict';
 const $=id=>document.getElementById(id);
 const button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.className='small-btn';b.textContent=text;b.addEventListener('click',fn);return b;};
 function jump(node){if(!node)return;if(node.tagName==='DETAILS')node.open=true;node.scrollIntoView({block:'start',behavior:'auto'});}
 function mount(config){
  const editor=$(config.editor),after=$(config.after),body=$(config.body)?.closest(config.bodySelector),share=$(config.share);if(!editor||!after||!body||!share)return;
  const toggle=button('かんたん投稿準備',()=>setMode(!active));toggle.id=config.editor+'QuickToggle';toggle.classList.add('sph-quick-toggle');toggle.setAttribute('aria-pressed','false');
  const panel=document.createElement('section');panel.id=config.editor+'QuickPanel';panel.className='sph-quick-panel';panel.hidden=true;panel.setAttribute('aria-label','かんたん投稿準備');
  const images=document.createElement('div');images.className='sph-quick-images';const info=document.createElement('div');info.className='sph-quick-info';info.setAttribute('role','status');
  const nav=document.createElement('div');nav.className='sph-quick-nav';nav.append(button('写真を確認・変更',()=>jump($(config.photos))),button('紹介リンクを変更',()=>jump($(config.links))));
  const top=document.createElement('div');top.className='sph-quick-top';top.append(images,info);panel.append(top,nav);
  after.after(toggle,panel);
  const linkNode=$(config.linkNode),linkDetails=$(config.links),photoReturn=button('投稿文・共有へ戻る',()=>jump(panel));photoReturn.classList.add('sph-quick-return');photoReturn.hidden=true;$(config.photoEnd)?.after(photoReturn);
  const nodes=[...(linkNode?[linkNode]:[]),body,...config.extra.map(id=>$(id)).filter(Boolean),share];
  const markers=nodes.map(node=>{const m=document.createComment('sph quick original location');node.before(m);return m;});
  let active=false,scheduled=false,lastImages='',oldLinkOpen=false;
  function setMode(on){
   active=on;toggle.setAttribute('aria-pressed',String(on));toggle.textContent=on?'通常の投稿準備に戻す':'かんたん投稿準備';panel.hidden=!on;photoReturn.hidden=!on;
   if(on){oldLinkOpen=!!linkDetails?.open;nodes.forEach(n=>panel.append(n));if(linkDetails?.tagName==='DETAILS')linkDetails.open=false;refresh();jump(toggle);}
   else{nodes.forEach((n,i)=>markers[i].after(n));if(linkDetails?.tagName==='DETAILS')linkDetails.open=oldLinkOpen;images.replaceChildren();lastImages='';jump(toggle);}
  }
  function refresh(){
   if(!active||editor.hidden)return;
   // Only use existing, visibly loaded, selected source images; never substitute a different product.
   const source=$(config.gallery);const picked=source?[...source.querySelectorAll('input[type=checkbox]:checked')].map(input=>({input,img:input.closest(config.card)?.querySelector('img')})):[];
   picked.sort((a,b)=>(parseInt(a.input.closest('label')?.textContent)||0)-(parseInt(b.input.closest('label')?.textContent)||0));
   const srcs=picked.map(x=>x.img).filter(img=>img?.complete&&img.naturalWidth>0&&img.src).slice(0,4).map(img=>img.src);
   const signature=JSON.stringify(srcs);if(lastImages!==signature){lastImages=signature;images.replaceChildren(...srcs.map((src,i)=>{const img=document.createElement('img');img.src=src;img.alt='選択した写真 '+(i+1);return img;}));}images.hidden=!srcs.length;
   const photo=(config.photoStatuses.map(id=>$(id)).find(e=>e&&!e.hidden&&e.textContent.trim())?.textContent||'写真は下の写真欄で確認').trim();
   const link=$(config.blogBox)&&!$(config.blogBox).hidden?'公開ブログへのリンク':(config.linkSummary?$(config.linkSummary)?.textContent:'')||'紹介リンクの入力・確認';
   const label=photo+' / '+link; if(info.textContent!==label)info.textContent=label;
  }
  function queue(){if(!active||scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;refresh();});}
  editor.addEventListener('input',queue);editor.addEventListener('change',queue);editor.addEventListener('load',queue,true);
  const observer=new MutationObserver(queue);observer.observe(editor,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','src','checked'],characterData:true});
 }
 mount({editor:'lovelyEditor',after:'lovelyTitle',body:'lovelyPostText',bodySelector:'.lovely-post-draft',share:'lovelyQuickShareBlock',extra:[],photos:'lovelyProductInfo',photoEnd:'lovelyPhotoBundle',linkNode:'lovelyLinkTools',gallery:'lovelyProductInfo',card:'.lovely-product-images>div',links:'lovelyLinkTools',linkSummary:'lovelyLinkSummary',blogBox:'lovelyBlogLinkBox',photoStatuses:['lovelyPhotoBundleCount','lovelyPhotoCount']});
 mount({editor:'otaEditor',after:'otaEditorJump',body:'otaText',bodySelector:'#otaBodyStart',share:'otaShareStart',extra:['otaQuickCountBlock'],photos:'otaPhotoSection',photoEnd:'otaPhotoSection',linkNode:'otaAffiliate',gallery:'otaImages',card:'.news-photo',links:'otaShopTools',linkSummary:'otaAffiliateTitle',photoStatuses:['otaPhotoStatus']});
})();
