<?php
declare(strict_types=1);

function chii_ga_text(DOMXPath $x,string $expr,?DOMNode $node=null):string {
 return trim(preg_replace('/[\s\x{3000}]+/u',' ',(string)$x->evaluate('string('.$expr.')',$node))??'');
}
function chii_ga_month(string $raw,int $now):array {
 $raw=mb_convert_kana($raw,'n','UTF-8');
 if(!preg_match('/^(20\d{2})年\s*(0?[1-9]|1[0-2])月(?:\s*(上旬|中旬|下旬))?$/uD',trim($raw),$m))return [];
 $ym=sprintf('%04d-%02d',(int)$m[1],(int)$m[2]);
 $jst=(new DateTimeImmutable('@'.$now))->setTimezone(new DateTimeZone('Asia/Tokyo'));
 if($ym<$jst->format('Y-m')||$ym>$jst->modify('first day of +12 months')->format('Y-m'))return [];
 $part=$m[3]??'';return ['value'=>$ym.($part?'/'.$part:''),'label'=>(int)$m[1].'年'.(int)$m[2].'月'.$part];
}
function chii_ga_relevant(string $title):bool {
 return ota_topic($title)==='chiikawa'&&!ota_excluded($title)&&!ota_game_title($title);
}
function chii_ga_shin_links(string $html):array {
 $x=news_doc($html);
 if(!$x->query('//form[contains(concat(" ",normalize-space(@class)," ")," sd-catalogue-filter ")]//select[@name="ip"]/option[@value="chiikawa"]')->length)throw new RuntimeException('Shin-Daikin catalogue not recognized');
 $out=[];foreach($x->query('//h3/a[@href]') as $a){
  $title=chii_ga_text($x,'.',$a);$url=chii_url('shindaikin',$a->getAttribute('href'));
  if($url&&chii_ga_relevant($title)&&preg_match('/(?:カプセルトイ|カプセル|ガシャポン|ガチャ|[【\[]\s*1袋)/u',mb_convert_kana($title,'n','UTF-8')))$out[$url]=true;
 }
 return array_slice(array_keys($out),0,15);
}
function chii_ga_shin_detail(string $html,string $url,int $now):?array {
 if(!chii_url('shindaikin',$url)||!preg_match('/product_id=(\d+)$/D',$url,$id))return null;
 $x=news_doc($html);$p=$x->query('//article[@id="product-'.$id[1].'"]')->item(0);
 if(!$p||chii_ga_text($x,'//link[@rel="canonical"]/@href')!==$url)throw new RuntimeException('Shin-Daikin product not recognized');
 $title=chii_ga_text($x,'.//h1',$p);$desc=chii_ga_text($x,'.//*[contains(concat(" ",normalize-space(@class)," ")," sdcp-description ")]',$p);
 if(!chii_ga_relevant($title))return null;
 $maker=preg_match('/メーカー\s*[:：]\s*(パレード|キタンクラブ|奇譚クラブ)(?=\s|国際送料|$)/u',$desc);
 $bulk=preg_match('/[【\[]\s*1袋\s*[（(]\s*[0-9]{1,3}個/u',mb_convert_kana($title,'n','UTF-8'));
 if(!preg_match('/カプセルトイ|ガシャポン|ガチャガチャ|[0-9０-９]+円カプセル/u',$title.' '.$desc)&&!($bulk&&$maker))return null;
 $ship=chii_ga_month(chii_ga_text($x,'.//p[b[normalize-space(.)="出荷予定"]]/span',$p),$now);if(!$ship)return null;
 $visible=chii_ga_text($x,'.//*[contains(concat(" ",normalize-space(@class)," ")," sdcp-status-pill ")]',$p);
 $status=match($visible){'予約受付中'=>'open','予約受付終了','受付終了','販売終了','売り切れ'=>'closed',default=>'unknown'};
 $deadline=mb_convert_kana(chii_ga_text($x,'.//p[b[normalize-space(.)="予約締切"]]/span',$p),'n','UTF-8');
 if($status==='open'&&preg_match('/^(20\d{2})年(\d{1,2})月(\d{1,2})日\s+(\d{1,2}):(\d{2})$/uD',$deadline,$d)&&checkdate((int)$d[2],(int)$d[3],(int)$d[1])&&(int)$d[4]<24&&(int)$d[5]<60&&strtotime(sprintf('%04d-%02d-%02dT%02d:%02d:00+09:00',(int)$d[1],(int)$d[2],(int)$d[3],(int)$d[4],(int)$d[5]))<=$now)$status='closed';
 $image=chii_ga_text($x,'.//img[@id="sdcp-main-image"]/@src',$p);
 if(str_contains($desc,'商品画像準備中')||!preg_match('~^https://shindaikin\.jp/wp-content/uploads/[0-9]{4}/[0-9]{2}/[A-Za-z0-9_-]+\.(?:png|jpe?g|webp)$~iD',$image))$image='';
 $row=chii_partner_row('shindaikin',$url,$title,[],'卸の出荷予定：'.$ship['label'].' ／ '.match($status){'open'=>'法人向け予約受付中','closed'=>'予約受付終了',default=>'予約状況未確認'},$image);
 $row+=['expectedArrival'=>$ship['value'],'preorderStatus'=>$status];
 if(preg_match('/JAN(?:コード)?\s*[:：]\s*([0-9]{13})(?![0-9])/u',$desc,$j))$row['verifiedJan']=$j[1];
 return $row;
}
function chii_ga_stale_links(string $html):array {
 $x=news_doc($html);
 $search=chii_ga_text($x,'//*[@id="pagemain"]//*[contains(concat(" ",normalize-space(@class)," ")," search_result_value ")]');
 if($search!=='"ちいかわ"')throw new RuntimeException('STALE search page not recognized');
 $out=[];foreach($x->query('//*[@id="pagemain"]//h2/a[@href]') as $a){
  $title=chii_ga_text($x,'.',$a);$url=chii_url('stale',$a->getAttribute('href'));
  if($url&&chii_ga_relevant($title)&&preg_match('/カプセル|ガシャポン|ガチャガチャ/u',$title))$out[$url]=true;
 }
 return array_slice(array_keys($out),0,15);
}
function chii_ga_stale_detail(string $html,string $url,int $now):?array {
 if(!chii_url('stale',$url))return null;
 $x=news_doc($html);
 if(chii_ga_text($x,'//meta[@property="og:url"]/@content')!==$url||chii_ga_text($x,'//meta[@property="og:type"]/@content')!=='product')throw new RuntimeException('STALE product not recognized');
 $title=chii_ga_text($x,'//meta[@property="og:title"]/@content');
 if(!chii_ga_relevant($title)||!preg_match('/カプセル|ガシャポン|ガチャガチャ/u',$title))return null;
 $text=mb_convert_kana(chii_ga_text($x,'//*[contains(concat(" ",normalize-space(@class)," ")," detail_desc_box ")]'),'n','UTF-8');
 if(!preg_match('/予約|受注締切/u',$text))return null;
 $closed=(bool)preg_match('/予約受付(?:を)?終了|予約受付締切済み|予約終了|在庫切れ|売り切れ/u',$text);
 if(preg_match('/(?:受注締切日|予約受付締切)[^0-9]{0,8}(20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日/u',$text,$d)&&checkdate((int)$d[2],(int)$d[3],(int)$d[1])&&strtotime(sprintf('%04d-%02d-%02dT23:59:59+09:00',(int)$d[1],(int)$d[2],(int)$d[3]))<$now)$closed=true;
 $open=(bool)preg_match('/予約受付中/u',$text)&&$x->query('//input[@id="submit_cart_input_btn" and @value="カートに入れる" and not(@disabled)]')->length;
 $status=$closed?'closed':($open?'open':'unknown');
 $schedule=match($status){'open'=>'販売店の予約掲載','closed'=>'販売店の予約受付終了',default=>'販売店の予約状況未確認'};$expected='';
 if(preg_match('/(入荷|出荷)予定\s*[:：]?\s*(20\d{2}年\s*\d{1,2}月(?:上旬|中旬|下旬)?)/u',$text,$date)&&($month=chii_ga_month($date[2],$now))){
  $expected=$month['value'];$schedule.=' ／ 販売店の'.$date[1].'予定：'.$month['label'];
 }elseif(preg_match('/[（(]([1-9]|1[0-2])月[）)]/u',mb_convert_kana($title,'n','UTF-8'),$when)){
  $schedule.=' ／ カタログ表記：'.$when[1].'月（年・発売日は未確認）';
 }
 $image=chii_ga_text($x,'//meta[@property="og:image"]/@content');
 if(!preg_match('~^https://www\.stale\.jp/data/stale/product/[A-Za-z0-9_-]+\.(?:png|jpe?g|webp)$~iD',$image))$image='';
 return chii_partner_row('stale',$url,$title,[],$schedule,$image)+['expectedArrival'=>$expected,'preorderStatus'=>$status];
}
function chii_ga_collect(string $key,string $list,callable $links,callable $detail):array {
 $now=time();
 try{$urls=$links(news_fetch($list));}
 catch(RuntimeException){return ['items'=>[],'failed'=>[$key],'fetchedAt'=>gmdate('c',$now)];}
 $details=$urls?news_fetch_feeds(array_map(static fn($url)=>['url'=>$url,'kind'=>'html'],$urls)):[];
 $rows=[];$fail=false;$retried=0;foreach($urls as $i=>$url){
  $body=$details[$i]??null;
  if(!is_string($body)&&$retried<2){$retried++;try{$body=news_fetch($url);}catch(RuntimeException){}}
  if(!is_string($body)){$fail=true;continue;}
  try{if($item=$detail($body,$url,$now))$rows[$url]=$item;}catch(RuntimeException){$fail=true;}
 }
 return ['items'=>array_values($rows),'failed'=>$fail?[$key.'-detail']:[],'fetchedAt'=>gmdate('c',$now)];
}
function chii_extra_shindaikin_list():array {
 return chii_ga_collect('shindaikin','https://shindaikin.jp/b2b-products/?ip=chiikawa','chii_ga_shin_links','chii_ga_shin_detail');
}
function chii_extra_stale_list():array {
 return chii_ga_collect('stale','https://www.stale.jp/product-list?keyword='.rawurlencode('ちいかわ'),'chii_ga_stale_links','chii_ga_stale_detail');
}
