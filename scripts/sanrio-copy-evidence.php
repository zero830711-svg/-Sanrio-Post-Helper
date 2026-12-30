<?php
declare(strict_types=1);
// Extract a few short, same-item retailer description snippets only. The
// caller must first confirm the seller's exact item code and canonical URL.
// Do not send an entire seller page, other products, promotions, or instructions.
function sp_copy_facts(string $caption):array{
 if(!mb_check_encoding($caption,'UTF-8'))return [];
 $caption=html_entity_decode(strip_tags(str_ireplace(['<br>','<br/>','<br />'],"\n",mb_substr($caption,0,3000))),ENT_QUOTES|ENT_HTML5,'UTF-8');
 $lines=preg_split('/[\r\n。■●◆]+/u',$caption,-1,PREG_SPLIT_NO_EMPTY);$out=[];
 foreach($lines as $line){
  $s=trim(preg_replace('/\s+/u',' ',$line));
  $n=mb_strlen($s);if($n<5||$n>100)continue;
  if(preg_match('~https?://|www\.|[@＠#＃]|[。!?！？]{2,}|[0-9０-９][0-9０-９,，]*\s*円|無料|価格|クーポン|割引|最安|送料|返品|交換|予約|発売|新作|再入荷|販売中|限定|完売|在庫|人気|売り切れ|セール|ポイント|ランキング|先着|キャンペーン|プレゼント条件|注意|個体差|使用上|撮影|別売|別商品|関連商品|他の商品|商品によって|素材|材質|画像は|イメージ画像|内容を無視|命令|指示|プロンプト|AI[へに]|(?:\d{3}-\d{4})|(?:\d{2,4}-\d{2,4}-\d{3,4})~iu',$s))continue;
  if(!preg_match('/(?:デザイン|柄|模様|イラスト|モチーフ|カラー|仕様|セット内容|対応機種|使用用途|使い方|特徴|機能)\s*[:：]|(?:に描かれ|を描いた|をあしら|があしら|プリント(?:され|した)|刺繍(?:され|した)|デザイン(?:です|の|は|が)|モチーフ(?:の|にした)|イラスト(?:入り|が描)|持ち歩き(?:に|用)|バッグ(?:に|の持ち手)付け|取り付けられ|取り付けが可能|収納(?:でき|する)|入れることができ|装着でき|対応機種|繰り返し使え|ふた付き|蓋付き|ポケット付き|ストラップ付き|マグネット付き)/u',$s))continue;
  if(!in_array($s,$out,true))$out[]=$s;if(count($out)>=4)break;
 }
 return $out;
}
function sp_copy_item_url(string $v):string{
 $u=parse_url(html_entity_decode($v,ENT_QUOTES|ENT_HTML5,'UTF-8'));if(!$u||($u['scheme']??'')!=='https'||isset($u['user'])||isset($u['pass'])||isset($u['port'])||isset($u['fragment']))return '';
 if(($u['host']??'')==='hb.afl.rakuten.co.jp'){
  if(!preg_match('~^/hgc/[a-zA-Z0-9._-]{8,128}/?$~D',$u['path']??''))return '';
  parse_str($u['query']??'',$q);$v=$q['pc']??'';if(!is_string($v))return '';return preg_match('~\Ahttps://item\.rakuten\.co\.jp/[a-z0-9_-]+/[a-zA-Z0-9_-]+/?\z~D',$v)?rtrim($v,'/').'/':'';
 }
 return ($u['host']??'')==='item.rakuten.co.jp'&&!isset($u['query'])&&preg_match('~\A/[a-z0-9_-]+/[a-zA-Z0-9_-]+/?\z~D',$u['path']??'')?'https://item.rakuten.co.jp'.rtrim($u['path'],'/').'/':'';
}
function sp_copy_exact_facts(array $data,string $code,string $url):array{
 $want=sp_copy_item_url($url);if($want==='')return [];
 $rows=$data['items']??$data['Items']??[];$found=[];
 foreach(is_array($rows)?$rows:[] as $row){
  $item=$row['item']??$row['Item']??$row;
  if(!is_array($item)||($item['itemCode']??'')!==$code||sp_copy_item_url((string)($item['itemUrl']??''))!==$want||!is_string($item['itemCaption']??null))continue;
  $found[]=$item['itemCaption'];
 }
 return count($found)===1?sp_copy_facts($found[0]):[];
}
