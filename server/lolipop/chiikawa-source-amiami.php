<?php
declare(strict_types=1);
const CHII_AMIAMI_LIST='https://slist.amiami.jp/top/search/list?pagemax=60&s_originaltitle_id=28475&s_preorderitem=1&s_st_list_preorder_available=1&s_sortkey=regtimed';
function chii_amiami_xpath(string $html):DOMXPath {
 $doc=new DOMDocument();
 if(!@$doc->loadHTML('<?xml encoding="UTF-8">'.$html, LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING))throw new RuntimeException('AmiAmi HTML unavailable');
 return new DOMXPath($doc);
}
function chii_amiami_text(string $text):string {return trim(preg_replace('/\s+/u',' ',$text)??'');}
function chii_amiami_cards(string $html):array {
 $xp=chii_amiami_xpath($html);$out=[];
 $nodes=$xp->query('//div[contains(concat(" ",normalize-space(@class)," ")," product_box ")]');
 if(!$nodes->length&&!preg_match('/検索結果\s*[（(]\s*0\s*件|条件に一致する商品が見つかりません|該当する商品がございません/u',$html))throw new RuntimeException('AmiAmi listing shape unverified');
 foreach($nodes as $node){
  if(!$xp->query('.//*[contains(concat(" ",normalize-space(@class)," ")," icon_preorder ")]',$node)->length||preg_match('/販売停止中|予約受付終了|予約停止|売り切れ/u',$node->textContent))continue;
  $url=$xp->evaluate('string(.//a[@href][1]/@href)',$node);
  if(!preg_match('~^https://www\.amiami\.jp/top/detail/detail\?gcode=((?:GOODS-[0-9]{8}|FIGURE-[0-9]{6})(?:-S[0-9]{3})?)$~D',$url,$code))continue;
  $title=chii_amiami_text($xp->evaluate('string(.//*[contains(concat(" ",normalize-space(@class)," ")," product_name_inner ")])',$node));
  if(!preg_match('/ちいかわ|chiikawa/iu',$title)||ota_excluded($title)||ota_game_title($title))continue;
  $image=$xp->evaluate('string(.//img[@data-src][1]/@data-src)',$node);
  $price=chii_amiami_text($xp->evaluate('string(.//*[contains(concat(" ",normalize-space(@class)," ")," product_price ")])',$node));
  $out[$url]=['url'=>$url,'title'=>$title,'source'=>'あみあみ','otaTopic'=>'chiikawa','manual'=>true,'schedule'=>'予約掲載（受付状況は販売元へ）','price'=>preg_match('/^[1-9][0-9]{0,2}(?:,[0-9]{3})*$/D',$price)?$price.'円':'','image'=>preg_match('~^https://img\.amiami\.jp/images/product/thumb300/[0-9]+/'.preg_quote($code[1],'~').'\.(?:jpg|png|webp)$~iD',$image)?$image:''];
 }
 return array_values($out);
}
function chii_amiami_details(string $html,string $url=''):array {
 $xp=chii_amiami_xpath($html);
 if($url!==''){
  $canonical=$xp->evaluate('string(//link[@rel="canonical"]/@href)');
  $sku=$xp->evaluate('string(//dt[normalize-space(.)="商品コード"]/following-sibling::dd[1])');
  if($canonical!==$url&&('https://www.amiami.jp/top/detail/detail?gcode='.$sku)!==$url)throw new RuntimeException('AmiAmi item identity mismatch');
 }
 $jan=chii_amiami_text($xp->evaluate('string(//dt[normalize-space(.)="JANコード"]/following-sibling::dd[1])'));
 $release=chii_amiami_text($xp->evaluate('string(//dt[normalize-space(.)="発売日"]/following-sibling::dd[1])'));
 $release=mb_convert_kana($release,'n','UTF-8');
 if(!preg_match('/^(?:20)?([2-9][0-9])年(0?[1-9]|1[0-2])月(上旬|中旬|下旬|未定|[0-9]{1,2}日)?$/uD',$release,$m))$release='';
 else { $suffix=$m[3]??'';$year=2000+(int)$m[1];$month=(int)$m[2];if(preg_match('/^([0-9]{1,2})日$/u',$suffix,$day)&&!checkdate($month,(int)$day[1],$year))$release='';else $release=$year.'年'.$month.'月'.($suffix==='未定'?'（日付未定）':$suffix); }
 return ['jan'=>preg_match('/^[0-9]{13}$/D',$jan)?$jan:'','release'=>$release];
}
function chii_extra_amiami_list():array {
 $items=null;
 foreach([CHII_AMIAMI_LIST,str_replace('https://slist.amiami.jp/','https://www.amiami.jp/',CHII_AMIAMI_LIST)] as $url){
  $from=news_fetch_feeds([['url'=>$url,'kind'=>'html']]);
  if(!is_string($from[0]??null))continue;
  try{$items=array_slice(chii_amiami_cards($from[0]),0,24);break;}
  catch(RuntimeException){}
 }
 if($items===null)throw new RuntimeException('AmiAmi listing unavailable');
 $failed=[];$live=[];$cutoff=(new DateTimeImmutable('now',new DateTimeZone('Asia/Tokyo')))->modify('first day of previous month')->format('Y-m');
 foreach(array_chunk($items,6) as $batch){
  $details=news_fetch_feeds(array_map(static fn($r)=>['url'=>$r['url'],'kind'=>'html'],$batch));
  foreach($batch as $i=>$item){
   if(is_string($details[$i]??null)){
    try{
     $facts=chii_amiami_details($details[$i],$item['url']);
     if($facts['release']&&preg_match('/^(20\d{2})年(\d{1,2})月/u',$facts['release'],$r)&&sprintf('%04d-%02d',$r[1],$r[2])<$cutoff)continue;
     if($facts['jan'])$item['verifiedJan']=$facts['jan'];
     if($facts['release'])$item['schedule'].=' ・ 販売元の発売表記：'.$facts['release'];
    }catch(RuntimeException){$failed[]='amiami-detail';}
   }else{$failed[]='amiami-detail';}
   $live[]=$item;
  }
 }
 $items=$live;
 return ['items'=>$items,'failed'=>array_values(array_unique($failed)),'fetchedAt'=>gmdate('c')];
}
