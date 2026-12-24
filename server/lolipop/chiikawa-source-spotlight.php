<?php
declare(strict_types=1);
// Publisher-owned news. Announcement dates remain distinct from launch or shipping dates.
const CHII_CCP_PRESS='https://www.atpress.ne.jp/news/company/34454';
const CHII_TALKING_ATOM='https://odm-shop.talking.design/blogs/news.atom';
function chii_spotlight_date(string $s):?string{
 if(!preg_match('/(20\d{2})年(\d{1,2})月(\d{1,2})日/u',$s,$m))return null;
 return chii_iso_date((int)$m[1],(int)$m[2],(int)$m[3]);
}
function chii_ccp_press_links(string $html):array{
 $x=news_doc($html);$rows=[];$seen=0;
 foreach($x->query('//a[starts-with(@href,"/news/") and .//h3]') as $n){
  $u='https://www.atpress.ne.jp'.$n->getAttribute('href');if(!chii_url('ccp',$u))continue;
  $seen++;$title=news_text($x->query('.//h3',$n)->item(0));
  if(preg_match('/ちいかわ|chiikawa/iu',$title)&&str_contains(news_text($n),'株式会社シー・シー・ピー'))$rows[$u]=$title;
 }
 if(!$seen)throw new RuntimeException('CCP press list unavailable');
 return array_slice($rows,0,2,true);
}
function chii_ccp_press_row(string $html,string $url,DateTimeImmutable $now):?array{
 $x=news_doc($html);$title=news_text($x->query('//h1')->item(0));
 $date=chii_spotlight_date(news_text($x->query('//*[@id="published-at"]')->item(0)));
 $bodyNode=$x->query('//*[@id="news_body_block"]')->item(0);$body=news_text($bodyNode);
 if(!$title||!$date||!$bodyNode||!str_contains($body,'株式会社シー・シー・ピー')||!preg_match('/ちいかわ|chiikawa/iu',$title))throw new RuntimeException('CCP publisher notice unavailable');
 if($date>$now->format('Y-m-d')||$date<$now->modify('-14 days')->format('Y-m-d'))return null;
 $facts=['announced'=>$date];$schedule='メーカー発表：'.$date;
 if(preg_match('/(20\d{2}年\d{1,2}月\d{1,2}日)(?:\([^)]*\)|（[^）]*）)?(?:より|から)[^。]{0,80}予約(?:受付)?を?開始/u',$body,$m)&&($d=chii_spotlight_date($m[1]))){$facts['reservation']=$d;$schedule='予約開始：'.$d;}
 if(preg_match('/(20\d{2})年(\d{1,2})月(上旬|中旬|下旬)より[^。]{0,100}発売/u',$body,$m)&&($d=chii_iso_date((int)$m[1],(int)$m[2],0,$m[3]))){$facts['release']=$d;$schedule.=' / 発売時期：'.$m[1].'年'.$m[2].'月'.$m[3];}
 $price=preg_match('/各([\d,]+)円\s*(?:\(税込\)|税込)/u',$body,$m)?$m[1].'円':'';
 $images=[];foreach($x->query('.//img[@src]',$bodyNode) as $img){$src=$img->getAttribute('src');if(str_starts_with($src,'/'))$src='https://www.atpress.ne.jp'.$src;
  if(chii_extra_image('ccp',$src)&&!in_array($src,$images,true))$images[]=$src;if(count($images)>=12)break;}
 return chii_partner_row('ccp',$url,$title,$facts,$schedule,$images[0]??'',$price)+['images'=>$images];
}
function chii_talking_rows(string $xml,DateTimeImmutable $now):array{
 $doc=new DOMDocument();if(!$doc->loadXML($xml,LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING)||$doc->doctype)throw new RuntimeException('Invalid Talking Atom');
 $x=new DOMXPath($doc);$x->registerNamespace('a','http://www.w3.org/2005/Atom');$rows=[];$seen=0;
 foreach($x->query('/a:feed/a:entry') as $n){
  $a=$x->query('./a:link[@rel="alternate"]',$n)->item(0);$url=$a instanceof DOMElement?chii_url('talking_odm',$a->getAttribute('href')):'';
  $ts=strtotime(news_text($x->query('./a:published',$n)->item(0)));if(!$url||!$ts)continue;$seen++;
  $published=(new DateTimeImmutable('@'.$ts))->setTimezone($now->getTimezone());$date=$published->format('Y-m-d');
  $title=news_text($x->query('./a:title',$n)->item(0));if(!preg_match('/ちいかわ|chiikawa/iu',$title)||$date<$now->modify('-14 days')->format('Y-m-d')||$date>$now->format('Y-m-d'))continue;
  $raw=$x->query('./a:content',$n)->item(0)?->textContent??'';$body=news_doc($raw);$text=news_text($body->query('//body')->item(0));$facts=['announced'=>$date];$schedule='メーカー発表：'.$date;
  // A month/day in the publisher's launch headline is used only near the dated article.
  if(preg_match('/(\d{1,2})月(\d{1,2})日(?:\([^)]*\)|（[^）]*）)?発売/u',$text,$m)){
   $y=(int)$published->format('Y');if((int)$published->format('n')===12&&(int)$m[1]===1)$y++;
   $d=chii_iso_date($y,(int)$m[1],(int)$m[2]);if($d&&$d>=$date&&$d<=$published->modify('+31 days')->format('Y-m-d')){$facts['release']=$d;$schedule='発売日：'.$d;}
  }
  if(str_contains($text,'完全受注生産'))$schedule.=' / 受注生産';
  $images=[];foreach($body->query('//img[@src]') as $img){$src=$img->getAttribute('src');if(chii_extra_image('talking_odm',$src)&&!in_array($src,$images,true))$images[]=$src;if(count($images)>=12)break;}
  $rows[$url]=chii_partner_row('talking_odm',$url,$title,$facts,$schedule,$images[0]??'')+['images'=>$images];
 }
 if(!$seen)throw new RuntimeException('Talking news missing');return array_values($rows);
}
function chii_spotlight_list(string $source):array{
 $now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
 if($source==='talking_odm')return ['items'=>chii_talking_rows(news_fetch(CHII_TALKING_ATOM),$now),'failed'=>[],'fetchedAt'=>gmdate('c')];
 $rows=[];$failed=[];foreach(chii_ccp_press_links(news_fetch(CHII_CCP_PRESS,4000000)) as $url=>$title){try{$row=chii_ccp_press_row(news_fetch($url,4000000),$url,$now);if($row)$rows[]=$row;}catch(Throwable){$failed[]=$url;}}
 return ['items'=>$rows,'failed'=>$failed,'fetchedAt'=>gmdate('c')];
}
