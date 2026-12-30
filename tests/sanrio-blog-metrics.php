<?php
declare(strict_types=1);
define('ABSPATH','test');
define('ARRAY_A','ARRAY_A');
$hooks=[];
function add_action($name,$cb,$priority=10){global $hooks;$hooks[$name][]=$cb;}
function wp_salt($kind){return 'unit-test-salt';}
function wp_json_encode($data,$flags=0){return json_encode($data,$flags|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);}
function get_post($id){return (object)['ID'=>$id,'post_type'=>'post','post_status'=>$id===1?'publish':'draft','post_name'=>'sf-daily-product-aabbccddeeff00112233','post_content'=>'<!-- sf-daily-sanrio-pipeline:v1 --><!-- sf-daily-layout:v2 --><p>商品</p><!-- source-code:sanrio:item -->','post_title'=>'ハローキティ ポーチ'];}
function add_option(...$args){}
class WP_Error {public function __construct(public $code,public $message,public $data){}}
class WP_REST_Response {public array $headers=[];public function __construct(public $data,public $status){}public function header($k,$v){$this->headers[$k]=$v;}}
class Db {public $options='wp_options';public $prepared;public function prepare($sql,...$args){$this->prepared=[$sql,$args];return $sql;}public function query($sql){return 1;}}
class Req {
 public function __construct(public array $body,public array $headers=['origin'=>'https://sanrio-fan.site','sec-fetch-site'=>'same-origin'],public string $method='POST'){}
 public function get_method(){return $this->method;}
 public function get_body(){return json_encode($this->body);}
 public function get_header($name){return $this->headers[$name]??null;}
 public function get_json_params(){return $this->body;}
}
require __DIR__.'/../scripts/sf-daily-article-metrics.php';
if(($argv[1]??'')==='--script'){echo sfam_script('https://sanrio-fan.site/wp-json/sf-metrics/v1/count',1,sfam_token(get_post(1)));exit;}
function check(bool $v,string $message):void {if(!$v)throw new RuntimeException($message);}
$p=get_post(1);$good=['id'=>1,'token'=>sfam_token($p),'v'=>1,'a'=>0,'r'=>1];
check(sfam_managed($p)&&!sfam_managed(get_post(2)),'Nonpublished article accepted');
check(!sfam_managed((object)array_replace((array)$p,['post_name'=>'ordinary-article'])),'Unscoped article accepted');
check(sfam_payload(new Req($good))===['id'=>1,'v'=>1,'a'=>0,'r'=>1],'Good payload rejected');
foreach([
 new Req($good,['origin'=>'https://example.test']),
 new Req($good,[]),
 new Req($good,['origin'=>'https://sanrio-fan.site','sec-fetch-site'=>'cross-site']),
 new Req($good,['origin'=>'https://sanrio-fan.site','sec-gpc'=>'1']),
 new Req($good,['origin'=>'https://sanrio-fan.site','dnt'=>'1']),
 new Req($good,method:'GET'),
 new Req(array_replace($good,['token'=>str_repeat('a',64)])),
 new Req(array_replace($good,['id'=>2])),
 new Req(array_replace($good,['a'=>1])),
 new Req(array_replace($good,['v'=>10])),
 new Req($good+['ip'=>'secret']),
 new Req(array_replace($good,['id'=>'1'])),
] as $bad)check(sfam_payload($bad)===null,'Invalid event accepted');
$wpdb=new Db();$r=sfam_count(new Req($good));
check($r->status===204&&$r->data===null,'Count did not produce empty status');
check(str_contains($wpdb->prepared[0],"autoload='no'")&&str_contains($wpdb->prepared[0],'LEAST(10000')&&!str_contains($wpdb->prepared[0],$good['token']),'Aggregate is not capped/non-autoload or retained token');
check($wpdb->prepared[1]===[sfam_key(sfam_day(),1,'v'),sfam_key(sfam_day(),1,'r')],'Nonaggregate values retained');
$rows=[
 ['option_name'=>'sfam1_2026-12-01_1_v','option_value'=>'20'],
 ['option_name'=>'sfam1_2026-12-01_1_a','option_value'=>'5'],
 ['option_name'=>'sfam1_2026-12-01_1_r','option_value'=>'0'],
 ['option_name'=>'sfam1_2026-12-02_1_v','option_value'=>'10'],
 ['option_name'=>'sfam1_2026-12-02_1_r','option_value'=>'2'],
 ['option_name'=>'sfam1_2026-12-01_2_a','option_value'=>'5'],
 ['option_name'=>'sfam1_2026-12-01_3_v','option_value'=>'10000'],
 ['option_name'=>'sfam1_2026-12-30_1_v','option_value'=>'999'],
 ['option_name'=>'other_2026-12-01_1_v','option_value'=>'50'],
];
$a=sfam_aggregate($rows,'2026-12-01','2026-12-29');
check($a[1]===['views'=>30,'amazon'=>5,'rakuten'=>2,'days'=>2,'saturated'=>false,'partial'=>false],'Wrong aggregate');
check($a[2]['partial']===true&&$a[3]['saturated']===true,'Missing delivery/cap status');
check(!isset($a[4]),'Unknown counter fabricated');
$script=sfam_script('https://sanrio-fan.site/wp-json/sf-metrics/v1/count',1,$good['token']);
check(strlen($script)<2600&&str_contains($script,'credentials:"omit"')&&str_contains($script,'e.isTrusted')&&!str_contains($script,'gtag(')&&!str_contains($script,'localStorage'),'Script is too large or duplicate tracking/identity data');
echo "Scoped article permission, origin/signature/body, atomic capped aggregate, partial/capped statuses, and privacy-safe JS verified.\n";
