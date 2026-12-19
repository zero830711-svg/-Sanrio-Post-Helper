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
