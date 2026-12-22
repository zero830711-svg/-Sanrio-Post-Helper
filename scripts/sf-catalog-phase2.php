<?php
defined('ABSPATH') || exit;
add_filter('the_content',static function($s){
 static $targets=[1104=>'/character-marshmallow-fuwafuwa-nyanko/',1114=>'/character-ruroromannic/',1110=>'/character-minna-no-taabou/',1102=>'/character-bonbonribbon/',1098=>'/character-dear-daniel/',1096=>'/character-chococat/',1090=>'/character-jewelpet/',1112=>'/character-little-forest-fellow/',1106=>'/character-marumofubiyori/',1088=>'/character-goropikadon/',1084=>'/character-gaopoweru/',1082=>'/character-osaru-no-monkichi/',1080=>'/character-kirimi-chan/'];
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

/* Reuse identical theme CSS; preserve the page-specific analytics rule and cascade order. */
add_action('template_redirect',static function(){
 if(is_admin()||is_feed()||isset($_GET['sf_all'])||!is_page([1104,1114,1110,1102,1098,1096,1090,1112,1106,1088,1084,1082,1080,801,797,798,799,800,802,803,1094,1108,1100,1092,1086,796]))return;
 $file=WP_CONTENT_DIR.'/uploads/sf-catalog-assets/cocoon-a784ba69778ee35b721c201a51479dbe7cf25dbce912120ad3da28dc630063e0.css';
 if(!is_readable($file)||filesize($file)!==244575)return;
 ob_start(static function($html){
  if(substr_count($html,'<style id="cocoon-style-inline-css">')!==1)return $html;
  $new=preg_replace_callback('~<style id="cocoon-style-inline-css">(.*?)</style>~s',static function($m){
   $css=$m[1];
   if(!preg_match('~body::after\\{content:url\\(https://sanrio-fan\\.site/wp-content/themes/cocoon-master/lib/analytics/access\\.php\\?post_id=[0-9]+&post_type=page&t=[0-9]+\\)!important;visibility:hidden;position:absolute;bottom:0;right:0;width:1px;height:1px;overflow:hidden;display:inline!important\\}~',$css,$a,PREG_OFFSET_CAPTURE))return $m[0];
   $end=$a[0][1]+strlen($a[0][0]);
   $prefix=substr($css,0,$end);$suffix=substr($css,$end);
   if(hash('sha256',$suffix)!=='a784ba69778ee35b721c201a51479dbe7cf25dbce912120ad3da28dc630063e0'||hash('sha256',substr($css,0,$a[0][1]))!=='b3c8b9f6cb8adf0219b1d4d2c79aac0e42274f258ea0412b337b6187906a29d3')return $m[0];
   return '<style id="cocoon-style-inline-css">'.$prefix.'</style><link rel="stylesheet" id="sf-cocoon-cache-css" href="'.esc_url(content_url('/uploads/sf-catalog-assets/cocoon-a784ba69778ee35b721c201a51479dbe7cf25dbce912120ad3da28dc630063e0.css')).'" media="all">';
  },$html,1);
  return is_string($new)?$new:$html;
 });
},0);
