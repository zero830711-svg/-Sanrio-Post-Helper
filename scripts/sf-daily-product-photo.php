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
 if(!in_array($code[1],['sanrio','thank-you-mart','gourmandise','casmin','cocobeaumo','sun-star','marushin-onlineshop'],true))return '';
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

// Only the v2 managed daily article has this compact, mobile-first presentation.
// Ordinary posts, all archives, and other sites keep their existing theme settings.
add_action('wp_head',static function(){
 if(!is_singular('post'))return;
 $p=get_post();
 if(!$p||!sf_daily_remote_photo($p->ID)||!str_contains((string)$p->post_content,'<!-- sf-daily-layout:v2 -->'))return;
 echo '<style id="sf-daily-layout-v2">
 .article-header .sns-share.ss-top,.entry-content #toc{display:none!important}
 .article-header .entry-title{font-size:clamp(22px,5.5vw,30px);line-height:1.35;margin:8px 0 12px}
 .article-header .date-tags{margin:6px 0 10px}
 .sf-daily-layout{font-size:16px;line-height:1.65;color:#38313c}
 .sf-daily-layout p{margin:10px 0 14px}
 .sf-daily-layout .sf-daily-disclosure,.sf-daily-layout .sf-daily-credit,.sf-daily-layout .sf-daily-note{font-size:12px;color:#685d67;margin:6px 0 10px}
 .sf-daily-layout .sf-daily-product-photo{margin:0;text-align:center}
 .sf-daily-layout .sf-daily-hero img{width:100%;height:auto;max-height:300px;object-fit:contain;display:block;margin:0 auto}
 .sf-daily-layout .sf-daily-gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0 2px}
 .sf-daily-layout .sf-daily-gallery img{width:100%;height:auto;max-height:210px;object-fit:contain}
 .sf-daily-layout .sf-daily-shop{display:flex;flex-direction:column;align-items:center;gap:4px;border:1px solid #efd6e1;border-radius:12px;background:#fff7fa;padding:12px;margin:8px 0 14px;text-align:center}
 .sf-daily-layout .sf-daily-price{font-size:26px;font-weight:750;color:#832d59;line-height:1.2}
 .sf-daily-layout .sf-daily-shop small{font-size:11px;color:#685d67}
 .sf-daily-layout .sf-daily-shop .sf-daily-buy{display:block;box-sizing:border-box;width:100%;padding:12px;color:#fff!important;background:#a43e69;border-radius:9px;font-weight:bold;text-decoration:none;text-align:center;margin-top:5px;font-size:16px}
 .sf-daily-layout .sf-daily-source{font-size:13px}
 .sf-daily-layout h2{font-size:19px;line-height:1.4;margin:18px 0 8px;padding:9px 12px;background:#f8eaf1;border-radius:7px;color:#573047}
 .sf-daily-layout .sf-daily-spec{width:100%;border-collapse:collapse;table-layout:fixed;font-size:14px;margin:8px 0}
 .sf-daily-layout .sf-daily-spec th,.sf-daily-layout .sf-daily-spec td{padding:7px 8px;vertical-align:top;text-align:left;overflow-wrap:anywhere;border:1px solid #eadbe2}
 .sf-daily-layout .sf-daily-spec th{width:33%;background:#faf2f6;font-weight:600}
 .sf-daily-layout .sf-daily-related{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:8px 0}
 .sf-daily-layout .sf-daily-card{border:1px solid #eadbe2;border-radius:10px;padding:6px;display:flex;flex-direction:column;gap:5px;text-decoration:none;color:#473242;font-size:12px;overflow-wrap:anywhere}
 .sf-daily-layout .sf-daily-card img{aspect-ratio:1;width:100%;object-fit:contain}
 .sf-daily-layout .sf-daily-card small{color:#8c3e61;margin-top:auto}
 .sf-daily-layout .sf-daily-browse{font-size:14px}
 @media(max-width:480px){.sf-daily-layout .sf-daily-hero img{max-height:240px}.sf-daily-layout .sf-daily-card{padding:4px}.sf-daily-layout .sf-daily-shop{padding:9px}}
 </style>';
},30);
