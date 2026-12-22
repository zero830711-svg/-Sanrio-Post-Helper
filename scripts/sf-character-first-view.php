<?php
defined('ABSPATH') || exit;
add_filter('the_content',static function($s){
 static $targets=[801=>'/character-hellokitty/',797=>'/character-kuromi/',798=>'/character-mymelody/',799=>'/character-pompompurin/',800=>'/character-pochacco/',802=>'/character-hangyodon/',803=>'/character-little-twin-stars/',1094=>'/character-charmmy-kitty/',1108=>'/character-marroncream/',1100=>'/character-hanamaru-obake/',1092=>'/character-sugar-bunnies/',1086=>'/character-corocorokuririn/'];
 if(!is_string($s)||is_admin()||!is_page(array_keys($targets))||!isset($targets[get_the_ID()])||!in_the_loop()||!is_main_query()||is_feed()||(defined('REST_REQUEST')&&REST_REQUEST)||isset($_GET['sf_all'])||!function_exists('gzencode'))return $s;
 $pattern='~<article class="sf-rakuten-product-card".*?</article>~s';
 $n=preg_match_all($pattern,$s,$m,PREG_OFFSET_CAPTURE);
 if($n<31||$n>2200||substr_count($s,'if(root.dataset.filterReady)')!==1)return $s;
 $start=$m[0][30][1];$end=$m[0][$n-1][1]+strlen($m[0][$n-1][0]);
 $tail=substr($s,$start,$end-$start);
 $blank=preg_replace($pattern,'',$tail);
 if($blank===null||trim($blank)!==''||stripos($tail,'<script')!==false)return $s;
 $pack=gzencode($tail,3);
 if(!$pack)return $s;
 $out=substr($s,0,$start).substr($s,$end);
 $pos=strpos($out,'</div>',$start);
 if($pos===false||trim(substr($out,$start,$pos-$start))!=='')return $s;
 $ui='<button type="button" id="sfcatalogmore" data-total="'.$n.'" hidden disabled style="padding:12px;margin:12px auto">次の30件を表示</button><a id="sfcatalogall" href="'.esc_url($targets[get_the_ID()].'?sf_all=1').'">全商品を表示</a><script type="application/octet-stream" id="sfcatalogpack">'.base64_encode($pack).'</script>';
 $links=[];
 preg_match_all('~<article class="sf-rakuten-product-card".*?</article>~s',$tail,$rows);
 foreach($rows[0] as $row){
  if(preg_match('~<a class="sf-detail-link"[^>]*href="(https://sanrio-fan.site/product-[a-f0-9]{16}/)"~',$row,$link)&&preg_match('~<strong[^>]*>(.*?)</strong>~s',$row,$title)){
   $links[]='<li><a href="'.esc_url($link[1]).'">'.esc_html(wp_strip_all_tags($title[1])).'</a></li>';
  }
 }
 if($links)$ui.='<details><summary>サイズ・素材がわかる商品一覧</summary><ul>'.implode('',$links).'</ul></details>';
 $out=substr_replace($out,$ui,$pos+6,0);
 $out=str_replace($n.'件を表示',$n.'件中30件を表示',$out);
 $js=<<<'JS'
<script>(function(){
function init(){
const root=document.querySelector('.sf-character-product-guides'),grid=root.querySelector('.sf-character-photo-grid'),select=root.querySelector('[data-sf-catalog-category]'),count=root.querySelector('[data-sf-catalog-count]'),more=document.getElementById('sfcatalogmore'),fallback=document.getElementById('sfcatalogall');
let cards=Array.from(grid.querySelectorAll('.sf-rakuten-product-card')),limit=30,ready=false;
function draw(){
 const filtered=cards.filter(x=>!select.value||x.dataset.category===select.value);
 const shown=filtered.slice(0,limit);
 for(const card of shown){for(const img of card.querySelectorAll('img[data-src]')){if(/^https?:\/\//i.test(img.dataset.src)){img.loading='lazy';img.src=img.dataset.src;if(img.dataset.srcset)img.srcset=img.dataset.srcset;img.removeAttribute('data-src');img.removeAttribute('data-srcset');img.classList.remove('lazyload','lazyloading');}}}
 grid.replaceChildren(...shown);
 count.textContent=filtered.length+'件中'+shown.length+'件を表示';
 more.hidden=shown.length>=filtered.length;
}
function locate(){
 const target=cards.find(x=>x.id===location.hash.slice(1));
 if(!target)return;
 if(!grid.contains(target)){select.value='';limit=Math.ceil((cards.indexOf(target)+1)/30)*30;draw()}
 requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));
}
async function load(){
 try{
 const data=Uint8Array.from(atob(document.getElementById('sfcatalogpack').textContent.trim()),c=>c.charCodeAt(0));
 const html=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
 const tmp=document.createElement('template');tmp.innerHTML=html;
 cards=cards.concat(Array.from(tmp.content.querySelectorAll('.sf-rakuten-product-card')));
 if(cards.length!==Number(more.dataset.total))throw Error();
 select.addEventListener('change',()=>{limit=30;draw()});
 more.addEventListener('click',()=>{limit+=30;draw()});
 window.addEventListener('hashchange',locate);
 draw();locate();fallback.hidden=true;more.disabled=false;
 }catch(e){fallback.hidden=false;more.hidden=true;fallback.href+=location.hash}
}
load()
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init()
})();</script>
JS;
 $out=preg_replace_callback('~<script>\(function\(\)\{function init\(\)\{document.querySelectorAll\(\x27\.sf-character-product-guides\x27\).*?</script>~s',static function()use($js){return $js;},$out,1,$changed);
 return $changed===1&&is_string($out)&&strlen($out)<strlen($s)?$out:$s;
},99);
