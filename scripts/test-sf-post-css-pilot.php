<?php
// No WordPress or network required. Tests production branch behavior with synthetic CSS fixture hashes.
define('ABSPATH', __DIR__);
class WP_Post {public $ID;public $post_status='publish';public $post_type='post';public $post_name;}
function add_action(...$args) {}
function esc_url($url){return htmlspecialchars($url,ENT_QUOTES,'UTF-8');}
function is_admin(){return false;}
function is_feed(){return false;}
function is_preview(){return false;}
function is_user_logged_in(){return false;}
function is_singular($type){return $type==='post';}
function get_queried_object(){return $GLOBALS['sf_fixture_post'];}
function get_permalink($p){return 'https://sanrio-fan.site/'.$p->post_name.'/';}
require __DIR__.'/sf-post-css-pilot.php';
function check($cond,$name){if(!$cond){fwrite(STDERR,'FAIL '.$name.PHP_EOL);exit(1);} echo 'PASS '.$name.PHP_EOL;}
$id=9296;$p=new WP_Post;$p->ID=$id;$p->post_name=SF_POST_CSS_PILOT_TARGETS[$id];$GLOBALS['sf_fixture_post']=$p;
$_SERVER['REQUEST_METHOD']='GET';$_SERVER['REQUEST_URI']='/'.$p->post_name.'/';
check(sf_post_css_pilot_target()===$id,'target exact');
$_SERVER['REQUEST_URI']='/elsewhere/';check(sf_post_css_pilot_target()===0,'path mismatch hold');
$_SERVER['REQUEST_URI']='/'.$p->post_name.'/';$p->ID=9999;check(sf_post_css_pilot_target()===0,'unselected ID hold');$p->ID=$id;
$p->post_status='draft';check(sf_post_css_pilot_target()===0,'draft hold');$p->post_status='publish';
$pre='body{color:black}';$tail='.card{color:red}.card:hover{color:blue}';$rule='body::after{content:url(https://sanrio-fan.site/wp-content/themes/cocoon-master/lib/analytics/access.php?post_id='.$id.'&post_type=post&t=123)!important;visibility:hidden;position:absolute;bottom:0;right:0;width:1px;height:1px;overflow:hidden;display:inline!important}';
$url='https://sanrio-fan.site/wp-content'.SF_POST_CSS_PILOT_ASSET;
$head='<meta name="robots" content="index"><script src="theme.js"></script><style id="cocoon-style-inline-css">';$end='</style><style id="other">.card{padding:0}</style><link rel="canonical" href="https://sanrio-fan.site/'.$p->post_name.'/"></head><body><article><a href="https://example.test?foo=bar">Text</a><img src="pic.png"></article>';
$html=$head.$pre.$rule.$tail.$end;$link='<link rel="stylesheet" id="sf-cocoon-cache-css" href="'.$url.'" media="all">';
$prefix=hash('sha256',$pre);$suffix=hash('sha256',$tail);$size=strlen($tail);$apply=static function($h,$i=9296,$u=null,$p=null,$s=null,$n=null)use($url,$prefix,$suffix,$size){return sf_post_css_pilot_transform($h,$i,$u??$url,$p??$prefix,$s??$suffix,$n??$size);};
$expected=$head.$pre.$rule.'</style>'.$link.substr($end,8);$result=$apply($html);
check($result===$expected,'exact replacement, cascade location, analytics, metadata, body and JS unchanged');
check($apply($result)===$result,'idempotent');
check($apply($html,9999)===$html,'unknown post untouched');
check($apply($html,9379)===$html,'wrong analytics post ID untouched');
check($apply($html,9296,'https://other.example/style.css')===$html,'unknown asset URL untouched');
check($apply($html,9296,null,'bad')===$html,'prefix mismatch untouched');
check($apply($html,9296,null,null,'bad')===$html,'suffix mismatch untouched');
check($apply($html,9296,null,null,null,999)===$html,'size mismatch untouched');
$duplicate=$html.'<style id="cocoon-style-inline-css">another</style>';check($apply($duplicate)===$duplicate,'duplicate style untouched');
$changed=str_replace('post_type=post','post_type=page',$html);check($apply($changed)===$changed,'different analytics type untouched');
check(sf_post_css_pilot_transform($html,$id,$url)===$html,'production hashes reject fixture');
