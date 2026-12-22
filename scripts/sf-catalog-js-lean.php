<?php
defined('ABSPATH') || exit;
add_action('template_redirect',static function(){
 if(is_admin()||is_feed()||isset($_GET['sf_all'])||!is_page([1104,1114,1110,1102,1098,1096,1090,1112,1106,1088,1084,1082,1080,801,797,798,799,800,802,803,1094,1108,1100,1092,1086,796]))return;
 ob_start(static function($html){
  if(!is_string($html)||strpos($html,'sf-character-product-guides')===false)return $html;
  // Detect actual form/comment markup, not JS config or CSS selectors.
  $markup=preg_replace('~<(script|style)\b[^>]*>.*?</\1>~si','',$html);
  if(!is_string($markup))return $html;
  $drop=[];
  if(!preg_match('~wpcf7|data-wpcf7|contact-form-7-form~i',$markup)){
   $drop=['swv-js','contact-form-7-js','contact-form-7-js-before','contact-form-7-js-translations','googlesitekit-events-provider-contact-form-7-js'];
  }
  if(!preg_match('~comment-reply-link|comment-form|id=["\x27]respond["\x27]~i',$markup))$drop[]='comment-reply-js';
  // These exact IDs are page-specific; keep all other theme, analytics and ad code.
  $html=preg_replace_callback('~<script\b[^>]*>.*?</script>~si',static function($m)use($drop){
   if(preg_match('~\bid=["\x27]([^"\x27]+)["\x27]~',strtok($m[0],'>'),$a)&&in_array($a[1],$drop,true))return '';
   return $m[0];
  },$html)??$html;
  // Only replace the known catalog initializer; future variants fail open.
  $js=<<<'JS'
<script>(function(){
function init(){
 const root=document.querySelector('.sf-character-product-guides');
 if(!root)return;
 const grid=root.querySelector('.sf-character-photo-grid'),select=root.querySelector('[data-sf-catalog-category]'),count=root.querySelector('[data-sf-catalog-count]'),more=document.getElementById('sfcatalogmore')||document.getElementById('sf796more'),fallback=document.getElementById('sfcatalogall')||document.getElementById('sf796all'),pack=document.getElementById('sfcatalogpack')||document.getElementById('sf796pack');
 if(!grid||!select||!count||!more||!fallback||!pack)return;
 let cards=Array.from(grid.querySelectorAll('.sf-rakuten-product-card')),limit=30,job=null,seq=0;
 if(typeof DecompressionStream!=='function')return;
 function fail(){more.hidden=true;fallback.hidden=false;fallback.href=new URL(fallback.href,location.href).href.split('#')[0]+location.hash;}
 function ensure(){
  if(!job)job=(async()=>{
   const data=Uint8Array.from(atob(pack.textContent.trim()),c=>c.charCodeAt(0));
   const html=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
   const tmp=document.createElement('template');tmp.innerHTML=html;
   const all=cards.concat(Array.from(tmp.content.querySelectorAll('.sf-rakuten-product-card')));
   if(all.length!==Number(more.dataset.total))throw Error('catalog total');
   cards=all;
  })();
  return job;
 }
 function draw(){
  const filtered=cards.filter(x=>!select.value||x.dataset.category===select.value),shown=filtered.slice(0,limit);
  for(const card of shown){for(const img of card.querySelectorAll('img[data-src]')){if(/^https?:\/\//i.test(img.dataset.src)){img.loading='lazy';img.src=img.dataset.src;if(img.dataset.srcset)img.srcset=img.dataset.srcset;img.removeAttribute('data-src');img.removeAttribute('data-srcset');img.classList.remove('lazyload','lazyloading');}}}
  grid.replaceChildren(...shown);
  count.textContent=filtered.length+'件中'+shown.length+'件を表示';
  more.hidden=shown.length>=filtered.length;
 }
 async function change(){
  const token=++seq;
  try{await ensure();if(token===seq){limit=30;draw();}}catch(e){fail();}
 }
 async function locate(){
  if(!/^#sf-product-[a-f0-9]{16}$/.test(location.hash))return;
  const hash=location.hash.slice(1),token=++seq;
  let target=cards.find(x=>x.id===hash);
  if(!target||!grid.contains(target)){
   try{await ensure();if(token!==seq)return;target=cards.find(x=>x.id===hash);if(!target)return;select.value='';limit=Math.ceil((cards.indexOf(target)+1)/30)*30;draw();}catch(e){fail();return;}
  }
  requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));
 }
 more.disabled=false;more.hidden=cards.length>=Number(more.dataset.total);fallback.hidden=true;
 more.addEventListener('click',async()=>{const token=++seq;more.disabled=true;try{await ensure();if(token===seq){limit+=30;draw();}}catch(e){fail();}finally{more.disabled=false;}});
 select.addEventListener('change',change);
 window.addEventListener('hashchange',locate);
 if(location.hash)locate();else if(select.value)change();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init()
})();</script>
JS;
  $pattern='~<script>\(function\(\)\{\s*function init\(\)\{\s*const root=document.querySelector\(\x27\.sf-character-product-guides\x27\).*?</script>~s';
  return preg_replace_callback($pattern,static function($m)use($js){
   if(strpos($m[0],"DecompressionStream('gzip')")===false||strpos($m[0],'load()')===false)return $m[0];
   return $js;
  },$html,1)??$html;
 });
},2);
