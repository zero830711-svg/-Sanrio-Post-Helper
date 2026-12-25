<?php
define('SO_TEST_ONLY',true);require __DIR__.'/../server/lolipop/sanrio-overseas-photo.php';
$u='https://shoplineimg.com/5cc813ba527c4b0001a31e32/abc/400x.jpg';
$d=['schema'=>1,'items'=>[['identity'=>'test:123','verification'=>'official','images'=>[$u]]]];
if(!so_registered($d,'test:123',$u)||so_registered($d,'other',$u)||so_registered($d,'test:123','https://evil.example/p.jpg')||so_photo_ok('https://shoplineimg.com/other/abc/400x.jpg')||so_photo_ok('https://www.easycard.com.tw/a/%2e%2e/b.jpg'))throw new RuntimeException('Photo validation failed');
echo "Sanrio overseas exact item photo validation passed\n";
