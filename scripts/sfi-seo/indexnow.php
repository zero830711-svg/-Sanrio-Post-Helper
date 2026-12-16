<?php
// Own only automated submissions for the managed posts. Do not persist or log keys.
if (!defined('ABSPATH') || !defined('SFI_SEO_RELEASE')) return;
final class SFI_IndexNow {
    const EVENT = 'sfi_seo_indexnow_v1';
    const OPTION = 'seopress_instant_indexing_option_name';
    const REPLAY = 'sfi_seo_first_7909_v1';
    static function managed($p) {
        return $p && in_array($p->post_type,['page','post'],true) &&
            (SFI_SEO_ALL || $p->ID===7909) && function_exists('seopress_instant_indexing_fn') &&
            function_exists('seopress_instant_indexing_get_api_key') && function_exists('seopress_get_toggle_option') &&
            seopress_get_toggle_option('instant-indexing')==='1' &&
            (get_option(self::OPTION)['seopress_instant_indexing_automate_submission']??'')==='1';
    }
    static function eligible($p) {
        return self::managed($p) && $p->post_status==='publish' && !$p->post_password &&
            (int)get_option('blog_public')===1 && !get_post_meta($p->ID,'_seopress_robots_index',true) &&
            is_post_publicly_viewable($p) && !wp_is_post_revision($p->ID) && !wp_is_post_autosave($p->ID);
    }
    static function route($new,$old,$p) {
        // The native plugin continues to handle unmanaged events, including deletes.
        if ($new!=='publish' || !self::managed($p)) {
            seopress_instant_indexing_on_post_publish($new,$old,$p);
            return;
        }
        if (self::eligible($p)) self::schedule($p->ID,0,75);
    }
    static function register() {
        if (!function_exists('seopress_instant_indexing_on_post_publish') ||
            !function_exists('seopress_instant_indexing_get_api_key')) return;
        if (remove_action('transition_post_status','seopress_instant_indexing_on_post_publish',10)) {
            add_action('transition_post_status',[__CLASS__,'route'],10,3);
        }
    }
    static function schedule($id,$attempt,$delay) {
        if (wp_next_scheduled(self::EVENT,[$id,$attempt])) return;
        $ok=wp_schedule_single_event(time()+$delay,self::EVENT,[$id,$attempt],true);
        if (is_wp_error($ok) || !$ok) self::note($id,'schedule_error',0,$attempt);
    }
    static function note($id,$state,$code,$attempt) {
        $lines=(array)get_option('sfi_seo_results',[]);
        $lines[]=['at'=>time(),'id'=>(int)$id,'state'=>$state,'http'=>(int)$code,'attempt'=>(int)$attempt];
        update_option('sfi_seo_results',array_slice($lines,-100),false);
        return end($lines);
    }
    static function key_ok() {
        $opts=get_option(self::OPTION);
        $key=seopress_instant_indexing_get_api_key($opts['seopress_instant_indexing_bing_api_key']??'');
        if (!$key) return false;
        $cache='sfi_verified_'.hash('sha256',$key);
        if (get_transient($cache)) return true;
        $response=wp_safe_remote_get('https://sanrio-fan.site/'.$key.'.txt',
            ['timeout'=>10,'redirection'=>0,'limit_response_size'=>512]);
        if ((int)wp_remote_retrieve_response_code($response)!==200 ||
            !hash_equals($key,trim(wp_remote_retrieve_body($response)))) return false;
        set_transient($cache,1,21600);
        return true;
    }
    static function public_page($url) {
        if (!preg_match('~^https://sanrio-fan\.site/[^?#\s]+$~D',$url) && $url!=='https://sanrio-fan.site/') return 422;
        $response=wp_safe_remote_get($url,['timeout'=>16,'redirection'=>0,'limit_response_size'=>1048576]);
        $code=(int)wp_remote_retrieve_response_code($response);
        if ($code!==200) return $code;
        if (stripos((string)wp_remote_retrieve_header($response,'x-robots-tag'),'noindex')!==false) return 422;
        $html=wp_remote_retrieve_body($response);
        if (stripos($html,'</head>')===false || !class_exists('WP_HTML_Tag_Processor')) return 422;
        $tags=new WP_HTML_Tag_Processor(substr($html,0,stripos($html,'</head>')));
        $see=false;
        while ($tags->next_tag()) {
            if ($tags->get_tag()==='LINK' && strtolower((string)$tags->get_attribute('rel'))==='canonical') {
                if ((string)$tags->get_attribute('href')!==$url) return 422;
                $see=true;
            }
            if ($tags->get_tag()==='META' && in_array(strtolower((string)$tags->get_attribute('name')),['robots','bingbot'],true) &&
                preg_match('/\b(noindex|none)\b/i',(string)$tags->get_attribute('content'))) return 422;
        }
        return $see ? 200 : 422;
    }
    static function native($id,$url) {
        // Scope the override to this API call; leave admin settings and Google untouched.
        $select=static function($options) { $options['engines']=['bing'=>'1']; return $options; };
        $code=0;
        $capture=static function($response,$context,$class,$args,$endpoint) use (&$code) {
            if ($context==='response' && rtrim($endpoint,'/')==='https://api.indexnow.org/indexnow')
                $code=(int)wp_remote_retrieve_response_code($response);
        };
        add_filter('option_'.self::OPTION,$select,PHP_INT_MAX);
        add_action('http_api_debug',$capture,10,5);
        try { seopress_instant_indexing_fn(false,$url,$id); }
        finally {
            remove_action('http_api_debug',$capture,10);
            remove_filter('option_'.self::OPTION,$select,PHP_INT_MAX);
        }
        $log=get_option('seopress_instant_indexing_log_option_name');
        if (!$code && ($log['log']['urls']??[])===[$url]) $code=(int)($log['bing']['response']['code']??0);
        return $code;
    }
    static function run($id,$attempt=0,$pilot=false) {
        $p=get_post($id);
        if (!self::eligible($p)) return self::note($id,'ineligible',0,$attempt);
        $url=get_permalink($p);
        // The separate IndexNow plugin is inactive as a sender. Fail closed if enabled later.
        if (get_option('indexnow-auto_submission_enabled')==='1' && get_option('indexnow-is_valid_api_key')==='1')
            return self::note($id,'sender_conflict',0,$attempt);
        $key='sfi_sent_'.md5($url);
        $sig=hash('sha256',serialize([$p->post_title,$p->post_content,$p->post_excerpt,get_post_meta($id,'_seopress_titles_desc',true)]));
        $last=get_transient($key);
        if ($last && $last['sig']===$sig) return self::note($id,'duplicate',0,$attempt);
        if ($last && time()-$last['at']<900) {
            if (!$pilot) self::schedule($id,$attempt,$last['at']+915-time());
            return self::note($id,'deferred',0,$attempt);
        }
        $lock='sfi_seo_indexnow_worker';
        if ((int)get_option($lock,0)<time()-120) delete_option($lock);
        if (!add_option($lock,time(),'',false)) {
            if (!$pilot) self::schedule($id,$attempt,150);
            return self::note($id,'busy',0,$attempt);
        }
        $state='precheck';$code=0;
        try {
            if (self::key_ok() && ($code=self::public_page($url))===200) {
                $state='sent';
                if ($pilot && !add_option(self::REPLAY,time(),'',false)) return self::note($id,'pilot_already_run',0,$attempt);
                $code=self::native($id,$url);
                if (in_array($code,[200,202],true)) {
                    set_transient($key,['sig'=>$sig,'at'=>time()],604800);
                    return self::note($id,'accepted',$code,$attempt);
                }
            }
        } catch (Throwable $e) { $code=0; }
        finally { delete_option($lock); }
        if (!$pilot && $attempt<3 && ($code===0 || $code===408 || $code===429 || $code>=500)) {
            self::schedule($id,$attempt+1,[300,1800,7200][$attempt]);
            return self::note($id,$state.'_retry',$code,$attempt);
        }
        return self::note($id,$state.'_failed',$code,$attempt);
    }
    static function pilot() {
        if (get_permalink(7909)!=='https://sanrio-fan.site/sanrio-chimapote-plush-shop-3/') return new WP_Error('scope','Scope mismatch',['status'=>409]);
        return rest_ensure_response(self::run(7909,0,true));
    }
}
add_action('init',['SFI_IndexNow','register'],50);
add_action(SFI_IndexNow::EVENT,['SFI_IndexNow','run'],10,2);
if (!SFI_SEO_ALL) add_action('rest_api_init',static function(){
    register_rest_route('sfi-seo/v1','/index-pilot',[
        'methods'=>'POST','callback'=>['SFI_IndexNow','pilot'],
        'permission_callback'=>static function(){return current_user_can('manage_options');}
    ]);
});
