<?php
define('ABSPATH',1);
$hooks=[];
function add_action($name,$fn,$p){global $hooks;$hooks[$name]=$fn;}
function add_filter($name,$fn,$p,$n){global $hooks;$hooks[$name]=$fn;}
function get_post($id){global $posts;return $posts[$id]??null;}
function wp_parse_url($url){return parse_url($url);}
function esc_attr($x){return htmlspecialchars($x,ENT_QUOTES);}
function esc_url($x){return htmlspecialchars($x,ENT_QUOTES);}
function get_the_title($id){return '商品名';}
function is_singular($type){return false;}
$picture='https://image.rakuten.co.jp/sanrio/cabinet/abc.jpg';
$body='<!-- sf-daily-product-photos:start --><figure><img src="'.$picture.'"></figure><!-- sf-daily-product-photos:end --><!-- source-code:sanrio:123 -->';
$posts=[1=>(object)['post_type'=>'post','post_name'=>'sf-daily-product-0123456789abcdef0123','post_content'=>$body],2=>(object)['post_type'=>'post','post_name'=>'normal-post','post_content'=>$body],3=>(object)['post_type'=>'post','post_name'=>'sf-daily-product-0123456789abcdef0124','post_content'=>str_replace('/sanrio/','/other/',$body)]];
require __DIR__.'/../scripts/sf-daily-product-photo.php';
if(sf_daily_remote_photo(1)!==$picture||sf_daily_remote_photo(2)!==''||sf_daily_remote_photo(3)!=='')throw new RuntimeException('Photo scope or origin mismatch');
if(!str_contains($hooks['post_thumbnail_html']('',1,0,'thumbnail',[]),$picture))throw new RuntimeException('Remote photo missing');
if($hooks['post_thumbnail_html']('existing',1,7,'thumbnail',[])!=='existing'||$hooks['post_thumbnail_html']('',2,0,'thumbnail',[])!=='')throw new RuntimeException('Existing post altered');
if(!$hooks['has_post_thumbnail'](false,1,0)||$hooks['has_post_thumbnail'](false,2,0))throw new RuntimeException('Thumbnail check scope');
foreach(['casmin','cocobeaumo','sun-star','marushin-onlineshop','unknown'] as $shop){
 $posts[4]=(object)['post_type'=>'post','post_name'=>'sf-daily-product-0123456789abcdef0123','post_content'=>str_replace('sanrio',$shop,$body)];
 if(sf_daily_remote_photo(4)!==($shop==='unknown'?'':str_replace('sanrio',$shop,$picture)))throw new RuntimeException('Shop allowlist scope');
}
echo "Managed remote-photo preview passed\n";
