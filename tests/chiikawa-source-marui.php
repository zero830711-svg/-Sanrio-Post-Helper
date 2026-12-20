<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';
function marui_check(bool $condition,string $why):void{if(!$condition)throw new RuntimeException($why);}
$fixture=['store_article_seq'=>'146259','title'=>'ちいかわ POP UP STORE','store_article_class'=>'01','web_post_flag'=>'1','article_list_hide_flag'=>'0','pln_implmnttn_st_date'=>'20261211','pln_implmnttn_ed_date'=>'20270110','start_date'=>'20261214','end_date'=>'20270110','main_img'=>'/contents2/storenews/078/6805a18de6909136ae1d33c3730bdacf_02_01.jpg'];
$json=json_encode(['store_article_list'=>['store_article'=>[$fixture,array_replace($fixture,['title'=>'別作品','store_article_seq'=>'555']),array_replace($fixture,['article_list_hide_flag'=>'1','store_article_seq'=>'777'])]]]);
$zone=new DateTimeZone('Asia/Tokyo');$now=new DateTimeImmutable('2026-12-20',$zone);
$list=chii_marui_rows($json,$now);
marui_check(count($list)===1 && $list[0]['dateFacts']===['event_start'=>'2026-12-11','event_end'=>'2027-01-10'],'Event window is independent of article dates and admission.');
$merged=chii_row('marui_events',$list[0]);
$info=chii_row('info',['url'=>'https://chiikawa-info.jp/p26/pus_mfmg/index.html','source'=>'ちいかわインフォ','title'=>'ちいかわ POP UP STORE マルイファミリー溝口','otaTopic'=>'chiikawa']);
marui_check($merged&&$info&&$merged['key']===$info['key'],'Same official event shares posting identity.');
marui_check(chii_marui_rows($json,new DateTimeImmutable('2027-01-11',$zone))===[],'Ended events excluded.');
marui_check(count($merged['item']['images']??[])===1&&!chii_extra_image('marui_events','https://www.0101.co.jp/other/logo.png'),'Exact venue media path only.');
if(!empty($argv[1])){
 $real=chii_marui_rows(file_get_contents($argv[1]),$now);
 marui_check(count($real)===1&&$real[0]['url']===$list[0]['url'],'Official observed feed matches the bounded fixture.');
}
echo "Marui venue fixture: passed\n";
