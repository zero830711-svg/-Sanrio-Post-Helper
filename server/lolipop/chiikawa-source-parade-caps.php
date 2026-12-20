<?php
declare(strict_types=1);

function chii_parade_caps_index_url():string {
 return 'https://www.parade-inc.net/products/products-category/capsule-toy';
}

function chii_parade_caps_rows(string $html,DateTimeImmutable $now):array {
 if(trim($html)==='')throw new RuntimeException('Parade catalog is empty');
 $x=news_doc($html);
 $heading=$x->query('//h1[normalize-space(.)="カプセルトイ"]')->item(0);
 $cards=$x->query('//article/a[contains(concat(" ",normalize-space(@class)," ")," item ")][@href]');
 if(!$heading||$cards===false||$cards->length===0)throw new RuntimeException('Parade capsule catalog not recognized');
 $first=$now->modify('first day of previous month')->format('Y-m');
 $last=$now->modify('first day of this month')->modify('+8 months')->format('Y-m');
 $rows=[];
 foreach($cards as $a){
  $url=$a->getAttribute('href');
  if(!preg_match('~^https://www\.parade-inc\.net/products/c[0-9]{6}$~D',$url)||isset($rows[$url])||!chii_url('parade_caps',$url))continue;
  $title=news_text($x->query('.//*[contains(concat(" ",normalize-space(@class)," ")," item-title ")]',$a)->item(0));
  // Only the named work or a known official derivative title. Broad Nagano merchandise,
  // similarly spelled titles and arbitrary incidental matches are not Chiikawa candidates.
  if(!preg_match('/^(?:(?:映画|アニメ)\s*)?ちいかわ(?:クリニック|ぽけっと)?[\s　]+\S/u',$title))continue;
  $timing=news_text($x->query('.//*[contains(concat(" ",normalize-space(@class)," ")," sale-date ")]',$a)->item(0));
  if(!preg_match('/^20\d{2}年\s*\d{1,2}月\s*(?:[1-9]\d?日|上旬|中旬|下旬)?\s*(?:より|から)?\s*(?:順次)?\s*(発売|展開)\s*(?:予定)?$/uD',$timing,$m))continue;
  $date=chii_partner_date($timing);
  if(!$date||substr($date,0,7)<$first||substr($date,0,7)>$last)continue;
  $thumbnail=$x->query('./figure[contains(concat(" ",normalize-space(@class)," ")," thumb ")]/img',$a)->item(0);
  $alt=$thumbnail instanceof DOMElement?trim(preg_replace('/\s+/u',' ',$thumbnail->getAttribute('alt'))??''):'';
  $image=$alt===$title&&$thumbnail instanceof DOMElement?$thumbnail->getAttribute('src'):'';
  if(!preg_match('~^https://www\.parade-inc\.net/wp-parade/wp-content/uploads/20[0-9]{2}/(?:0[1-9]|1[0-2])/[A-Za-z0-9_.%-]+\.(?:jpg|jpeg|png|webp)$~iD',$image))$image='';
  $kind=$m[1]==='発売'?'release':'appearance';
  $rows[$url]=chii_partner_row('parade_caps',$url,$title,[$kind=>$date],'メーカー公式の'.$m[1].'時期：'.$timing,$image);
  if(count($rows)>=24)break;
 }
 return array_values($rows);
}

function chii_extra_parade_caps_list():array {
 $rows=[];$failed=[];
 try{
  $now=new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo'));
  $rows=chii_parade_caps_rows(news_fetch(chii_parade_caps_index_url()),$now);
 }catch(RuntimeException){$failed=['parade-caps-catalog'];}
 return ['items'=>$rows,'failed'=>$failed,'fetchedAt'=>gmdate('c')];
}
