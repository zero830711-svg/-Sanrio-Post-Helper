<?php
declare(strict_types=1);
define('CHII_COLLECT_TEST',true);
require_once __DIR__.'/../server/lolipop/chiikawa-collect.php';
$url='https://www.parade-inc.net/products/p261206';
$title='ちいかわ 焼肉・お寿司・カニ マスコット';
$base='https://www.parade-inc.net/wp-parade/wp-content/uploads/2026/12/chiikawa_yakiniku_sushi_and_crab_mascot_';
$images=array_map(fn($n)=>$base.sprintf('%02d',$n).'-1.jpg',range(1,5));
$slide=fn($v)=>'<div class="swiper-slide"><img src="'.$v.'"></div>';
$slides=implode('',array_map($slide,$images)).$slide($images[0]).$slide('https://evil.example/other.jpg');
$thumbs=implode('',array_map(fn($v)=>$slide(str_replace('.jpg','-750x750.jpg',$v)),$images));
$fixture='<html><head><link rel="canonical" href="'.$url.'"></head><body><h1 class="product-title">'.$title.'</h1><div class="product-image"><div class="swiper itemSwiper"><div class="swiper-wrapper">'.$slides.'</div></div><div class="swiper itemThumbSwiper"><div class="swiper-wrapper">'.$thumbs.'</div></div></div><img src="'.$base.'other.jpg"></body></html>';
function gallery_check(bool $ok,string $why):void{if(!$ok)throw new RuntimeException($why);}
gallery_check(chii_parade_slides('parade_prize',$fixture,$url,$title)===$images,'five originals in official order, no thumbnails, duplicates or unrelated images');
gallery_check(chii_parade_slides('parade_prize',$fixture,$url,'違う商品')===[],'wrong title excluded');
gallery_check(chii_parade_slides('parade_prize',$fixture,str_replace('261206','261207',$url),$title)===[],'wrong canonical excluded');
gallery_check(chii_parade_slides('parade_caps',$fixture,$url,$title)===[],'wrong feed excluded');
$cap=str_replace('/p261206','/c261206',$url);
gallery_check(chii_parade_slides('parade_caps',str_replace($url,$cap,$fixture),$cap,$title)===$images,'capsule gallery uses same shape');
if(isset($argv[1]))gallery_check(chii_parade_slides('parade_prize',file_get_contents($argv[1]),$url,$title)===$images,'official real page five distinct full-sized images');
echo "Parade gallery fixture: 5 originals verified\n";
