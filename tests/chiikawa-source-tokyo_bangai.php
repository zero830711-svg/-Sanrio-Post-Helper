<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';
function tokyo_bangai_check(bool $pass,string $msg):void{
 if(!$pass)throw new RuntimeException($msg);
}
function tokyo_bangai_fixture_card(string $id,string $title,string $start,string $end='',string $tag='EVENT'):string{
 $finish=$end===''?'':"<span>〜</span><span class=\"end\">$end</span>";
 return "<li class=\"cmn-item\"><a href=\"detail/index_cd-$id.html\"><div class=\"img\"><img src=\"../logo.jpg\"></div><div class=\"top\"><div class=\"tag\">$tag</div><p class=\"txt01\">$title</p></div><div class=\"bottom\"><p class=\"txt02\"><span class=\"start\">$start</span>$finish</p><p class=\"txt03\">東京駅一番街</p></div></a></li>";
}
$zone=new DateTimeZone('Asia/Tokyo');$now=new DateTimeImmutable('2026-12-20',$zone);
$wrap=static fn(string $s):string=>'<main><ul class="event-list cmn-list02">'.$s.'</ul></main>';
$good=tokyo_bangai_fixture_card('001286','【いちばんプラザ催事】ちいかわクリニック','2026.11.27.fri','2026.12.24.thu').tokyo_bangai_fixture_card('001281','ちいかわスタンプラリー','2026.11.27.fri','2026.12.24.thu');
$other=tokyo_bangai_fixture_card('001282','別作品','2026.12.20.sun').tokyo_bangai_fixture_card('001283','ちいかわ お知らせ','2026.12.20.sun','','NEWS').tokyo_bangai_fixture_card('001284','ちいかわ 終了した催事','2026.12.19.sat').tokyo_bangai_fixture_card('001285','ちいかわ 開催中止','2026.12.20.sun');
$rows=chii_tokyo_bangai_rows($wrap($good.$other),$now);
tokyo_bangai_check(count($rows['items'])===2&&!$rows['failed'],'Two separate ongoing events; no related franchises, news, or canceled events.');
foreach($rows['items'] as $row){
 tokyo_bangai_check($row['dateFacts']===['event_start'=>'2026-11-27','event_end'=>'2026-12-24'],'Exact range, no inferred ticket date.');
 tokyo_bangai_check(str_contains($row['schedule'],'会場：東京駅一番街')&&!isset($row['image']),'Official venue text, no unsupported photo.');
 $clean=chii_row('tokyo_bangai',$row);tokyo_bangai_check($clean!==null&&($clean['facts']['event_end']??'')==='2026-12-24','Validated backend row and event end.');
 $stub=chii_public_backup('tokyo_bangai',chii_json(['source'=>'tokyo_bangai','items'=>[$row],'fetchedAt'=>$now->format(DATE_ATOM)]),$now->getTimestamp());
 tokyo_bangai_check(!empty($stub['snapshot']),'Backed-up facts never masquerade as live.');
}
tokyo_bangai_check(chii_row('tokyo_bangai',$rows['items'][0])['key']!==chii_row('tokyo_bangai',$rows['items'][1])['key'],'Same date is not the same event.');
tokyo_bangai_check(chii_tokyo_bangai_rows($wrap($good),new DateTimeImmutable('2026-12-25',$zone))===['items'=>[],'failed'=>[]],'Recognized index with no applicable items is a normal zero.');
$bad=chii_tokyo_bangai_rows($wrap(tokyo_bangai_fixture_card('001280','ちいかわ 日付不明','2026.12.20.mon')).$good,$now);
tokyo_bangai_check(count($bad['items'])===0&&$bad['failed']===['venue-card'],'Malformed date is not silently presented as a successful zero.');
try{chii_tokyo_bangai_rows('<html><title>Unavailable</title></html>',$now);$rejected=false;}catch(RuntimeException){$rejected=true;}
tokyo_bangai_check($rejected,'Unrecognized content not treated as normal zero.');
if(!empty($argv[1])){
 $r=chii_tokyo_bangai_rows((string)file_get_contents($argv[1]),$now);
 $ids=array_map(static fn($row)=>basename($row['url']),$r['items']);sort($ids);
 tokyo_bangai_check($ids===['index_cd-001281.html','index_cd-001286.html']&&!$r['failed'],'December official index checked against observed pair.');
}
echo "Tokyo Station First Avenue event fixtures passed\n";
