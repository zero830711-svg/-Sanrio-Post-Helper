<?php
declare(strict_types=1);

// Only article artwork, never site-wide OG cards, navigation or unrelated items.
function chii_event_photo(string $source,string $raw,string $url):string {
 $raw=trim($raw);$p=parse_url($raw);
 if(!$p||isset($p['query'])||isset($p['fragment'])||isset($p['user'])||isset($p['pass'])||isset($p['port']))return '';
 $origin=match($source){'mogumogu'=>'www.chiikawamogumogu.jp','chiikawapark'=>'chiikawapark-tokyo.jp','info'=>'chiikawa-info.jp',default=>''};
 if(!$origin)return '';
 $path=$p['path']??'';
 if(isset($p['host'])){
  if(($p['scheme']??'')!=='https'||$p['host']!==$origin)return '';
 }elseif(!str_starts_with($path,'/')){
  if($source!=='info'||!preg_match('~^\.?/?(?:img|images)/~D',$path))return '';
  $path=dirname((string)parse_url($url,PHP_URL_PATH)).'/'.preg_replace('~^\./~','',$path);
 }
 $pattern=match($source){
  'mogumogu'=>'~^(/(?:prod/)?wp-content/uploads/20[0-9]{2}/[0-9]{2}/)([^/]+\.(?:jpe?g|png|webp))$~iuD',
  'chiikawapark'=>'~^(/cms/images/news/)([^/]+\.(?:jpe?g|png|webp))$~iuD',
  'info'=>'~^(/p[0-9]{2}/[a-zA-Z0-9_-]+/(?:img|images)/)([^/]+\.(?:jpe?g|png|webp))$~iuD',
 };
 if(!preg_match($pattern,$path,$m))return '';
 if($source==='info'&&!str_starts_with($m[1],dirname((string)parse_url($url,PHP_URL_PATH)).'/'))return '';
 $file=rawurldecode($m[2]);
 if(preg_match('~[\x00-\x20/\\\\]|logo|icon|no[-_]?image|placeholder|coming[-_]?soon~iu',$file)||!preg_match('~^[\p{L}\p{N}\p{M}_.%()+-]+$~uD',$file))return '';
 return 'https://'.$origin.$m[1].rawurlencode($file);
}
function chii_event_photos(string $source,string $html,string $url):array {
 if(!$html)return [];
 $x=news_doc($html);
 $selector=match($source){
  'mogumogu'=>'//section[contains(concat(" ",normalize-space(@class)," ")," news_single ")]//div[contains(concat(" ",normalize-space(@class)," ")," left_box ") or contains(concat(" ",normalize-space(@class)," ")," right_box ")]//img',
  'chiikawapark'=>'//main//img',
  'info'=>'//meta[@property="og:image"]',
  default=>'',
 };
 if(!$selector)return [];
 $out=[];
 foreach($x->query($selector) as $img){
  $u=chii_event_photo($source,$source==='info'?$img->getAttribute('content'):($img->getAttribute('data-src')?:$img->getAttribute('src')),$url);
  if($u)$out[$u]=true;
  if(count($out)>=12)break;
 }
 return array_keys($out);
}
const CHII_KAMAKURA_NOTICE='https://www.chiikawamogumogu.jp/2026/12/01/post-2848/';
const CHII_KAMAKURA_PRESS='https://prtimes.jp/main/html/rd/p/000000192.000035374.html';
const CHII_KAMAKURA_PRESS_IMAGE='https://prcdn.freetls.fastly.net/release_image/35374/192/35374-192-ace717bdb748c725efb0e4d6f70a1420-1200x700.jpg';
function chii_seven_photo_path(string $path):bool {
 if(preg_match('~^/library/contents/products/ehomaki2027/img/items/(?:salad|seafood-cutlet)-no-text\.jpg$~D',$path))return true;
 return preg_match('~^/(?:library/contents/)?cmp/[a-z0-9_-]+/(?:[a-z0-9_-]+/)*[a-z0-9_-]+\.(?:jpe?g|png|webp)$~iD',$path)
  &&!preg_match('/logo|icon|coming[-_]?soon|placeholder|no[-_]?image|prev|next/i',basename($path));
}
function chii_seven_campaign_photos(DOMXPath $x,string $url):array{
 if(!preg_match('~^https://www\.sej\.co\.jp/cmp/([a-z0-9_-]+)\.html$~D',$url,$m))return [];
 $photos=[];
 foreach($x->query('//meta[@property="og:image"]/@content | //img/@src | //img/@data-src') as $node){
  $raw=trim($node->nodeValue);
  if(str_starts_with($raw,'/')&&!str_starts_with($raw,'//'))$raw='https://www.sej.co.jp'.$raw;
  $path=parse_url($raw,PHP_URL_PATH)?:'';
  if(!preg_match('~^/(?:library/contents/)?cmp/'.preg_quote($m[1],'~').'/~D',$path)||!chii_extra_image('seven',$raw))continue;
  if(!preg_match('/^(?:kv|main(?:[-_]|\.)|img_(?:items|product|goods|prize)|item|product|goods|prize)/i',basename($path)))continue;
  $photos[$raw]=preg_match('/^(?:kv|main)/i',basename($path))?0:1;
 }
 asort($photos);return array_slice(array_keys($photos),0,12);
}
function chii_with_event_photos(array $row,string $source,string $body):array {
 $images=chii_event_photos($source,$body,(string)($row['url']??''));
 if($source==='mogumogu'&&($row['url']??'')===CHII_KAMAKURA_NOTICE&&$body&&news_doc($body)->query('//section[contains(concat(" ",normalize-space(@class)," ")," news_single ")]//a[@href="'.CHII_KAMAKURA_PRESS.'"]')->length>0){
  // Lead image from the operator's own press release, linked by this exact notice.
  array_unshift($images,CHII_KAMAKURA_PRESS_IMAGE);$images=array_slice(array_values(array_unique($images)),0,12);
 }
 if($images){$row['images']=$images;$row['image']=$images[0];}
 return $row;
}
function chii_gour_slides(string $html,string $id):array{
 if(!preg_match('/^\d{12}$/D',$id))return [];
 $slides=[];
 preg_match_all('~(?:https:)?//makeshop-multi-images\.akamaized\.net/gourmandise/shopimages/\d{2}/\d{2}/(\d+)_'.$id.'\.(?:jpg|jpeg|webp|png)~i',str_replace('\/','/',$html),$hits,PREG_SET_ORDER);
 foreach($hits as $hit){
  $img=str_starts_with($hit[0],'//')?'https:'.$hit[0]:$hit[0];
  if(chii_extra_image('gourmandise',$img))$slides[(int)$hit[1]]=$img;
 }
 ksort($slides,SORT_NUMERIC);return array_values($slides);
}
function chii_gour_gallery(PDO $db,string $url):array {
 if(!preg_match('~^https://www\.gourmandise\.jp/view/item/([0-9]{12})$~D',$url,$m))throw new RuntimeException('invalid item');
 $id=$m[1];$source=chii_storage_source('gourmandise');
 $q=$db->prepare('SELECT item_key,item_json FROM sph_chii_listings WHERE source=? AND url=? ORDER BY last_seen DESC LIMIT 1');
 $q->execute([$source,$url]);$entry=$q->fetch(PDO::FETCH_ASSOC);
 if(!$entry)throw new RuntimeException('unknown listing');
 $row=json_decode($entry['item_json'],true);
 if(($row['url']??'')!==$url)throw new RuntimeException('wrong listing');
 if(($row['galleryV2At']??0)>time()-1800)return $row['images'];
 $images=chii_gour_slides(news_fetch($url),$id);
 if(!$images)throw new RuntimeException('gallery unavailable');
 $row['images']=$images;$row['galleryV2At']=time();
 $w=$db->prepare('UPDATE sph_chii_listings SET item_json=? WHERE source=? AND item_key=? AND BINARY item_json=?');
 $w->execute([chii_json($row),$source,$entry['item_key'],$entry['item_json']]);
 return $images;
}
// Parade detail pages have two carousels: the original product photos and
// resized navigation thumbnails. Never scrape the rest of the page or guess URLs.
function chii_parade_slides(string $source,string $html,string $url,string $title):array {
 if(!in_array($source,['parade_prize','parade_caps'],true)||!chii_url($source,$url)||!$html||!$title)return [];
 $x=news_doc($html);
 $canonical=$x->query('//head/link[@rel="canonical"]/@href')->item(0);
 $heading=$x->query('//h1[contains(concat(" ",normalize-space(@class)," ")," product-title ")]')->item(0);
 if(!$canonical||$canonical->nodeValue!==$url||news_text($heading)!==trim(preg_replace('/\s+/u',' ',$title)??''))return [];
 $images=[];
 $selector='//div[contains(concat(" ",normalize-space(@class)," ")," product-image ")]//div[contains(concat(" ",normalize-space(@class)," ")," itemSwiper ")]/div[contains(concat(" ",normalize-space(@class)," ")," swiper-wrapper ")]/div[contains(concat(" ",normalize-space(@class)," ")," swiper-slide ")]/img';
 foreach($x->query($selector) as $node){
  $raw=trim($node->getAttribute('data-src')?:$node->getAttribute('src'));
  if(chii_extra_image($source,$raw))$images[$raw]=true;
  if(count($images)>=24)break;
 }
 return array_keys($images);
}
function chii_parade_gallery(PDO $db,string $source,string $url):array {
 if(!in_array($source,['parade_prize','parade_caps'],true)||!chii_url($source,$url))throw new RuntimeException('invalid item');
 $storage=chii_storage_source($source);
 $q=$db->prepare('SELECT item_key,item_json FROM sph_chii_listings WHERE source=? AND url=? ORDER BY last_seen DESC LIMIT 1');
 $q->execute([$storage,$url]);$entry=$q->fetch(PDO::FETCH_ASSOC);
 if(!$entry)throw new RuntimeException('unknown listing');
 $row=json_decode($entry['item_json'],true);
 if(($row['url']??'')!==$url||empty($row['title']))throw new RuntimeException('wrong listing');
 if(($row['paradeGalleryAt']??0)>time()-1800&&is_array($row['images']??null)&&$row['images'])return $row['images'];
 $images=chii_parade_slides($source,news_fetch($url),$url,$row['title']);
 if(!$images)throw new RuntimeException('gallery unavailable');
 $row['images']=$images;$row['image']=$images[0];$row['paradeGalleryAt']=time();
 $w=$db->prepare('UPDATE sph_chii_listings SET item_json=? WHERE source=? AND item_key=? AND BINARY item_json=?');
 $w->execute([chii_json($row),$storage,$entry['item_key'],$entry['item_json']]);
 // The photo endpoint only serves images registered to a collected listing.
 // Do not return unregistered images if a concurrent collection won the race.
 if(!$w->rowCount()){
  foreach($images as $image)if(!chii_photo_registered($db,$source,$url,$image))throw new RuntimeException('listing refreshed');
 }
 return $images;
}
function chii_extra_photo_list(string $feed,array $item):array {
 $out=[];
 foreach(array_merge(is_array($item['images']??null)?$item['images']:[],[$item['image']??'',$item['thumbnail']??'']) as $img){
  if(!is_string($img)||!chii_extra_image($feed,$img))continue;
  $out[$img]=true;if(count($out)>=(in_array($feed,['parade_prize','parade_caps','lec','yamaka','morishita','gourmandise','ckrestaurant','ramenbuta','suizokukan','marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco','sunarrow','skater','bushiroad','agatsuma','heart','shobido','maxfactory','sunstar'],true)?24:12))break;
 }
 return array_keys($out);
}
// Match a photo already collected for this exact source and listing. Request
// parameters never become an upstream destination, and redirects are disabled.
function chii_photo_registered(PDO $db,string $feed,string $url,string $image):bool{
 if(!isset(CHII_EXTRA_FEEDS[$feed])||!chii_url($feed,$url)||!chii_extra_image($feed,$image))return false;
 $q=$db->prepare('SELECT item_json FROM sph_chii_listings WHERE source=? AND url=? ORDER BY last_seen DESC LIMIT 3');
 $q->execute([chii_storage_source($feed),$url]);
 while(($raw=$q->fetchColumn())!==false){
  $row=json_decode((string)$raw,true);
  if(is_array($row)&&($row['url']??'')===$url&&in_array($image,chii_extra_photo_list($feed,$row),true))return true;
 }
 return false;
}
// Overseas images must already occur in a bounded, trusted public-source snapshot.
function chii_overseas_photo_ok(string $image):bool{
 $p=parse_url($image);if(!is_array($p)||($p['scheme']??'')!=='https'||isset($p['user'],$p['pass'])||isset($p['user'])||isset($p['pass'])||isset($p['port'])||isset($p['fragment']))return false;
 $host=$p['host']??'';$path=$p['path']??'';
 $allowed=['cdn.popcondplay.com','files.huashan1914.com','yz-store.com','web.everland.com','www.moko.com.hk','img.skmbuy.com.tw'];
 return (in_array($host,$allowed,true)||preg_match('~^wx[1-4]\.sinaimg\.cn$~D',$host))&&preg_match('~\.(?:jpg|jpeg|png|webp)$~iD',$path)&&!preg_match('~(?:\.\.|%2e|%2f|%5c)~i',$path)&&!str_contains($path,chr(92));
}
function chii_overseas_snapshot_has(array $data,string $url,string $image):bool{
 if(($data['schema']??null)!==1||!is_array($data['items']??null)||!chii_overseas_photo_ok($image))return false;
 foreach($data['items'] as $row)if(is_array($row)&&($row['verification']??'')==='official'&&($row['url']??'')===$url&&in_array($image,is_array($row['images']??null)?$row['images']:[],true))return true;
 return false;
}
function chii_overseas_photo_registered(string $url,string $image):bool{
 if(!chii_overseas_photo_ok($image)||strlen($url)>1000||strlen($image)>1600)return false;
 $prefix='https://raw.githubusercontent.com/zero830711-svg/-Sanrio-Post-Helper/';
 foreach([$prefix.'chiikawa-overseas/overseas.json',$prefix.'main/data/chiikawa-overseas.json'] as $snapshot){
  $body='';$c=curl_init($snapshot);
  curl_setopt_array($c,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>7,CURLOPT_USERAGENT=>'SanrioPostHelper News/1.0',CURLOPT_WRITEFUNCTION=>static function($c,string $part)use(&$body):int{if(strlen($body)+strlen($part)>1000000)return 0;$body.=$part;return strlen($part);}]);
  $ok=curl_exec($c);$status=curl_getinfo($c,CURLINFO_HTTP_CODE);curl_close($c);
  if($ok!==false&&$status===200){$data=json_decode($body,true);if(is_array($data)&&chii_overseas_snapshot_has($data,$url,$image))return true;}
 }
 return false;
}
function chii_image_bytes(string $url):array {
 $body='';$c=curl_init($url);
 curl_setopt_array($c,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>14,
  CURLOPT_USERAGENT=>'SanrioPostHelper News/1.0',CURLOPT_WRITEFUNCTION=>static function($c,string $part)use(&$body):int{
   if(strlen($body)+strlen($part)>6000000)return 0;
   $body.=$part;return strlen($part);
  }]);
 $ok=curl_exec($c);$status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
 if($ok===false||$status!==200)throw new RuntimeException('image unavailable');
 $image=@getimagesizefromstring($body);
 if(!$image||!in_array($image['mime'],['image/jpeg','image/png','image/webp'],true)||$image[0]*$image[1]>30000000)throw new RuntimeException('image unsupported');
 return [$image['mime'],$body];
}
