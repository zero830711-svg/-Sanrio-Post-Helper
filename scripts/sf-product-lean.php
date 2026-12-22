<?php
defined('ABSPATH') || exit;
function sf_product_lean_target(){
 if(is_admin()||is_feed()||is_preview()||!is_page()||(defined('REST_REQUEST')&&REST_REQUEST))return false;
 $p=get_queried_object();
 return $p instanceof WP_Post&&$p->post_status==='publish'&&preg_match('~^product-[a-f0-9]{16}$~D',$p->post_name)&&get_permalink($p)===home_url('/'.$p->post_name.'/');
}
add_filter('wp_speculation_rules_configuration',static function($config){return sf_product_lean_target()?null:$config;},99);
/* Reuse identical theme CSS; preserve the page-specific analytics rule and cascade order. */
add_action('template_redirect',static function(){
 if(!sf_product_lean_target())return;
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

/* Normalize exact EWWW image pairs on Japanese product detail pages. */
add_action('template_redirect',static function(){
 if(!sf_product_lean_target())return;
 ob_start(static function($html){
  if(!is_string($html)||strpos($html,'<section class="sf-detail">')===false)return $html;
  $attrs=static function($tag){
   preg_match_all('~([\w:-]+)=(["\x27])(.*?)\2~s',$tag,$m,PREG_SET_ORDER);
   $a=[];foreach($m as $v)$a[strtolower($v[1])]=html_entity_decode($v[3],ENT_QUOTES|ENT_HTML5,'UTF-8');
   ksort($a);return $a;
  };
  $out=preg_replace_callback('~(<img\b[^>]*>)\s*<noscript>\s*(<img\b[^>]*>)\s*</noscript>~si',static function($m)use($attrs){
   $a=$attrs($m[1]);$b=$attrs($m[2]);
   if(empty($a['data-src'])||($b['src']??'')!==$a['data-src']||!preg_match('~^https://~',$b['src'])||($a['data-srcset']??'')!==($b['srcset']??'')||($b['data-eio']??'')!=='l')return $m[0];
   $aa=$a;$bb=$b;
   foreach(['src','srcset','sizes','data-src','data-srcset','data-sizes','data-eio','data-eio-rwidth','data-eio-rheight','data-max-width','decoding','class'] as $k){unset($aa[$k],$bb[$k]);}
   $ac=trim(preg_replace('~\blazyload(?:ing|ed)?\b~','',$a['class']??''));
   if($aa!==$bb||$ac!==trim($b['class']??''))return $m[0];
   $img=str_replace(' data-eio="l"','',$m[2]);
   if(!isset($b['loading'])&&strpos($b['src'],'/cocoon-master/screenshot.jpg')!==false)$img=str_replace('<img ','<img loading="lazy" ',$img);
   return $img;
  },$html);
  if(!is_string($out))return $html;
  // EWWW can run its buffer later than this one. Mark native images explicitly
  // so it will not re-wrap them after the loader has been removed.
  $out=preg_replace_callback('~<img\b[^>]*>~i',static function($m)use($attrs){
   $a=$attrs($m[0]);
   if(empty($a['src'])||!preg_match('~^https://~',$a['src'])||isset($a['data-src']))return $m[0];
   $img=$m[0];
   if(!isset($a['data-skip-lazy']))$img=str_replace('<img ','<img data-skip-lazy="1" ',$img);
   if(!isset($a['loading'])&&strpos($a['src'],'/cocoon-master/screenshot.jpg')!==false)$img=str_replace('<img ','<img loading="lazy" ',$img);
   return $img;
  },$out)??$out;
  $markup=preg_replace('~<(script|style)\b[^>]*>.*?</\1>~si','',$out);
  if(!is_string($markup))return $html;
  $drop=[];
  if(!preg_match('~wpcf7|data-wpcf7|contact-form-7-form~i',$markup))$drop=['swv-js','contact-form-7-js','contact-form-7-js-before','contact-form-7-js-translations','googlesitekit-events-provider-contact-form-7-js'];
  if(!preg_match('~comment-reply-link|comment-form|id=["\x27]respond["\x27]~i',$markup))$drop[]='comment-reply-js';
  // Only remove the image plugin loader if no remaining lazy-loader targets exist.
  if(!preg_match('~data-(?:src|srcset|bg|lazy|sizes)\b|class=["\x27][^"\x27]*\blazyload(?:ing|ed)?\b~i',$markup)&&strpos($markup,'id="sf-latest-products"')===false){
   $drop[]='eio-lazy-load-js';$drop[]='eio-lazy-load-js-before';
  }
  return preg_replace_callback('~<script\b[^>]*>.*?</script>~si',static function($m)use($drop){
   if(preg_match('~\bid=["\x27]([^"\x27]+)["\x27]~',strtok($m[0],'>'),$a)&&in_array($a[1],$drop,true))return '';
   return $m[0];
  },$out)??$out;
 });
},2);
