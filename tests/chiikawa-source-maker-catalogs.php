<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require_once __DIR__.'/../server/lolipop/chiikawa-collect.php';
function catalogs_ok(bool $t,string $m):void{if(!$t)throw new RuntimeException($m);}
$now=new DateTimeImmutable('2026-12-19T14:20:00+09:00');
$sh='<article class="fs-c-productListItem"><div class="fs-c-productListItem__image"><img data-layzr="https://cocobeaumo.itembox.cloud/product/069/000000006900/000000006900-01.jpg?size=m"></div><h2><a href="/c/character/charaChiikawa/CW02102"><span class="fs-c-productName__name">ちいかわ ミニトートバッグ chiikawa 粧美堂 shobido</span></a></h2><span class="fs-c-price__value">3,630</span></article>';
$r=array_values(chii_catalog_entries('shobido',$sh))[0]??[];
catalogs_ok($r&&$r['title']==='ちいかわ ミニトートバッグ'&&$r['price']==='3,630円'&&$r['catalogRank']===1&&isset($r['image']),'Shobido scoped official product, exact price, and listing order');
catalogs_ok(chii_row('shobido',$r)['facts']['release']===null,'Listing order is not release date');
$sun='<div class="main-wrapper-archive-01-body-box-box"><ul><li><div class="main-wrapper-archive-01-body-box-box-title"><a href="https://www.sun-star-st.jp/items/261003024327/">【12月中旬発売】アニメちいかわ</a></div><img src="https://www.sun-star-st.jp/_GgN4t0LN/wp-content/uploads/2026/10/test.webp"></li></ul></div>';
$r=array_values(chii_catalog_entries('sunstar',$sun))[0];
$r=chii_catalog_detail('sunstar',$r,'<meta property="article:published_time" content="2026-11-04T04:57:14+00:00">',$now);
catalogs_ok($r['dateFacts']===['announced'=>'2026-11-04']&&str_contains($r['schedule'],'12月中旬'),'Yearless Sun-Star release is not inferred from article date');
$aga='<main><a href="/product/chiikawa/2171"><img src="/_next/image?url=https%3A%2F%2Fagatsuma.co.jp%2Fproduct%2Fnew_goods%2Fimage%2Fchiikawa%2F4971404325111_s.jpg"><p>ラブあみ ちいかわ マスコットメーカー</p></a></main>';
$r=array_values(chii_catalog_entries('agatsuma',$aga))[0];
$r=chii_catalog_detail('agatsuma',$r,'<main><p>2025年9月発売</p><h1>ラブあみ ちいかわ マスコットメーカー</h1><p>メーカー希望小売価格：税込6,600円（税抜6,000円）</p><p>商品番号：4971404325111</p></main>',$now);
catalogs_ok($r&&$r['dateFacts']['release']==='2025-09'&&$r['catalogOnly']&&$r['price']==='6,600円'&&isset($r['image']),'Agatsuma separates older catalog and preserves official timing');
$ep='<div class="item_box"><div class="item_img"><img src="img/catalog/item/w166.jpg"></div><div class="itemname"><a href="item/w166.php">ちいかわ きらめきスイーツDX</a></div><div class="price">メーカー希望小売価格：<br>6,980円(税込) / 6,345円(税抜)</div></div>';
$r=array_values(chii_catalog_entries('epoch',$ep))[0];
catalogs_ok($r['catalogOnly']&&!$r['dateFacts']&&isset($r['image']),'Epoch product page does not imply date');
$max='<a class="p-product-list__link" href="/ja/product/1145554"><figure><img src="/gsc-webrevo-sdk-storage-prd/product/image/1145554/fig.jpg"></figure><div class="b-product-item__logo"><img alt="マックスファクトリー"></div><h2>ねんどろいど くりまんじゅう</h2><span class="c-price__main">￥5,800</span></a>';
$row=array_values(chii_catalog_entries('maxfactory',$max))[0];
$d='<div id="specification"><dl><dt><h3>作品名</h3></dt><dd>ちいかわ</dd></dl><dl><dt><h3>発売月</h3></dt><dd>2027年5月</dd></dl></div><script type="application/ld+json">{"@type":"Product","productID":"1145554","brand":"マックスファクトリー","gtin":"4545784070543"}</script>';
$r=chii_catalog_detail('maxfactory',$row,$d,$now);
catalogs_ok($r&&$r['dateFacts']['release']==='2027-05'&&$r['verifiedJan']==='4545784070543','Max Factory attribution and explicit period');
catalogs_ok(chii_catalog_detail('maxfactory',$row,str_replace('"brand":"マックスファクトリー"','"brand":"異なるメーカー"',$d),$now)===null,'Reject other manufacturers on same storefront');
catalogs_ok(!chii_extra_image('maxfactory','https://www.goodsmile.com/unrelated/figure.jpg'),'Tight image path');
echo "Official manufacturer expansion fixtures passed\n";

$epoch=['title'=>'ちいかわ きらめきスイーツDX','source'=>'エポック社','url'=>'https://epoch.jp/ty/whip/item/w166.php','otaTopic'=>'chiikawa','catalogOnly'=>true];
$t=$now->getTimestamp();
$cache=chii_json(['source'=>'epoch','items'=>[$epoch],'fetchedAt'=>gmdate('c',$t)]);
catalogs_ok(chii_public_backup('epoch',$cache,$t+60)['snapshot']===true,'Fresh official Epoch catalog can fall back if the live fetch is unavailable');
catalogs_ok(chii_public_backup('epoch',$cache,$t+37*3600)===null&&chii_public_backup('agatsuma',$cache,$t+60)===null,'Epoch fallback is neither stale nor cross-source');

$heart='<section class="p-product"><ul><li class="p-product-list__item"><a href="https://heart-ltd.jp/product/112100/"><img class="c-post-item__img" src="https://heart-ltd.jp/wp-content/uploads/2026/09/127431-480x480.jpg"><p class="c-post-item__date-txt">2027年1月中旬発売</p><h3 class="c-post-item__ttl">ちいかわチョコラッピング缶</h3></a></li><li class="p-product-list__item"><a href="https://heart-ltd.jp/product/999999/"><h3 class="c-post-item__ttl">無関係なお菓子</h3></a></li></ul></section>';
$rs=array_values(chii_catalog_entries('heart',$heart));
catalogs_ok(count($rs)===1&&$rs[0]['dateFacts']['release']==='2027-01/中旬'&&isset($rs[0]['image']),'Heart lists only Chiikawa and keeps mid-month precision');
$detail='<link rel="canonical" href="https://heart-ltd.jp/product/112100/"><p class="p-single-data__date">2027年1月11日発売</p><table class="p-single-data__detail"><tr><th>本体価格</th><td>2100円</td></tr><tr><th>税込み価格</th><td>2268円</td></tr><tr><th>JANコード</th><td>4977629664448</td></tr></table>';
$r=chii_catalog_detail('heart',$rs[0],$detail,$now);
catalogs_ok($r&&$r['price']==='2268円'&&$r['dateFacts']['release']==='2027-01-11'&&chii_row('heart',$r)['jan']==='4977629664448','Heart uses exact date from official detail, tax-included price and validated JAN');
catalogs_ok(chii_catalog_detail('heart',$rs[0],str_replace('112100','112099',$detail),$now)===null,'Heart does not import another product detail after a redirect');

$maru='<div class="pdt_lineup_container"><table><tr><td><a href="/cms/web/viewitem/5943/1"><img src="https://static.marumiya.co.jp/uploads/images/19717478466ab5c6ef767cd2.32578503.jpg"></a></td></tr><tr><td><a class="btn_opac02" href="/cms/web/viewitem/5943/1 ">期間限定&#13;&#10;アニメちいかわ&#13;&#10;ほうれんそうのポタージュ</a></td></tr></table></div>';
$rs=chii_catalog_entries('marumiya',$maru);
$r=chii_maru_enrich($rs,'<div class="itemUnit"><h3>期間限定<br>アニメちいかわ<br>ほうれんそうのポタージュ</h3><b class="series_imp">※販売期間は、<br>2026年10月22日（木）～2027年2月28日（日）までを予定しております。</b><p class="itemInfo">17.8g 216円 ※表示価格は希望小売価格（税込み）</p></div>')[0];
catalogs_ok($r['price']==='216円'&&isset($r['image'])&&$r['catalogOnly']&&str_contains($r['schedule'],'2027年2月28日')&&chii_row('marumiya',$r)['facts']['release']===null,'Marumiya links CMS identities, matches titles exactly, and keeps sales window out of release fields');

$dreams='<section class="column4"><p class="itemThumb"><img src="https://image1.shopserve.jp/dreams6-shop.com/pic-labo/llimg/hippers_chiikawa_assort.png?t=20251007162215"></p><h2><a href="/SHOP/HIP67007assort.html">HIPPERS CHIIKAWA ヒッパーズ ちいかわ (Assort Box)</a></h2><span class="selling_price">&#165;17,160</span></section>';
$rs=array_values(chii_catalog_entries('dreams',$dreams));
$details='<script type="application/ld+json">[{"@type":"Product","name":"HIPPERS CHIIKAWA ヒッパーズ ちいかわ (Assort Box)","brand":{"name":"Dreams Inc."},"sku":"HIP67007assort","gtin13":["4542202670071"]}]</script>';
$r=chii_catalog_detail('dreams',$rs[0],$details,$now);
catalogs_ok($r&&$r['catalogOnly']&&$r['price']==='17,160円'&&chii_row('dreams',$r)['jan']===null,'Dreams keeps assortment distinct even when it advertises the single-item JAN');
$single=$rs[0];$single['title']=str_replace(' (Assort Box)','',$single['title']);$single['url']=str_replace('assort.html','.html',$single['url']);
$one=chii_catalog_detail('dreams',$single,str_replace([' (Assort Box)','HIP67007assort'],['','HIP67007'],$details),$now);
catalogs_ok($one&&chii_row('dreams',$one)['jan']==='4542202670071'&&chii_row('dreams',$one)['key']!==chii_row('dreams',$r)['key'],'Dreams single keeps its verified GTIN without collapsing the assortment');
catalogs_ok(chii_catalog_detail('dreams',$rs[0],str_replace('Dreams Inc.','Other Brand',$details),$now)===null,'Dreams rejects a generic seller without verified maker');
catalogs_ok(!chii_extra_image('dreams','https://image1.shopserve.jp/other_shop/pic-labo/a.jpg'),'Do not accept unrelated CDN client paths');

$history=chii_maxfactory_sales_history('【販売：2023年12月】【二次再販：2026年07月】【再販：2024年08月】');
if($history!==['date'=>'2026-07','label'=>'二次再販'])throw new RuntimeException('Select the latest confirmed sale period, not the last markup token');
if(chii_maxfactory_sales_history('【再販：2026年02月30日】【出荷：2026年09月】')!==null)throw new RuntimeException('Invalid dates and shipment are not sales history');
if(chii_maxfactory_sales_history('【販売：2026年07月】【再販：2026年07月】')!==null)throw new RuntimeException('Conflicting labels must not be guessed');
$makerItem=chii_partner_row('maxfactory','https://www.goodsmile.com/ja/product/12139','ちいかわ ねんどろいど うさぎ',[],'メーカー公式の商品掲載','','5,800円');
$makerPage='<div id="specification"><dl><dt><h3>作品名</h3></dt><dd>ちいかわ</dd><dt><h3>関連情報</h3></dt><dd>【販売：2023年12月】【二次再販：2026年07月】【再販：2024年08月】</dd></dl></div><script type="application/ld+json">{"@type":"Product","productID":"12139","brand":"マックスファクトリー","gtin":"4545784014998"}</script>';
$checked=chii_catalog_detail('maxfactory',$makerItem,$makerPage,new DateTimeImmutable('2026-12-20T12:00:00+09:00'));
$view=chii_row('maxfactory',$checked)['item']??[];
if(empty($view['catalogOnly'])||($view['dateFacts']['release']??'')!=='2026-07'||!str_contains($view['schedule'],'二次再販時期'))throw new RuntimeException('Catalog is not an observed new release or stock claim');
echo "Max Factory official historical sales dates and catalog classification verified
";

$lec='https://lecinc.itembox.cloud/product/026/000000002663/000000002663-';
$lecFixture='<article class="fs-c-productListItem" data-product-id="2663"><h2><a href="/c/03babykids/4903320000360"><span class="fs-c-productName__name">ちいかわ ステップアップ箸</span></a></h2><span class="fs-c-price__value">1,100</span><div class="fs-c-productListItem__image"><img data-layzr="'.$lec.'01.jpg?size=m"></div><figure class="fs-c-productImageModalCarousel__figure"><img data-src="'.$lec.'10.jpg?size=xl"></figure><figure class="fs-c-productImageModalCarousel__figure"><img data-src="'.$lec.'01.jpg?size=xl"></figure><figure class="fs-c-productImageModalCarousel__figure"><img data-src="https://lecinc.itembox.cloud/product/026/000000002662/000000002662-01.jpg"></figure></article>';
$l=array_values(chii_household_maker_rows('lec',$lecFixture))[0];
catalogs_ok($l['price']==='1,100円'&&$l['images']===[$lec.'10.jpg?size=xl',$lec.'01.jpg?size=xl'],'LEC carousel order, no thumbnail duplicates or foreign-product photos');
catalogs_ok(chii_row('lec',$l)['item']['images']===$l['images'],'LEC gallery survives storage');
$yUrl='https://yamakashoten.official.ec/items/142054148';$yTitle='【ちいかわ】寿司湯呑(日常)【CKW50】CKW51-327';$yi='https://baseec-img-mng.akamaized.net/images/item/origin/c5a78efedec01766d162129a3e67b6eb.jpg';
$year='<a class="items-grid_anchor_x" href="'.$yUrl.'"><p class="items-grid_itemTitleText_x">'.$yTitle.'</p><p class="items-grid_price_x">¥1,650</p><img class="items-grid_image_x" src="'.$yi.'?imformat=generic"></a>';
$y=array_values(chii_household_maker_rows('yamaka',$year))[0];
$detail='<link rel="canonical" href="'.$yUrl.'"><script type="application/ld+json">'.json_encode(['@type'=>'Product','name'=>$yTitle,'image'=>[$yi.'?imformat=generic'],'offers'=>['price'=>'1650','priceCurrency'=>'JPY']]).'</script>';
catalogs_ok(chii_household_yamaka_detail($y,$detail)['images']===[$yi]&&chii_row('yamaka',$y)['item']['catalogOnly'],'Yamaka verified official listing, not false new release');
$murl='https://chiikawamarket.jp/products/4548598445675';
$mrow=array_values(chii_household_maker_rows('morishita','<a id="CardLink-1" href="/collections/vendors/products/4548598445675">ちいかわ クッションカバー（くりまんじゅう フラワー）</a>'))[0];
$mphoto='//cdn.shopify.com/s/files/1/0626/7142/1681/files/4548598445675_1.jpg?v=1783407813';
$md=['vendor'=>'モリシタ','handle'=>'4548598445675','title'=>$mrow['title'],'price'=>132000,'images'=>[$mphoto]];
$mdetail=chii_household_morishita_detail($mrow,json_encode($md));
catalogs_ok($mdetail['url']===$murl&&$mdetail['price']==='1,320円'&&$mdetail['images']===['https:'.$mphoto],'Morishita exact licensed shop vendor and official images');
$md['vendor']='別のメーカー';catalogs_ok(chii_household_morishita_detail($mrow,json_encode($md))===null,'Exclude other maker');
echo "Household maker fixtures passed\n";
