<?php
define('SPH_NEWS_TEST',true);
require __DIR__.'/../server/lolipop/news.php';
function expect_variant($v){if(!$v)throw new RuntimeException('Product variants regression failed');}
$item=['mode'=>'product','title'=>'ポムポムプリン ティッシュポーチ','links'=>[['kind'=>'rakuten','url'=>'https://a.r10.to/example?x=1&y=2']]];
$source=$item['title']."\nサイズ：横14cm×縦10.5cm\nサンキューマート";
$photo='イエローにポムポムプリンの柄';
$blog='https://sanrio-fan.site/sf-daily-product-7dc5172ec7a76330ffe9/';
$suffix=news_product_variant_suffix($item,$blog);
$draft=['identityMatch'=>true,'drafts'=>[
 ['body'=>'💛🎀【ポムポムプリンのティッシュポーチ】🎀💛'."\n横14cm×縦10.5cm",'evidence'=>['横14cm×縦10.5cm']],
 ['body'=>'🎀 ポムポムプリンのティッシュポーチ！'."\nイエローにポムポムプリンの柄が可愛い💛",'evidence'=>[$photo]],
 ['body'=>'🍮 ポムポムプリン好きに気になるティッシュポーチ💛','evidence'=>[$item['title']]]
]];
$price=news_product_variant_price(['yen'=>429,'checkedAt'=>gmdate('c')]);
expect_variant(str_contains($price,'429円'));
expect_variant(news_product_variant_price(['yen'=>429,'checkedAt'=>'2000-01-01T00:00:00Z'])==='');
$rows=news_product_variant_validate($draft,$item,$source,$photo,$suffix,$price);
expect_variant(count($rows)===3&&str_contains($rows[0]['text'],$blog)&&!str_contains($rows[0]['text'],'a.r10.to'));
expect_variant(str_contains($rows[0]['text'],'429円')&&str_ends_with($rows[0]['text'],'#pr')&&post_ai_weight($rows[0]['text'])<=280);
foreach(['限定','登場','発売中','大人気','99cm','999円','♡','https://example.org','先着'] as $claim){
 $bad=$draft;$bad['drafts'][0]['body'].=$claim;$rejected=false;try{news_product_variant_validate($bad,$item,$source,$photo,$suffix,$price);}catch(RuntimeException){$rejected=true;}expect_variant($rejected);
}
$bad=$draft;$bad['drafts'][1]['evidence']=['資料にない色'];$rejected=false;try{news_product_variant_validate($bad,$item,$source,$photo,$suffix,$price);}catch(RuntimeException){$rejected=true;}expect_variant($rejected);
$rejected=false;try{news_product_variant_photo('https://example.org/photo.jpg');}catch(RuntimeException){$rejected=true;}expect_variant($rejected);
expect_variant(str_contains(news_product_variant_suffix($item,''),$item['links'][0]['url']));
$bad=$draft;$bad['drafts'][1]['body']=str_replace('💛','💜',$draft['drafts'][0]['body']);$rejected=false;try{news_product_variant_validate($bad,$item,$source,$photo,$suffix,$price);}catch(RuntimeException){$rejected=true;}expect_variant($rejected);
$bad=$draft;$bad['drafts'][0]['evidence']=[];$rejected=false;try{news_product_variant_validate($bad,$item,$source,$photo,$suffix,$price);}catch(RuntimeException){$rejected=true;}expect_variant($rejected);
$seo='スケーター リップクリーム ギフト プレゼント かわいい 子供用 コスメ 保湿 ちいかわ うさぎ スティック リップケア';
expect_variant(news_product_copy_keyword_list('🎀【'.$seo.'】',$seo));
expect_variant(!news_product_copy_keyword_list('うさぎ好きさんへ、ちいかわのリップクリームをチェック。',$seo));
expect_variant(news_product_copy_similar('🎀【キティのポーチを紹介】🎀','💖 キティのポーチを紹介 💖'));
expect_variant(news_product_copy_source('商品 https://example.org 秘密 mail@example.org 03-1234-5678')==='商品  秘密');
expect_variant(news_product_variant_style('use')==='資料で確認できる使い方を先に伝える');
echo "Product variants: price, exact links, evidence, unverified phrases, photo checks passed.\n";
// Evidence IDs survive normal writing differences without accepting invented quotes.
// The screenshot case: the item is sold as a four-variant set, not a single capsule.
$set=['mode'=>'product','title'=>'サンリオキャラクターズ ぬいぐるみポーチ ～ふわふわくまバージョン～ ★全4種セット','links'=>[['kind'=>'rakuten','url'=>'https://a.r10.to/h8wRyT']]];
$setSource=$set['title']."\n全４種セット\nふわふわくまバージョン";
$setSuffix=news_product_variant_suffix($set,'');
$ids=news_product_evidence_ids($setSource,'白いくまのモチーフ');
expect_variant($ids['S1']===$set['title']&&$ids['S2']==='全４種セット'&&$ids['P1']==='白いくまのモチーフ');
$setDraft=['identityMatch'=>true,'drafts'=>[
 ['body'=>'🎀 サンリオのふわふわくま ぬいぐるみポーチ 全4種セット','evidenceIds'=>['S1','S2']],
 ['body'=>'🧸 限定のくまポーチセット','evidenceIds'=>['S3']],
 ['body'=>'💖 くまバージョンのサンリオキャラクターズ ぬいぐるみポーチ、4種セットが気になりますね。','evidenceIds'=>['S1','S2','S3']],
]];
$valid=news_product_variants_supported($setDraft,$set,$setSource,'白いくまのモチーフ',$setSuffix,'');
expect_variant(array_column($valid,'slot')===[0,2]);
expect_variant($valid[0]['evidence'][1]==='全４種セット'&&str_contains($valid[0]['text'],$set['links'][0]['url']));
expect_variant(array_column(news_product_audit_supported(['approvedSlots'=>[2]],$valid),'slot')===[2]);
expect_variant(news_product_audit_supported(['approvedSlots'=>[1]],$valid)===[]);
$setDraft['drafts'][0]['evidenceIds']=['S99'];$setDraft['drafts'][2]['evidenceIds']=['P1'];
expect_variant(news_product_variants_supported($setDraft,$set,$setSource,'',$setSuffix,'')===[]);
$setDraft['drafts'][0]['evidenceIds']=['S1'];$setDraft['drafts'][0]['body'].=' 全8種';
expect_variant(news_product_variants_supported($setDraft,$set,$setSource,'',$setSuffix,'')===[]);
echo "Evidence ID and partial approval regression passed.\n";

/* Archive-only rewrite: old prices and release/availability must not be revived. */
$rewrite=post_ai_input(['mode'=>'rewrite','title'=>'はじめてのソーイングキット','text'=>"はじめてのソーイングキット\n発売予定 10月1日・1200円\n#pr",'links'=>[['url'=>'https://www.amazon.co.jp/s?k=sewing&tag=demo-22'],['url'=>'https://a.r10.to/example?x=1&y=2']]]);
$rewriteSource=$rewrite['title']."\n".implode("\n",$rewrite['paragraphs']);
$rewriteSuffix=news_product_variant_suffix($rewrite,'');
expect_variant(str_contains($rewriteSuffix,'https://www.amazon.co.jp/s?k=sewing&tag=demo-22')&&str_contains($rewriteSuffix,'https://a.r10.to/example?x=1&y=2'));
foreach(['今日発売','発売予定','10月1日','1200円','在庫あり','予約受付中'] as $badClaim){
 $rejected=false;try{news_product_variant_row(['body'=>'🎀はじめてのソーイングキット '.$badClaim,'evidence'=>[$rewrite['title']]],0,$rewrite,$rewriteSource,'',$rewriteSuffix,'');}catch(RuntimeException){$rejected=true;}expect_variant($rejected);
}
expect_variant(str_contains(news_product_variant_row(['body'=>'🎀はじめてのソーイングキット、手作りが気になる方に💖','evidence'=>[$rewrite['title']]],0,$rewrite,$rewriteSource,'',$rewriteSuffix,'')['text'],'#pr'));
$noLink=post_ai_input(['mode'=>'rewrite','title'=>'ソーイングキット','text'=>'ソーイングキット','links'=>[]]);
expect_variant(!str_contains(news_product_variant_suffix($noLink,''),'#pr'));
