<?php
defined('ABSPATH') || exit;
function sf_catalog_native_target(){
 return !is_admin()&&!is_feed()&&is_page([1104,1114,1110,1102,1098,1096,1090,1112,1106,1088,1084,1082,1080,801,797,798,799,800,802,803,1094,1108,1100,1092,1086,796])&&!isset($_GET['sf_all'])&&!(defined('REST_REQUEST')&&REST_REQUEST);
}
/* Avoid speculative extra WordPress requests from dense catalog link lists. */
add_filter('wp_speculation_rules_configuration',static function($config){
 return sf_catalog_native_target()?null:$config;
},99);
/* Keep original remote URL and native lazy loading; bypass redundant EWWW markup. */
add_filter('the_content',static function($s){
 if(!is_string($s)||!sf_catalog_native_target()||!in_the_loop()||!is_main_query())return $s;
 $out=preg_replace_callback('~<article class="sf-rakuten-product-card".*?</article>~s',static function($m){
  $row=$m[0];
  if(substr_count($row,'<img ')!==1)return $row;
  return preg_replace_callback('~<img [^>]+>~',static function($a){
   $img=$a[0];
   if(!preg_match('~\\bsrc="https://[^"]+"~',$img)||strpos($img,'loading="lazy"')===false||strpos($img,'data-src=')!==false||strpos($img,'skip-lazy')!==false||strpos($img,'class=')!==false)return $img;
   return str_replace('<img ','<img class="skip-lazy" data-skip-lazy="1" ',$img);
  },$row,1)??$row;
 },$s,30);
 return is_string($out)?$out:$s;
},98);
