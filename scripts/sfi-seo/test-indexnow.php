<?php
define('ABSPATH','test');define('SFI_SEO_RELEASE','test');define('SFI_SEO_INDEXNOW',true);
$settings=['seopress_instant_indexing_option_name'=>['seopress_instant_indexing_automate_submission'=>'1','seopress_instant_indexing_bing_api_key'=>'nosecret'],'blog_public'=>1];
$filters=[];$events=[];$state=[];$requests=0;$response=200;$meta='one';$canonical=true;
function get_option($name,$d=null){global $settings,$filters;$v=$settings[$name]??$d;return isset($filters['option_'.$name])?$filters['option_'.$name]($v):$v;}
function add_option($key,$v,...$extra){global $settings;if(isset($settings[$key]))return false;$settings[$key]=$v;return true;}
function delete_option($key){global $settings;unset($settings[$key]);}
function update_option($key,$v,...$extra){global $settings;$settings[$key]=$v;}
function get_transient($k){global $state;return $state[$k]??false;}
function set_transient($k,$v,$ttl){global $state;$state[$k]=$v;}
function add_action(...$args){}function remove_action(...$args){return true;}
function add_filter($key,$func,$p){global $filters;$filters[$key]=$func;}function remove_filter($key,...$args){global $filters;unset($filters[$key]);}
function wp_next_scheduled($name,$args){global $events;return isset($events[serialize($args)]);}
function wp_schedule_single_event($time,$name,$args,$err){global $events;$events[serialize($args)]=$time;return true;}
function is_wp_error($a){return false;}
function get_post($id){return (object)['ID'=>$id,'post_type'=>'post','post_status'=>'publish','post_password'=>'','post_content'=>'text','post_title'=>'title','post_excerpt'=>''];}
function get_post_meta($id,$k,$single){global $meta;return $k==='_seopress_titles_desc'?$meta:'';}
function wp_is_post_revision(){return false;}function wp_is_post_autosave(){return false;}function is_post_publicly_viewable(){return true;}
function get_permalink($id){return 'https://sanrio-fan.site/valid/';}
function seopress_get_toggle_option(){return '1';}
function seopress_instant_indexing_get_api_key($v){return $v;}
function wp_safe_remote_get($url,...$args){return substr($url,-4)==='.txt'?'nosecret':'<head></head>';}
function wp_remote_retrieve_response_code($r){return 200;}function wp_remote_retrieve_header($r,$h){return '';}function wp_remote_retrieve_body($r){return $r;}
class WP_HTML_Tag_Processor{private $n=0;function next_tag(){return $this->n++===0;}function get_tag(){return 'LINK';}function get_attribute($name){global $canonical;return $name==='rel'?'canonical':($canonical?get_permalink(7909):'wrong');}}
function seopress_instant_indexing_fn($manual,$url,$id){
 global $requests,$response;
 ensure(!$manual && get_option(SFI_IndexNow::OPTION)['engines']===['bing'=>'1']);
 ++$requests;
 update_option('seopress_instant_indexing_log_option_name',['log'=>['urls'=>[$url]],'bing'=>['response'=>['code'=>$response]]]);
}
function ensure($ok){if(!$ok)throw new Exception('failed invariant');}
require __DIR__.'/indexnow.php';
$p=get_post(7909);
$p->post_name='valid';$p->post_parent=0;
SFI_IndexNow::changed(7909,$p,true,$p);ensure(!$events);
SFI_IndexNow::changed(7909,$p,false,null);SFI_IndexNow::changed(7909,$p,false,null);
$edited=clone $p;$edited->post_content='changed';
SFI_IndexNow::changed(7909,$edited,true,$p);
ensure(count($events)===1 && !$requests);
ensure(SFI_IndexNow::run(7909)['state']==='accepted' && $requests===1 && !$filters);
ensure(SFI_IndexNow::run(7909)['state']==='duplicate' && $requests===1);
$meta='two';ensure(SFI_IndexNow::run(7909)['state']==='deferred');
$state=[];$canonical=false;
ensure(SFI_IndexNow::run(7909)['state']==='precheck_failed' && $requests===1);
$canonical=true;$response=429;
ensure(SFI_IndexNow::run(7909)['state']==='sent_retry' && count($events)===2);
$response=503;ensure(SFI_IndexNow::run(7909,3)['state']==='sent_failed');
$response=202;ensure(SFI_IndexNow::run(7909,2)['state']==='accepted' && !$filters);
$settings['indexnow-auto_submission_enabled']='1';$settings['indexnow-is_valid_api_key']='1';
ensure(SFI_IndexNow::run(7909)['state']==='sender_conflict' && $requests===4);
$p->post_password='protected';ensure(!SFI_IndexNow::eligible($p));$d=get_post(1234);$d->post_type='page';ensure(SFI_IndexNow::eligible($d));$d->post_status='draft';ensure(!SFI_IndexNow::eligible($d));
echo "IndexNow 10 safeguards OK\n";
