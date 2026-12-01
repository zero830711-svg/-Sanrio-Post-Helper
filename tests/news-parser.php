<?php
define('SPH_NEWS_TEST',true);
require __DIR__.'/../server/lolipop/news.php';
function check($v){if(!$v)throw new RuntimeException('News parser check failed');}
$url='https://prtimes.jp/main/html/rd/p/000000122.000013308.html';
$a=news_parse('<html><h1>サンリオ 新作</h1><div id="press-release-body"><p>10月上旬発売予定のコラボレーション商品です。</p><img src="https://prcdn.freetls.fastly.net/release_image/13308/122/test-1.png"><img src="https://evil.example/image.png"></div><img src="https://prcdn.freetls.fastly.net/release_image/13308/122/sidebar.png"></html>',$url);
check($a['title']==='サンリオ 新作');check(count($a['images'])===1);check(count($a['paragraphs'])===1);
check(news_url('https://prtimes.jp.evil.example/main/html/rd/p/1.2.html')==='');
check(news_url('https://user@prtimes.jp/main/html/rd/p/1.2.html')==='');
check(news_image_url('https://prcdn.freetls.fastly.net.evil.example/release_image/1/2/a.png')==='');
check(news_url($url)===$url);
$b=news_parse('<h1>公式商品</h1><section class="c-detail-head"><div class="c-detail-date">2026/10/01</div><p>10月7日から11月8日まで開催します。</p><img src="https://www.sanrio.co.jp/wp-content/uploads/2026/10/main.jpg"></section><section class="c-detail-content"><p>価格は1,290円（税込）です。</p><p>送料は500円です。</p><img src="https://www.sanrio.co.jp/wp-content/uploads/2026/10/sub.jpg"></section>','https://www.sanrio.co.jp/news/goods/test-20261001/');
check($b['date']==='2026/10/01');check(count($b['images'])===2);check(count($b['facts'])===2);
check($b['facts'][0]['kind']==='schedule');check($b['facts'][1]['text']==='価格は1,290円（税込）です。');
$c=news_parse('<h1>10/3（土）～順次発売！「クロミ当りくじ」</h1><section class="c-detail-head"><dl><dt>発売日</dt><dd>10月3日（土）～順次</dd></dl></section><section class="c-detail-content"><h3>価格：1回880円（税込み）</h3><p>送料は500円です。</p></section>','https://www.sanrio.co.jp/news/goods/ku-atarikuji-20260924/');
check(count($c['facts'])===2);check($c['facts'][0]['text']==='発売日：10月3日（土）～順次');check($c['facts'][1]['text']==='価格：1回880円（税込み）');
$d=news_parse('<h1>商品ニュース</h1><div id="press-release-body"><table><tr><th>発売日</th><td>2026年10月上旬予定</td></tr><tr><th>価格</th><td>各880円（税込）</td></tr></table><p>10月3日発売、価格は880円（税込）です。</p></div>',$url);
check(count($d['facts'])===2);check($d['facts'][0]['text']==='発売日：2026年10月上旬予定');check($d['facts'][1]['text']==='価格：各880円（税込）');
$e=news_parse('<h1>新作</h1><div id="press-release-body"><p>10月3日発売、価格は880円（税込）です。</p></div>',$url);
check(count($e['facts'])===2);
$cache=sys_get_temp_dir().'/'.NEWS_DETAIL_CACHE_PREFIX.hash('sha256',dirname(__DIR__).'/server/lolipop'.$url).'.json';
$previous=is_file($cache)?file_get_contents($cache):null;
try{
 file_put_contents($cache,json_encode($d));
 $metadata=news_list_metadata(['items'=>[['url'=>$url,'date'=>'2026-10-01','title'=>'新作']]]);
 check($metadata['items'][0]['facts']===$d['facts']);
 check($metadata['items'][0]['date']==='2026-10-01');
 check(!isset($metadata['items'][0]['paragraphs']));
}finally{if($previous===null)@unlink($cache);else file_put_contents($cache,$previous);}
echo "News parser and URL validation passed\n";

$aiItem=['title'=>'ハローキティのバッグ','url'=>$url,'paragraphs'=>['価格は880円（税込）。本体（※1）とバッグ。参加費3,000円。']];
check(strpos(news_ai_validate('🎀 バッグが登場！価格880円（税込）',$aiItem),$url)!==false);
foreach(['バッグは990円','本体※1とバッグ','参加費3,000円','https://evil.example/'] as $invalid){
 $rejected=false;try{news_ai_validate($invalid,$aiItem);}catch(RuntimeException $ex){$rejected=true;}check($rejected);
}
echo "News AI output validation passed\n";

check(news_ai_key('  '.str_repeat('a',39).'  ')===str_repeat('a',39));
$opaque='test-auth.'.str_repeat('x',400).'_-/+=';
check(news_ai_key($opaque)===$opaque);
foreach(['short',str_repeat('a',30)."\r\nInjected",str_repeat('a',30).' space',str_repeat('x',2049)] as $bad){
 $rejected=false;try{news_ai_key($bad);}catch(RuntimeException $ex){$rejected=true;}check($rejected);
}
echo "Opaque API key validation passed\n";

check(strpos(news_ai_error(404,[]),'モデル')!==false);
check(strpos(news_ai_error(429,[]),'無料枠')!==false);
check(strpos(news_ai_error(403,[]),'アクセス')!==false);
check(strpos(news_ai_error(0,[],28),'時間切れ')!==false);
check(strpos(news_ai_error(400,['error'=>['message'=>'secret-key-must-not-leak','details'=>[['reason'=>'API_KEY_INVALID']]]]),'secret-key')===false);
echo "Safe AI diagnostics passed\n";

$prompt=news_ai_prompt($aiItem);
check(strpos($prompt,'長い正式名称')!==false);
check(strpos($prompt,'各1行に分ける')!==false);
check(strpos($prompt,'重要な限定条件')!==false);
$limit=max(0,190-ai_cute_length(ai_cute_suffix($aiItem)));
check(strpos($prompt,'改行は'.$limit.'文字以内')!==false);
$longItem=$aiItem;$longItem['url']=$url.str_repeat('a',50);
check(news_ai_prompt($longItem)===$prompt); // URLs count as 23 regardless of length.
$formatted="🎀 バッグが登場！\n\n価格：880円（税込）";
check(strpos(news_ai_validate($formatted,$aiItem),$formatted)===0);
echo "Readable AI prompt and URL-aware length checks passed\n";

$post=post_ai_input(['mode'=>'rewrite','title'=>'リボン付きバッグ','text'=>'リボン付きバッグ。価格880円（税込）。','links'=>[['url'=>'https://amzn.to/test'],['url'=>'https://search.rakuten.co.jp/search/mall/test/?scid=af_test']]]);
$out=post_ai_validate('🎀 リボン付きバッグを紹介します',$post);
check(strpos($out,"Amazon：https://amzn.to/test")!==false);
check(strpos($out,'楽天：https://search.rakuten.co.jp/search/mall/test/?scid=af_test')!==false);
check(substr($out,-3)==='#pr'&&mb_strlen($out)<=280);
check(strpos(post_ai_prompt($post),'書き出し・文順・言い回し')!==false);
$product=$post;$product['mode']='product';check(strpos(post_ai_prompt($product),'記事掲載日は発売日ではない')!==false);
check(strpos(post_ai_prompt($product),'写真は送られていない')!==false);
foreach(['価格999円','https://evil.example/','#pr','```text'] as $bad){try{post_ai_validate($bad,$post);check(false);}catch(RuntimeException $e){check($e->getMessage()!=='News parser check failed');}}
foreach(['https://amazon.co.jp.evil.example/test','https://user@amzn.to/test','javascript:alert(1)'] as $bad){try{post_ai_input(['mode'=>'product','title'=>'商品','text'=>'資料','links'=>[['url'=>$bad]]]);check(false);}catch(RuntimeException $e){check($e->getMessage()!=='News parser check failed');}}
$noLinks=post_ai_input(['mode'=>'rewrite','title'=>'商品','text'=>'資料','links'=>[]]);check(post_ai_validate('商品を紹介します',$noLinks)==="商品を紹介します\n#pr");
echo "Product and rewrite AI safety checks passed\n";

foreach(['https://amzn.asia/d/test','https://a.co/d/test','https://www.amazon.co.jp/s?k=kitty&tag=mytag-22'] as $savedUrl){
 $saved=post_ai_input(['mode'=>'rewrite','title'=>'バッグ','text'=>'リボン付きバッグ','links'=>[['url'=>$savedUrl]]]);
 check($saved['links'][0]['url']===$savedUrl&&$saved['links'][0]['kind']==='amazon');
 check(strpos(post_ai_validate('リボン付きバッグを紹介します',$saved),$savedUrl)!==false);
}
check(post_ai_weight('abcあ🎀')===7);
check(post_ai_weight('https://amzn.to/x')===23);
$longUrl='https://hb.afl.rakuten.co.jp/hgc/test/?pc='.str_repeat('a',1200);
$longPost=post_ai_input(['mode'=>'product','title'=>'バッグ','text'=>'リボン付きバッグ','links'=>[['url'=>$longUrl],['url'=>'https://amzn.to/test']]]);
$shortPost=$longPost;$shortPost['links'][0]['url']='https://a.r10.to/test';
check(post_ai_limit($longPost)===post_ai_limit($shortPost));
check(strpos(post_ai_validate('リボン付きバッグを紹介します',$longPost),$longUrl)!==false);
check(post_ai_weight(post_ai_validate('リボン付きバッグを紹介します',$longPost))<=280);
echo "Saved Amazon formats and X-weighted long affiliate links passed\n";

$reportedLinks=['https://link.amazon/B05WRaCtu','https://a.r10.to/hPDrWT','https://amzn.to/4rkh5WG'];
$reported=post_ai_input(['mode'=>'rewrite','title'=>'クリア窓付きバッグ','text'=>'クリア窓付きショルダーバッグをご紹介。','links'=>array_map(static fn($url)=>['url'=>$url],$reportedLinks)]);
check(array_column($reported['links'],'kind')===['amazon','rakuten','amazon']);
$reportedOut=post_ai_validate('クリア窓付きショルダーバッグを紹介します',$reported);
foreach($reportedLinks as $link)check(strpos($reportedOut,$link)!==false);
check(post_ai_weight($reportedOut)<=280);
foreach(['https://link.amazon.evil.example/test','https://evil.link.amazon/test'] as $bad){try{post_ai_input(['mode'=>'rewrite','title'=>'バッグ','text'=>'資料','links'=>[['url'=>$bad]]]);check(false);}catch(RuntimeException $e){check($e->getMessage()!=='News parser check failed');}}
echo "Reported link.amazon, Rakuten and amzn.to links preserved; lookalikes rejected\n";

$cuteBodies=['🎀💖【リボン付きバッグ】💖🎀'."\n価格：880円（税込）",'💜✨【リボン付きバッグ】✨💜'."\n\n".str_repeat('💖 リボン付きバッグをご紹介。',25),'🌟💖【バッグの可愛い情報】💖🌟'."\n\n💖✨💖✨💖\nリボン付きバッグをご紹介。"];
$cuteJson=json_encode(['drafts'=>array_map(static fn($body)=>['body'=>$body],$cuteBodies)],JSON_UNESCAPED_UNICODE);
foreach([$post,$aiItem] as $cuteItem){
 $cute=ai_cute_validate($cuteJson,$cuteItem);
 check(count($cute['drafts'])===3&&$cute['premium']===true);
 check(ai_cute_length($cute['drafts'][0]['text'])<=200);
 check(post_ai_weight($cute['drafts'][1]['text'])>280);
 foreach($cute['drafts'] as $draft){
  check(preg_match('/[🎀💖💜🌟]/u',$draft['text'])===1);
  check(substr_count($draft['text'],'#')===(isset($cuteItem['mode'])?3:2));
  if(isset($cuteItem['mode'])){foreach($cuteItem['links'] as $link)check(strpos($draft['text'],$link['url'])!==false);check(substr($draft['text'],-3)==='#pr');}
  else check(strpos($draft['text'],$cuteItem['url'])!==false);
 }
}
$plainJson=json_encode(['drafts'=>array_fill(0,3,['body'=>'☆ リボン付きバッグ ♡'])],JSON_UNESCAPED_UNICODE);
$decorated=ai_cute_validate($plainJson,$post);
check(strpos($decorated['text'],'🎀💖')!==false&&strpos($decorated['text'],'☆')===false&&strpos($decorated['text'],'♡')===false);
foreach(['not json',json_encode(['drafts'=>[['body'=>'バッグ']]]),str_replace('880','999',$cuteJson),json_encode(['drafts'=>array_fill(0,3,['body'=>str_repeat('バッグ',80)])])] as $invalid){
 try{ai_cute_validate($invalid,$post);check(false);}catch(RuntimeException $e){check($e->getMessage()!=='News parser check failed');}
}
echo "Cute drafts: three choices, color decorations, short/premium lengths, fact checks and original links passed\n";

// Expanded official categories, API pagination rows, and independent source quotas.
check(news_url('https://www.sanrio.co.jp/news/campaign/test-20261001/')!=='');
check(news_url('https://www.sanrio.co.jp/news/spots/test-20261001/')!=='');
check(news_url('https://www.sanrio.co.jp/news/campaign/')==='');
check(news_url('https://www.sanrio.co.jp/news/campaign/../secret/')==='');
check(news_url('https://www.sanrio.co.jp.evil.example/news/campaign/test/')==='');
$official=news_official_rows(json_encode([
 ['link'=>'https://www.sanrio.co.jp/news/campaign/test-20261001/','title'=>['rendered'=>'新作 &amp; コラボ情報'],'acf'=>['publication_dt'=>'2026/10/01','base'=>['image_main'=>['url'=>'https://www.sanrio.co.jp/wp-content/uploads/2026/10/main.jpg']]]],
 ['link'=>'https://www.sanrio.co.jp/news/goods/hidden/','title'=>['rendered'=>'非表示の記事です'],'acf'=>['invisible'=>true]],
 ['link'=>'https://evil.example/news/goods/test/','title'=>['rendered'=>'偽のニュースです']]
]));
check(count($official)===1);check($official[0]['title']==='新作 & コラボ情報');check($official[0]['image']!=='');check($official[0]['date']==='2026/10/01');
$html='<article><a href="/main/html/rd/p/1.2.html" title="サンリオ新商品情報" style="background-image:url(/i/2/1/thumb/118x78/test.jpg)"></a><h3><a href="/main/html/rd/p/1.2.html">サンリオ新商品情報</a></h3><time datetime="2026-10-02T13:00:09+0900"></time></article>';
$pr=news_html_rows($html.$html);check(count($pr)===1);check($pr[0]['date']==='2026-10-02T13:00:09+0900');check($pr[0]['image']!=='');
$many=[];for($i=1;$i<=70;$i++)$many[]=['url'=>'https://www.sanrio.co.jp/news/goods/item-'.$i.'/','title'=>'公式ニュース','date'=>'2026/10/01','source'=>'サンリオ公式','image'=>''];
$stale=$pr[0];$stale['url']='https://prtimes.jp/main/html/rd/p/9.2.html';$stale['date']='2026-01-01';
$unknown=$pr[0];$unknown['url']='https://prtimes.jp/main/html/rd/p/8.2.html';$unknown['date']='';
$merged=news_merge_feeds([$many,$pr,$pr,[$stale,$unknown]],strtotime('2026-10-03'));
check(count($merged)===62);check($merged[0]['source']==='PR TIMES');check(count(array_filter($merged,fn($item)=>$item['source']==='PR TIMES'))===2);
$configuredFeeds=array_column(news_feeds(),'kind');
foreach(array_keys(news_maker_catalogs()) as $kind){
 check(count(array_keys($configuredFeeds,$kind,true))===1);
}
check(count(array_keys($configuredFeeds,'yumeya',true))===1);
$yumeyaProduct='https://tokyo-yumeya.co.jp/goods/sanriocharactersnuikeyholder/';
$yumeyaPhoto='https://tokyo-yumeya.co.jp/wp/wp-content/uploads/2026/10/rabbit-200x233.webp';
$yumeyaComingSoon='https://tokyo-yumeya.co.jp/wp/wp-content/uploads/2025/02/64966d32235486c18dc500d66a48e8f6-200x233.webp';
$catalog='<ul class="goodslist_list"><li><a href="'.$yumeyaProduct.'"><img src="'.$yumeyaComingSoon.'"></a></li><li><a href="'.$yumeyaProduct.'"><img src="'.$yumeyaPhoto.'"></a></li></ul>';
check(news_yumeya_products($catalog)===[$yumeyaProduct=>$yumeyaPhoto]);
$yumeya=news_yumeya_detail('<h2>サンリオキャラクターズ ぬいぐるみキーホルダー</h2><div class="goodsdetail_img"><a href="'.$yumeyaPhoto.'"><img src="'.$yumeyaPhoto.'"></a></div><p>販売年月 2026年 11月</p>',$yumeyaProduct);
check($yumeya['images']===[$yumeyaPhoto]&&$yumeya['schedule']==='発売予定：2026年11月');
$photoUrl='https://item-shopping.c.yimg.jp/i/n/tsfa-shop_sr5549443-46';
$photoProduct='https://store.shopping.yahoo.co.jp/tsfa-shop/sr5549443-46.html';
$catalogRows=news_maker_rows('<a href="'.$photoProduct.'"><img data-lazy-src="'.$photoUrl.'"></a><a href="'.$photoProduct.'">サンリオ マスコット</a>',news_maker_catalogs()['tsfactory']);
check(count($catalogRows)===1&&$catalogRows[0]['image']===$photoUrl);
$gallery=news_catalog_detail_images(news_doc('<a href="'.$photoUrl.'"></a><a href="'.$photoUrl.'_1"></a><a href="https://item-shopping.c.yimg.jp/i/n/tsfa-shop_other"></a>'),$photoProduct);
check($gallery===[$photoUrl,$photoUrl.'_1']);

check(count(array_filter(news_feeds(),fn($feed)=>$feed['kind']==='eikoh'))===1);check(count(array_filter(news_feeds(),fn($feed)=>$feed['kind']==='furyu'))===2);check(strpos(news_feeds()[2]['url'],'page=2')!==false);
echo "Expanded news sources, deduplication and quotas passed\n";

$groqItem=['title'=>'クロミのリボンバッグ','url'=>'https://www.sanrio.co.jp/news/goods/test-20261003/','paragraphs'=>['リボン付きバッグ。価格は880円（税込）。']];
$out=news_groq_validate(json_encode(['body'=>'🎀 クロミのリボンバッグ 💜' . "\n価格：880円（税込）"],JSON_UNESCAPED_UNICODE),$groqItem);
check(mb_strlen($out)<=300);check(strpos($out,$groqItem['url'])!==false);check(strpos(news_groq_prompt($groqItem),'1案だけ')!==false);
foreach(['not json',json_encode(['body'=>'🎀 価格：999円']),json_encode(['body'=>'🎀 https://evil.example/']),json_encode(['body'=>['text'=>'🎀 クロミ']]),json_encode(['body'=>'']),json_encode(['body'=>123])] as $bad){
 try{news_groq_validate($bad,$groqItem);check(false);}catch(RuntimeException $e){check($e->getMessage()!=='News parser check failed');}
}
$handsItem=['title'=>'ハンズ50周年をお祝い☆ハンギョドンとのコラボキャンペーンを実施！','url'=>'https://www.sanrio.co.jp/news/event/test-hands/','paragraphs'=>['10月10日から11月12日までの期間限定。ハンズ50周年のコラボキャンペーン。']];
$decorated='🎀💖【ハンズ50周年をお祝い☆】💖🎀'."\n\n".'♡ ハンギョドンとのコラボキャンペーン ★'."\n".'10月10日から11月12日までの期間限定。';
$clean=news_groq_validate(json_encode(['body'=>$decorated],JSON_UNESCAPED_UNICODE),$handsItem);
check(!preg_match('/[♡♥☆★✦]/u',$clean));check(str_contains($clean,'お祝い✨'));check(str_contains($clean,'10月10日から11月12日'));check(str_contains($clean,$handsItem['url']));
$fenced=news_groq_validate("```json\n".json_encode(['body'=>$decorated],JSON_UNESCAPED_UNICODE)."\n```",$handsItem);
check($fenced===$clean);
foreach(['🎀 10月15日まで','🎀 https://evil.example/','🎀 #サンリオ'] as $bad){$failed=false;try{news_groq_validate(json_encode(['body'=>$bad],JSON_UNESCAPED_UNICODE),$handsItem);}catch(RuntimeException $e){$failed=true;}check($failed);}
echo "Groq official title decoration and fenced JSON normalized; invalid body types and unsupported facts rejected\n";
$longNews='🎀💖【クロミのリボンバッグ】💖🎀'."\n\n".str_repeat('💜 リボン付きのバッグをチェック。',20);
$longText=news_groq_validate(json_encode(['body'=>$longNews],JSON_UNESCAPED_UNICODE),$groqItem);
check(mb_strlen($longText)>300);check(str_contains($longText,$groqItem['url']));
check(str_contains(news_groq_prompt($groqItem),'文字数制限なし'));
check(!str_contains(news_groq_prompt($groqItem),'3〜6個'));
check(str_contains(news_groq_prompt($groqItem),'タイトルの両側にカラー絵文字を1個ずつ'));
check(str_contains(news_groq_prompt($groqItem),'同じ絵文字はタイトルから本文まで1回だけ'));
$sample="🎄【商品名】🎅\n📅 発売日";
check(news_groq_headline_emoji($sample,['title'=>'miniminiファイルキーホルダー2'])==="📁【商品名】🔑\n📅 発売日");
check(news_groq_headline_emoji($sample,['title'=>'Happyくじ Holiday Collection'])==="🎟️【商品名】🎁\n📅 発売日");
check(news_groq_headline_emoji($sample,['title'=>'マイメロディ Lぬいぐるみ'])==="🧸【商品名】🎀\n📅 発売日");
check(news_groq_headline_emoji($sample,['title'=>'ポムポムサンタのクリスマス'])===$sample);
check(news_groq_headline_emoji($sample,['title'=>'サンリオ 新作グッズ'])==="【商品名】\n📅 発売日");
$repeated="🎄🎀【コラボ開催】🎅💖\n\n💜💖 期間を確認\n💜💖 特典を確認🍮🍮\n\n💖✨💖✨💖\n📅 日程は公式へ";
check(news_groq_unique_emoji($repeated,"\n\n📅 日程")==="🎄【コラボ開催】🎅\n\n💜 期間を確認\n特典を確認🍮\n\n日程は公式へ");
check(news_groq_unique_emoji("🧑‍🎄 コラボ\n🧑‍🎄 詳細\n🛍️ お買い物", '')==="🧑‍🎄 コラボ\n詳細\n🛍️ お買い物");
check(substr_count($longText,'💜')===1);
check(substr_count($clean,'💖')===1);
echo "Groq news: unlimited length, original link, unsupported numbers and invalid output checked\n";

$groqProduct=post_ai_input(['mode'=>'product','title'=>'ウサハナ コスメポーチ','text'=>'サイズ：約200×130×55mm','links'=>[['kind'=>'rakuten','url'=>'https://hb.afl.rakuten.co.jp/hgc/'.str_repeat('a',500)]]]);
$groqProduct['url']='product';
$productText=news_groq_validate(json_encode(['body'=>'🎀 ウサハナのポーチ ✨' . "\nサイズ：約200×130×55mm"],JSON_UNESCAPED_UNICODE),$groqProduct);
check(ai_cute_length($productText)<=300);check(strpos($productText,$groqProduct['links'][0]['url'])!==false);check(substr($productText,-3)==='#pr');check(strpos(news_groq_prompt($groqProduct),'新規の商品紹介')!==false);
try{news_groq_validate(json_encode(['body'=>$longNews],JSON_UNESCAPED_UNICODE),$groqProduct);check(false);}catch(RuntimeException $e){check(str_contains($e->getMessage(),'300文字'));}
foreach(['🎀 素材：ポリエステル','🎀 価格未確認','🎀 在庫あります','🎀 サイズ：999mm',str_repeat('可愛い',120)] as $bad){
 try{news_groq_validate(json_encode(['body'=>$bad],JSON_UNESCAPED_UNICODE),$groqProduct);check(false);}catch(RuntimeException $e){check($e->getMessage()!=='News parser check failed');}
}
echo "Groq product draft: shared provider, 300 characters, long affiliate links and no material/price/stock passed\n";

$foreign=post_ai_input(['mode'=>'product','overseas'=>true,'region'=>'KR','title'=>'韓国のサンリオ商品','text'=>'韓国の公式一覧に掲載。国内発売・海外限定は未確認。','links'=>[]]);
check($foreign['overseas']===true&&$foreign['links']===[]);
check(str_contains(news_groq_prompt($foreign),'日本からの購入可否は未確認'));
$domestic=post_ai_input(['mode'=>'product','overseas'=>true,'region'=>'JP','title'=>'商品','text'=>'商品情報','links'=>[]]);check($domestic['overseas']===false);
// FURYU prizes: identity and schedule come from the requested body, never related items.
$furyuUrl='https://furyuprize.com/item/22561';
check(news_url($furyuUrl.'/')===$furyuUrl);
foreach(['https://furyuprize.com.evil.example/item/22561','https://furyuprize.com/item/22561/shoplist','https://furyuprize.com/item/22561?next=evil','http://furyuprize.com/item/22561'] as $bad)check(news_url($bad)==='');
check(news_image_url('https://furyuprize.com/files/images/prz/pi-main-22561.webp')!=='');
check(news_image_url('https://furyuprize.com/files/images/prz/pc-67.jpg')==='');
$frows=news_furyu_rows(file_get_contents(__DIR__.'/furyu-list.html'));check(count($frows)===3);check($frows[0]['prize']===true);check($frows[0]['date']==='');check($frows[0]['schedule']==='2026年10月2週');
$fd=news_parse(file_get_contents(__DIR__.'/furyu-detail.html'),$furyuUrl);check($fd['title']==='クロミ たれ耳ロリータBIGぬいぐるみ');check($fd['schedule']==='2026年10月2週');check($fd['date']==='');check(count($fd['images'])===1);check(strpos($fd['images'][0],'22561')!==false);check(in_array('種類：1種',$fd['paragraphs'],true));
$failed=false;try{news_parse(file_get_contents(__DIR__.'/furyu-detail.html'),'https://furyuprize.com/item/99999');}catch(RuntimeException $e){$failed=true;}check($failed);
check(strpos(ai_cute_suffix($fd),'https://')===false);check(strpos(ai_cute_suffix($fd),'詳細')===false);check(strpos(ai_cute_suffix($fd),'#pr')===false);
$sega=['source'=>'セガプラザ','prize'=>true,'tipsOnly'=>true,'title'=>'マイメロディ衣装ぬいぐるみ Vol.1','schedule'=>'2026年11月27日より順次登場','url'=>'https://segaplaza.jp/prize/test/'];
foreach(['🎀 星の飾りが可愛いぬいぐるみ','🎀 星の飾りが可愛いぬいぐるみ'."\n".'11月28日より登場！'] as $body){
 $out=news_groq_validate(json_encode(['body'=>$body],JSON_UNESCAPED_UNICODE),$sega);
 check(str_contains($out,'2026年11月27日より順次登場'));check(!str_contains($out,'11月28日'));check(!str_contains($out,'フリュー'));
}
$good=news_groq_validate(json_encode(['body'=>'💜 クロミのたれ耳ロリータBIGぬいぐるみ✨\n2026年10月2週登場予定。店舗により時期が前後します。'],JSON_UNESCAPED_UNICODE),$fd);check(strpos($good,'https://')===false);
foreach(['💜 10月2日登場','💜 10月2週登場予定','💜 詳細はこちら','💜 価格は1円'] as $bad){$failed=false;try{news_groq_validate(json_encode(['body'=>$bad],JSON_UNESCAPED_UNICODE),$fd);}catch(RuntimeException $e){$failed=true;}check($failed);}
echo "FURYU identity, weekly schedule, photo scope and URL-free draft checks passed\n";
$artsUrl='https://www.takaratomy-arts.co.jp/items/item.html?n=Y111372';$rementUrl='https://www.re-ment.co.jp/product/r70125';
check(news_url($artsUrl)===$artsUrl);check(news_url($rementUrl)===$rementUrl);
foreach(['https://www.takaratomy-arts.co.jp/items/item.html?n=Y111372&next=evil','https://www.re-ment.co.jp.evil.example/product/r70125','https://www.re-ment.co.jp/product/../r70125','https://www.takaratomy-arts.co.jp/items/item.html?n=Y111372#test'] as $bad)check(news_url($bad)==='');
$rows=news_arts_rows(file_get_contents(__DIR__.'/arts-news-list.json'),strtotime('2026-10-05'));check(count($rows)===2);check($rows[0]['date']==='');check($rows[0]['schedule']==='発売時期：2026年10月');check($rows[0]['tipsOnly']===true);
check(!news_extra_recent('2025年10月',strtotime('2026-10-05')));
$arts=news_parse(file_get_contents(__DIR__.'/arts-news-detail.html'),$artsUrl);check($arts['schedule']==='発売時期：2026年10月');check(count($arts['images'])===3);check(strpos(implode(' ',$arts['images']),'Y099999')===false);
$rr=news_rement_rows(file_get_contents(__DIR__.'/rement-news-list.html'));check(count($rr)===8);check($rr[0]['url']===$rementUrl);
$rm=news_parse(file_get_contents(__DIR__.'/rement-news-detail.html'),$rementUrl);check($rm['title']==='タキシードサムのおしゃれなおうち TUXEDOSAM ROOM');check($rm['schedule']==='発売時期：2026年10月26日');check(count($rm['images'])>=8);check($rm['date']==='');
$failed=false;try{news_parse(file_get_contents(__DIR__.'/rement-news-detail.html'),'https://www.re-ment.co.jp/product/r99999');}catch(RuntimeException $e){$failed=true;}check($failed);
check(strpos(ai_cute_suffix($arts),'http')===false);check(strpos(ai_cute_suffix($rm),'詳細')===false);
foreach(['🎀 2026年10月10日発売','🎀 詳細はこちら'] as $body){$failed=false;try{news_groq_validate(json_encode(['body'=>$body],JSON_UNESCAPED_UNICODE),$arts);}catch(RuntimeException $e){$failed=true;}check($failed);}
echo "Manufacturer identities, date precision, recent products and image scopes passed\n";

$eikohList='<a href="/shopdetail/000000002622/ct200/page1/recommend/"><img src="https://makeshop-multi-images.akamaized.net/eikoh/shopimages/01/00/main_2622.jpg">サンリオキャラクターズ ラブレターフォーユーマスコット1</a>';
$eikohRows=news_eikoh_rows($eikohList);check(count($eikohRows)===1);check($eikohRows[0]['source']==='エイコープライズ');check($eikohRows[0]['date']==='');check($eikohRows[0]['tipsOnly']===true);
$eikohUrl='https://www.eikoh-prize.jp/shopdetail/000000002622/ct200/page1/recommend/';
$eikohDetail='<meta property="og:url" content="https://www.eikoh-prize.jp/shopdetail/000000002622/"><div id="r_detailWrap"><div id="itemInfo"><h2>サンリオキャラクターズ ラブレターフォーユーマスコット1</h2><div class="detailTxt">9月1週より順次登場</div></div><div id="itemImg"><img src="https://makeshop-multi-images.akamaized.net/eikohprize/itemimages/000000002622_main.jpg"></div></div>';
$eikohItem=news_parse($eikohDetail,$eikohUrl);check($eikohItem['schedule']==='登場時期：9月1週より順次登場');check($eikohItem['date']==='');check($eikohItem['tipsOnly']===true);
check(news_url('https://www.eikoh-prize.jp.evil.example/shopdetail/000000002622/ct200/page1/recommend/')==='');check(news_eikoh_identity_matches($eikohUrl,'https://www.eikoh-prize.jp/shopdetail/000000002622/'));check(!news_eikoh_identity_matches($eikohUrl,'https://www.eikoh-prize.jp/shopdetail/000000002657/'));check(news_image_url('https://makeshop-multi-images.akamaized.net/eikoh/shopimages/01/00/main_2622.jpg?cmsp_timestamp=1')==='https://makeshop-multi-images.akamaized.net/eikoh/shopimages/01/00/main_2622.jpg');
check(news_image_url('https://makeshop-multi-images.akamaized.net.eikoh/shopimages/01/00/main_2622.jpg')==='');check(news_url('https://www.eikoh-prize.jp/shopdetail/000000002657/ct200/page1/recommend/')==='https://www.eikoh-prize.jp/shopdetail/000000002657/ct200/page1/recommend/');check($eikohItem['image']==='https://makeshop-multi-images.akamaized.net/eikohprize/itemimages/000000002622_main.jpg');
check(news_feed_source(['kind'=>'html','url'=>'https://prtimes.jp/topics/keywords/test'])==='PR TIMES');
check(news_feed_source(['kind'=>'html','url'=>'https://www.sanrio.co.jp/news/'])==='サンリオ公式');check(news_feed_source(['kind'=>'eikoh','url'=>'https://www.eikoh-prize.jp/shopbrand/ct200/'])==='エイコープライズ');
$status=news_source_statuses(['サンリオ公式'=>['ok'=>2,'failed'=>1],'サンキューマート'=>['ok'=>0,'failed'=>1],'フリュー'=>['ok'=>1,'failed'=>0],'エイコープライズ'=>['ok'=>1,'failed'=>0]],[['source'=>'サンリオ公式']]);
check($status['サンリオ公式']['state']==='partial');check($status['サンリオ公式']['count']===1);check($status['サンキューマート']['state']==='failed');check($status['フリュー']['state']==='ok');check($status['エイコープライズ']['state']==='ok');
check(news_source_statuses(['リーメント'=>['ok'=>1,'failed'=>2]],[])['リーメント']['state']==='failed');
echo "Per-source partial, failed and empty successful feed states passed\n";

// Captured MakeShop structure, replayed in the actual EUC-JP wire encoding.
$eikohFixture=mb_convert_encoding(file_get_contents(__DIR__.'/eikoh-news-detail.html'),'EUC-JP','UTF-8');
$liveUrl='https://www.eikoh-prize.jp/shopdetail/000000002621/ct200/page1/recommend/';
$live=news_parse($eikohFixture,$liveUrl);
check($live['title']==='サンリオキャラクターズ ラブレターフォーユーフェイスマスコット');
check($live['schedule']==='登場時期：9月2週より順次登場');
check($live['images']===['https://makeshop-multi-images.akamaized.net/eikohprize/itemimages/0000000026212_DKVHku0.jpg']);
$encodedList=mb_convert_encoding('<meta charset="EUC-JP">'.$eikohList,'EUC-JP','UTF-8');
check(count(news_eikoh_rows($encodedList))===1);
foreach([
 str_replace('000000002621/','000000002622/',$eikohFixture),
 str_replace('0000000026212_DKVHku0','000000009999_wrong',$eikohFixture),
 str_replace(mb_convert_encoding($live['title'],'EUC-JP','UTF-8'),'unrelated product',$eikohFixture),
 str_replace('detailTxt','unrelated',$eikohFixture),
] as $invalid){$rejected=false;try{news_parse($invalid,$liveUrl);}catch(RuntimeException $ex){$rejected=true;}check($rejected);}
$eikohThumb='https://makeshop-multi-images.akamaized.net/eikohprize/itemimages/0000000027323_KYSmCwj.jpg';
$eikohHref='/shopdetail/000000002732/ct200/page1/recommend/';
$eikohSplit='<a href="'.$eikohHref.'"><img src="'.$eikohThumb.'"></a><a href="'.$eikohHref.'">サンリオキャラクターズ ふわもにコラージュフェイスマスコット</a>';
check(news_eikoh_rows($eikohSplit)[0]['image']===$eikohThumb);
check(news_eikoh_rows(str_replace('0000000027323_KY','0000000027333_KY',$eikohSplit))[0]['image']==='');
echo "Eikoh EUC-JP product identity and scoped images passed\n";

// A listed set of A-F variants does not authorize model-calculated quantities.
$bubble=post_ai_input(['mode'=>'product','title'=>'11月下旬発売予定 サンリオキャラクターズ bubble pop charm','text'=>"発売時期：11月下旬発売予定\nラインナップ：A スタンダード / B ちどり柄 / C ひやけ / D ピンク / E ブルー / F ブラック\nツヤっと立体仕様のチャーム。取り外し可能なストラップ紐付き。",'links'=>[['kind'=>'rakuten','url'=>'https://a.r10.to/hPDw44']]]);$bubble['url']='product';
$generated="🎀 サンリオキャラクターズ bubble pop charm ✨\n💖 全6種から選べます。\n🗓️ 11月下旬発売予定\n💖 取り外し可能なストラップ紐付き。";
$cleaned=news_groq_validate(json_encode(['body'=>$generated],JSON_UNESCAPED_UNICODE),$bubble);
check(!str_contains($cleaned,'6'));check(!str_contains($cleaned,'全種'));check(str_contains($cleaned,'11月下旬発売予定'));check(str_contains($cleaned,'ストラップ紐付き'));check(str_contains($cleaned,'https://a.r10.to/hPDw44'));check(str_ends_with($cleaned,'#pr'));
$confirmed=$bubble;$confirmed['paragraphs'][]='ラインナップ：全6種';$withCount=news_groq_validate(json_encode(['body'=>$generated],JSON_UNESCAPED_UNICODE),$confirmed);check(str_contains($withCount,'全6種'));
$badSize=$bubble;$badSize['paragraphs'][]='サイズ：169mm';$body="🎀 サンリオキャラクターズ bubble pop charm\nサイズ：6mm。\n🗓️ 11月下旬発売予定";$withoutSize=news_groq_validate(json_encode(['body'=>$body],JSON_UNESCAPED_UNICODE),$badSize);check(!str_contains($withoutSize,'6mm'));
check(news_number_values('１，０７８円、1.5cm、１．５cm')===['1078','1.5']);check(!in_array('6',news_number_values('169mm JAN4550213153506'),true));
$factItem=$groqItem;$factItem['facts']=['発売日'=>'11月20日'];check(str_contains(news_groq_validate(json_encode(['body'=>'🎀 クロミのリボンバッグは11月20日発売予定。']),$factItem),'11月20日'));
try{news_groq_validate(json_encode(['body'=>'全999種です。']),$bubble);check(false);}catch(RuntimeException $e){check(str_contains($e->getMessage(),'本文を変更していません'));}
check(str_contains(news_groq_prompt($bubble),'ラインナップを数えて'));
echo "Product unsupported-number sentences omitted without retries; confirmed facts, whole tokens, release precision and original links preserved\n";

// Rakuten product search passes its item directly, without mode=product.
$book=['title'=>'ぷるぷるゆれる ポムポムプリンが作れる！シリコン型BOOK','url'=>'https://books.rakuten.co.jp/rb/18089315/','rakuten'=>true,'rakutenService'=>'books','paragraphs'=>['ポムポムプリンの形を作れるシリコン型付きの本。お菓子作りを楽しめます。']];
$intro='🎀 ポムポムプリンの形のお菓子作りを楽しめるシリコン型付きBOOKです。';
foreach(["素材：シリコン。","参加費：未確認。","参加料は別途です。"] as $spec){
 $clean=news_groq_validate(json_encode(['body'=>$intro."\n".$spec],JSON_UNESCAPED_UNICODE),$book);
 check(str_contains($clean,'お菓子作りを楽しめる'));check(!str_contains($clean,$spec));
}
$inline=news_groq_validate(json_encode(['body'=>'🎀 素材：シリコン。'.$intro],JSON_UNESCAPED_UNICODE),$book);
check(str_contains($inline,'シリコン型付きBOOK'));check(!str_contains($inline,'素材：'));
foreach(['素材：シリコン。','🎀 参加費：未確認。'] as $only){
 try{news_groq_validate(json_encode(['body'=>$only],JSON_UNESCAPED_UNICODE),$book);check(false);}catch(RuntimeException $e){check(str_contains($e->getMessage(),'本文を変更していません'));}
}
$productClean=news_groq_validate(json_encode(['body'=>"🎀 ウサハナのコスメポーチを紹介します。\n素材：ポリエステル。\n価格未確認。\n在庫あります。\n商品コード：未確認。\nJAN未確認。"],JSON_UNESCAPED_UNICODE),$groqProduct);
check(str_contains($productClean,'コスメポーチを紹介'));check(!preg_match('/素材|価格|在庫|商品コード|JAN/u',$productClean));check(str_contains($productClean,$groqProduct['links'][0]['url']));check(str_ends_with($productClean,'#pr'));
// News outside the product flow keeps its existing rejection rules.
try{news_groq_validate(json_encode(['body'=>$intro.'素材：シリコン。'],JSON_UNESCAPED_UNICODE),$groqItem);check(false);}catch(RuntimeException $e){check(str_contains($e->getMessage(),'不要な仕様'));}
echo "Product-only specification sentences omitted; Rakuten books, inline prose, empty-result protection, original links and news guards passed\n";


$puroUrl='https://www.puroland.jp/goods-feature/embroidery_keychain/';
$puroHtml=<<<'HTML'
<title>刺繍キーホルダー | サンリオピューロランド</title>
<header><a href="/goods/other/"><h4 class="c-card__name">別の商品</h4></a></header>
<main>
 <article><h1>刺繍キーホルダー</h1><div class="c-module-recommend__desc">
 <p><b>2026年12月4日(金)～発売！</b></p><ul><li><p>掲載商品は品切れとなる場合があります。</p></li></ul>
 </div></article>
 <a class="c-card" href="/goods/kitty/"><h4 class="c-card__name">刺繍キーホルダー(ハローキティ)</h4><p class="c-card__price">880円<span>(税込)</span></p></a>
 <a class="c-card" href="/goods/kuromi/"><h4 class="c-card__name">刺繍キーホルダー(クロミ)</h4><p class="c-card__price">880円<span>(税込)</span></p></a>
 <h4 class="c-shop__name">エントランスショップ</h4>
</main>
HTML;
$puro=news_parse($puroHtml,$puroUrl);
check($puro['date']==='');
check($puro['schedule']==='2026年12月4日(金)～発売！');
check(array_column($puro['facts'],'text','kind')===['schedule'=>'2026年12月4日(金)～発売！','price'=>'各880円(税込)','shop'=>'エントランスショップ']);
check(in_array('刺繍キーホルダー(クロミ) 880円(税込)',$puro['paragraphs'],true));
check(!str_contains(implode(' ',$puro['paragraphs']),'別の商品'));
$mixed=news_parse(str_replace('クロミ)</h4><p class="c-card__price">880円','クロミ)</h4><p class="c-card__price">990円',$puroHtml),$puroUrl);
check(!in_array('price',array_column($mixed['facts'],'kind'),true));
$puroDraft=news_groq_validate(json_encode(['body'=>"🧵【ピューロランドの刺繍キーホルダー】🎀\nハローキティやクロミがラインナップ。"],JSON_UNESCAPED_UNICODE),$puro);
foreach(['12月4日','各880円','エントランスショップ','ハローキティ'] as $term)check(str_contains($puroDraft,$term));
echo "Puroland official feature materials and draft passed\n";

$lawsonUrl='https://www.lawson.co.jp/lab/entertainment/art/20261124_kujisanrio.html';
$lawsonImage='https://www.lawson.co.jp/lab/entertainment/art/__icsFiles/afieldfile/2026/11/24/kuji_sanrio.jpg';
$lawson=news_parse('<div id="subhead"><time>2026.11.24</time></div><h1 class="article_title_top">サンリオ当りくじが12月4日(金)～発売開始！</h1><div class="blockTemplateArea"><img src="'.$lawsonImage.'"></div>',$lawsonUrl);
check($lawson['source']==='ローソン'&&$lawson['date']==='2026-11-24'&&$lawson['image']===$lawsonImage&&$lawson['schedule']==='12月4日(金)～発売開始');
$sevenUrl='https://www.sej.co.jp/cmp/snr2610/';
$seven=news_parse('<main><h1>サンリオキャラクターズ</h1><img src="img/yokoku.png"><img src="img/item.png"></main>',$sevenUrl);
check($seven['source']==='セブン‐イレブン'&&$seven['images']===[$sevenUrl.'img/item.png']);
$morinagaUrl='https://www.morinaga.co.jp/company/newsrelease/detail.php?no=3220';
$morinaga=news_parse('<h2 class="mainColumnTitleNews">サンリオ チョコボール 11月4日（水）新発売</h2><div class="releaseDetail"><div class="releaseDetailHeader"><p class="date">2026年10月15日</p></div><img src="/public/newsrelease/web/fix/picture123.jpg"></div>',$morinagaUrl);
check($morinaga['source']==='森永製菓'&&$morinaga['date']==='2026-10-15'&&$morinaga['schedule']==='11月4日（水）新発売'&&$morinaga['image']!=='');

$taitoFixture=json_encode([['BaseShoppingProductData'=>['ProductName'=>'クロミ マスコット','ProductID'=>'0480439610','ImagePath'=>'www.taito.co.jp/Content/images/zone/prize/','ImageName01'=>'480439610.jpg'],'PrizeNaviItemReleaseDateFields'=>'12月3日登場！']],JSON_UNESCAPED_UNICODE);
$taito=news_taito_rows($taitoFixture);
check(count($taito)===1&&$taito[0]['prize']&&$taito[0]['schedule']==='12月3日登場！');
$harmony=news_parse('<h2 class="news-title">35周年グッズ発売日</h2><p class="news-list-date">2026/11/13</p><div class="news-detail-content">11月17日10：00より発売予定です。</div>','https://shop.harmonyland.jp/view/news/20261113111821');
check($harmony['date']==='2026-11-13'&&$harmony['schedule']==='11月17日10：00より発売予定');

$threeCoinsUrl='https://www.palcloset.jp/display/article/detail/?acd=2611293co_002';
$threeCoinsImage='https://contents.palcloset.jp/static/images/article/2611293co_002_01.webp';
$threeCoins=news_parse('<section id="news_detail_l"><div class="detail_title"><p class="title_days">2026.11.27 <span>NEW</span></p><h2>ハローキティ 12月5日発売</h2></div><img src="'.$threeCoinsImage.'"></section>',$threeCoinsUrl);
check($threeCoins['date']==='2026-11-27'&&$threeCoins['schedule']==='12月5日発売'&&$threeCoins['images']===[$threeCoinsImage]);

$kiddyUrl='https://www.kiddyland.co.jp/event/202611masyumaro/';
$kiddyPhoto='https://www.kiddyland.co.jp/wp-content/uploads/fuwanyan202611_1.jpg';
$kiddy=news_parse('<meta property="article:published_time" content="2026-11-12T16:00:00Z"><article class="full-content"><h1>2026年11月27日(金)～「マシュマロみたいなふわふわにゃんこ」新商品</h1><div class="entry clearfix"><img src="/wp-content/uploads/fuwanyan202611_1.jpg"></div></article><img src="/wp-content/uploads/unrelated.jpg">',$kiddyUrl);
check($kiddy['date']==='2026-11-13'&&$kiddy['schedule']==='2026年11月27日(金) 新商品発売'&&$kiddy['images']===[$kiddyPhoto]);
check(news_url('https://www.kiddyland.co.jp/event/page/2/')==='');
$storeUrl='https://www.sanrio.co.jp/news/goods/mx-paseos-apparel-20261111/';
$store=news_parse('<h1>パシオスのサンリオ新商品</h1><section class="c-detail-head"><img src="https://www.sanrio.co.jp/wp-content/uploads/2026/11/test.jpg"></section><section class="c-detail-content"><span class="c-label">発売日：11月21日（土） ※「パシオスNet」は同日10:00～</span></section>',$storeUrl);
check($store['source']==='パシオス'&&$store['publisher']==='サンリオ公式'&&count($store['images'])===1&&str_contains($store['facts'][0]['text'],'同日10:00'));
check(news_sanrio_store('https://www.sanrio.co.jp/news/goods/mx-avail-20261127/')==='アベイル');
check(news_sanrio_store('https://www.sanrio.co.jp/news/goods/mx-shimamura-20261124/')==='しまむら');

$marimoUrl='https://marimocraft.co.jp/event/krm1201/';
$marimo=news_parse('<article class="c-single01"><time datetime="2026-11-26"></time><h1>クロミ POP-UP STORE</h1><div class="c-single01__thum"><img src="/cms_test/wp-content/uploads/2026/11/banner.jpg"></div><table><tr><th>期間</th><td>2026年12月1日(火)～12月13日(日)</td></tr><tr><th>場所</th><td>横浜ポルタ</td></tr></table><h4 id="goods">グッズ</h4><figure><img src="/cms_test/wp-content/uploads/2026/11/product.jpg"></figure><h4>他の情報</h4><img src="/cms_test/wp-content/uploads/2026/11/unrelated.jpg"></article>',$marimoUrl);
check($marimo['timingKind']==='event'&&$marimo['date']==='2026-11-26'&&$marimo['image']==='https://marimocraft.co.jp/cms_test/wp-content/uploads/2026/11/product.jpg');
check($marimo['schedule']==='開催期間：2026年12月1日(火)～12月13日(日)'&&count($marimo['images'])===2);
$enskyUrl='https://www.enskyshop.com/products/detail/32959';
$ensky=news_parse(json_encode(['item_id'=>32959,'name'=>'【予約商品】キティのペーパーシアター ※2027年1月','shipping_start'=>'2027年1月','product_code'=>'4970381534790','characters'=>[['id'=>323]],'price'=>3740,'images'=>['item.jpg']]),$enskyUrl);
check($ensky['timingKind']==='shipping'&&$ensky['date']===''&&$ensky['schedule']==='初回出荷予定：2027年1月'&&$ensky['productCode']==='4970381534790');
$aeonUrl='https://prtimes.jp/main/html/rd/p/000001375.000060567.html';
$aeon=news_parse('<h1>サンリオキャラクターズのカプセルトイ</h1><div id="press-release-body"><p>展開期間：2026年11月11日(水) ～ 無くなり次第終了</p><img src="https://prcdn.freetls.fastly.net/release_image/60567/1375/product.jpg"></div>',$aeonUrl);
check($aeon['source']==='イオンファンタジー'&&$aeon['publisher']==='PR TIMES'&&$aeon['schedule']==='展開開始：2026年11月11日(水)'&&count($aeon['images'])===1);

$dreamsUrl='https://www.dreams6.com/products/mugyuuus/261112.html';
$dreams=news_parse('<main><div><div class="psot-head"><h3 class="psot-head__title">サンリオキャラクターズのむぎゅーずが11月26日(木)より発売。</h3><p class="psot-head__date">2026.11.12</p></div><img src="../../assets/images/products/mugyuuus-sanrio/sample.jpg"></div></main>',$dreamsUrl);
check($dreams['date']==='2026-11-12'&&$dreams['schedule']==='11月26日(木)より発売'&&count($dreams['images'])===1);
$treeUrl='https://tree-village.jp/news/014499.html';
$tree=news_parse('<section id="tvo"><h2>Charaforio POP-UP STORE</h2><div class="top"><p>【開催日程】<br>東京：2026/11/20(金)～12/3(木)<br>横浜：2027/1/27(水)～2/11(木)</p></div><div class="goods"><figure><img src="/news/2026/11/06/goods.jpg"></figure></div></section>',$treeUrl);
check($tree['timingKind']==='event'&&count($tree['facts'])===2&&count($tree['images'])===1);
$namcoUrl='https://prtimes.jp/main/html/rd/p/000000535.000159118.html';
$namco=news_parse('<h1>サンリオキャラクターズのナムコ限定プライズ</h1><div id="press-release-body"><p>2026年11月13日(金)より全国の「ナムコ」で順次展開します。</p><p>サンリオキャラクターズ 星まみれ（ブルー） ぬいぐるみ</p></div>',$namcoUrl);
check($namco['source']==='ナムコ限定プライズ'&&$namco['schedule']==='展開開始：2026年11月13日(金)から順次');
$furyuMatch=['url'=>'https://furyuprize.com/item/22921','title'=>'サンリオキャラクターズ 星まみれ(ブルー) ぬいぐるみ','source'=>'フリュー','schedule'=>'2026年11月2週','date'=>''];
$furyuOther=array_replace($furyuMatch,['url'=>'https://furyuprize.com/item/22922','title'=>'サンリオキャラクターズ 星まみれ(ブルー) ミニマスコット']);
$merged=news_link_namco_products([$namco,$furyuMatch,$furyuOther]);
check(count($merged)===2&&$merged[0]['relatedPressUrl']===$namcoUrl&&!isset($merged[1]['relatedPressUrl']));

$retryDreams=news_select_source_feeds(news_feeds(),'ドリームズ');
check(count($retryDreams)===1&&$retryDreams[0]['kind']==='dreams');
check(news_select_source_feeds(news_feeds(),'https://example.com/')===[]);

$donkiOfficial='https://www.sanrio.co.jp/news/campaign/mx-donki-xmascharm-20261130/';
$donkiDirect='https://www.donki.com/products/sanrio-example/';
$donkiImage=$donkiDirect.'img/title.jpg';
$donkiArticle='<h1>ドン・キホーテ＆アピタ限定！クリスマスチャーム</h1><section class="c-detail-head"><span class="c-label">実施期間：12月3日（木）～なくなり次第終了</span><span class="c-label">配付条件：1会計2,000円（税込み）ごとに1個</span><p>対象商品を税込2,000円購入。</p></section><section class="c-detail-content"><a href="'.$donkiDirect.'">店舗公式</a></section>';
$donki=news_parse($donkiArticle,$donkiOfficial);
check($donki['source']==='ドン・キホーテ'&&$donki['publisher']==='サンリオ公式');
check($donki['schedule']==='実施期間：12月3日（木）～なくなり次第終了');
check(in_array('配付条件：1会計2,000円（税込み）ごとに1個',$donki['paragraphs'],true));
check(array_column($donki['facts'],'kind')===['schedule']);
check($donki['relatedStoreUrl']===$donkiDirect);
$donkiList='<a class="bnrCaption" href="../sanrio-example/">クロミ コラボ<span class="term">2026年12月3日(木)～なくなり次第終了</span></a>'
 .'<a class="bnrCaption" href="../old-sanrio/">サンリオ<span class="term">2025年12月3日</span></a>'
 .'<a class="bnrCaption" href="../other/">他作品<span class="term">2026年12月3日</span></a>';
check(news_donki_candidates($donkiList,strtotime('2026-12-02T12:00:00+09:00'))===[$donkiDirect=>'']);
$donkiDetail=news_parse('<div class="desc_ttl">クロミ コラボ</div><div class="ivent_in"><p>2026年12月3日(木)～なくなり次第終了</p></div><img src="img/title.jpg">',$donkiDirect);
check($donkiDetail['images']===[$donkiImage]&&$donkiDetail['date']==='');
check($donkiDetail['schedule']==='2026年12月3日(木)～なくなり次第終了');
check(news_url('https://www.donki.com/products/contents/')==='');
check(news_url('https://www.donki.com.evil.example/products/sanrio-example/')==='');
check(news_image_url($donkiDirect.'img/../title.jpg')==='');
$donkiFeeds=array_map('news_feed_source',news_select_source_feeds(news_feeds(),'ドン・キホーテ'));
check(in_array('ドン・キホーテ',$donkiFeeds,true)&&in_array('サンリオ公式',$donkiFeeds,true));
echo "Don Quijote direct and partner news passed\n";
