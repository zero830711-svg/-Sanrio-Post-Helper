<?php
if(!getenv('GITHUB_ACTIONS'))return;
define('OTAOTA_TEST',true);
require_once __DIR__.'/../server/lolipop/otaota.php';
try{
 $html=news_fetch('https://www.gourmandise.jp/view/item/000000011191');
 $doc=new DOMDocument();@$doc->loadHTML($html);
 foreach($doc->getElementsByTagName('img') as $i=>$n){
 $u=$n->getAttribute('data-src')?:$n->getAttribute('src');
 if(!preg_match('~(?:jpg|webp|png)~i',$u)||$i>95)continue;
 echo "GALLERYCHECK ".$i." ".substr(parse_url($u,PHP_URL_HOST).parse_url($u,PHP_URL_PATH),0,148)." ".$n->parentNode->nodeName." ".substr($n->parentNode->parentNode->getAttribute('class'),0,56)."\n";
 }
}catch(Throwable $e){echo "GALLERYCHECK unavailable\n";}
