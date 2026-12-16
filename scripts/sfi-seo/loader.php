<?php
/**
 * Plugin Name: SFI metadata safeguards
 * Description: Owner-controlled pilot. Keep the original theme, media, content, and affiliate URLs unchanged.
 */
if (!defined('ABSPATH') || !function_exists('add_action') || PHP_VERSION_ID < 70400) return;
if (rtrim((string)get_option('home'), '/') !== 'https://sanrio-fan.site') return;
const SFI_SEO_RELEASE = 'canary-05';
const SFI_SEO_IDS = [7909,7907,806,821,3100,3386,3615,7634,7632,7631,7633];
const SFI_SEO_ALL = false;
function sfi_seo_enabled($feature) {
    if ($feature==='sitemap') return defined('SEOPRESS_VERSION');
    if ($feature !== 'cocoon' || !defined('SEOPRESS_VERSION')) return false;
    if (is_category()) return !is_paged() && (int)get_queried_object_id()===188;
    if (is_home()) $id=(int)get_option('page_for_posts');
    elseif (is_singular(['post','page'])) $id=(int)get_queried_object_id();
    else return false;
    return $id > 0 && (SFI_SEO_ALL || in_array($id,SFI_SEO_IDS,true));
}
function sfi_seo_snapshot() {
    $opts=get_option('seopress_instant_indexing_option_name',[]);
    $key=($opts['seopress_instant_indexing_bing_api_key'] ?? '');
    $isValid=function_exists('seopress_instant_indexing_get_api_key') && seopress_instant_indexing_get_api_key($key)!=='';
    $state=[
        'release'=>SFI_SEO_RELEASE,
        'seo_enabled'=>function_exists('seopress_get_toggle_option') && seopress_get_toggle_option('instant-indexing')==='1',
        'seo_auto'=>($opts['seopress_instant_indexing_automate_submission']??'')==='1',
        'seo_bing_selected'=>($opts['engines']['bing']??'')==='1',
        'seo_valid_key'=>$isValid,
        'official_auto'=>get_option('indexnow-auto_submission_enabled')==='1',
        'official_valid'=>get_option('indexnow-is_valid_api_key')==='1',
        'official_retry_cron'=>(bool)wp_next_scheduled('indexnow_process_retry_queue'),
        'targeted_cache'=>has_action('litespeed_purge_post')!==false
    ];
    // The official REST allSubmissions endpoint also prunes old logs; read only aggregate counts here.
    global $wpdb;
    foreach (['retry_queue','passed_submissions','failed_submissions'] as $name) {
        $table=$wpdb->prefix.'indexnow_'.$name;
        if (preg_match('/^[a-zA-Z0-9_]+$/D',$table) && $wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s',$wpdb->esc_like($table)))===$table) {
            $where=$name==='retry_queue'?'':' WHERE submission_date > '.(time()-172800);
            $state[$name]=(int)$wpdb->get_var("SELECT COUNT(*) FROM $table".$where);
        }
    }
    $recent=(array)get_option('sfi_seo_results',[]);
    $tail=end($recent);
    $state['recent_count']=count($recent);
    $state['latest_http']=(int)($tail['http']??0);
    $state['latest_at']=(int)($tail['at']??0);
    $state['accepted_48h']=0;$state['errors_48h']=0;$state['retry_48h']=0;
    foreach ($recent as $line) {
        if (($line['at']??0)<time()-172800) continue;
        if ($line['state']==='accepted') $state['accepted_48h']++;
        if (preg_match('/failed|conflict|error/',$line['state'])) $state['errors_48h']++;
        if (strpos($line['state'],'_retry')!==false) $state['retry_48h']++;
    }
    return $state;
}
add_action('rest_api_init',static function () {
    $guard=static function(){return current_user_can('manage_options');};
    register_rest_route('sfi-seo/v1','/health',[
        'methods'=>'GET','permission_callback'=>$guard,
        'callback'=>static function() {return rest_ensure_response(sfi_seo_snapshot());}
    ]);
    register_rest_route('sfi-seo/v1','/pilot-purge',[
        'methods'=>'POST','permission_callback'=>$guard,
        'callback'=>static function() {
            if (!has_action('litespeed_purge_post')) return new WP_Error('no_cache_api','No targeted purge provider',['status'=>409]);
            $ids=[821,3100,3386,3615,7634,7632,7631,7633];
            foreach ($ids as $id) do_action('litespeed_purge_post',$id);
            if (has_action('litespeed_purge_url')!==false) {
                do_action('litespeed_purge_url','https://sanrio-fan.site/category/shopping-products/');
                do_action('litespeed_purge_url','https://sanrio-fan.site/sitemaps.xml');
                $ids[]=188;
            }
            return rest_ensure_response(['requested'=>$ids]);
        }
    ]);
});
