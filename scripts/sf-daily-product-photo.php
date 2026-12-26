<?php
/**
 * Plugin Name: Sanrio daily product photo preview
 * Description: Retain API-linked photos as external images for managed daily product cards; no photo copies or fake attachments.
 */
defined('ABSPATH') || exit;
function sf_daily_remote_photo($post): string {
 $p=get_post($post);
 if(!$p || $p->post_type!=='post' || !preg_match('/^sf-daily-product-[a-f0-9]{20}$/D',(string)$p->post_name))return '';
 $body=(string)$p->post_content;
 if(!preg_match('/<!-- source-code:([a-zA-Z0-9_-]+):[a-zA-Z0-9_-]+ -->/',$body,$code))return '';
 if(!in_array($code[1],['sanrio','thank-you-mart','gourmandise'],true))return '';
 if(!preg_match('~<!-- sf-daily-product-photos:start -->.*?<img\b[^>]*\bsrc="([^"]+)"~s',$body,$m))return '';
 $url=html_entity_decode($m[1],ENT_QUOTES|ENT_HTML5,'UTF-8');
 $parts=wp_parse_url($url);
 if(!is_array($parts)||($parts['scheme']??'')!=='https'||!in_array($parts['host']??'',['image.rakuten.co.jp','shop.r10s.jp','tshop.r10s.jp'],true)||isset($parts['user'])||isset($parts['pass'])||isset($parts['port'])||!str_starts_with((string)($parts['path']??''),'/'.$code[1].'/')||!preg_match('/\.(?:jpe?g|png|webp)$/iD',$parts['path']??''))return '';
 return $url;
}
add_filter('post_thumbnail_html',static function($markup,$post_id,$thumbnail_id,$size,$attr){
 if($markup||$thumbnail_id)return $markup;
 $url=sf_daily_remote_photo($post_id);
 if(!$url)return $markup;
 $alt=is_array($attr)&&isset($attr['alt'])?(string)$attr['alt']:get_the_title($post_id);
 $classes='attachment-post-thumbnail wp-post-image sf-daily-remote-thumbnail';
 if(is_array($attr)&&isset($attr['class']))$classes.=' '.(string)$attr['class'];
 return '<img class="'.esc_attr($classes).'" src="'.esc_url($url).'" alt="'.esc_attr($alt).'" loading="lazy" decoding="async" data-skip-lazy="1" style="width:100%;max-width:320px;height:auto;object-fit:contain">';
},10,5);
// Enable card-list checks only. On single article, the exact API photos are already in the body.
add_filter('has_post_thumbnail',static function($has,$post,$id){
 if($has||$id)return $has;
 if(function_exists('is_singular')&&is_singular('post'))return $has;
 return sf_daily_remote_photo($post)!=='';
},10,3);
