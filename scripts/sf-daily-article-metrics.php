<?php
/**
 * Plugin Name: Sanrio daily article aggregate signals
 * Description: Private article/day counters, only for managed daily posts.
 * Version: 1.0.0
 */
defined('ABSPATH') || exit;
const SFAM_PREFIX='sfam1_';
const SFAM_MAX=10000;
const SFAM_KEEP_DAYS=42;
function sfam_day(int $time=0):string{return gmdate('Y-m-d',($time?:time())+32400);}
function sfam_managed($p):bool {
 return $p&&($p->post_type??'')==='post'&&($p->post_status??'')==='publish'
  &&preg_match('/^sf-daily-product-[a-f0-9]{20}$/D',(string)$p->post_name)===1
  &&str_contains((string)$p->post_content,'<!-- sf-daily-sanrio-pipeline:v1 -->')
  &&str_contains((string)$p->post_content,'<!-- sf-daily-layout:v2 -->')
  &&preg_match('/<!-- source-code:(?:sanrio|thank-you-mart|gourmandise):[a-zA-Z0-9_-]+ -->/',(string)$p->post_content)===1;
}
function sfam_token($p):string{return hash_hmac('sha256','sanrio-article-metrics:v1:'.(int)$p->ID.':'.$p->post_name,wp_salt('nonce'));}
function sfam_key(string $day,int $id,string $kind):string{
 if(!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$day)||$id<1||!in_array($kind,['v','a','r'],true))throw new InvalidArgumentException('Invalid aggregate key');
 return SFAM_PREFIX.$day.'_'.(string)$id.'_'.$kind;
}
function sfam_payload($request):?array{
 // Article-only stable authentication prevents arbitrary counters. It is NOT
 // an individual identifier, not a visitor token, and not proof of humanity.
 if($request->get_method()!=='POST'||strlen((string)$request->get_body())>256||($request->get_header('origin')??'')!=='https://sanrio-fan.site')return null;
 $site=(string)$request->get_header('sec-fetch-site');
 if($site!==''&&$site!=='same-origin')return null;
 if($request->get_header('sec-gpc')==='1'||$request->get_header('dnt')==='1')return null;
 $d=$request->get_json_params();
 if(!is_array($d)||count($d)!==5||!is_int($d['id']??null)||$d['id']<1||!is_string($d['token']??null)||!preg_match('/^[a-f0-9]{64}$/D',$d['token']))return null;
 foreach(['v','a','r'] as $k)if(!is_int($d[$k]??null)||!in_array($d[$k],[0,1],true))return null;
 if(!$d['v']&&!$d['a']&&!$d['r']||$d['a']&&$d['r'])return null;
 $p=get_post($d['id']);
 if(!sfam_managed($p)||!hash_equals(sfam_token($p),$d['token']))return null;
 return ['id'=>$d['id'],'v'=>$d['v'],'a'=>$d['a'],'r'=>$d['r']];
}
function sfam_count($request){
 $d=sfam_payload($request);if(!$d)return new WP_Error('sfam_invalid','Invalid aggregate request',['status'=>400]);
 $today=sfam_day();$values=[];$keys=[];
 foreach(['v','a','r'] as $k)if($d[$k]){$values[]="(%s,'1','no')";$keys[]=sfam_key($today,$d['id'],$k);}
 global $wpdb;
 // Atomic saturated counters, autoload disabled. No visitor identifiers,
 // request details, raw URLs, IPs, cookies, or per-event logs are retained.
 $sql="INSERT INTO {$wpdb->options} (option_name,option_value,autoload) VALUES ".implode(',',$values)." ON DUPLICATE KEY UPDATE option_value=LEAST(".SFAM_MAX.",CAST(option_value AS UNSIGNED)+1),autoload='no'";
 if($wpdb->query($wpdb->prepare($sql,...$keys))===false)return new WP_Error('sfam_write','Aggregate unavailable',['status'=>503]);
 add_option('sfam1_started',$today,'','no');
 $r=new WP_REST_Response(null,204);$r->header('Cache-Control','no-store');return $r;
}
function sfam_aggregate(array $data,string $from,string $to):array{
 $by=[];
 foreach($data as $row){
  if(!is_array($row)||!preg_match('/^sfam1_(\d{4}-\d{2}-\d{2})_([1-9]\d{0,10})_([var])$/D',(string)($row['option_name']??''),$m)||$m[1]<$from||$m[1]>$to)continue;
  $count=$row['option_value']??null;if(!is_string($count)&&!is_int($count)||!preg_match('/^\d{1,5}$/D',(string)$count)||(int)$count>SFAM_MAX)continue;
  $id=(int)$m[2];$by[$id]??=['views'=>0,'amazon'=>0,'rakuten'=>0,'days'=>[],'saturated'=>false,'partial'=>false];
  $kind=['v'=>'views','a'=>'amazon','r'=>'rakuten'][$m[3]];
  $by[$id][$kind]+=(int)$count;$by[$id]['days'][$m[1]][$kind]=(int)$count;
  if((int)$count>=SFAM_MAX)$by[$id]['saturated']=true;
 }
 foreach($by as &$item){
  // Lost delivery, navigation across midnight, repeated bots, or malformed
  // counts can break the one-per-store-per-document relation. Do not rank them.
  foreach($item['days'] as $slots)if(($slots['amazon']??0)>($slots['views']??0)||($slots['rakuten']??0)>($slots['views']??0))$item['partial']=true;
  $item['days']=count(array_filter($item['days'],static fn($s)=>($s['views']??0)>0));
 }unset($item);
 return $by;
}
function sfam_summary(){
 global $wpdb;$now=time();$to=sfam_day($now-86400);$from=sfam_day($now-28*86400);
 $started=(string)get_option('sfam1_started','');if(!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$started)||$started>sfam_day($now))$started='';
 // Only our dedicated option-name range and no other WordPress settings.
 $cut=sfam_day($now-SFAM_KEEP_DAYS*86400);
 $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->options} WHERE option_name >= %s AND option_name < %s",SFAM_PREFIX.'0000-00-00_',SFAM_PREFIX.$cut.'_'));
 $rows=$wpdb->get_results($wpdb->prepare("SELECT option_name,option_value FROM {$wpdb->options} WHERE option_name >= %s AND option_name < %s ORDER BY option_name LIMIT 20001",SFAM_PREFIX.$from.'_',SFAM_PREFIX.sfam_day($now).'_'),ARRAY_A);
 if(!is_array($rows)||count($rows)>20000)return new WP_Error('sfam_read','Aggregate unavailable',['status'=>503]);
 $entries=[];
 foreach(sfam_aggregate($rows,$from,$to) as $id=>$x){
  $p=get_post($id);if(!sfam_managed($p))continue;
  $link=(string)get_permalink($p);if($link!=='https://sanrio-fan.site/'.$p->post_name.'/')continue;
  $title=mb_substr(wp_strip_all_tags((string)$p->post_title),0,300);
  $entries[]=['url'=>$link,'title'=>$title]+$x;
 }
 usort($entries,static fn($a,$b)=>$b['views']<=>$a['views']?:strcmp($a['url'],$b['url']));
 // Limit the private feed size; any excessive result is incomplete, not zero.
 $truncated=count($entries)>350;
 $r=new WP_REST_Response(['ok'=>true,'source'=>'first_party_interaction_v1','site'=>'https://sanrio-fan.site/','state'=>$truncated?'incomplete':($entries?'available':($started?'no_completed_signals':'not_yet_measured')),
  'from'=>$from,'to'=>$to,'started'=>$started,'checkedAt'=>gmdate('c',$now),'rows'=>array_slice($entries,0,350)],200);
 $r->header('Cache-Control','no-store, private');return $r;
}
add_action('rest_api_init',static function(){
 register_rest_route('sf-metrics/v1','/count',['methods'=>'POST','permission_callback'=>'__return_true','callback'=>'sfam_count']);
 register_rest_route('sf-metrics/v1','/summary',['methods'=>'GET','permission_callback'=>static fn()=>current_user_can('edit_others_posts')||current_user_can('manage_options'),'callback'=>'sfam_summary']);
});
function sfam_script(string $endpoint,int $id,string $token):string {
 $config=wp_json_encode(['endpoint'=>$endpoint,'id'=>$id,'token'=>$token],JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT);
 return '<script id="sf-daily-article-metrics-v1">(function(cfg){'.<<<'JS'
"use strict";
if(window.top!==window||navigator.webdriver||navigator.globalPrivacyControl===true||navigator.doNotTrack==="1"||navigator.doNotTrack==="yes"||window.doNotTrack==="1")return;
let viewed=false,a=false,r=false;
const inputEvents=["pointerdown","touchstart","wheel","keydown"];
function record(kind){
 if(document.visibilityState!=="visible")return;
 const view=viewed?0:1,am=kind==="a"&&!a?1:0,rk=kind==="r"&&!r?1:0;
 if(!view&&!am&&!rk)return;
 viewed=true;if(view)for(const ev of inputEvents)document.removeEventListener(ev,signal);if(am)a=true;if(rk)r=true;
 // No retry, storage, identifiers, cookies or outbound-link URL collection.
 // A lost request undercounts; it cannot trigger duplicate client counts.
 try{fetch(cfg.endpoint,{method:"POST",credentials:"omit",referrerPolicy:"no-referrer",keepalive:true,headers:{"Content-Type":"application/json"},body:JSON.stringify({id:cfg.id,token:cfg.token,v:view,a:am,r:rk})}).catch(()=>{});}catch(_){}
}
function signal(e){if(e.isTrusted)record("");}
function clicked(e){
 if(!e.isTrusted||e.defaultPrevented)return;
 const el=e.target&&e.target.closest?e.target.closest("a[rel~='sponsored']"):null;
 if(!el||!el.closest(".sf-daily-layout"))return;
 try{const u=new URL(el.href);if(u.protocol!=="https:"||u.username||u.password||u.port)return;
  if(["www.amazon.co.jp","amazon.co.jp","m.amazon.co.jp","amzn.to","amzn.asia","link.amazon","a.co"].includes(u.hostname))record("a");
  else if(["hb.afl.rakuten.co.jp","hbb.afl.rakuten.co.jp","a.r10.to","r10.to","item.rakuten.co.jp"].includes(u.hostname))record("r");
 }catch(_){}
}
for(const ev of inputEvents)document.addEventListener(ev,signal,{passive:true});
document.addEventListener("click",clicked,{passive:true});
document.addEventListener("auxclick",e=>{if(e.button===1)clicked(e);},{passive:true});
JS
 .'})('.$config.');</script>';
}
add_action('wp_footer',static function(){
 if(!is_singular('post')||is_user_logged_in())return;
 $p=get_post();if(!sfam_managed($p))return;
 // Only this managed article layout; never affect home/catalog/other posts.
 $endpoint=rest_url('sf-metrics/v1/count');
 if(!is_string($endpoint)||$endpoint!=='https://sanrio-fan.site/wp-json/sf-metrics/v1/count')return;
 echo sfam_script($endpoint,(int)$p->ID,sfam_token($p));
},40);
