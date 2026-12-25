<?php
define('SO_TEST_ONLY',true);require __DIR__.'/../server/lolipop/sanrio-overseas-photo.php';
$u='https://shoplineimg.com/5cc813ba527c4b0001a31e32/abc/400x.jpg';
$d=['schema'=>1,'items'=>[['identity'=>'test:123','verification'=>'official','images'=>[$u]]]];
if(!so_registered($d,'test:123',$u)||so_registered($d,'other',$u)||so_registered($d,'test:123','https://evil.example/p.jpg')||so_photo_ok('https://shoplineimg.com/other/abc/400x.jpg')||so_photo_ok('https://www.easycard.com.tw/a/%2e%2e/b.jpg'))throw new RuntimeException('Photo validation failed');
if(!so_photo_ok('https://niceghostclub.cafe24.com/product/a.jpg')||so_photo_ok('https://niceghostclub.cafe24.com/other/a.jpg')||!so_photo_ok('https://godomall.speedycdn.net/3389a8ce9a60e19be9e9c1359129582d/goods/123/image/a.jpg')||so_photo_ok('https://godomall.speedycdn.net/other/goods/123/image/a.jpg'))throw new RuntimeException('New source path validation failed');
if(function_exists('imagecreatetruecolor')&&function_exists('imagepng')){
 $im=imagecreatetruecolor(8,4);ob_start();imagepng($im);$png=ob_get_clean();imagedestroy($im);$small=so_resize($png,so_valid_image($png),4);$size=so_valid_image($small);
 if($size[0]!==4||$size[1]!==2)throw new RuntimeException('Preview must preserve aspect ratio');
}
echo "Sanrio overseas exact item photo validation passed\n";
