<?php
/**
 * Sanrio public post CSS decompression/reuse pilot. Two explicit posts only.
 * Keep the article and all JS, assets, metadata, and page-specific CSS byte-identical.
 */
defined('ABSPATH') || exit;
const SF_POST_CSS_PILOT_ASSET = '/uploads/sf-catalog-assets/cocoon-a784ba69778ee35b721c201a51479dbe7cf25dbce912120ad3da28dc630063e0.css';
const SF_POST_CSS_PILOT_PREFIX = 'b3c8b9f6cb8adf0219b1d4d2c79aac0e42274f258ea0412b337b6187906a29d3';
const SF_POST_CSS_PILOT_SUFFIX = 'a784ba69778ee35b721c201a51479dbe7cf25dbce912120ad3da28dc630063e0';
const SF_POST_CSS_PILOT_SIZE = 244575;
const SF_POST_CSS_PILOT_TARGETS = [9296 => 'toptoy-hello-kitty-little-family', 9379 => 'sf-daily-product-f056fe85aabb2f30dfb0'];

function sf_post_css_pilot_target() {
 if (is_admin() || is_feed() || is_preview() || is_user_logged_in() || !is_singular('post') || (defined('REST_REQUEST') && REST_REQUEST)) return 0;
 if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') return 0;
 $p = get_queried_object();
 if (!($p instanceof WP_Post) || $p->post_status !== 'publish' || $p->post_type !== 'post') return 0;
 $id = (int)$p->ID;
 $slug = SF_POST_CSS_PILOT_TARGETS[$id] ?? null;
 if (!$slug || $p->post_name !== $slug) return 0;
 if (get_permalink($p) !== 'https://sanrio-fan.site/'.$slug.'/') return 0;
 if (parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) !== '/'.$slug.'/') return 0;
 return $id;
}

/* Pure exact substitution. Hash arguments exist only for offline fixture tests; the deployed caller passes constants. */
function sf_post_css_pilot_transform($html, $id, $asset_url, $prefix_hash = SF_POST_CSS_PILOT_PREFIX, $suffix_hash = SF_POST_CSS_PILOT_SUFFIX, $suffix_size = SF_POST_CSS_PILOT_SIZE) {
 if (!is_string($html) || !isset(SF_POST_CSS_PILOT_TARGETS[$id])) return $html;
 if (substr_count($html, '<style id="cocoon-style-inline-css">') !== 1 || strpos($html, 'sf-cocoon-cache-css') !== false) return $html;
 if ($asset_url !== 'https://sanrio-fan.site/wp-content'.SF_POST_CSS_PILOT_ASSET) return $html;
 $new = preg_replace_callback('~<style id="cocoon-style-inline-css">(.*?)</style>~s', static function($m) use($id,$asset_url,$prefix_hash,$suffix_hash,$suffix_size) {
  $css = $m[1];
  $analytics = '~body::after\{content:url\(https://sanrio-fan\.site/wp-content/themes/cocoon-master/lib/analytics/access\.php\?post_id='.(int)$id.'&post_type=post&t=[0-9]+\)!important;visibility:hidden;position:absolute;bottom:0;right:0;width:1px;height:1px;overflow:hidden;display:inline!important\}~';
  if (preg_match_all($analytics,$css,$rules,PREG_OFFSET_CAPTURE) !== 1) return $m[0];
  $rule=$rules[0][0];
  $start=$rule[1];$end=$start+strlen($rule[0]);
  $prefix=substr($css,0,$start);$suffix=substr($css,$end);
  if (strlen($suffix)!==$suffix_size || hash('sha256',$prefix)!==$prefix_hash || hash('sha256',$suffix)!==$suffix_hash) return $m[0];
  // Preserve the original inline prefix and page-specific analytics declaration, then link the exact shared CSS at the original cascade position.
  return '<style id="cocoon-style-inline-css">'.substr($css,0,$end).'</style><link rel="stylesheet" id="sf-cocoon-cache-css" href="'.esc_url($asset_url).'" media="all">';
 },$html,1);
 return is_string($new)?$new:$html;
}

add_action('template_redirect', static function() {
 $id=sf_post_css_pilot_target();
 if (!$id) return;
 $file=WP_CONTENT_DIR.SF_POST_CSS_PILOT_ASSET;
 if (!is_file($file)||!is_readable($file)||filesize($file)!==SF_POST_CSS_PILOT_SIZE||hash_file('sha256',$file)!==SF_POST_CSS_PILOT_SUFFIX) return;
 $url=content_url(SF_POST_CSS_PILOT_ASSET);
 if ($url!=='https://sanrio-fan.site/wp-content'.SF_POST_CSS_PILOT_ASSET) return;
 ob_start(static function($html) use($id,$url) {return sf_post_css_pilot_transform($html,$id,$url);});
},0);
