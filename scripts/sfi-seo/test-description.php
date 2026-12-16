<?php
define('ABSPATH','test');define('SFI_SEO_RELEASE','test');define('SFI_SEO_META',true);define('SEOPRESS_VERSION','10.4');
function add_action(...$args){}
function wp_strip_all_tags($v){return strip_tags($v);}
function is_post_publicly_viewable($p){return true;}function wp_is_post_revision(){return false;}function wp_is_post_autosave(){return false;}
function get_post_meta(){return '';}function wp_slash($v){return $v;}
function add_post_meta($id,$k,$v,$unique){global $meta; if(isset($meta[$id][$k]))return false; $meta[$id][$k]=$v;return true;}
function get_permalink($id){return 'https://sanrio-fan.site/item/';}
function metadata_exists($type,$id,$k){global $meta;return isset($meta[$id][$k]);}
function ensure($ok){if(!$ok)throw new Exception('assertion failed');}
require __DIR__.'/description.php';
$p=(object)['post_type'=>'page','post_name'=>'product-1234567812345678','post_password'=>'','post_status'=>'publish',
  'post_title'=>'あひるのペックル スリムペンケース(レトロ)｜サイズ・素材・購入先',
  'post_excerpt'=>'あひるのペックル スリムペンケース(レトロ)。サイズ：約幅20×奥行3.5×高さ7cm／素材・材質：PVC、ポリエステル／生産国：中国','post_content'=>''];
$meta=[];$field='_seopress_titles_desc';
SFI_Description::first_publish(91,$p,false,null);ensure(SFI_Description::valid($meta[91][$field]));
$meta[92][$field]='手作業の説明文';SFI_Description::first_publish(92,$p,false,null);ensure($meta[92][$field]==='手作業の説明文');
SFI_Description::first_publish(93,$p,true,$p);ensure(!isset($meta[93]));
$p->post_name='catalog';ensure(SFI_Description::candidate($p)==='');
$p->post_type='post';$p->post_title='ウサハナのぬいどりドールSS';$p->post_excerpt='';
$p->post_content='<p>ウサハナのぬいどりドールSSは、足元に土台をつけて立たせるタイプのドールです。</p><p>お出かけ先で写真を撮るときの置き方や、土台を含めた持ち運び方を写真とあわせて紹介します。</p>';
SFI_Description::first_publish(94,$p,true,(object)['post_status'=>'draft']);ensure(SFI_Description::valid($meta[94][$field]));
$p->post_title='English only';ensure(SFI_Description::candidate($p)==='');
$p->post_title='サンリオ';$p->post_content='<p>在庫あり。</p>';ensure(SFI_Description::candidate($p)==='');
echo "Product, new article, manual, updated, catalog, English, inadequate cases OK\n";
