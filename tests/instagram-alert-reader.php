<?php
define('IGA_TEST',true);
require __DIR__.'/../server/lolipop/sanrio-ig-alert-candidates.php';
function check($ok){if(!$ok)throw new RuntimeException('fixture assertion');}
function row($day,$state,$rows){return ['report_day'=>$day,'payload'=>json_encode(['at'=>$day.'T06:00:00+09:00','state'=>$state,'lastSuccessAt'=>$state==='ok'?$day.'T06:00:00+09:00':null,'rows'=>$rows])];}
$a=['url'=>'https://www.instagram.com/p/abcde/','alertDay'=>'2026-12-31'];
$b=['url'=>'https://www.instagram.com/reel/fghij/','alertDay'=>null];
$now=new DateTimeImmutable('2027-01-03T07:00:00+09:00');
$s=iga_snapshot([row('2027-01-03','error',[]),row('2027-01-02','ok',[$a,$b]),row('2027-01-01','ok',[$a,['url'=>'https://bad.invalid/p/x/']])],$now);
check($s['state']==='error'&&count($s['rows'])===2);
check($s['lastSuccessAt']==='2027-01-02T06:00:00+09:00');
check($s['rows'][1]['firstSeenDay']==='2027-01-01'&&$s['rows'][1]['ownerVerified']===false);
check(iga_snapshot([row('2027-01-01','ok',[])],$now)['state']==='stale');
check(iga_snapshot([],$now)['state']==='unavailable');
check(iga_code('https://instagram.com.evil.invalid/p/abcde/')===null);
$draft=['translation'=>'香港の店内紹介','xShort'=>'海外グッズ情報 香港の店内紹介','xLong'=>'海外グッズ情報 香港の店内紹介','threads'=>'海外グッズ情報 香港の店内紹介','kind'=>'goods'];
check(iga_validate_drafts($draft,'香港の店内紹介')['kind']==='goods');
try{iga_validate_drafts(array_merge($draft,['xShort'=>'海外グッズ情報 500円']), '香港の店内紹介');throw new LogicException('accepted unsupported number');}catch(RuntimeException $e){}
$decorated=array_merge($draft,['xShort'=>'🎀【海外グッズ情報】✨ 香港の店内紹介','xLong'=>'香港の店内紹介','threads'=>'🌸 海外イベント情報 香港の店内紹介']);
$normalized=iga_validate_drafts($decorated,'香港の店内紹介');
check($normalized['xShort']==="海外グッズ情報\n香港の店内紹介");
check($normalized['xLong']==="海外サンリオ情報\n香港の店内紹介");
check($normalized['threads']==="海外イベント情報\n香港の店内紹介");
try{iga_validate_drafts(array_merge($draft,['xShort'=>'🎀【海外グッズ情報】500円']), '香港の店内紹介');throw new LogicException('accepted unsupported number');}catch(RuntimeException $e){}
try{iga_validate_drafts(array_merge($draft,['xShort'=>str_repeat('あ',145)]), '香港の店内紹介');throw new LogicException('accepted oversized normalized draft');}catch(RuntimeException $e){}
$reviewed=iga_snapshot([row('2027-01-03','ok',[
 ['url'=>'https://www.instagram.com/p/abcde/','searchTitle'=>'検索見出し','searchExcerpt'=>'検索抜粋']
])],$now);
check($reviewed['rows'][0]['ownerVerified']===false);
check($reviewed['rows'][0]['searchExcerpt']==='検索抜粋');
$proof=iga_review_payload(['url'=>'https://www.instagram.com/p/abcde/','account'=>'sanriogiftgatehk','title'=>'公式の見出し','memo'=>'公式投稿で確認した十分な内容です。'],$reviewed);
check($proof['kind']==='official_embed');
try{iga_review_payload(['url'=>'https://www.instagram.com/p/wrong/','account'=>'sanriogiftgatehk','title'=>'別投稿','memo'=>'公式投稿で確認した十分な内容です。'],$reviewed);throw new LogicException('accepted foreign candidate');}catch(RuntimeException $e){}
try{iga_review_payload(['url'=>'https://www.instagram.com/p/abcde/','account'=>'other','title'=>'別投稿','memo'=>'公式投稿で確認した十分な内容です。'],$reviewed);throw new LogicException('accepted foreign author');}catch(RuntimeException $e){}
echo "Instagram alert reader fixtures passed\n";
