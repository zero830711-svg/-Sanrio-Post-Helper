<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require __DIR__.'/../server/lolipop/chiikawa-collect.php';
function photos_ok(bool $ok,string $msg):void{if(!$ok)throw new RuntimeException($msg);}
$url='https://www.chiikawamogumogu.jp/2026/12/01/post-2848/';
$origin='https://www.chiikawamogumogu.jp';
$name='鎌倉HPヘッダー画像.png';
$html='<meta property="og:image" content="'.$origin.'/prod/wp-content/themes/chiikawa/images/common/ogp.png"><section class="news_single"><div class="left_box"><img src="'.$origin.'/prod/wp-content/uploads/2026/11/'.$name.'"></div></section>';
$rows=chii_event_photos('mogumogu',$html,$url);
photos_ok($rows===[$origin.'/prod/wp-content/uploads/2026/11/'.rawurlencode($name)],'Kamakura poster uses escaped official article image, never the generic OG');
$r=chii_row('mogumogu',['source'=>'ちいかわもぐもぐ本舗','title'=>'ちいかわもぐもぐ本舗 鎌倉店 OPEN！','otaTopic'=>'chiikawa','url'=>$url,'images'=>array_merge($rows,['https://other.test/foreign.png'])]);
photos_ok($r['item']['images']===$rows&&$r['item']['image']===$rows[0],'Stored gallery is source-scoped and supplies the thumbnail');
photos_ok(!chii_extra_image('mogumogu',$origin.'/prod/wp-content/uploads/2026/11/a%2fb.png'),'An encoded slash is not a filename');
photos_ok(chii_event_photos('chiikawapark','<main><img src="/cms/images/news/120902.jpg"><img src="/cms/images/news/120903.jpg"><img src="/cms/images/nav.png"></main>','https://chiikawapark-tokyo.jp/news/3d0vlu8v1egb/')===['https://chiikawapark-tokyo.jp/cms/images/news/120902.jpg','https://chiikawapark-tokyo.jp/cms/images/news/120903.jpg'],'Park preserves actual article images in order only');
photos_ok(!chii_event_photo('info','https://chiikawa-info.jp/p26/another/img/main.jpg','https://chiikawa-info.jp/p26/this/index.html'),'Do not borrow images from a different event');
echo "Chiikawa photo fixtures passed\n";
$seven='<img src="/library/contents/cmp/ck2612/matome/img/img_items_collabo.jpg"><img src="/library/contents/cmp/other/kv_else.jpg"><img src="/library/contents/cmp/ck2612/matome/img/kv_ck2612.jpg"><img src="/library/contents/cmp/ck2612/matome/img/kv_logo.jpg">';
photos_ok(chii_seven_campaign_photos(news_doc($seven),'https://www.sej.co.jp/cmp/ck2612.html')===['https://www.sej.co.jp/library/contents/cmp/ck2612/matome/img/kv_ck2612.jpg','https://www.sej.co.jp/library/contents/cmp/ck2612/matome/img/img_items_collabo.jpg'],'Seven shows hero and actual collab product pictures only for this campaign');
$linked=str_replace('</section>','<a href="'.CHII_KAMAKURA_PRESS.'">公式プレスリリース</a></section>',$html);
photos_ok(chii_with_event_photos(['url'=>$url],'mogumogu',$linked)['images']===[CHII_KAMAKURA_PRESS_IMAGE,...$rows],'Kamakura uses its explicitly cross-linked publisher photo while retaining the venue original');
photos_ok(chii_with_event_photos(['url'=>$url],'mogumogu',$html)['images']===$rows,'A same-site URL alone does not import an outside photo');

$foreignUrl='https://www.sina.cn/news/detail/123.html';
$foreignImage='https://wx1.sinaimg.cn/middle/official.jpg';
$foreignFeed=['schema'=>1,'items'=>[['url'=>$foreignUrl,'verification'=>'official','images'=>[$foreignImage]]]];
photos_ok(chii_overseas_snapshot_has($foreignFeed,$foreignUrl,$foreignImage),'Overseas photo is attached to the exact official snapshot row');
photos_ok(!chii_overseas_snapshot_has($foreignFeed,'https://www.sina.cn/news/detail/124.html',$foreignImage),'Overseas image cannot be taken from a different article');
photos_ok(!chii_overseas_snapshot_has($foreignFeed,$foreignUrl,'https://wx1.sinaimg.cn/middle/other.jpg'),'Unregistered images rejected');
foreach(['https://evil.example/x.jpg','https://wx1.sinaimg.cn@evil.example/x.jpg','https://wx1.sinaimg.cn:8443/x.jpg','https://wx1.sinaimg.cn/%2e%2e/x.jpg','https://wx1.sinaimg.cn/x.svg'] as $unsafe)photos_ok(!chii_overseas_photo_ok($unsafe),'Unsafe overseas image refused');
echo "Overseas photo scope fixtures passed\n";
