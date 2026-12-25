<?php
declare(strict_types=1);
// Scoped discovery and verified Rakuten page parsing. No tracking clicks or arbitrary URL fetching.
function lw_doc(string $html): DOMXPath {
    if (preg_match('/charset\s*=\s*["\']?(EUC-JP|Shift_JIS|SJIS|Windows-31J)/i',substr($html,0,5000),$m)) {
        if (!function_exists('iconv')) throw new RuntimeException('商品ページの文字コード変換にiconvが必要です。');
        $converted=@iconv($m[1],'UTF-8',$html);
        if ($converted===false) throw new RuntimeException('商品ページの文字コードを変換できませんでした。');
        $html=preg_replace('/charset\s*=\s*["\']?(?:EUC-JP|Shift_JIS|SJIS|Windows-31J)/i','charset=UTF-8',$converted);
    }
    $doc=new DOMDocument();
    $prev=libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="UTF-8">'.$html, LIBXML_NONET);
    libxml_clear_errors(); libxml_use_internal_errors($prev);
    return new DOMXPath($doc);
}
function lw_text(?DOMNode $node): string { return trim(preg_replace('/\s+/u',' ', $node ? $node->textContent : '') ?? ''); }
function lw_article_url(string $url): string {
    if(lw_brandavenue_url($url))return $url;
    $official=lw_official_source($url);
    if(isset(lw_epoch_announcements()[$url])||($official&&preg_match(lw_official_sources()[$official]['detail'],$url)))return $url;
    $hat=lw_hat_article_url($url);if($hat)return $hat;
    $gour=lw_gour_article_url($url);if($gour)return $gour;
    $skater=lw_skater_article_url($url);if($skater)return $skater;
    $p=parse_url($url);
    if (($p['scheme']??'')!=='https' || ($p['host']??'')!=='lovely-fancy.net' || isset($p['port']) || isset($p['user']) || isset($p['pass'])) return '';
    $path=$p['path']??'';
    return preg_match('~^/[a-z0-9-]+/[0-9]+/[0-9]+/$~D', $path) ? 'https://lovely-fancy.net'.$path : '';
}
function lw_page_url(int $page): string {
    if($page<1||$page>20)throw new RuntimeException('ページ番号が不正です。');
    return $page===1?'https://lovely-fancy.net/':'https://lovely-fancy.net/page/'.$page.'/';
}
function lw_list_url(string $url): bool {
    if($url==='https://lovely-fancy.net/')return true;
    return preg_match('~^https://lovely-fancy\.net/page/([2-9]|1[0-9]|20)/$~D',$url)===1;
}
function lw_next_page(string $html,int $page): ?int {
    if($page>=20)return null;
    $x=lw_doc($html);$expected=lw_page_url($page+1);
    foreach($x->query('//a[contains(concat(" ",normalize-space(@class)," ")," next ")] | //link[@rel="next"]') as $a){
        $href=$a->getAttribute('href');
        if($href===$expected||$href==='/page/'.($page+1).'/')return $page+1;
    }
    return null;
}
function lw_product(string $href): ?array {
    $url=html_entity_decode(trim($href), ENT_QUOTES|ENT_HTML5,'UTF-8');
    if (strpos($url,'//')===0) $url='https:'.$url;
    for ($i=0; $i<3; $i++) {
        $p=parse_url($url); $host=strtolower($p['host']??'');
        $params=[]; parse_str($p['query']??'', $params);
        $key=$host==='af.moshimo.com'?'url':($host==='ck.jp.ap.valuecommerce.com'?'vc_url':($host==='affiliate.suruga-ya.jp'?'goods_url':''));
        if (!$key) break;
        if (!isset($params[$key]) || !is_string($params[$key])) return null;
        $url=$params[$key];
    }
    $p=parse_url($url); $host=strtolower($p['host']??''); $path=$p['path']??'';
    if (($p['scheme']??'')!=='https' || isset($p['user']) || isset($p['pass']) || isset($p['port'])) return null;
    if ($host==='item.rakuten.co.jp' && preg_match('~^/([a-zA-Z0-9_-]+)/([a-zA-Z0-9_-]+)/?$~D',$path,$m)) {
        return ['id'=>'rakuten:'.$m[1].':'.$m[2],'url'=>'https://item.rakuten.co.jp/'.$m[1].'/'.$m[2].'/','store'=>'楽天','kind'=>'product'];
    }
    if (in_array($host,['amazon.co.jp','www.amazon.co.jp'],true) && preg_match('~/(?:dp|gp/product|gp/aw/d)/([A-Z0-9]{10})(?:/|$)~i',$path,$m)) {
        return ['id'=>'asin:'.strtoupper($m[1]),'url'=>'https://www.amazon.co.jp/dp/'.strtoupper($m[1]),'store'=>'Amazon','kind'=>'product'];
    }
    // Search links must never be promoted to product links.
    return null;
}
// List previews only; these URLs are never accepted by the image sharing proxy.
function lw_thumbnail_url(string $url): string {
    $url=html_entity_decode(trim($url),ENT_QUOTES|ENT_HTML5,'UTF-8');
    if(strpos($url,'//')===0)$url='https:'.$url;
    if(strpos($url,'/wp-content/uploads/')===0)$url='https://lovely-fancy.net'.$url;
    $parts=parse_url($url);
    if(($parts['scheme']??'')!=='https'||($parts['host']??'')!=='lovely-fancy.net'||isset($parts['port'])||isset($parts['user'])||isset($parts['pass']))return '';
    return preg_match('~^/wp-content/uploads/[0-9]{4}/[0-9]{2}/[a-zA-Z0-9_.-]+\.(?:jpe?g|png|webp|avif)$~D',$parts['path']??'')?$url:'';
}
function lw_list(string $html,bool $allowEmpty=false): array {
    $x=lw_doc($html); $rows=[];
    foreach ($x->query('//article[contains(concat(" ",normalize-space(@class)," ")," post-list ")]') as $article) {
        $heading=$x->query('.//*[contains(concat(" ",normalize-space(@class)," ")," entry-title ")]',$article)->item(0);
        $title=lw_text($heading);
        if (!preg_match('/サンリオ|キティ|クロミ|マイメロ|シナモ|プリン|ポチャッコ|ハンギョドン|こぎみゅん|けろっぴ|けろけろ|タキシードサム|キキララ|リトルツイン|ばつ丸|シュガーバニ|ウサハナ|ぐでたま|チャーミー|ペックル|たあ坊|チョコキャット|ウィッシュミーメル|ぼんぼんりぼん|まるもふ|もんきち|マロンクリーム|ミュークル|はなまるおばけ/u',$title)) continue;
        $url=''; foreach ($x->query('.//a[@rel="bookmark"]',$article) as $a) { $url=lw_article_url($a->getAttribute('href')); if ($url) break; }
        if (!$url) continue;
        $ids=[]; foreach ($x->query('.//*[contains(concat(" ",normalize-space(@class)," ")," btn-float ")]//a[@href]',$article) as $a) { $p=lw_product($a->getAttribute('href')); if ($p) $ids[]=$p['id']; }
        // Unsupported stores and search links cannot identify an Amazon/Rakuten product.
        if (!$ids) continue;
        $thumbnail='';
        foreach($x->query('.//img[contains(concat(" ",normalize-space(@class)," ")," archives-eyecatch-image ") or contains(concat(" ",normalize-space(@class)," ")," wp-post-image ")]',$article) as $img){
            foreach(['data-src','src'] as $attr){$thumbnail=lw_thumbnail_url($img->getAttribute($attr));if($thumbnail)break;}
            if($thumbnail)break;
        }
        $rows[$url]=['thumbnail'=>$thumbnail,'url'=>$url,'title'=>$title,'date'=>str_replace('.','-',lw_text($x->query('.//time',$article)->item(0))),'productIds'=>array_values(array_unique($ids))];
    }
    if (!$rows && (!$allowEmpty || $x->query('//article[contains(concat(" ",normalize-space(@class)," ")," post-list ")]')->length===0)) throw new RuntimeException('新着の商品欄を取得できませんでした。サイトの構造変更やアクセス制限の可能性があります。');
    return array_values($rows);
}
function lw_detail(string $html,string $url): array {
    $x=lw_doc($html);
    $articles=$x->query('//article[starts-with(@id,"post-")]');
    if ($articles->length!==1) throw new RuntimeException('記事の範囲を特定できませんでした。');
    $article=$articles->item(0);
    $title=lw_text($x->query('.//h1[contains(concat(" ",normalize-space(@class)," ")," entry-title ")]',$article)->item(0));
    $body=$x->query('./section[contains(concat(" ",normalize-space(@class)," ")," entry-content ")]',$article)->item(0);
    if (!$body || !$title) throw new RuntimeException('主商品欄を特定できませんでした。');
    $products=[];
    // Current template: main product, then "他のお店" search block. Fail closed on extra containers.
    foreach ($body->childNodes as $child) {
        if (!($child instanceof DOMElement)) continue;
        $text=lw_text($child);
        if (preg_match('/他のお店|こちらも|おすすめ|関連記事|関連商品|あわせて/u',$text)) break;
        if (strtolower($child->tagName)!=='p') break;
        foreach ($x->query('.//a[@href]',$child) as $a) {
            $p=lw_product($a->getAttribute('href'));
            if ($p) $products[$p['id']]=$p;
        }
    }
    return ['url'=>$url,'title'=>$title,'date'=>str_replace('.','-',lw_text($x->query('.//time',$article)->item(0))),'products'=>array_values($products),'needsReview'=>count($products)!==1];
}
function lw_image_url(string $url): string {
    $p=parse_url($url);$host=$p['host']??'';
    if(($p['scheme']??'')!=='https'||isset($p['user'])||isset($p['pass'])||isset($p['port']))return '';
    if($host==='thumbnail.image.rakuten.co.jp'){
        // Current API thumbnails name the same public shop cabinet through /@0_mall/.
        $path=$p['path']??'';$query=$p['query']??'';
        if(isset($p['fragment'])||!preg_match('~^/@0_mall/([a-zA-Z0-9_-]+)/cabinet/([a-zA-Z0-9_/-]+\.(?:jpe?g|png|webp))$~iD',$path,$m)||($query!==''&&!preg_match('/^_ex=[0-9]{1,4}x[0-9]{1,4}$/D',$query)))return '';
        return 'https://image.rakuten.co.jp/'.$m[1].'/cabinet/'.$m[2].($query!==''?'?'.$query:'');
    }
    if(!in_array($host,['shop.r10s.jp','image.rakuten.co.jp','tshop.r10s.jp'],true))return '';
    return preg_match('~\.(?:jpe?g|png|webp)$~i',$p['path']??'')?$url:'';
}
function lw_meta(DOMXPath $x,string $attr,string $name): string {
    $nodes=$x->query('//meta[@'.$attr.'="'.$name.'"]');
    if($nodes->length!==1)return '';
    return trim(preg_replace('/\s+/u',' ',$nodes->item(0)->getAttribute('content'))??'');
}
function lw_rakuten(string $html,string $url): array {
    $product=lw_product($url);if(!$product||$product['store']!=='楽天')throw new RuntimeException('楽天の主商品ではありません。');
    $x=lw_doc($html);
    $canon=$x->query('//link[@rel="canonical"]');
    if($canon->length!==1 || (lw_product($canon->item(0)->getAttribute('href'))['id']??'')!==$product['id'])throw new RuntimeException('楽天ページの商品を特定できませんでした。');
    $sku=lw_meta($x,'itemprop','sku');
    if($sku && 'rakuten:'.$sku!==$product['id'])throw new RuntimeException('楽天ページの商品番号が一致しません。');
    $name=lw_meta($x,'itemprop','name')?:lw_meta($x,'property','og:title');
    if(!$name)throw new RuntimeException('商品名を取得できませんでした。');
    $specs=[];$contents=[];
    // Only one dedicated item description; do not scan recommendations or the whole page.
    $desc=$x->query('//span[contains(concat(" ",normalize-space(@class)," ")," item_desc ")]');
    if($desc->length===1){
        $node=$desc->item(0)->cloneNode(true);
        foreach(iterator_to_array($node->getElementsByTagName('br')) as $br)$br->parentNode->replaceChild($node->ownerDocument->createTextNode("\n"),$br);
        $lines=preg_split('/\R/u',$node->textContent);$inContents=false;
        foreach($lines as $line){
            $line=trim($line);if(!$line)continue;
            if(preg_match('/^[◆■●]?\s*(?:内容|セット内容|ラインナップ)\s*[：:]\s*(.*)$/u',$line,$m)){$inContents=true;if($m[1])$contents[]=$m[1];continue;}
            if(preg_match('/^[◆■●]?\s*(メーカー(?:名)?|ブランド|型番|品番|素材|材質|サイズ|対象年齢|[ＪJ][ＡA][ＮN])\s*[：:]\s*(.{1,100})$/u',$line,$m)){$specs[$m[1]]=$m[2];$inContents=false;continue;}
            if($inContents&&preg_match('/^(?:＜|<|[①-⑳]|[0-9]+[.)、]|・)/u',$line))$contents[]=$line;
            else $inContents=false;
        }
    }
    $images=[];
    foreach([lw_meta($x,'property','og:image'),lw_meta($x,'itemprop','image')] as $image){$image=lw_image_url($image);if($image)$images[]=$image;}
    return ['title'=>$name,'url'=>$product['url'],'productId'=>$product['id'],'itemCode'=>$sku?:substr($product['id'],8),'jan'=>lw_meta($x,'itemprop','gtin13'),'description'=>mb_substr(trim(implode("\n",$lines??[])),0,2500),'specs'=>array_slice($specs,0,8,true),'contents'=>array_slice($contents,0,12),'images'=>array_values(array_unique($images)),'checkedAt'=>gmdate('c')];
}
function lw_enriched(string $html,string $url): array {
    if(lw_brandavenue_url($url))return lw_brandavenue_detail($html,$url);
    $official=lw_official_source($url);if($official)return lw_official_detail($html,$url,$official);
    if(lw_gour_article_url($url))return lw_gour_enriched($html,$url);
    if(lw_skater_article_url($url))return lw_skater_enriched($html,$url);
    if(lw_hat_article_url($url)){
        $item=lw_hat_detail($html,$url);
        if(!$item['products'])throw new RuntimeException('楽天・Amazonの商品リンクがあるサンリオ商品ではありません。');
        $rakuten=array_values(array_filter($item['products'],function($p){return $p['store']==='楽天';}));
        $info=['title'=>$item['title'],'url'=>'','itemCode'=>'','jan'=>'','specs'=>[],'contents'=>[],'images'=>$item['manufacturerImages'],'checkedAt'=>gmdate('c')];
        if(count($rakuten)===1){
            $p=$rakuten[0];$info['url']=$p['url'];$info['itemCode']=substr($p['id'],8);$info['productId']=$p['id'];
            try{$shop=lw_rakuten(lw_fetch($p['url']),$p['url']);$info=array_merge($info,$shop);$info['images']=$item['manufacturerImages']?:$shop['images'];}catch(Throwable $e){$item['productError']='楽天の追加情報は取得できませんでした。メーカーの商品資料を表示しています。';}
        }
        $item['productInfo']=$info;return $item;
    }
    $item=lw_detail($html,$url);
    if(count($item['products'])!==1||$item['products'][0]['store']!=='楽天'){$item['productError']='楽天の主商品を1件に特定できませんでした。写真と補足を手動で追加できます。';return $item;}
    try{$item['productInfo']=lw_rakuten(lw_fetch($item['products'][0]['url']),$item['products'][0]['url']);}
    catch(Throwable $e){$item['productError']='商品情報を取得できませんでした。販売ページを確認し、写真と補足を追加してください。';}
    return $item;
}
function lw_fetch(string $url,int $limit=1500000,bool $image=false): string {
    $p=lw_product($url);
    if ($url!==LW_SANRIO_HOUSE_LIST&&!lw_official_source($url) && !preg_match('~^https://nakajima-market\.com/view/item/[0-9]{12}$~D',$url) && !lw_list_url($url) && !lw_hat_list_url($url) && !lw_gour_list_url($url) && !lw_skater_list_url($url) && !lw_article_url($url) && !($p&&$p['store']==='楽天'&&$p['url']===$url) && !($image&&(lw_image_url($url)||lw_hat_image_url($url)||lw_official_image($url)))) throw new RuntimeException('対象外のURLです。');
    if($image&&preg_match('~^https://tshop\.r10s\.jp/stylife/cabinet/item/[0-9]{3}/[a-z0-9_-]+\.(?:jpe?g|png|webp)$~Di',$url)){
        $url='https://shop.r10s.jp'.parse_url($url,PHP_URL_PATH);
    }
    // Keep the public product URL as the identity and fetch only its corresponding API record.
    if(!$image&&preg_match(lw_retailer_sources()['ensky']['detail'],$url))$url='https://www.enskyshop.com/api/products/'.basename($url);
    $ch=curl_init($url); $body='';
    curl_setopt_array($ch,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>18,CURLOPT_USERAGENT=>'SanrioPostHelper/3389 (personal product discovery)',CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_WRITEFUNCTION=>function($ch,$data) use (&$body,$limit){ if(strlen($body)+strlen($data)>$limit)return 0; $body.=$data;return strlen($data); }]);
    $epoch=parse_url($url,PHP_URL_HOST)==='epoch.jp';
    if($epoch)curl_setopt($ch,CURLOPT_IPRESOLVE,CURL_IPRESOLVE_V4);
    $ok=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_HTTP_CODE);$curlCode=curl_errno($ch);curl_close($ch);
    if ($ok===false || $status!==200) {
        $detail=($epoch||lw_official_source($url)==='takara')?($status?'（HTTP '.$status.'）':'（接続コード '.$curlCode.'）'):'';
        throw new RuntimeException('情報元に接続できませんでした'.$detail.'。時間を置いて再試行してください。');
    }
    return $body;
}
function lw_settings_path(): string { return __DIR__.'/.rakuten-settings.php'; }
function lw_settings(): array {
    $path=lw_settings_path();
    if(!is_file($path))return [];
    $data=require $path;return is_array($data)?$data:[];
}
function lw_validate_settings(array $data): array {
    $out=[];foreach(['applicationId','affiliateId','accessKey'] as $name)$out[$name]=trim((string)($data[$name]??''));
    if(!preg_match('/^[a-zA-Z0-9-]{8,100}$/D',$out['applicationId']))throw new RuntimeException('アプリIDを確認してください。');
    if(!preg_match('/^[a-fA-F0-9]{8}(?:\.[a-fA-F0-9]{8}){3}$/D',$out['affiliateId']))throw new RuntimeException('アフィリエイトIDを確認してください。');
    if(!preg_match('/^[a-zA-Z0-9._~+\/=:-]{16,512}$/D',$out['accessKey']))throw new RuntimeException('アクセスキーを確認してください。');
    return $out;
}
function lw_save_settings(array $data): void {
    $data=lw_validate_settings($data);$path=lw_settings_path();
    $tmp=tempnam(sys_get_temp_dir(),'sph-rak-settings-');if($tmp===false)throw new RuntimeException('設定保存先を作れません。');
    try {
        if(!chmod($tmp,0600)||file_put_contents($tmp,"<?php\n// Private runtime settings. Never deploy or commit this file.\nreturn ".var_export($data,true).";\n",LOCK_EX)===false||!rename($tmp,$path))throw new RuntimeException('設定を保存できませんでした。');
    } finally {if(is_file($tmp))unlink($tmp);}
}
function lw_affiliate_result(array $data,string $code,string $affiliateId): array {
    $items=$data['items']??$data['Items']??[];
    if(!is_array($items)||count($items)!==1)throw new RuntimeException('商品を1件に特定できませんでした。手動でリンクを入力してください。');
    $item=$items[0]['item']??$items[0]['Item']??$items[0];
    if(!is_array($item)||($item['itemCode']??'')!==$code)throw new RuntimeException('商品コードが一致しません。自動入力しませんでした。');
    $url=(string)($item['affiliateUrl']??'');$p=parse_url($url);
    if(!$p||($p['scheme']??'')!=='https'||isset($p['user'])||isset($p['pass'])||isset($p['port']))throw new RuntimeException('楽天APIの紹介リンクが安全なHTTPS形式ではありません（確認処理v3）。');
    if(strtolower($p['host']??'')!=='hb.afl.rakuten.co.jp')throw new RuntimeException('楽天APIの紹介リンクが対応ホストではありません（確認処理v3）。');
    // API-issued tracking IDs have their own format; do not impose account ID formatting.
    if(!preg_match('~^/hgc/[a-zA-Z0-9._-]{8,128}/?$~D',$p['path']??''))throw new RuntimeException('楽天APIの紹介リンクが対応パスではありません（確認処理v3）。');
    return ['url'=>$url,'itemCode'=>$code,'title'=>(string)($item['itemName']??''),'checkedAt'=>gmdate('c')];
}
// The 20260701 search API may return a tracking URL in itemUrl when affiliateId is set.
// Decode only its fixed HTTPS host/path and exact PC product destination; never follow it.
function lw_rakuten_search_data(array $data): array {
    $rows=$data['items']??$data['Items']??[];if(!is_array($rows))return $data;
    $normalized=[];
    foreach($rows as $row){
        $item=$row['item']??$row['Item']??$row;if(!is_array($item)){$normalized[]=$row;continue;}
        $original=(string)($item['itemUrl']??'');$parts=parse_url(html_entity_decode($original,ENT_QUOTES|ENT_HTML5,'UTF-8'));
        if($parts&&($parts['scheme']??'')==='https'&&($parts['host']??'')==='hb.afl.rakuten.co.jp'&&!isset($parts['user'])&&!isset($parts['pass'])&&!isset($parts['port'])&&!isset($parts['fragment'])&&preg_match('~^/hgc/[a-zA-Z0-9._-]{8,128}/?$~D',$parts['path']??'')){
            $params=[];parse_str($parts['query']??'',$params);
            $target=is_string($params['pc']??null)?lw_product($params['pc']):null;
            if($target&&$target['store']==='楽天'){
                $item['itemUrl']=$target['url'];
                if(empty($item['affiliateUrl']))$item['affiliateUrl']=$original;
            }
        }
        $normalized[]=$item;
    }
    unset($data['Items']);$data['items']=$normalized;return $data;
}
function lw_rakuten_error(int $status,string $body): string {
    $data=json_decode($body,true);
    $description=is_array($data)?(string)($data['error_description']??$data['message']??''):'';
    $reason='送信項目を確認できませんでした。';
    // Classify known field names only; never return the provider body or credential values.
    if(preg_match('/access.?key/i',$description))$reason='アクセスキーが楽天に認識されませんでした。楽天のアプリ詳細からコピーし直し、設定を保存してください。';
    elseif(preg_match('/application.?id|app.?id/i',$description))$reason='アプリケーションIDが楽天に認識されませんでした。アクセスキーと同じアプリのIDか確認してください。';
    elseif(preg_match('/affiliate.?id/i',$description))$reason='アフィリエイトIDを確認してください。';
    elseif(preg_match('/item.?code/i',$description))$reason='商品コードが楽天APIに認識されませんでした。別の商品でも試してください。';
    elseif(preg_match('/origin|referer|domain|ip.address|website/i',$description))$reason='楽天の許可サイト・IP設定で接続元が認められていません。';
    elseif(preg_match('/scope|permission|authoriz/i',$description))$reason='楽天市場APIの利用権限を確認してください。';
    elseif($status===429)$reason='呼び出し回数の制限です。少し待って再試行してください。';
    elseif($status===400)$reason='楽天が送信パラメータを受け付けませんでした（原因項目は特定できません）。';
    return '楽天APIエラー（HTTP '.$status.'）。'.$reason;
}
function lw_resolve_result(array $data,string $code,string $affiliateId,string $target): array {
    $expected=lw_product($target);$matches=[];
    foreach(($data['items']??$data['Items']??[]) as $row){
        $item=$row['item']??$row['Item']??$row;
        if(!is_array($item))continue;
        $url=(string)($item['affiliateUrl']??'');$p=parse_url($url);$q=[];parse_str($p['query']??'',$q);
        $dest=lw_product((string)($q['pc']??$q['m']??$item['itemUrl']??''));
        if(!$expected||!$dest||$expected['id']!==$dest['id'])continue;
        $matches[$url]=$item;
    }
    if(count($matches)!==1)throw new RuntimeException('楽天APIで同じ商品ページを特定できませんでした。手動でリンクを入力してください。');
    $item=array_values($matches)[0];$apiCode=(string)($item['itemCode']??'');
    $result=lw_affiliate_result(['items'=>[$item]],$apiCode,$affiliateId);
    $result['apiItemCode']=$apiCode;$result['itemCode']=$code;return $result;
}
function lw_affiliate(string $code,array $settings,array $info=[]): array {
    if(!preg_match('/^[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+$/D',$code))throw new RuntimeException('商品コードを取得できませんでした。');
    $settings=lw_validate_settings($settings);
    $base=sys_get_temp_dir().'/sph-rakuten-'.hash('sha256',__DIR__.'|resolve-v2|'.json_encode($settings));
    $cache=$base.'-'.hash('sha256',$code).'.json';
    if(is_file($cache)&&filemtime($cache)>time()-900){$cached=json_decode((string)file_get_contents($cache),true);if(is_array($cached))return $cached;}
    $lock=fopen($base.'.lock','c+');if(!$lock)throw new RuntimeException('APIの準備に失敗しました。');chmod($base.'.lock',0600);
    if(!flock($lock,LOCK_EX|LOCK_NB)){fclose($lock);throw new RuntimeException('楽天APIを利用中です。少し待って再試行してください。');}
    try {
        $last=(float)stream_get_contents($lock);if(microtime(true)-$last<1)throw new RuntimeException('1秒ほど待って再試行してください。');
        ftruncate($lock,0);rewind($lock);fwrite($lock,(string)microtime(true));fflush($lock);
        $parts=explode(':',$code,2);
        $keyword=preg_match('/^[0-9]{13}$/D',(string)($info['jan']??''))?(string)$info['jan']:($info['searchKeyword']??$parts[1]);
        $url='https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701?'.http_build_query(['applicationId'=>$settings['applicationId'],'affiliateId'=>$settings['affiliateId'],'shopCode'=>$parts[0],'keyword'=>$keyword,'availability'=>0,'formatVersion'=>2,'elements'=>'itemCode,itemName,itemUrl,affiliateUrl']);
        $ch=curl_init($url);$body='';
        curl_setopt_array($ch,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>20,CURLOPT_HTTPHEADER=>['accessKey: '.$settings['accessKey'],'Origin: https://fan-info.zombie.jp'],CURLOPT_REFERER=>'https://fan-info.zombie.jp/',CURLOPT_WRITEFUNCTION=>function($ch,$bytes)use(&$body){if(strlen($body)+strlen($bytes)>500000)return 0;$body.=$bytes;return strlen($bytes);}]);
        $ok=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);
        if($ok===false)throw new RuntimeException('楽天APIへの接続に失敗しました。再試行してください。');
        if($status!==200)throw new RuntimeException(lw_rakuten_error($status,$body));
        $data=json_decode($body,true);if(!is_array($data))throw new RuntimeException('楽天APIの応答を確認できませんでした。');
        $result=lw_resolve_result(lw_rakuten_search_data($data),$code,$settings['affiliateId'],(string)($info['url']??''));
        $tmp=tempnam(sys_get_temp_dir(),'sph-rak-');if($tmp!==false){chmod($tmp,0600);file_put_contents($tmp,json_encode($result));rename($tmp,$cache);}
        return $result;
    }finally{flock($lock,LOCK_UN);fclose($lock);}
}

function lw_hat_article_url(string $url): string {
    $p=parse_url($url);
    if(($p['scheme']??'')!=='https'||($p['host']??'')!=='www.hatakeyamashoji.jp'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||isset($p['query']))return '';
    return preg_match('~^/news/[a-zA-Z0-9_-]+/$~D',$p['path']??'')?'https://www.hatakeyamashoji.jp'.$p['path']:'';
}
function lw_hat_page_url(int $page): string {
    if($page<1||$page>20)throw new RuntimeException('ページ番号が不正です。');
    return 'https://www.hatakeyamashoji.jp/news/'.($page===1?'':'page/'.$page.'/');
}
function lw_hat_list_url(string $url): bool {
    return $url==='https://www.hatakeyamashoji.jp/news/'||preg_match('~^https://www\.hatakeyamashoji\.jp/news/page/([2-9]|1[0-9]|20)/$~D',$url)===1;
}
function lw_hat_image_url(string $url): string {
    $p=parse_url($url);
    if(($p['scheme']??'')!=='https'||($p['host']??'')!=='www.hatakeyamashoji.jp'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||isset($p['query'])||isset($p['fragment']))return '';
    $path=rawurldecode($p['path']??'');
    if(!preg_match('~^(/wp/wp-content/uploads/(?:[0-9]{4}/[0-9]{2}/)?)([\p{L}\p{M}\p{N}_-]+\.(?:jpe?g|png|webp))$~iuD',$path,$parts))return '';
    return 'https://www.hatakeyamashoji.jp'.$parts[1].rawurlencode($parts[2]);
}
function lw_hat_list(string $html,int $page): array {
    $x=lw_doc($html);$boxes=$x->query('//div[contains(concat(" ",normalize-space(@class)," ")," top_news_box ")]//div[contains(concat(" ",normalize-space(@class)," ")," listbox ")]');
    if(!$boxes->length)throw new RuntimeException('畑山商事の新着一覧を取得できませんでした。');
    $urls=[];
    foreach($boxes as $box){
        $a=$x->query('.//a[@href]',$box)->item(0);$url=$a?lw_hat_article_url($a->getAttribute('href')):'';
        if($url)$urls[$url]=true;
        if(count($urls)>=20)break;
    }
    $next=null;
    if($page<20)foreach($x->query('//a[contains(concat(" ",normalize-space(@class)," ")," next ")]') as $a)if($a->getAttribute('href')===lw_hat_page_url($page+1))$next=$page+1;
    return ['urls'=>array_keys($urls),'nextPage'=>$next];
}
function lw_hat_detail(string $html,string $url): array {
    if(!lw_hat_article_url($url))throw new RuntimeException('畑山商事の記事URLが不正です。');
    $x=lw_doc($html);$canon=$x->query('//link[@rel="canonical"]');
    if($canon->length!==1||lw_hat_article_url($canon->item(0)->getAttribute('href'))!==$url)throw new RuntimeException('畑山商事の記事が一致しません。');
    $main=$x->query('//*[@id="main"]/div[contains(concat(" ",normalize-space(@class)," ")," list_news ")]');
    if($main->length!==1)throw new RuntimeException('メーカーの商品記事を特定できませんでした。');
    $node=$main->item(0);$body=$x->query('./div[contains(concat(" ",normalize-space(@class)," ")," textBox ")]',$node);
    $title=lw_text($x->query('./h3',$node)->item(0));
    if($body->length!==1||!$title)throw new RuntimeException('メーカーの商品資料を取得できませんでした。');
    $text=lw_text($body->item(0));$products=[];$images=[];$facts=[];$lines=[];
    // Confirm the product brand inside the article, never from site-wide headings.
    $sanrio=preg_match('/サンリオ/u',$title)&&preg_match('/ブランド\s*[：:]\s*サンリオ/u',$text);
    foreach($x->query('.//p',$body->item(0)) as $p){$line=lw_text($p);if($line)$lines[]=$line;if(preg_match('/^(ブランド|商品名|発売時期|素材|サイズ|発売元)\s*[：:]\s*(.{1,150})$/u',$line,$m))$facts[$m[1]]=$m[2];}
    if($sanrio)foreach($x->query('.//a[@href]',$body->item(0)) as $a){$p=lw_product($a->getAttribute('href'));if($p)$products[$p['id']]=$p;}
    foreach($x->query('.//img[@src]',$body->item(0)) as $img){$image=lw_hat_image_url($img->getAttribute('src'));if($image&&(!is_numeric($img->getAttribute('width'))||(int)$img->getAttribute('width')>=200)&&!preg_match('~/(?:ico_|logo|banner)~i',$image))$images[$image]=true;}
    $date=lw_text($x->query('./p[contains(concat(" ",normalize-space(@class)," ")," tar ")]',$node)->item(0));
    $date=preg_match('/([0-9]{4})年([0-9]{1,2})月([0-9]{1,2})日/u',$date,$m)?sprintf('%04d-%02d-%02d',$m[1],$m[2],$m[3]):'';
    return ['source'=>'畑山商事','url'=>$url,'title'=>$title,'date'=>$date,'products'=>array_values($products),'productIds'=>array_keys($products),'needsReview'=>count(array_filter($products,function($p){return $p['store']==='楽天';}))>1,'thumbnail'=>array_key_first($images)??'','manufacturerImages'=>array_slice(array_keys($images),0,12),'manufacturerInfo'=>['facts'=>$facts,'text'=>(preg_match('/^.{0,6000}/us',implode("\n",$lines),$excerpt)?$excerpt[0]:''),'checkedAt'=>gmdate('c')]];
}
function lw_hat_discover(string $html,int $page): array {
    $list=lw_hat_list($html,$page);$items=[];$pending=[];$failed=0;
    // The list titles are truncated. Read each article once, with a short shared cache.
    foreach($list['urls'] as $url){
        $cache=sys_get_temp_dir().'/sph-hat-'.hash('sha256',__DIR__.'|3553|'.$url).'.json';
        $item=is_file($cache)&&filemtime($cache)>time()-900?json_decode((string)file_get_contents($cache),true):null;
        if(is_array($item)){if($item['products'])$items[]=$item;continue;}
        $pending[$url]=$cache;
    }
    foreach(array_chunk($pending,5,true) as $batch){
        $multi=curl_multi_init();$handles=[];$bodies=[];
        foreach($batch as $url=>$cache){
            $bodies[$url]='';$ch=curl_init($url);$handles[$url]=$ch;
            curl_setopt_array($ch,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>3,CURLOPT_TIMEOUT=>6,CURLOPT_USERAGENT=>'SanrioPostHelper/3415 (personal product discovery)',CURLOPT_WRITEFUNCTION=>function($ch,$bytes)use(&$bodies,$url){if(strlen($bodies[$url])+strlen($bytes)>1500000)return 0;$bodies[$url].=$bytes;return strlen($bytes);}]);curl_multi_add_handle($multi,$ch);
        }
        do{$code=curl_multi_exec($multi,$active);if($active)curl_multi_select($multi,0.2);}while($active&&$code===CURLM_OK);
        foreach($handles as $url=>$ch){
            try{
                if(curl_errno($ch)||curl_getinfo($ch,CURLINFO_HTTP_CODE)!==200)throw new RuntimeException('article unavailable');
                $item=lw_hat_detail($bodies[$url],$url);$tmp=tempnam(sys_get_temp_dir(),'sph-hat-');
                if($tmp!==false){chmod($tmp,0600);file_put_contents($tmp,json_encode($item,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES));rename($tmp,$batch[$url]);}
                if($item['products'])$items[]=$item;
            }catch(Throwable $e){$failed++;}
            curl_multi_remove_handle($multi,$ch);curl_close($ch);
        }curl_multi_close($multi);
    }
    return ['items'=>$items,'nextPage'=>$list['nextPage'],'partial'=>$failed>0,'failedArticles'=>$failed];
}

// Manufacturer discovery is separate from retailer identity and shareable photos.
function lw_gour_article_url(string $url): string {
    $p=parse_url($url);
    if(($p['scheme']??'')!=='https'||($p['host']??'')!=='www.gourmandise.jp'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||isset($p['fragment']))return '';
    if(isset($p['query'])&&$p['query']!=='category_page_id=items')return '';
    return preg_match('~^/view/item/[0-9]{12}$~D',$p['path']??'')?'https://www.gourmandise.jp'.$p['path']:'';
}
function lw_gour_page_url(int $page): string {
    if($page<1||$page>20)throw new RuntimeException('ページ番号が不正です。');
    return 'https://www.gourmandise.jp/view/category/items'.($page===1?'':'?page='.$page);
}
function lw_gour_list_url(string $url): bool {
    return $url===lw_gour_page_url(1)||preg_match('~^https://www\.gourmandise\.jp/view/category/items\?page=([2-9]|1[0-9]|20)$~D',$url)===1;
}
function lw_gour_sanrio(string $title): bool {
    return preg_match('/サンリオ|ハローキティ|クロミ|マイメロディ|シナモロール|ポムポムプリン|ポチャッコ|ハンギョドン|こぎみゅん|けろけろけろっぴ|タキシードサム|リトルツインスターズ|ウサハナ|ぐでたま|あひるのペックル|バッドばつ丸/u',$title)===1;
}
function lw_gour_thumbnail_url(string $url): string {
    $url=html_entity_decode(trim($url),ENT_QUOTES|ENT_HTML5,'UTF-8');
    if(strpos($url,'//')===0)$url='https:'.$url;
    $p=parse_url($url);
    if(($p['scheme']??'')!=='https'||($p['host']??'')!=='makeshop-multi-images.akamaized.net'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||isset($p['fragment']))return '';
    if(isset($p['query'])&&!preg_match('/^[0-9]+$/D',$p['query']))return '';
    return preg_match('~^/gourmandise/itemimages/[0-9]{12}[0-9]*_[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp)$~iD',$p['path']??'')?$url:'';
}
function lw_gour_list(string $html,int $page): array {
    $x=lw_doc($html);$boxes=$x->query('//div[contains(concat(" ",normalize-space(@class)," ")," product-list-wrap ")]');
    if($boxes->length!==1)throw new RuntimeException('グルマンディーズの商品一覧を取得できませんでした。');
    $rows=[];
    foreach($x->query('./a[contains(concat(" ",normalize-space(@class)," ")," product-list-item ")]',$boxes->item(0)) as $a){
        $href=$a->getAttribute('href');if(strpos($href,'/view/item/')===0)$href='https://www.gourmandise.jp'.$href;
        $url=lw_gour_article_url($href);$title=lw_text($x->query('.//*[contains(concat(" ",normalize-space(@class)," ")," product-name ")]',$a)->item(0));
        if(!$url||!lw_gour_sanrio($title))continue;
        // List-only thumbnails must never enter the image sharing proxy.
        $thumbnail='';
        foreach($x->query('.//img',$a) as $img){
            foreach(['data-src','src'] as $attr){$thumbnail=lw_gour_thumbnail_url($img->getAttribute($attr));if($thumbnail)break;}
            if($thumbnail)break;
        }
        $rows[$url]=['source'=>'グルマンディーズ','url'=>$url,'title'=>$title,'date'=>'','thumbnail'=>$thumbnail,'productIds'=>[],'products'=>[],'needsReview'=>true];
    }
    $next=null;
    if($page<20)foreach($x->query('//div[contains(concat(" ",normalize-space(@class)," ")," pager-wrap ")]//a[@href]') as $a){
        if($a->getAttribute('href')==='/view/category/items?page='.($page+1))$next=$page+1;
    }
    return ['items'=>array_values($rows),'nextPage'=>$next];
}
function lw_gour_detail(string $html,string $url): array {
    $url=lw_gour_article_url($url);if(!$url)throw new RuntimeException('メーカーの商品URLが不正です。');
    $x=lw_doc($html);$canon=$x->query('//link[@rel="canonical"]');$titles=$x->query('//h2[contains(concat(" ",normalize-space(@class)," ")," product-title ")]');
    if($canon->length!==1||lw_gour_article_url($canon->item(0)->getAttribute('href'))!==$url||$titles->length!==1)throw new RuntimeException('メーカーの商品を特定できませんでした。');
    $title=lw_text($titles->item(0));if(!lw_gour_sanrio($title))throw new RuntimeException('サンリオの商品ではありません。');
    $variants=[];$grids=$x->query('//dl[contains(concat(" ",normalize-space(@class)," ")," sku-grid ")]');
    if($grids->length===1){
        $codes=$x->query('./dd[@class="sku-id"]',$grids->item(0));$names=$x->query('./dd[@class="sku-name"]',$grids->item(0));$jans=$x->query('./dd[@class="sku-jan"]',$grids->item(0));
        if($codes->length!==$names->length||$codes->length!==$jans->length||$codes->length>30)throw new RuntimeException('型番とJANの対応を確認できませんでした。');
        for($i=0;$i<$codes->length;$i++){
            $model=strtoupper(lw_text($codes->item($i)));$jan=lw_text($jans->item($i));$name=lw_text($names->item($i));
            if(!preg_match('/^[A-Z0-9]{2,16}-[A-Z0-9-]{2,24}$/D',$model)||!preg_match('/^[0-9]{13}$/D',$jan))continue;
            $variants[]=['model'=>$model,'jan'=>$jan,'name'=>$name];
        }
    }
    $facts=['商品名'=>$title];
    if(preg_match('/([0-9]{1,2}月(?:上旬|中旬|下旬|[0-9]{1,2}日)?発売予定)/u',$title,$m))$facts['発売時期']=$m[1];
    if($variants)$facts['ラインナップ']=implode(' / ',array_column($variants,'name'));
    return ['source'=>'グルマンディーズ','url'=>$url,'title'=>$title,'date'=>'','thumbnail'=>'','products'=>[],'productIds'=>[],'variants'=>$variants,'needsReview'=>true,'manufacturerImages'=>[],
        'manufacturerInfo'=>['facts'=>$facts,'text'=>'','checkedAt'=>gmdate('c')],
        'productInfo'=>['title'=>$title,'url'=>'','itemCode'=>'','jan'=>'','specs'=>[],'contents'=>[],'images'=>[],'checkedAt'=>gmdate('c')]];
}
function lw_gour_keyword(array $variants): string {
    if(!$variants)return '';
    $first=$variants[0]['model'];
    if(count($variants)===1)return $first;
    // Manufacturer families use a numeric base plus a character suffix.
    if(!preg_match('/^([A-Z0-9]+-[0-9]+)[A-Z]+$/D',$first,$m))return '';
    foreach($variants as $v)if(!preg_match('/^'.preg_quote($m[1],'/').'[A-Z]+$/D',$v['model']))return '';
    return $m[1];
}
function lw_gour_match(array $data,array $variants): ?array {
    if(!$variants)return null;
    $rows=$data['items']??$data['Items']??[];
    if(!is_array($rows)||count($rows)>30||(int)($data['count']??count($rows))>count($rows))return null;
    $matches=[];
    foreach($rows as $row){
        $item=$row['item']??$row['Item']??$row;if(!is_array($item))continue;
        $p=lw_product((string)($item['itemUrl']??''));
        if(!$p||strpos($p['id'],'rakuten:gourmandise:')!==0||!preg_match('/^gourmandise:[a-zA-Z0-9_-]+$/D',(string)($item['itemCode']??'')))continue;
        $keyword=lw_gour_keyword($variants);
        $identity=strtoupper((string)($item['itemName']??'').' '.basename(rtrim($p['url'],'/')));
        if(!$keyword||!preg_match('/(?<![A-Z0-9-])'.preg_quote($keyword,'/').'(?![A-Z0-9-])/D',$identity))continue;
        $text=strtoupper(html_entity_decode(strip_tags((string)($item['itemName']??'').' '.(string)($item['itemCaption']??'')),ENT_QUOTES|ENT_HTML5,'UTF-8'));
        $all=true;
        foreach($variants as $v){
            $model=preg_match('/(?<![A-Z0-9-])'.preg_quote($v['model'],'/').'(?![A-Z0-9-])/D',$text);
            $jan=preg_match('/(?<![0-9])'.preg_quote($v['jan'],'/').'(?![0-9])/D',$text);
            if(!$model&&!$jan){$all=false;break;}
        }
        if($all)$matches[$p['id']]=$item;
    }
    return count($matches)===1?array_values($matches)[0]:null;
}
const LW_MARKET_SHOPS=[
    'sanrio'=>['code'=>'sanrio','name'=>'サンリオ公式 楽天市場店','keyword'=>''],
    'thankyou-shop'=>['code'=>'thank-you-mart','name'=>'サンキューマート公式 楽天市場店','keyword'=>'サンリオ キティ マイメロ クロミ シナモロール ポムポムプリン ポチャッコ ハンギョドン ウサハナ けろっぴ ばつ丸 シュガーバニーズ タキシードサム こぎみゅん キキララ リトルツインスターズ'],
];

function lw_character_keyword(mixed $value): string {
    if(!is_string($value))return '';
    $value=trim($value);
    return preg_match('/^[\p{L}\p{N}ー・＆&.!！＊* -]{2,80}$/uD',$value)?$value:'';
}
function lw_gour_search(string $keyword,array $settings,string $shopCode='gourmandise',int $page=1,string $code=''): array {
    $pagedShops=[...array_column(LW_MARKET_SHOPS,'code'),'fashion'];
    if(!in_array($shopCode,[...$pagedShops,'gourmandise','casmin','sp-rendez-vous','cocobeaumo','jan'],true))throw new RuntimeException('対象外の楽天ショップです。');
    if($page<1||$page>20||($code!==''&&(!in_array($shopCode,$pagedShops,true)||!preg_match('/^[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+$/D',$code))))throw new RuntimeException('楽天の商品指定が不正です。');
    $settings=lw_validate_settings($settings);
    $base=sys_get_temp_dir().'/sph-rakuten-'.hash('sha256',__DIR__.'|resolve-v2|'.json_encode($settings));
    $lock=fopen($base.'.lock','c+');if(!$lock)throw new RuntimeException('楽天APIを準備できませんでした。');chmod($base.'.lock',0600);
    if(!flock($lock,LOCK_EX|LOCK_NB)){fclose($lock);throw new RuntimeException('楽天APIを利用中です。少し待って再試行してください。');}
    try{
        $last=(float)stream_get_contents($lock);if(microtime(true)-$last<1)throw new RuntimeException('1秒ほど待って再試行してください。');
        ftruncate($lock,0);rewind($lock);fwrite($lock,(string)microtime(true));fflush($lock);
        $params=['applicationId'=>$settings['applicationId'],'affiliateId'=>$settings['affiliateId'],'shopCode'=>$shopCode,'availability'=>0,'hits'=>30,'formatVersion'=>2,'elements'=>'count,pageCount,itemCode,itemName,itemUrl,itemCaption,itemPrice,availability,mediumImageUrls,affiliateUrl'];
        if($keyword!==''){
            $params['keyword']=$keyword;
            if($shopCode===LW_MARKET_SHOPS['thankyou-shop']['code'])$params['orFlag']=1;
        }
        if(in_array($shopCode,['fashion','jan'],true))unset($params['shopCode']);
        if(in_array($shopCode,$pagedShops,true)){$params['page']=$page;$params['sort']='-updateTimestamp';if($code!=='')$params['itemCode']=$code;}
        $url='https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701?'.http_build_query($params);
        $ch=curl_init($url);$body='';
        curl_setopt_array($ch,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>20,CURLOPT_HTTPHEADER=>['accessKey: '.$settings['accessKey'],'Origin: https://fan-info.zombie.jp'],CURLOPT_REFERER=>'https://fan-info.zombie.jp/',CURLOPT_WRITEFUNCTION=>function($ch,$bytes)use(&$body){if(strlen($body)+strlen($bytes)>500000)return 0;$body.=$bytes;return strlen($bytes);}]);
        $ok=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);
        if($ok===false)throw new RuntimeException('楽天APIに接続できませんでした。');
        if($status!==200)throw new RuntimeException(lw_rakuten_error($status,$body));
        $data=json_decode($body,true);if(!is_array($data))throw new RuntimeException('楽天APIの応答を確認できませんでした。');
        return lw_rakuten_search_data($data);
    }finally{flock($lock,LOCK_UN);fclose($lock);}
}
function lw_gour_enriched(string $html,string $url): array {
    $item=lw_gour_detail($html,$url);$item['retailerStatus']='楽天掲載待ち・要確認';
    $keyword=lw_gour_keyword($item['variants']);$settings=lw_settings();
    if(strpos($item['title'],'公式オンラインショップ限定')!==false){$item['retailerStatus']='メーカー公式限定';return $item;}
    if(!$keyword){$item['retailerStatus']='型番の確認が必要です';return $item;}
    if(!$settings){$item['retailerStatus']='楽天API設定を保存すると公式店を照合できます';return $item;}
    try{
        $match=lw_gour_match(lw_gour_search($keyword,$settings),$item['variants']);if(!$match)return $item;
        $p=lw_product($match['itemUrl']);$item['products']=[$p];$item['productIds']=[$p['id']];$item['needsReview']=false;$item['retailerStatus']='楽天公式店：型番・JANで照合済み';
        $images=[];
        foreach($match['mediumImageUrls']??[] as $row){$image=lw_image_url(is_array($row)?(string)($row['imageUrl']??''):(string)$row);if($image)$images[]=preg_replace('/([?&])_ex=[^&]+/','$1_ex=1200x1200',$image);}
        $item['productInfo']=['title'=>$match['itemName'],'url'=>$p['url'],'productId'=>$p['id'],'itemCode'=>$match['itemCode'],'jan'=>count($item['variants'])===1?$item['variants'][0]['jan']:'','searchKeyword'=>$keyword,'specs'=>[],'contents'=>array_column($item['variants'],'name'),'images'=>array_values(array_unique($images)),'checkedAt'=>gmdate('c')];
        // Reuse the validated link from this response; avoid a second API request within one second.
        try{$item['matchedAffiliate']=lw_affiliate_result(['items'=>[$match]],$match['itemCode'],$settings['affiliateId']);}catch(Throwable $e){}
    }catch(Throwable $e){$item['retailerStatus']='楽天公式店を照合できませんでした：'.$e->getMessage();$item['retryRetailer']=true;}
    return $item;
}

function lw_skater_article_url(string $url): string {
    $p=parse_url($url);
    if(($p['scheme']??'')!=='https'||($p['host']??'')!=='www.skater-onlineshop.com'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||isset($p['query'])||isset($p['fragment']))return '';
    return preg_match('~^/shop/g/g[0-9]{13}/$~D',$p['path']??'')?$url:'';
}
function lw_skater_page_url(int $page): string {
    if($page<1||$page>20)throw new RuntimeException('ページ番号が不正です。');
    return 'https://www.skater-onlineshop.com/shop/c/c30_dT_srd'.($page===1?'':'_p'.$page).'/';
}
function lw_skater_list_url(string $url): bool {
    return $url===lw_skater_page_url(1)||preg_match('~^https://www\.skater-onlineshop\.com/shop/c/c30_dT_srd_p([2-9]|1[0-9]|20)/$~D',$url)===1;
}
function lw_skater_thumbnail_url(string $url): string {
    if(strpos($url,'/img/goods/')===0)$url='https://www.skater-onlineshop.com'.$url;
    $p=parse_url($url);
    if(($p['scheme']??'')!=='https'||($p['host']??'')!=='www.skater-onlineshop.com'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||isset($p['query'])||isset($p['fragment']))return '';
    return preg_match('~^/img/goods/(?:[SL]|[0-9])/[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp)$~iD',$p['path']??'')?$url:'';
}
function lw_skater_list(string $html,int $page): array {
    $x=lw_doc($html);$boxes=$x->query('//div[contains(concat(" ",normalize-space(@class)," ")," block-category-list--goods ")]');
    if($boxes->length!==1)throw new RuntimeException('スケーターの商品一覧を取得できませんでした。');
    $rows=[];
    foreach($x->query('.//dl[contains(concat(" ",normalize-space(@class)," ")," block-thumbnail-t--goods ")]',$boxes->item(0)) as $row){
        $a=$x->query('.//div[contains(concat(" ",normalize-space(@class)," ")," block-thumbnail-t--goods-name ")]/a',$row)->item(0);
        if(!$a||$a->getAttribute('data-category1')!=='サンリオ(30)')continue;
        $href=$a->getAttribute('href');if(strpos($href,'/shop/g/')===0)$href='https://www.skater-onlineshop.com'.$href;
        $url=lw_skater_article_url($href);if(!$url)continue;
        $name=lw_text($x->query('.//*[contains(concat(" ",normalize-space(@class)," ")," variation-name ")]',$row)->item(0));
        $title=$name?preg_replace('/^(?:（(.*)）|\((.*)\))$/us','$1$2',trim($name)):lw_text($a);if(!$title)continue;
        $thumbnail='';foreach($x->query('.//dt//img',$row) as $img){foreach(['data-src','src'] as $attr){$thumbnail=lw_skater_thumbnail_url($img->getAttribute($attr));if($thumbnail)break;}if($thumbnail)break;}
        preg_match('~/g([0-9]{13})/$~',$url,$m);
        $rows[$url]=['source'=>'スケーター','url'=>$url,'title'=>$title,'date'=>'','jan'=>$m[1],'thumbnail'=>$thumbnail,'productIds'=>[],'products'=>[],'needsReview'=>true];
    }
    $next=null;
    if($page<20)foreach($x->query('.//li[contains(concat(" ",normalize-space(@class)," ")," pager-next ")]/a',$boxes->item(0)) as $a){
        $href=$a->getAttribute('href');if($href==='/shop/c/c30_dT_srd_p'.($page+1).'/'||$href===lw_skater_page_url($page+1))$next=$page+1;
    }
    return ['items'=>array_values($rows),'nextPage'=>$next];
}
function lw_skater_detail(string $html,string $url): array {
    $url=lw_skater_article_url($url);if(!$url)throw new RuntimeException('メーカーの商品URLが不正です。');
    preg_match('~/g([0-9]{13})/$~',$url,$m);$jan=$m[1];$x=lw_doc($html);
    $boxes=$x->query('//div[contains(concat(" ",normalize-space(@class)," ")," block-goods-detail ")]');
    $meta=$x->query('//meta[@property="etm:goods_detail"]');
    if($boxes->length!==1||$meta->length!==1)throw new RuntimeException('メーカーの商品を特定できませんでした。');
    $box=$boxes->item(0);$info=json_decode($meta->item(0)->getAttribute('content'),true);
    $hidden=$x->query('.//input[@id="hidden_goods"]',$box);$code=$x->query('.//*[@id="spec_goods"]',$box);
    $titles=$x->query('.//h1[contains(concat(" ",normalize-space(@class)," ")," block-goods-name--text ")]',$box);
    // Some variant pages have a stale canonical. Use the scoped displayed goods ID plus metadata instead.
    if(!is_array($info)||($info['goods']??'')!==$jan||($info['category_code1']??'')!=='30'||$hidden->length!==1||$hidden->item(0)->getAttribute('value')!==$jan||$code->length!==1||lw_text($code->item(0))!==$jan||$titles->length!==1)throw new RuntimeException('メーカーの商品とJANが一致しません。');
    $title=trim(preg_replace('/\s+/u',' ',(string)($info['variation_name1']??'').' '.(string)($info['variation_name2']??'')));
    if(!$title)$title=lw_text($titles->item(0));
    $facts=['商品名'=>$title];
    $description=$x->query('.//dl[contains(concat(" ",normalize-space(@class)," ")," block-goods-comment1 ")]/dd',$box)->item(0);
    // Keep short, explicit usage facts. Never add prices, availability, inferred dates or material sections.
    if($description){
        $lines=[];foreach($description->childNodes as $child){if($child->nodeType===XML_TEXT_NODE){$text=lw_text($child);if($text)$lines[]=$text;}elseif($child instanceof DOMElement&&$child->tagName==='br')continue;}
        $features=[];foreach($lines as $line){if(preg_match('/品質|素材|樹脂|耐熱|耐冷|柄名|商品サイズ|サイズ/u',$line))break;if(preg_match('/^[■☆※≪]/u',$line))break;if(preg_match_all("/./us",$line)>100)break;$features[]=$line;if(count($features)===2)break;}
        if($features)$facts['特徴']=implode(' ',$features);
    }
    $thumbnail='';foreach($x->query('.//*[contains(concat(" ",normalize-space(@class)," ")," js-goods-img-item ")]//img',$box) as $img){$thumbnail=lw_skater_thumbnail_url($img->getAttribute('src'));if($thumbnail)break;}
    return ['source'=>'スケーター','url'=>$url,'title'=>$title,'date'=>'','jan'=>$jan,'thumbnail'=>$thumbnail,'products'=>[],'productIds'=>[],'needsReview'=>true,'manufacturerImages'=>[],
        'manufacturerInfo'=>['facts'=>$facts,'text'=>'','checkedAt'=>gmdate('c')],
        'productInfo'=>['title'=>$title,'url'=>'','itemCode'=>'','jan'=>$jan,'searchKeyword'=>$jan,'specs'=>[],'contents'=>[],'images'=>[],'checkedAt'=>gmdate('c')]];
}
function lw_skater_match(array $data,string $jan): ?array {
    if(!preg_match('/^[0-9]{13}$/D',$jan))return null;
    $rows=$data['items']??$data['Items']??[];
    if(!is_array($rows)||count($rows)>30||(int)($data['count']??count($rows))>count($rows))return null;
    $matches=[];
    foreach($rows as $row){
        $item=$row['item']??$row['Item']??$row;if(!is_array($item))continue;
        $p=lw_product((string)($item['itemUrl']??''));
        if(!$p||strpos($p['id'],'rakuten:casmin:')!==0||!preg_match('/^casmin:[a-zA-Z0-9_-]+$/D',(string)($item['itemCode']??'')))continue;
        $text=html_entity_decode(strip_tags((string)($item['itemName']??'').' '.(string)($item['itemCaption']??'').' '.basename(rtrim($p['url'],'/'))),ENT_QUOTES|ENT_HTML5,'UTF-8');
        preg_match_all('/(?<![0-9])[0-9]{13}(?![0-9])/',$text,$ids);
        if(array_values(array_unique($ids[0]))!==[$jan])continue;
        $matches[$p['id']]=$item;
    }
    return count($matches)===1?array_values($matches)[0]:null;
}
function lw_skater_enriched(string $html,string $url): array {
    $item=lw_skater_detail($html,$url);$item['retailerStatus']='楽天掲載待ち・要確認';$settings=lw_settings();
    if(!$settings){$item['retailerStatus']='楽天API設定を保存すると公式店を照合できます';return $item;}
    try{
        $match=lw_skater_match(lw_gour_search($item['jan'],$settings,'casmin'),$item['jan']);if(!$match)return $item;
        $p=lw_product($match['itemUrl']);$item['products']=[$p];$item['productIds']=[$p['id']];$item['needsReview']=false;$item['retailerStatus']='楽天公式店 casmin：JANで照合済み';
        $images=[];foreach($match['mediumImageUrls']??[] as $row){$image=lw_image_url(is_array($row)?(string)($row['imageUrl']??''):(string)$row);if($image)$images[]=preg_replace('/([?&])_ex=[^&]+/','$1_ex=1200x1200',$image);}
        $item['productInfo']=array_merge($item['productInfo'],['title'=>$match['itemName'],'url'=>$p['url'],'productId'=>$p['id'],'itemCode'=>$match['itemCode'],'images'=>array_values(array_unique($images))]);
        try{$item['matchedAffiliate']=lw_affiliate_result(['items'=>[$match]],$match['itemCode'],$settings['affiliateId']);}catch(Throwable $e){}
    }catch(Throwable $e){$item['retailerStatus']='楽天公式店を照合できませんでした：'.$e->getMessage();$item['retryRetailer']=true;}
    return $item;
}

// Rakuten marketplace shop listings are ordered by API update time.
function lw_market_shop(string $url): ?array {
    $p=lw_product($url);
    if(!$p||$p['store']!=='楽天'||$p['url']!==$url)return null;
    foreach(LW_MARKET_SHOPS as $shop){
        if(str_starts_with($p['id'],'rakuten:'.$shop['code'].':'))return $shop;
    }
    return null;
}
function lw_market_item_code(string $code,array $shop): bool {
    return preg_match('/^'.preg_quote($shop['code'],'/').':[a-zA-Z0-9_-]+$/D',$code)===1;
}
function lw_market_item(array $row,array $settings,array $shop): array {
    $p=lw_product((string)($row['itemUrl']??''));$code=(string)($row['itemCode']??'');$name=trim(strip_tags((string)($row['itemName']??'')));
    if(!$p||lw_market_shop($p['url'])!==$shop||!lw_market_item_code($code,$shop)||$name==='')throw new RuntimeException('公式楽天店の商品一致を確認できませんでした。');
    $images=[];
    foreach($row['mediumImageUrls']??[] as $r){
        $image=lw_image_url(is_array($r)?(string)($r['imageUrl']??''):(string)$r);
        if($image&&str_starts_with(parse_url($image,PHP_URL_PATH)??'','/'.$shop['code'].'/cabinet/'))$images[]=preg_replace('/([?&])_ex=[^&]+/','$1_ex=1200x1200',$image);
    }
    $checked=gmdate('c');$item=['source'=>$shop['name'],'url'=>$p['url'],'title'=>$name,'date'=>'','thumbnail'=>$images[0]??'','products'=>[$p],'productIds'=>[$p['id']],'needsReview'=>false,'catalogUpdate'=>true,
      'retailerStatus'=>$shop['name'].'のAPI掲載商品です。更新順で取得しています。新発売・発売日・現在の在庫は未確認です。',
      'productInfo'=>['title'=>$name,'url'=>$p['url'],'productId'=>$p['id'],'itemCode'=>$code,'jan'=>'','description'=>mb_substr(trim(html_entity_decode(strip_tags(str_ireplace(['<br>','<br/>','<br />'],"\n",(string)($row['itemCaption']??''))),ENT_QUOTES|ENT_HTML5,'UTF-8')),0,2500),'specs'=>[],'contents'=>[],'images'=>array_values(array_unique($images)),'checkedAt'=>$checked]];
    if(isset($row['itemPrice'])&&is_numeric($row['itemPrice'])&&(int)$row['itemPrice']>=0)$item['priceAtFetch']=(int)$row['itemPrice'];
    try{$item['matchedAffiliate']=lw_affiliate_result(['items'=>[$row]],$code,$settings['affiliateId']);}catch(Throwable $e){}
    return $item;
}
// A short-lived proof binds a shop image to the exact product and photo index returned by discovery.
function lw_market_photo_signature(string $url,string $code,int $index,string $image,int $expires,string $key): string {
    return hash_hmac('sha256',lw_json(['market-photo',$url,$code,$index,$image,$expires]),$key);
}
function lw_market_photo_url(string $image,array $shop): string {
    if(lw_image_url($image)!==$image)return '';
    $path=parse_url($image,PHP_URL_PATH)??'';
    $query=parse_url($image,PHP_URL_QUERY)??'';
    if(parse_url($image,PHP_URL_FRAGMENT)!==null||!preg_match('~^/'.preg_quote($shop['code'],'~').'/cabinet/[a-zA-Z0-9_/-]+\.(?:jpe?g|png|webp)$~iD',$path))return '';
    return $query===''||preg_match('/^_ex=[0-9]{1,4}x[0-9]{1,4}$/D',$query)?$image:'';
}
function lw_market_photo_proofs(array $item,array $shop,string $key,int $expires): array {
    $url=$item['url']??'';$code=$item['productInfo']['itemCode']??'';
    if(lw_market_shop($url)!==$shop||!lw_market_item_code($code,$shop))return $item;
    foreach($item['productInfo']['images']??[] as $index=>$image){
        if(lw_market_photo_url($image,$shop)!==''){
            $item['productInfo']['imageProofs'][$index]=$expires.'.'.lw_market_photo_signature($url,$code,$index,$image,$expires,$key);
        }
    }
    return $item;
}
function lw_market_verified_photo(string $url,string $code,int $index,string $image,string $proof,array $shop,string $key,int $now): string {
    if($index<0||$index>19||lw_market_shop($url)!==$shop||!lw_market_item_code($code,$shop)||lw_market_photo_url($image,$shop)==='')return '';
    if(!preg_match('/^([0-9]{10})\.([a-f0-9]{64})$/D',$proof,$match)||(int)$match[1]<$now||(int)$match[1]>$now+86400)return '';
    return hash_equals(lw_market_photo_signature($url,$code,$index,$image,(int)$match[1],$key),$match[2])?$image:'';
}
function lw_photo_bytes(string $image,bool $market=false): array {
    $candidates=[$image];
    if($market&&preg_match('/\?_ex=[0-9]{1,4}x[0-9]{1,4}$/D',$image)){
        $candidates[]=preg_replace('/\?_ex=[0-9]{1,4}x[0-9]{1,4}$/D','?_ex=600x600',$image);
    }
    foreach(array_unique($candidates) as $candidate){
        try{
            $bytes=lw_fetch($candidate,6000000,true);
            $size=@getimagesizefromstring($bytes);
            if($size&&$size[0]*$size[1]<=30000000&&in_array($size['mime']??'',['image/jpeg','image/png','image/webp'],true))return [$bytes,$size['mime']];
        }catch(RuntimeException $e){}
    }
    throw new RuntimeException('共有用の写真を取得できませんでした。');
}

function lw_market_data(array $data,array $settings,array $shop,int $page,string $expectedUrl='',string $expectedCode=''): array {
    $data=lw_rakuten_search_data($data);if(!isset($data['items'])||!is_array($data['items']))throw new RuntimeException('公式楽天店のAPI応答を確認できませんでした。');$items=[];
    $terms=$shop['keyword']===''?[]:explode(' ',$shop['keyword']);
    foreach($data['items'] as $row){
        $item=lw_market_item($row,$settings,$shop);
        if($expectedUrl!==''&&($item['url']!==$expectedUrl||($expectedCode!==''&&$item['productInfo']['itemCode']!==$expectedCode)))throw new RuntimeException('指定した公式楽天店の商品と一致しません。');
        if($expectedUrl===''&&$terms&&!array_filter($terms,static fn(string $term):bool=>str_contains($item['title'],$term)))continue;
        $items[$item['url']]=$item;
    }
    if($expectedUrl!==''){if(count($items)!==1)throw new RuntimeException('公式楽天店の商品情報を確認できませんでした。');return ['item'=>array_values($items)[0]];}
    $pages=filter_var($data['pageCount']??0,FILTER_VALIDATE_INT);
    return ['items'=>array_values($items),'nextPage'=>$data['items']&&$pages!==false&&$page<min(20,$pages)?$page+1:null,'page'=>$page,'order'=>'API更新順（発売順ではありません）'];
}

const LW_SANRIO_HOUSE_LIST='https://brandavenue.rakuten.co.jp/ba/shop-sanriohouse/?sort=1&inventory_flg=0';

function lw_sanrio_house_list(string $html): array {
    return lw_rakuten_fashion_list($html,'sanriohouse','sanrio house');
}

function lw_snidel_home_list(string $html): array {
    return lw_rakuten_fashion_list($html,'snidelhome','SNIDEL HOME','サンリオ');
}

function lw_rakuten_fashion_list(string $html,string $slug,string $brand,string $keyword='',string $sort='1'): array {
    return lw_rakuten_fashion_page($html,$slug,$brand,$keyword,$sort)['items'];
}

function lw_rakuten_fashion_page(string $html,string $slug,string $brand,string $keyword='',string $sort='1',?int $page=null): array {
    $x=lw_doc($html);
    $data=null;
    foreach($x->query('//script[contains(text(),"window.__INITIAL_STATE__")]') as $script){
        if(preg_match('/^\s*window\.__INITIAL_STATE__\s*=\s*([^\r\n]+);\s*$/m',$script->textContent,$m)){
            $data=json_decode($m[1],true);
            break;
        }
    }
    if(($data['filter']['brand_url']??'')!==$slug||($keyword!==''&&($data['filter']['free_word']??'')!==$keyword)||(string)($data['filter']['sort']??'')!==$sort||($data['item']['status']??'SUCCESS')!=='SUCCESS'||!is_array($data['item']['data']??null)){
        throw new RuntimeException($brand.'の指定した並び順を読み取れませんでした。');
    }

    if($page!==null&&(string)($data['filter']['page']??'')!==(string)$page){
        throw new RuntimeException($brand.'の指定したページを読み取れませんでした。');
    }
    $items=[];
    $preorders=[];
    $preorderKnown=is_array($data['preorderItem']['data']??null)&&($data['preorderItem']['status']??'SUCCESS')==='SUCCESS';
    foreach($preorderKnown?$data['preorderItem']['data']:[] as $row){
        if(is_array($row)&&($row['maker_name']??'')===$brand)$preorders[$row['model_cd']??'']=$row;
    }
    foreach(array_merge($data['item']['data'],array_values($preorders)) as $row){
        if(!is_array($row)||($row['brand_name']??$row['maker_name']??'')!==$brand)continue;
        $id=(string)($row['model_cd']??'');
        $url='https://brandavenue.rakuten.co.jp/item/'.$id.'/';
        $title=trim(html_entity_decode((string)($row['product_name']??''),ENT_QUOTES|ENT_HTML5,'UTF-8'));
        if($keyword!==''&&!preg_match('/サンリオ|SANRIO|シナモロール|シナモン|Cinnamoroll|クロミ|Kuromi|ハローキティ|Hello\s*Kitty|[×x]\s*KITTY|マイメロディ|My\s*Melody|ポムポムプリン|Pompompurin|ポチャッコ|Pochacco|ハンギョドン|Hangyodon|けろけろけろっぴ|Keroppi|キキ[＆&・と]?ララ|リトルツインスターズ|Little\s*Twin\s*Stars|ウサハナ|U[・ ]?SA[・ ]?HA[・ ]?NA/ui',$title))continue;
        $preorder=isset($preorders[$id])||str_starts_with($title,'【予約】');
        if(!lw_brandavenue_url($url)||$title==='')continue;
        if(!isset($items[$id])&&count($items)>=60&&!$preorder)continue;
        $file=(string)($row['main_img']??'');
        $image=preg_match('/^'.preg_quote($id,'/').'-[a-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/Di',$file)
            ?'https://shop.r10s.jp/stylife/cabinet/item/'.substr($id,-3).'/'.strtolower($file):'';
        $price=(string)($row['real_selling_price']??'');
        $price=preg_match('/^[0-9,]+円$/uD',$price)?$price:'';
        $items[$id]??=['url'=>$url,'title'=>$title,'thumbnail'=>$image,'price'=>$price,
            'preorder'=>($preorder||$preorderKnown)?$preorder:null,'stock'=>[],'prices'=>[]];
        if($preorder)$items[$id]['preorder']=true;
        $sku=(string)($row['sku_cd']??'');
        if($price!==''&&preg_match('/^[a-zA-Z0-9]{1,12}$/D',$sku)){
            $items[$id]['prices']['sku-'.$sku]=(int)str_replace([',','円'],'',$price);
        }
        foreach($row['product_size_info']??[] as $variant){
            $variantId=(string)($variant['variant_id']??'');
            $stock=$variant['inventory_exist_flg']??null;
            if(ctype_digit($variantId)&&in_array($stock,[0,1,'0','1'],true)){
                $items[$id]['stock']['variant-'.$variantId]=(string)$stock==='1';
            }
        }
    }
    return ['items'=>array_values($items),'totalPages'=>max(1,(int)($data['item']['total_page_num']??1))];
}

function lw_brandavenue_url(string $url): bool {
    return preg_match('~^https://brandavenue\.rakuten\.co\.jp/item/[A-Z]{2}[0-9]{4}/$~D',$url)===1;
}

function lw_brandavenue_detail(string $html,string $url): array {
    $x=lw_doc($html);
    $canonical=$x->query('//link[@rel="canonical"]/@href')->item(0)?->nodeValue;
    if($canonical!==$url)throw new RuntimeException('楽天ファッションの商品URLと取得したページが一致しません。');
    $product=null;
    foreach($x->query('//script[@type="application/ld+json"]') as $script){
        $data=json_decode($script->textContent,true);
        if(($data['@type']??'')==='Product'){$product=$data;break;}
    }
    $name=trim((string)($product['name']??''));
    if($name==='')throw new RuntimeException('楽天ファッションの商品名を取得できませんでした。');
    $offers=is_array($product['offers']??null)?$product['offers']:[];
    if(isset($offers['@type']))$offers=[$offers];
    $images=(array)($product['image']??[]);
    foreach($offers as $offer)$images[]=$offer['image']??'';
    $photos=[];
    foreach($images as $image){
        if(!is_string($image))continue;
        $image=lw_image_url($image);
        if($image!=='')$photos[$image]=true;
    }
    $id=basename(rtrim($url,'/'));
    $brand=trim((string)($product['brand']['name']??''));
    $specs=['楽天ファッション商品ID'=>$id];
    if($brand!=='')$specs['ブランド']=$brand;
    return ['source'=>'楽天ファッション','url'=>$url,'title'=>$name,'date'=>'',
        'thumbnail'=>array_key_first($photos)??'','products'=>[],'productIds'=>[],
        'productInfo'=>['title'=>$name,'url'=>$url,'specs'=>$specs,
            'description'=>mb_substr(trim(html_entity_decode(strip_tags((string)($product['description']??'')),ENT_QUOTES|ENT_HTML5,'UTF-8')),0,1800),
            'images'=>array_slice(array_keys($photos),0,12),'checkedAt'=>gmdate('c')]];
}

function lw_fashion_url(string $url): string {
    $p=lw_product($url);return $p&&$p['store']==='楽天'&&$p['url']===$url?$url:'';
}
function lw_fashion_item(array $row,array $settings): array {
    $p=lw_product((string)($row['itemUrl']??''));$code=(string)($row['itemCode']??'');$name=trim(strip_tags((string)($row['itemName']??'')));
    if(!$p||!lw_fashion_url($p['url'])||!preg_match('/^[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+$/D',$code)||$name===''||(!preg_match('/Rakuten\s*Fashion/i',$name.' '.($row['itemCaption']??''))&&!in_array(explode(':',$code)[0],['stylife','stylifemen','stylife-kids'],true)))throw new RuntimeException('楽天ファッション店の商品一致を確認できませんでした。');
    $images=[];foreach($row['mediumImageUrls']??[] as $r){$image=lw_image_url(is_array($r)?(string)($r['imageUrl']??''):(string)$r);if($image)$images[]=preg_replace('/([?&])_ex=[^&]+/','$1_ex=1200x1200',$image);}
    $checked=gmdate('c');$item=['source'=>'楽天ファッション','url'=>$p['url'],'title'=>$name,'date'=>'','thumbnail'=>$images[0]??'','products'=>[$p],'productIds'=>[$p['id']],'needsReview'=>false,'catalogUpdate'=>true,
      'retailerStatus'=>'楽天ファッションのAPI掲載商品です。更新順で取得しています。新発売・発売日・現在の在庫は未確認です。',
      'productInfo'=>['title'=>$name,'url'=>$p['url'],'productId'=>$p['id'],'itemCode'=>$code,'jan'=>'','description'=>mb_substr(trim(html_entity_decode(strip_tags(str_ireplace(['<br>','<br/>','<br />'],"\n",(string)($row['itemCaption']??''))),ENT_QUOTES|ENT_HTML5,'UTF-8')),0,2500),'specs'=>[],'contents'=>[],'images'=>array_values(array_unique($images)),'checkedAt'=>$checked]];
    if(isset($row['itemPrice'])&&is_numeric($row['itemPrice'])&&(int)$row['itemPrice']>=0)$item['priceAtFetch']=(int)$row['itemPrice'];
    try{$item['matchedAffiliate']=lw_affiliate_result(['items'=>[$row]],$code,$settings['affiliateId']);}catch(Throwable $e){}
    return $item;
}
function lw_fashion_data(array $data,array $settings,int $page,string $expectedUrl='',string $expectedCode=''): array {
    $data=lw_rakuten_search_data($data);if(!isset($data['items'])||!is_array($data['items']))throw new RuntimeException('楽天ファッションのAPI応答を確認できませんでした。');$items=[];
    foreach($data['items']??[] as $row){try{$item=lw_fashion_item($row,$settings);}catch(RuntimeException $e){if($expectedUrl!=='')throw $e;continue;}if($expectedUrl!==''&&($item['url']!==$expectedUrl||($expectedCode!==''&&$item['productInfo']['itemCode']!==$expectedCode)))throw new RuntimeException('指定した楽天ファッション商品と一致しません。');$items[$item['url']]=$item;}
    if($expectedUrl!==''){if(count($items)!==1)throw new RuntimeException('楽天ファッションの商品情報を確認できませんでした。');return ['item'=>array_values($items)[0]];}
    $pages=filter_var($data['pageCount']??0,FILTER_VALIDATE_INT);
    return ['items'=>array_values($items),'nextPage'=>$items&&$pages!==false&&$page<min(20,$pages)?$page+1:null,'page'=>$page,'order'=>'API更新順（発売順ではありません）'];
}

function lw_epoch_announcements(): array {
    return [
        'https://www.sanrio.co.jp/news/goods/mx-epoch-whipple-20260925/'=>'2026-09-25',
        'https://www.sanrio.co.jp/news/goods/pn-epoch-whipple-20260514/'=>'2026-05-14',
    ];
}
function lw_epoch_announcement(string $html,string $url): array {
    $doc=lw_doc($html);
    $title=preg_replace('/[｜|]サンリオ$/u','',lw_meta($doc,'property','og:title'));
    $image=lw_official_image(lw_meta($doc,'property','og:image'));
    if(!$title||!$image)throw new RuntimeException('サンリオ公式の商品情報を確認できませんでした。');
    $item=lw_official_item('epoch',$url,$title,lw_epoch_announcements()[$url],$image);
    $item['productInfo']=['images'=>[$image],'checkedAt'=>gmdate('c')];
    return $item;
}
function lw_epoch_list(string $url): array {
    try{return lw_retailer_list(lw_fetch($url),'epoch');}
    catch(RuntimeException $error){
        $items=[];
        foreach(array_keys(lw_epoch_announcements()) as $announcement){
            try{$items[]=lw_epoch_announcement(lw_fetch($announcement),$announcement);}
            catch(RuntimeException $ignored){}
        }
        if(!$items)throw $error;
        return ['items'=>$items,'nextPage'=>null,'warnings'=>['エポック社公式カタログに接続できなかったため、サンリオ公式の掲載商品を表示しています。']];
    }
}
function lw_retailer_sources(): array {
    return [
        'lec'=>['name'=>'レック（LEC）','list'=>'https://www.lec-online.com/c/sanrio?sort=latest','detail'=>'~^https://www\.lec-online\.com/c/sanrio/[0-9]{13}$~D'],
        'marushin'=>['name'=>'丸眞','list'=>'https://sunheart-shop.com/c/gr1/sanrio?sort=latest','detail'=>'~^https://sunheart-shop\.com/c/gr1/sanrio/(?:[a-z0-9_-]{1,48}/)?[0-9]{8,12}$~D'],
        'ensky'=>['name'=>'エンスカイ','list'=>'https://www.enskyshop.com/api/products?character_id=323&req_quantity=20&page=1','detail'=>'~^https://www\.enskyshop\.com/products/detail/[1-9][0-9]{0,7}$~D'],
        'kamiojapan'=>['name'=>'カミオジャパン','list'=>'https://www.kamiojapan.shop/view/category/kjcm3?sort=order','detail'=>'~^https://www\.kamiojapan\.shop/view/item/[0-9]{12}$~D'],
        'takara'=>['name'=>'タカラトミー','list'=>'https://takaratomymall.jp/shop/c/cSanrioCh/','fallback'=>'https://store.shopping.yahoo.co.jp/takaratomymall/search.html?p=%E3%82%B5%E3%83%B3%E3%83%AA%E3%82%AA','detail'=>'~^https://(?:takaratomymall\.jp/shop/g/g[0-9]{13}/|store\.shopping\.yahoo\.co\.jp/takaratomymall/[0-9]{13}\.html)$~D'],
        'smallplanet'=>['name'=>'スモール・プラネット','detail'=>'~^https://www\.smallplanet-online\.com/view/item/[0-9]{12}$~D'],
        'rement'=>['name'=>'リーメント','list'=>'https://www.re-ment.co.jp/product/brand.php?c=sanrio','detail'=>'~^https://www\.re-ment\.co\.jp/product/r[0-9]{4,8}$~D'],
        'shobido'=>['name'=>'粧美堂','list'=>'https://www.sho-bionlinestore.jp/c/character/sanrio?sort=latest','detail'=>'~^https://www\.sho-bionlinestore\.jp/c/character/[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+){0,3}/(?i:[a-z]{1,5}[0-9]{4,8}(?:[-_][a-z0-9]+)?)$~D'],
        'epoch'=>['name'=>'エポック社','list'=>'https://epoch.jp/ty/whip/catalog.php','detail'=>'~^https://epoch\.jp/ty/whip/item/w[0-9]{2,4}\.php$~D'],
        'sunstar'=>['name'=>'サンスター文具','list'=>'https://shop.sun-star-st.jp/c/character/sanrio?sort=latest','detail'=>'~^https://shop\.sun-star-st\.jp/c/character/sanrio(?:/[a-z0-9_-]+){0,3}/s[0-9]{5,9}(?:-[a-z0-9]+)?$~Di'],
        'kawada'=>['name'=>'カワダ','detail'=>'~^https://kawadabase\.com/shop/products/4972825[0-9]{6}$~D'],
        'tsfa'=>['name'=>'ティーズファクトリー','list'=>'https://store.shopping.yahoo.co.jp/tsfa-shop/a5b5a5f3a5.html','detail'=>'~^https://store\.shopping\.yahoo\.co\.jp/tsfa-shop/sr[0-9]{7}(?:-[a-z0-9]+){0,3}\.html$~D'],
        'hashy'=>['name'=>'ハシートップイン','list'=>'https://www.hashy-topin.com/list.php?c_id=12','detail'=>'~^https://www\.hashy-topin\.com/product\.php\?id=[1-9][0-9]{0,5}$~D'],
        'gakken'=>['name'=>'学研ステイフル','list'=>'https://www.gakkensf.co.jp/product/a11457/','detail'=>'~^https://www\.gakkensf\.co\.jp/product/[a-z]?[0-9]{5}/$~D'],
        'bandai_toys'=>['name'=>'バンダイ（玩具・コスメ）','list'=>'https://toy.bandai.co.jp/ja/series/sanrio/item/','detail'=>'~^https://toy\.bandai\.co\.jp/ja/series/sanrio/item/01_[0-9]{1,8}/$~D'],
        'beverly'=>['name'=>'ビバリー','list'=>'https://be-en.co.jp/collections/sanrio-characters','detail'=>'~^https://be-en\.co\.jp/products/[a-z0-9][a-z0-9_-]{1,80}$~D'],
    ];
}
// Only the official Sanrio categories. Listing order, image timestamps and shipping dates are not releases.
function lw_maker_shop_list(string $body,string $source): array {
    $config=lw_retailer_sources()[$source];$items=[];
    if($source==='ensky'){
        $data=json_decode($body,true);
        foreach($data['items']??[] as $row){
            $url='https://www.enskyshop.com/products/detail/'.($row['item_id']??'');
            $title=trim((string)($row['name']??''));
            $photo=lw_official_image('https://www.enskyshop.com/html/upload/save_image/'.($row['image_path']??''));
            if(!preg_match($config['detail'],$url)||!$title||!$photo)continue;
            $items[$url]=lw_official_item($source,$url,$title,'',$photo);
            if(count($items)>=20)break;
        }
    }else{
        $x=lw_doc($body);
        $marushin=in_array($source,['marushin','lec'],true);
        $path=$marushin?'//article[@data-product-id]//h2[contains(@class,"fs-c-productListItem__productName")]/a[@href]'
            :'//div[contains(@class,"item-list") and contains(@class,"--list-page")]//a[div[@class="__name"]]';
        foreach($x->query($path) as $link){
            $url=lw_retailer_url($config['list'],$link->getAttribute('href'));
            if(!$marushin)$url=preg_replace('/\?category_page_id=kjcm3$/D','',$url);
            if(!preg_match($config['detail'],$url))continue;
            if($marushin){
                $title=lw_text($x->query('./span[@class="fs-c-productName__name"]/text()[normalize-space(.)!=""]',$link)->item(0));
                $card=$x->query('ancestor::article[1]',$link)->item(0);
                $image=$x->query('.//img[contains(@class,"fs-c-productListItem__image__image")]',$card)->item(0);
                $photo=$image?lw_official_image($image->getAttribute('data-layzr')?:$image->getAttribute('src')):'';
                if(!str_contains($photo,'/'.str_pad($card->getAttribute('data-product-id'),12,'0',STR_PAD_LEFT).'/'))continue;
                if($source==='lec'&&(!str_starts_with($photo,'https://lecinc.itembox.cloud/')||!lw_kcompany_sanrio($title)))continue;
            }else{
                $title=lw_text($x->query('./div[@class="__name"]',$link)->item(0));
                $photo=lw_official_image($x->query('.//img[@class="__photo-img"]/@src',$link)->item(0)?->nodeValue??'');
                if(!str_contains($photo,'/kamiojapan/itemimages/'.basename($url)))continue;
            }
            if(!$title||!$photo)continue;
            $items[$url]=lw_official_item($source,$url,$title,'',$photo);
            if(count($items)>=24)break;
        }
    }
    if(!$items)throw new RuntimeException($config['name'].'の公式商品一覧を確認できませんでした。');
    return ['items'=>array_values($items),'nextPage'=>null];
}

function lw_maker_shop_detail(string $body,string $url,string $source): array {
    if(!preg_match(lw_retailer_sources()[$source]['detail'],$url))throw new RuntimeException('商品URLが一致しません。');
    $facts=[];$images=[];$price='';$jan='';
    if($source==='ensky'){
        $data=json_decode($body,true);
        if((string)($data['item_id']??'')!==basename($url)||!in_array(323,array_map('intval',array_column($data['characters']??[],'id')),true))
            throw new RuntimeException('エンスカイのサンリオ商品を確認できませんでした。');
        $title=trim(preg_replace('/^【予約商品】\s*|\s*※20\d{2}年\d{1,2}月.*$/u','',(string)($data['name']??'')));
        foreach($data['images']??[] as $file){
            if($image=lw_official_image('https://www.enskyshop.com/html/upload/save_image/'.$file))$images[]=$image;
        }
        $price=(string)($data['price']??'');
        $jan=(string)($data['product_code']??'');
        if(!empty($data['shipping_start']))$facts['初回出荷予定（発売日とは別）']=trim((string)$data['shipping_start']);
    }else{
        $x=lw_doc($body);
        if(lw_meta($x,'property','og:url')!==$url)throw new RuntimeException('公式ショップの商品URLが一致しません。');
        $photo=lw_official_image(lw_meta($x,'property','og:image'));
        if(in_array($source,['marushin','lec'],true)){
            $title=lw_text($x->query('//h1/span[@class="fs-c-productNameHeading__name"]/text()[normalize-space(.)!=""]')->item(0));
            $number=lw_text($x->query('//span[@class="fs-c-productNumber__number"]')->item(0));
            $host=$source==='lec'?'https://lecinc.itembox.cloud/':'https://marushinbtoc.itembox.cloud/';
            if($number!==basename($url)||!str_starts_with($photo,$host)||($source==='lec'&&!lw_kcompany_sanrio($title)))throw new RuntimeException('メーカーの商品番号または画像を確認できませんでした。');
            $facts['商品番号']=$number;
            if(lw_meta($x,'property','product:price:currency')==='JPY')$price=lw_meta($x,'property','product:price:amount');
            foreach($x->query('//script[@type="application/ld+json"]') as $script){
                $p=json_decode($script->textContent,true);
                if(($p['@type']??'')==='Product'&&($p['url']??'')===$url)$jan=(string)($p['gtin13']??'');
            }
            if($source==='lec'&&$jan!==$number)$jan='';
            $images[]=$photo;
            foreach($x->query($source==='lec'?'//figure[contains(@class,"fs-c-productCarouselMainImage__image")]/@data-enlarged-image-url':'//img/@data-main-image-url') as $node){
                $image=lw_official_image($node->nodeValue);
                if($image&&dirname($image)===dirname($photo)){
                    if($source==='lec'&&parse_url($image,PHP_URL_PATH)===parse_url($photo,PHP_URL_PATH)){$images[0]=$image;continue;}
                    $images[]=$image;
                }
            }
        }else{
            $title=lw_text($x->query('//h1[@class="item-name"]')->item(0));
            if(!$x->query('//ol/li/a[@href="/view/category/kjcm3"]')->length)throw new RuntimeException('カミオジャパンのサンリオ商品を確認できませんでした。');
            $code=lw_text($x->query('//div[@class="__item --code"]')->item(0));
            if(preg_match('/^商品コード[：:\s]+([a-z0-9_-]+)$/iD',$code,$m))$facts['商品コード']=$m[1];
            $amount=lw_text($x->query('//div[@class="item-price"][.//span[@data-id="makeshop-item-price:1"]]')->item(0));
            if(preg_match('/^([\d,]+)\s*円\(税込\)$/uD',$amount,$m))$price=str_replace(',','',$m[1]);
            foreach($x->query('//a[@class="__photo-link"]/@href') as $node){
                $image=lw_official_image($node->nodeValue);
                if(str_contains($image,'/kamiojapan/shopimages/')&&str_contains($image,'_'.basename($url).'.'))$images[]=$image;
            }
            if(!$images&&str_contains($photo,'/kamiojapan/itemimages/'.basename($url).'_'))$images[]=$photo;
        }
    }
    if(!$title||!$images)throw new RuntimeException('公式の商品名または写真を確認できませんでした。');
    $facts=['商品名'=>$title]+$facts;
    if(preg_match('/^[1-9][0-9]{0,7}$/D',$price))$facts['公式表示価格']=number_format((int)$price).'円（税込）';
    if(!preg_match('/^4[59]\d{11}$/D',$jan))$jan='';
    if($jan)$facts['JAN']=$jan;
    $checked=gmdate('c');
    $item=lw_official_item($source,$url,$title,'',$images[0]);
    $item['jan']=$jan;
    if(isset($facts['初回出荷予定（発売日とは別）']))$item['timingKind']='shipping';
    $lines=[];foreach($facts as $label=>$value)$lines[]=$label.'：'.$value;
    $item['manufacturerInfo']=['url'=>$url,'facts'=>$facts,'text'=>implode("\n",$lines),'checkedAt'=>$checked];
    $item['productInfo']=['jan'=>$jan,'images'=>array_slice(array_values(array_unique($images)),0,12),'checkedAt'=>$checked];
    return $item;
}

function lw_retailer_url(string $base,string $value): string {
    if(parse_url($base,PHP_URL_HOST)==='epoch.jp'&&preg_match('~^(?:\.\./)?(?:item|img/catalog/item)/[a-z0-9_.-]+$~Di',$value)){
        return 'https://epoch.jp/ty/whip/'.(str_starts_with($value,'../')?substr($value,3):$value);
    }
    if(str_starts_with($value,'../'))$value=substr($value,2);
    if(str_starts_with($value,'//'))return 'https:'.$value;
    return str_starts_with($value,'/')?'https://'.parse_url($base,PHP_URL_HOST).$value:$value;
}
function lw_retailer_doc(string $html,string $source): DOMXPath {
    if($source==='takara'&&preg_match('/charset\s*=\s*Shift_JIS/i',substr($html,0,5000))){
        $html=mb_convert_encoding($html,'UTF-8','SJIS-win');
        $html=preg_replace('/charset(\s*=\s*[\x22\x27]?)Shift_JIS/i','charset${1}UTF-8',$html);
    }
    return lw_doc($html);
}
function lw_retailer_list(string $html,string $source,bool $mallFallback=false,int $page=1): array {
    if(in_array($source,['marushin','ensky','kamiojapan','lec'],true))return lw_maker_shop_list($html,$source);
    $x=lw_retailer_doc($html,$source);$base=lw_retailer_sources()[$source]['list'];$items=[];
    if($source==='gakken'){
        $first=lw_retailer_detail($html,$base,$source);
        $items[$base]=$first;
        foreach($x->query('//div[contains(@class,"c-article__recommend")]//a[p[@class="ttl"]]') as $a){
            $url=$a->getAttribute('href');$title=lw_text($x->query('./p[@class="ttl"]',$a)->item(0));
            if(!preg_match(lw_retailer_sources()[$source]['detail'],$url)||!preg_match('/サンリオ|クロミ|ハローキティ|マイメロ|シナモロール|ポムポムプリン|ポチャッコ/u',$title))continue;
            $style=$x->query('.//span[@style]',$a)->item(0)?->getAttribute('style')??'';
            if(preg_match("~url\\('([^']+)'\\)~",$style,$m)&&($image=lw_official_image($m[1])))$items[$url]=lw_official_item($source,$url,$title,'',$image);
        }
        return ['items'=>array_values($items),'nextPage'=>null];
    }
    $paths=[
        'takara'=>'//a[contains(concat(" ",normalize-space(@class)," ")," tt_product2-6 ") and starts-with(@href,"/shop/g/")]',
        'rement'=>'//a[starts-with(@href,"../product/r")][p[@class="name"]]',
        'shobido'=>'//*[contains(concat(" ",normalize-space(@class)," ")," fs-c-productListItem__productName ")]/a[@href]',
        'sunstar'=>'//*[contains(concat(" ",normalize-space(@class)," ")," fs-c-productListItem__productName ")]/a[@href]',
        'epoch'=>'//div[@class="item_box"]/div[@class="itemname"]/a[starts-with(@href,"item/w")]',
        'tsfa'=>'//a[contains(@href,"/tsfa-shop/")][.//img]',
        'hashy'=>'//li[contains(@class,"__item--")]/a[h2[@class="__title"]][.//img]',
        'bandai_toys'=>'//ul[contains(@class,"productLists")]/li/a[.//img]',
        'beverly'=>'//*[@id="product-grid"]//a[starts-with(@href,"/products/")][.//img]',
    ];
    if($mallFallback){
        $base=lw_retailer_sources()['takara']['fallback'];
        $paths['takara']='//a[contains(@class,"ItemImageLink_SearchResultItemImageLink")][.//img]';
    }
    foreach($x->query($paths[$source]) as $a){
        if($source==='bandai_toys'){
            $href=$a->getAttribute('href');
            if(!preg_match('~^\.\./item/(01_[0-9]{1,8})/$~D',$href,$m))continue;
            $title=lw_text($x->query('.//p[@class="ttl"]',$a)->item(0));
            if(!preg_match('/ハローキティ|クロミ|マイメロ|シナモロール|ポムポムプリン|ポチャッコ|ハンギョドン|HELLO KITTY|KUROMI|Make Up Palette/i',$title)||preg_match('/ランダム|ブラインド|ガシャポン|全[0-9０-９]+種/u',$title))continue;
            $image=lw_official_image($x->query('.//img[@src]',$a)->item(0)?->getAttribute('src')??'');
            if(!$image)continue;
            $url=$base.$m[1].'/';
            $item=lw_official_item($source,$url,$title,'',$image);
            $item['schedule']=lw_text($x->query('.//p[@class="date"]',$a)->item(0));
            $items[$url]=$item;
            continue;
        }
        $url=lw_retailer_url($base,$a->getAttribute('href'));
        if($mallFallback||$source==='tsfa')$url=preg_split('/[?#]/',$url,2)[0];
        if(!preg_match(lw_retailer_sources()[$source]['detail'],$url))continue;
        $shopList=in_array($source,['shobido','sunstar'],true);
        $imageScope=$shopList?$a->parentNode->parentNode->parentNode->parentNode:($source==='epoch'?$a->parentNode->parentNode:$a);
        if($source==='epoch'&&!preg_match('/SANRIO CO\./i',lw_text($imageScope)))continue;
        $image=$x->query('.//img[@data-original or @data-src or @src]',$imageScope);
        $thumbnail='';$name='';
        foreach($image as $node){
            $name=$name?:trim($node->getAttribute('alt'));
            $raw=$node->getAttribute('data-original')?:$node->getAttribute('data-src')?:$node->getAttribute('src');
            $thumbnail=lw_official_image(lw_retailer_url($base,$raw));if($thumbnail)break;
        }
        $title=$source==='rement'?lw_text($x->query('./p[@class="name"]',$a)->item(0)):($shopList||$source==='epoch'?lw_text($a):$name);
        if($source==='hashy')$title=lw_text($x->query('./h2[@class="__title"]',$a)->item(0));
        if($source==='tsfa'){
            $code=basename($url,'.html');
            if(!preg_match('~/tsfa-shop_'.preg_quote($code,'~').'(?:_|\?|$)~D',$thumbnail))continue;
        }
        if($title===''||!$thumbnail)continue;
        if($source==='takara'&&!preg_match('/サンリオ|さんりお|キティ|クロミ|マイメロ|シナモ|ポムポムプリン|ポチャッコ|ハンギョドン|タキシードサム|ウサハナ|はなまるおばけ|シュガーバニーズ|けろけろけろっぴ|ぐでたま|リトルツインスターズ/u',$title))continue;
        $item=lw_official_item($source,$url,$title,'',$thumbnail);
        if($source==='takara'&&preg_match('~/(?:g)?(4[59][0-9]{11})(?:/|\.html)$~D',$url,$m))$item['jan']=$m[1];
        if($source==='beverly'){
            $summary=lw_text($a->parentNode);
            if(preg_match('/JANコード\s*(4977524[0-9]{6})(?![0-9])/u',$summary,$m))$item['jan']=$m[1];
            if(preg_match('/(20[0-9]{2}年[0-9]{1,2}月[0-9]{1,2}日)発売予定/u',$summary,$m))$item['schedule']='発売時期：'.$m[1].'発売予定';
        }

        $items[$url]=$item;if(count($items)>=24)break;
    }
    if($source==='bandai_toys'&&$page<20){
        $next=$x->query('//a[@class="prev_next" and contains(., "次へ")]')->length?$page+1:null;
        return ['items'=>array_values($items),'nextPage'=>$next];
    }
    if(!$items&&$source==='tsfa'){
        $data=json_decode($x->query('//script[@id="__NEXT_DATA__"]')->item(0)?->textContent??'',true);
        $pages=$data['props']['initialState']['bff']['searchResults']['items']??[];
        foreach($pages as $sections)foreach($sections as $section)foreach($section['content']['items']??[] as $row){
            $url=(string)($row['url']??'');
            if(!preg_match(lw_retailer_sources()[$source]['detail'],$url))continue;
            $code=basename($url,'.html');
            $photo=lw_official_image((string)($row['image']['imageUrl']??''));
            $title=trim((string)($row['name']??''));
            if($title===''||!preg_match('~/tsfa-shop_'.preg_quote($code,'~').'(?:_|\?|$)~D',$photo))continue;
            $items[$url]=lw_official_item($source,$url,$title,'',$photo);
            if(count($items)>=24)break 3;
        }
    }
    if(!$items)throw new RuntimeException('公式の商品一覧から写真付きの候補を取得できませんでした。');
    return ['items'=>array_values($items),'nextPage'=>null];
}
// FutureShop shows its product carousel separately from related items and variant thumbnails.
function lw_shobido_gallery(DOMXPath $x,string $thumbnail): array {
    $pattern='~^https://cocobeaumo\.itembox\.cloud(/product/[0-9]{3}/([0-9]{12})/\2-[0-9]{2,3}\.(?:jpe?g|png|webp))(?:\?size=[a-z]{1,2}&w=[a-z0-9_=-]+&t=[0-9]{14})?$~Di';
    $productDirectory='';$images=[];
    if(preg_match($pattern,$thumbnail,$m))$productDirectory=dirname($m[1]);
    $scope='//*[contains(concat(" ",normalize-space(@class)," ")," fs-c-productCarouselMainImage ")]';
    foreach($x->query($scope.'//img') as $node){
        foreach(['data-src','data-lazy','data-layzr','src'] as $attribute){
            $image=$node->getAttribute($attribute);
            if(!preg_match($pattern,$image,$m)||!lw_official_image($image))continue;
            $directory=dirname($m[1]);
            if($productDirectory&&$directory!==$productDirectory)continue;
            $productDirectory=$directory;
            // Same photo can appear as a thumbnail, a lazy-load image and a full-size slide.
            if(!isset($images[$m[1]]))$images[$m[1]]=$image;
            break;
        }
    }
    return $images?array_values($images):($thumbnail?[$thumbnail]:[]);
}
function lw_retailer_detail(string $html,string $url,string $source): array {
    if(in_array($source,['marushin','ensky','kamiojapan','lec'],true))return lw_maker_shop_detail($html,$url,$source);
    $x=lw_retailer_doc($html,$source);
    $title=lw_meta($x,'property','og:title');
    if($source==='takara'&&str_starts_with($url,'https://store.shopping.yahoo.co.jp/')){
        $title=preg_replace('/^タカラトミー（TAKARA TOMY）\s*|\s*:\s*タカラトミーモールYahoo!.*$/u','',$title);
    }
    if($source==='smallplanet')$title=lw_text($x->query('//h1[@class="item-name"]')->item(0))?:$title;
    if($source==='kawada')$title=preg_replace('/\s*[｜|]\s*ナノブロックの公式専門店.*$/u','',$title);
    if($source==='epoch')$title=trim($x->query('//h1/img[@alt]')->item(0)?->getAttribute('alt')??'');
    if($source==='sunstar')$title=preg_replace('/\s*\|\s*サンスター文具公式オンラインストア$/u','',$title);
    if($source==='rement')$title=lw_text($x->query('//h4')->item(0));
    if($source==='shobido')$title=lw_meta($x,'property','og:description')?preg_split('/。/u',lw_meta($x,'property','og:description'),2)[0]:$title;
    if($source==='tsfa')$title=preg_replace('/\s*:\s*ティーズファクトリーオンラインショップ.*$/u','',$title);
    if($source==='hashy')$title=lw_text($x->query('//section[@class="__information"]//img[@alt]/@alt')->item(0));
    if($source==='gakken')$title=lw_text($x->query('//h1[@class="c-article__title"]')->item(0));
    if($source==='bandai_toys')$title=lw_text($x->query('//div[@class="item_title"]/p')->item(0));
    if(!$title)throw new RuntimeException('公式の商品名を確認できませんでした。');
    $thumbnail=lw_official_image(lw_meta($x,'property','og:image'));
    if(!$thumbnail&&$source==='beverly'){
        $publishedImage=lw_meta($x,'property','og:image:secure_url')?:lw_meta($x,'property','og:image');
        $thumbnail=lw_official_image(preg_replace('~^http://be-en\.co\.jp/~','https://be-en.co.jp/',$publishedImage));
    }
    if(!$thumbnail&&$source==='takara'&&preg_match('~^https://store\.shopping\.yahoo\.co\.jp/takaratomymall/([0-9]{13})\.html$~D',$url,$m)){
        foreach($x->query('//img[@src]') as $node){
            $image=lw_official_image($node->getAttribute('src'));
            if($image&&preg_match('~/takaratomymall_'.$m[1].'(?:_|\?|$)~D',$image)){$thumbnail=$image;break;}
        }
    }
    $images=$thumbnail?[$thumbnail]:[];
    if($source==='shobido'){
        $publishedUrl=lw_meta($x,'property','og:url');
        if($publishedUrl&&$publishedUrl!==$url)throw new RuntimeException('公式ショップの商品URLが一致しません。');
        $images=lw_shobido_gallery($x,$thumbnail);
        $thumbnail=$images[0]??'';
    }
    if($source==='epoch'){
        $model=basename($url,'.php');
        foreach(['img-','box-'] as $prefix){
            $nodes=$x->query('//img[@src="../img/catalog/item/'.$prefix.$model.'.jpg"]');
            if($nodes->length)$images[]='https://epoch.jp/ty/whip/img/catalog/item/'.$prefix.$model.'.jpg';
        }
        $thumbnail=$images[0]??'';
    }
    if($source==='smallplanet'){
        foreach($x->query('//img[@class="item-image"]') as $node){
            $image=lw_official_image($node->getAttribute('src'));if($image)$images[]=$image;
        }
        $thumbnail=$images[0]??'';
    }
    if(in_array($source,['gakken','bandai_toys','hashy'],true)){
        $scope=$source==='gakken'?'//div[@class="gallery__for"]':($source==='hashy'?'//section[@class="__information"]//div[@class="__photo"]':'//ul[contains(@class,"main_itemImgGallery")]');
        foreach($x->query($scope.'//img[@src]') as $node){
            $raw=$node->getAttribute('src');
            if($image=lw_official_image($raw))$images[]=$image;
        }
        $thumbnail=$images[0]??'';
    }
    if($source==='tsfa'){
        if(lw_meta($x,'property','og:url')!==$url)throw new RuntimeException('公式ショップの商品URLが一致しません。');
        $images=[];$code=basename($url,'.html');
        $photoPattern='~/tsfa-shop_'.preg_quote($code,'~').'(?:_|\?|$)~D';
        if($thumbnail&&preg_match($photoPattern,$thumbnail))$images[]=$thumbnail;
        foreach($x->query('//img[@src]') as $node){
            $photo=lw_official_image($node->getAttribute('src'));
            if($photo&&preg_match($photoPattern,$photo))$images[]=$photo;
        }
        $thumbnail=$images[0]??'';
    }
    $facts=['商品名'=>$title];$ids=[];
    if($source==='tsfa')$facts['商品コード']=strtoupper(basename($url,'.html'));
    if($source==='hashy'){
        $scope='//dl[@class="__jan"]/dd';
        foreach($x->query($scope) as $value){
            $code=lw_text($value);
            if(preg_match('/^[0-9]{13}$/D',$code))$ids[]=$code;
        }
        $models=[];
        foreach($x->query('//dl[@class="__no"]/dd') as $value){
            $model=lw_text($value);
            if($model!=='')$models[$model]=true;
        }
        if(count($models)===1)$facts['型番']=array_key_first($models);
    }
    if($source==='gakken'){
        $facts['型番']=strtoupper(basename($url));
        if($facts['型番']==='A11457'&&str_contains($title,'マイメロ＆クロミのキラキラセット'))$ids[]='4905426716909';
        $description=lw_text($x->query('//p[@class="c-article__txt"]')->item(0));
        if($description)$facts['商品説明']=$description;
    }
    if($source==='bandai_toys'){
        $release=lw_text($x->query('//p[@class="price_date"]')->item(0));
        if(preg_match('/20[0-9]{2}年[0-9]{1,2}月(?:[0-9]{1,2}日|上旬|中旬|下旬)?/u',$release,$m))$facts['発売時期']=$m[0];
    }
    if($source==='kawada'){
        $ids[]=basename($url);
        $model=lw_text($x->query('//p[@class="Code"]')->item(0));
        if($model)$facts['型番']=$model;
    }
    if($source==='beverly'){
        $facts['型番']=strtoupper(basename($url));
        $release=lw_text($x->query('//*[contains(text(),"発売予定") and not(ancestor::script or ancestor::style)]')->item(0));
        if(preg_match('/(20[0-9]{2}年[0-9]{1,2}月[0-9]{1,2}日)発売予定/u',$release,$m))$facts['発売時期']=$m[1].'発売予定';
    }

    if($source==='takara'&&preg_match('~/(?:g)?(4[59][0-9]{11})(?:/|\.html)$~D',$url,$m))$ids[]=$m[1];
    foreach($x->query('//script[@type="application/ld+json"]') as $node){
        preg_match_all('/"(?:gtin13|gtin)"\s*:\s*"?([0-9]{13})(?![0-9])/', $node->textContent,$m);
        array_push($ids,...$m[1]);
    }
    if(!$ids&&$source==='smallplanet'){
        $text=lw_text($x->query('//body')->item(0));
        if(preg_match('/(?:JAN(?:コード)?|バーコード)[：:\s]*([0-9]{13})(?![0-9])/u',$text,$m))$ids[]=$m[1];
    }
    if($source==='epoch'){
        $facts['型番']='W-'.substr(basename($url,'.php'),1);
        foreach($x->query('//div[contains(@class,"box_shop")]//a[@href]') as $link){
            // The manufacturer's purchase links identify the packaging and exact JAN.
            if(preg_match('~^https://joshinweb\.jp/toy/[0-9]+/(490504[0-9]{7})\.html$~D',$link->getAttribute('href'),$m))$ids[]=$m[1];
        }
    }
    if($source==='sunstar'){
        $model=lw_text($x->query('//*[contains(concat(" ",normalize-space(@class)," ")," fs-c-productNumber__number ")]')->item(0));
        if($model)$facts['型番']=$model;
    }
    $ids=array_values(array_unique($ids));$jan=count($ids)===1?$ids[0]:'';
    if($source==='tsfa'&&str_contains(basename($url),'-'))$jan='';
    if($jan)$facts['JAN']=$jan;
    if($source==='shobido'&&count($ids)>1)$facts['JAN（柄別）']=implode(' / ',$ids);
    $details=$source==='rement'?lw_meta($x,'property','og:description'):($source==='takara'?lw_text($x->query('//tr[th[contains(.,"発売日")]]')->item(0)):'');
    if(preg_match('/発売日[：:\s]*(20[0-9]{2}年\s*[0-9]{1,2}月\s*[0-9]{1,2}日)/u',$details,$m))$facts['発売時期']=$m[1];
    $item=lw_official_item($source,$url,$title,'',$thumbnail);
    $item['jan']=$jan;
    if($source==='epoch'){
        foreach($x->query('//div[contains(@class,"box_shop")]//a[@href]') as $link){
            $storeUrl=$link->getAttribute('href');
            if(preg_match('~^https://amzn\.asia/d/[a-zA-Z0-9]+$~D',$storeUrl)){
                $item['manufacturerAmazon']=$storeUrl;break;
            }
        }
    }
    $item['manufacturerInfo']=['url'=>$url,'facts'=>$facts,'text'=>implode("\n",$facts),'checkedAt'=>gmdate('c')];
    $item['productInfo']=['jan'=>$jan,'images'=>array_values(array_unique($images)),'checkedAt'=>gmdate('c')];
    return $item;
}

function lw_retailer_rakuten_match(array $data,string $jan,string $shop): ?array {
    foreach($data['items']??[] as $row){
        $item=$row['item']??$row['Item']??$row;if(!is_array($item))continue;
        $product=lw_product((string)($item['itemUrl']??''));
        if(!$product||$product['store']!=='楽天'||($shop!==''&&!str_starts_with($product['id'],'rakuten:'.$shop.':'))||($item['itemCode']??'')!==substr($product['id'],8))continue;
        $name=(string)($item['itemName']??'');
        if(preg_match('/中古|訳あり|ばら売り|[0-9０-９]+\s*(?:個|点|箱|本)セット|まとめ買い/u',$name))continue;
        $pageCode=basename(rtrim($product['url'],'/'));
        $caption=html_entity_decode(strip_tags((string)($item['itemCaption']??'')),ENT_QUOTES|ENT_HTML5,'UTF-8');
        preg_match_all('/(?:JAN(?:コード)?|バーコード)[：:\s]*([0-9]{13})(?![0-9])/iu',$caption,$ids);
        if($pageCode!==$jan&&array_values(array_unique($ids[1]))!==[$jan])continue;
        return $item;
    }
    return null;
}
function lw_retailer_amazon(string $jan): ?array {
    $file=__DIR__.'/amazon-creators.php';if(!is_file($file))return null;
    if(!defined('SPH_AMAZON_TEST'))define('SPH_AMAZON_TEST',true);
    require_once $file;
    $settings=am_read(am_dir().'/settings.php');
    if(!am_public($settings)['configured'])return null;
    $lock=fopen(am_dir().'/search.lock.php','c+');
    if(!$lock)return null;
    try{
        chmod(am_dir().'/search.lock.php',0600);
        if(!flock($lock,LOCK_EX|LOCK_NB)||(int)stream_get_contents($lock)>time()-5)return null;
        rewind($lock);ftruncate($lock,0);fwrite($lock,(string)time());fflush($lock);
        $result=am_search($settings,$jan,null,1,true);
        $matches=[];
        foreach($result['items'] as $row){
            $asin=am_asin($row['url']);
            if(!$asin||($row['eans']??[])!==[$jan]||preg_match('/中古|訳あり|[0-9０-９]+\s*(?:個|点|箱|本)セット|まとめ買い/u',$row['title']))continue;
            $matches[$asin]=$row['url'];
        }
        if(count($matches)!==1)return null;
        return ['id'=>'asin:'.array_key_first($matches),'url'=>reset($matches),'store'=>'Amazon','kind'=>'product'];
    }finally{fclose($lock);}
}
function lw_retailer_enriched(string $html,string $url,string $source): array {
    $item=lw_retailer_detail($html,$url,$source);$jan=$item['jan'];
    if(!$jan)return $item;
    $settings=lw_settings();
    $shop=['takara'=>'','smallplanet'=>'sp-rendez-vous','rement'=>'','shobido'=>'cocobeaumo','epoch'=>'','sunstar'=>'','kawada'=>'','beverly'=>'','gakken'=>'','bandai_toys'=>'','hashy'=>'','tsfa'=>'','marushin'=>'','ensky'=>'','kamiojapan'=>'','lec'=>''][$source];
    $item['retailerStatus']='同じJANの商品リンクを確認できませんでした。検索から確認できます。';
    if($settings){
        try{
            $match=lw_retailer_rakuten_match(lw_gour_search($jan,$settings,$shop?:'jan'),$jan,$shop);
            if($match){
                $product=lw_product($match['itemUrl']);$item['products'][]=$product;
                $item['productInfo']+=['title'=>$match['itemName'],'url'=>$product['url'],'productId'=>$product['id'],'itemCode'=>$match['itemCode']];
                try{$item['matchedAffiliate']=lw_affiliate_result(['items'=>[$match]],$match['itemCode'],$settings['affiliateId']);}catch(RuntimeException $e){}
            }
        }catch(Throwable $e){$item['retryRetailer']=true;}
    }
    try{if($amazon=lw_retailer_amazon($jan))$item['products'][]=$amazon;}
    catch(Throwable $e){$item['retryRetailer']=true;}
    $item['productIds']=array_column($item['products'],'id');
    $item['bothRetailers']=count($item['products'])===2;
    if($item['products']){
        $item['retailerStatus']=implode('・',array_column($item['products'],'store')).'の同一JANを確認しました。販売状況はリンク先で確認してください。';
    }
    return $item;
}

function lw_official_sources(): array {
    return lw_retailer_sources()+[
        'ftoys'=>['name'=>'エフトイズ','list'=>'https://f-toys.net/item/','detail'=>'~^https://f-toys\.net/item/[a-z0-9_-]+/$~Di'],
        'aiplanning'=>['name'=>'アイプランニング','list'=>'https://aiplanning.shop-pro.jp/?mode=grp&gid=2664591&sort=n','detail'=>'~^https://aiplanning\.shop-pro\.jp/\?pid=[0-9]{8,12}$~D'],
        'eyeup'=>['name'=>'アイアップ（パルデパ）','list'=>'https://www.eyeup.co.jp/c/character1/gr218','detail'=>'~^https://www\.eyeup\.co\.jp/c/character1/gr218(?:/gr[0-9]+)*/[a-zA-Z0-9_-]+$~D'],
        'sunart'=>['name'=>'サンアート','list'=>'https://www.superdelivery.com/p/do/dpsl/23292/?so=newly&word=SANRIO','detail'=>'~^https://www\.superdelivery\.com/p/r/pd_p/[1-9][0-9]{5,10}/$~D'],
        'kcompany'=>['name'=>'ケイカンパニー','list'=>'https://kcompany.co.jp/items/','detail'=>'~^https://kcompany\.co\.jp/items/(?:[a-z0-9_-]|%[0-9a-f]{2})+/$~Di'],
        'nakajima'=>['name'=>'ナカジママーケット','list'=>'https://nakajima-market.com/','detail'=>'~^https://nakajima-market\.com/view/(?:news/[0-9]{14}|item/[0-9]{12})$~D'],
        'takarajima'=>['name'=>'宝島チャンネル','list'=>'https://store.tkj.jp/shop/shopbrand.html?search=%E3%82%B5%E3%83%B3%E3%83%AA%E3%82%AA','detail'=>'~^https://store\.tkj\.jp/shopdetail/[0-9]{12}/$~D'],
    ];
}
function lw_official_source(string $url): string {
    if(isset(lw_epoch_announcements()[$url]))return 'epoch';
    if(preg_match('~^https://toy\.bandai\.co\.jp/ja/series/sanrio/item/\?p=([2-9]|1[0-9]|20)&sort_key=&sort=&q=$~D',$url))return 'bandai_toys';
    foreach(lw_official_sources() as $key=>$source){
        if($url===($source['list']??null)||$url===($source['fallback']??null)||preg_match($source['detail'],$url))return $key;
    }
    return '';
}
function lw_official_image(string $url): string {
    if(preg_match('~^https://lecinc\.itembox\.cloud/product/[0-9]{3}/([0-9]{12})/\1-[0-9]{2,3}\.(?:jpe?g|png|webp)(?:\?size=[a-z]{1,2}&w=[a-z0-9_=-]+&t=[0-9]{14})?$~Di',$url))return $url;
    if(preg_match('~^https://marushinbtoc\.itembox\.cloud/product/[0-9]{3}/([0-9]{12})/\1-[0-9]{2,3}\.(?:jpe?g|png|webp)(?:\?size=[a-z]{1,2}&w=[a-z0-9_=-]+&t=[0-9]{14})?$~Di',$url))return $url;
    if(preg_match('~^https://www\.enskyshop\.com/html/upload/save_image/[a-z0-9_-]+\.(?:jpe?g|png|webp)$~Di',$url))return $url;
    if(preg_match('~^https://makeshop-multi-images\.akamaized\.net/kamiojapan/(?:itemimages/[0-9]{12,14}_[a-z0-9_-]+\.(?:jpe?g|png|webp)|shopimages/[0-9]{2}/[0-9]{2}/[0-9]{1,2}_[0-9]{12}\.(?:jpe?g|png|webp)(?:\?[0-9]{10})?)$~Di',$url))return $url;
    if(preg_match('~^https://(?:img07\.shop-pro\.jp/PA01418/427/product/(?:192745892|186059149)\.jpg\?cmsp_timestamp=[0-9]{14}|item-shopping\.c\.yimg\.jp/i/n/(?:hobby-road_san4835|annindo03_4942423287063))$~D',$url))return $url;
    if(preg_match('~^https://f-toys\.net/wp-content/uploads/20[0-9]{2}/[0-9]{2}/[a-z0-9_.%-]+\.(?:jpe?g|png|webp)$~Di',$url))return $url;
    if(preg_match('~^https://img07\.shop-pro\.jp/PA01459/925/product/[a-z0-9_.-]+\.(?:jpe?g|png|webp)(?:\?cmsp_timestamp=[0-9]{14})?$~Di',$url))return $url;
    if(preg_match('~^https://eyeup\.itembox\.cloud/product/[0-9]{3}/[0-9]{12}/[a-z0-9_.-]+\.(?:jpe?g|png|webp)(?:\?size=[a-z]&w=[a-z0-9%=_-]+&t=[0-9]{14})?$~Di',$url))return $url;
    if(preg_match('~^https://kcompany\.co\.jp/_/f/20[0-9]{2}/[0-9]{2}/(?:[a-z0-9_.-]|%[0-9a-f]{2})+\.(?:jpe?g|png|webp)$~Di',$url))return $url;
    if(preg_match('~^https://item-shopping\.c\.yimg\.jp/i/[jn]/tsfa-shop_sr[0-9]{7}(?:-[a-z0-9]+){0,3}(?:_[a-z0-9]+){0,5}(?:\?resolution=[1-3]x)?$~Di',$url))return $url;
    if(preg_match('~^https://files\.bcart\.jp/hashy-topin/uploads/shop/product/[a-z0-9_-]+/[a-z0-9_.-]+\.(?:jpe?g|png|webp)$~Di',$url))return $url;
    if(preg_match('~^https://(?:assets-toy\.bandai\.co\.jp/toy/ja/product/20[0-9]{2}/[0-9]{2}/[a-z0-9]+/[a-z0-9_-]+|bandai-a\.akamaihd\.net/bc/img/model/xl/[0-9]+_[0-9]+)\.(?:jpe?g|png|webp)$~Di',$url))return $url;
    if(str_starts_with($url,'https://www.gakkensf.co.jp/wps/wp-content/uploads/')){
        $url=preg_replace_callback('~[^\x21-\x7E]+~u',static fn(array $m):string=>rawurlencode($m[0]),$url)??'';
    }
    if(preg_match('~^https://www\.gakkensf\.co\.jp/wps/wp-content/uploads/20[0-9]{2}/[0-9]{2}/(?:[a-z0-9_.-]|%(?:[89a-f][0-9a-f]|20))+\.(?:jpe?g|png|webp)$~Di',$url))return $url;
    if(preg_match('~^https://d2w53g1q050m78\.cloudfront\.net/kawadabasecom/ec_assets/[a-f0-9]{40}-original\.(?:jpe?g|png|webp)?(?:\?[0-9]{1,15})?$~Di',$url))return $url;
    if(preg_match('~^https://be-en\.co\.jp/cdn/shop/files/[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp)(?:\?v=[0-9]{1,20}(?:&width=[0-9]{1,4})?)?$~Di',$url))return $url;
    if(preg_match('~^https://www\.sanrio\.co\.jp/wp-content/uploads/2026/(?:05|09)/[a-z0-9_-]*epoch-whipple-[a-z0-9_-]+\.(?:jpe?g|png|webp)$~Di',$url))return $url;
    if(preg_match('~^https://epoch\.jp/ty/whip/img/catalog/item/(?:box-|img-)?w[0-9]{2,4}\.(?:jpe?g|png|webp)$~Di',$url))return $url;
    if(preg_match('~^https://item-shopping\.c\.yimg\.jp/i/[jn]/takaratomymall_[0-9]{13}(?:_[a-z0-9]+){0,3}(?:\?resolution=[1-3]x)?$~Di',$url))return $url;
    if(preg_match('~^https://(?:takaratomymall\.jp/img/goods/[A-Z0-9]/[0-9]{13}_[a-z0-9]+|www\.re-ment\.co\.jp/data/photo/product/t2?/[0-9]+|makeshop-multi-images\.akamaized\.net/smpweb/(?:itemimages/[0-9]{12}_[a-z0-9_-]+|shopimages/[0-9]{2}/[0-9]{2}/[0-9]+_[0-9]{12})|(?:cocobeaumo|sunstarst)\.itembox\.cloud/product/[0-9]{3}/[0-9]{12}/[0-9]{12}-[0-9]+)\.(?:jpe?g|png|webp)(?:\?[a-z0-9_=&-]+)?$~Di',$url))return $url;
    return preg_match('~^https://makeshop-multi-images\.akamaized\.net/(?:tkjstore|nakabc01)/itemimages/[0-9]+_[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp)$~Di',$url)?$url:'';
}
function lw_official_item(string $source,string $url,string $title,string $date='',string $thumbnail=''): array {
    return ['source'=>lw_official_sources()[$source]['name'],'url'=>$url,'title'=>$title,'date'=>$date,'thumbnail'=>$thumbnail,'products'=>[],'productIds'=>[],'needsReview'=>true];
}
function lw_kcompany_sanrio(string $brand): bool {
    return preg_match('/サンリオ|さんりお|SANRIO|キティ|マイメロディ|クロミ|シナモロール|ポムポムプリン|ポチャッコ|ハンギョドン|はなまるおばけ|けろけろけろっぴ|バッドばつ丸|ぐでたま|はぴだんぶい|リトルツインスターズ|ウサハナ/iu',$brand)===1;
}
function lw_kcompany_list(DOMXPath $x): array {
    $links=$x->query('//div[contains(concat(" ",normalize-space(@class)," ")," items_pane ")]/a[h4[@class="item_title_name"]]');
    if(!$links->length)throw new RuntimeException('ケイカンパニーの商品一覧を確認できませんでした。');
    $items=[];
    foreach($links as $link){
        $brand=lw_text($x->query('.//span[@class="item_title_brand"]',$link)->item(0));
        if(!lw_kcompany_sanrio($brand))continue;
        $url=$link->getAttribute('href');
        $name=lw_text($x->query('./h4',$link)->item(0));
        $image=lw_official_image($x->query('.//div[@class="items_image"]//img/@src',$link)->item(0)?->nodeValue??'');
        if($name&&$image&&preg_match(lw_official_sources()['kcompany']['detail'],$url)){
            $items[$url]=lw_official_item('kcompany',$url,$brand.' '.$name,'',$image);
        }
    }
    return ['items'=>array_values($items),'nextPage'=>null];
}
function lw_kcompany_detail(DOMXPath $x,string $url): array {
    $name=lw_text($x->query('//*[@id="data_title"]/dd')->item(0));
    $brand=lw_text($x->query('//*[@id="data_brand"]/dd')->item(0));
    if(!$name||!lw_kcompany_sanrio($brand))throw new RuntimeException('サンリオの商品情報を確認できませんでした。');
    $title=$brand.' '.$name;
    $images=[];
    foreach($x->query('//*[@id="item_gallery"]//img/@src') as $photo){
        $image=lw_official_image($photo->nodeValue);
        if($image)$images[$image]=true;
    }
    $facts=['商品名'=>$title];
    foreach(['発売年'=>'data_year','素材'=>'data_materials','発売元'=>'data_style'] as $label=>$id){
        $value=lw_text($x->query('//*[@id="'.$id.'"]/dd')->item(0));
        if($value!=='')$facts[$label]=$value;
    }
    $item=lw_official_item('kcompany',$url,$title,'',array_key_first($images)??'');
    $checked=gmdate('c');
    $item['productInfo']=['images'=>array_slice(array_keys($images),0,12),'checkedAt'=>$checked];
    $item['manufacturerInfo']=['url'=>$url,'facts'=>$facts,'text'=>implode("\n",$facts),'checkedAt'=>$checked];
    return $item;
}
function lw_sunart_public_photo(string $url,string $title,string $jan=''): array {
    // Photos from public retailer listings, checked against the manufacturer's item code and JAN.
    $products=[
        '18474799'=>['ウサハナ','4942423289289','https://perfectworld.shop/?pid=192745892','https://img07.shop-pro.jp/PA01418/427/product/192745892.jpg?cmsp_timestamp=20260722121648'],
        '18346378'=>['シナモロール','4942423278979','https://perfectworld.shop/?pid=186059149','https://img07.shop-pro.jp/PA01418/427/product/186059149.jpg?cmsp_timestamp=20250411193229'],
        '18346393'=>['いちごのおうち','4942423283720','https://store.shopping.yahoo.co.jp/hobby-road/san4835.html','https://item-shopping.c.yimg.jp/i/n/hobby-road_san4835'],
        '18340797'=>['マロンクリーム','4942423287063','https://store.shopping.yahoo.co.jp/annindo03/4942423287063.html','https://item-shopping.c.yimg.jp/i/n/annindo03_4942423287063'],
    ];
    $id=basename(rtrim($url,'/'));
    $product=$products[$id]??null;
    if(!$product||!str_contains($title,$product[0])||($jan!==''&&$jan!==$product[1]))return [];
    return ['source'=>$product[2],'image'=>$product[3]];
}
function lw_new_brand_list(DOMXPath $x,string $source): array {
    $selectors=[
        'ftoys'=>['//a[.//img[@class="items-img"]][.//div[@class="items-info"]]','.//img/@src','.//div[@class="items-info"]/p'],
        'aiplanning'=>['//li[contains(@class,"product-list__unit")]//a[contains(@class,"product-list__name")]','../a/img/@src','.'],
        'eyeup'=>['//article[contains(@class,"fs-c-productListItem")]//a[img[@data-layzr]]','./img/@data-layzr','./img/@alt'],
        'sunart'=>['//a[contains(@href,"/p/r/pd_p/")]','','.'],
    ];
    [$selector,$photoPath,$titlePath]=$selectors[$source];
    $links=$x->query($selector);
    if(!$links->length)throw new RuntimeException('公式の候補一覧を確認できませんでした。');
    $config=lw_official_sources()[$source];
    $items=[];
    foreach($links as $link){
        $href=$link->getAttribute('href');
        $url=$source==='aiplanning'&&str_starts_with($href,'?pid=')?'https://aiplanning.shop-pro.jp/'.$href:lw_retailer_url($config['list'],$href);
        if(!preg_match($config['detail'],$url)||isset($items[$url]))continue;
        $title=lw_text($x->query($titlePath,$link)->item(0));
        if($title===''||in_array($source,['ftoys','sunart'],true)&&!lw_kcompany_sanrio($title))continue;
        $photo=$source==='sunart'?(lw_sunart_public_photo($url,$title)['image']??''):lw_official_image($x->query($photoPath,$link)->item(0)?->nodeValue??'');
        $items[$url]=lw_official_item($source,$url,$title,'',$photo);
        if(count($items)>=30)break;
    }
    return ['items'=>array_values($items),'nextPage'=>null];
}
function lw_sunart_list(string $url): array {
    try{
        $list=lw_new_brand_list(lw_doc(lw_fetch($url)),'sunart');
        if($list['items'])return $list;
    }catch(RuntimeException $e){
        // The public catalog can be unavailable while individual product pages remain readable.
    }
    $items=[];
    foreach(['18474799','18340797','18346393','18346378'] as $id){
        $detailUrl='https://www.superdelivery.com/p/r/pd_p/'.$id.'/';
        try{$items[]=lw_new_brand_detail(lw_doc(lw_fetch($detailUrl)),$detailUrl,'sunart');}
        catch(RuntimeException $e){continue;}
    }
    if(!$items)throw new RuntimeException('サンアートの公開商品情報に接続できませんでした。');
    return ['items'=>$items,'nextPage'=>null,'partial'=>true,'warnings'=>['サンアート：卸一覧を取得できなかったため、確認済みの商品ページを表示しています。']];
}
function lw_new_brand_detail(DOMXPath $x,string $url,string $source): array {
    $title=lw_meta($x,'property','og:title');
    $photo=lw_official_image(lw_meta($x,'property','og:image'));
    $facts=[];$date='';$price='';$jan='';$code='';
    if($source==='ftoys'){
        $title=lw_text($x->query('//h1')->item(0));
        $photo=lw_official_image($x->query('//ul[@class="item-main-img"]//img/@src')->item(0)?->nodeValue??'');
        foreach(['発売日','販売価格','商品内容'] as $label){
            $value=lw_text($x->query('//div[@class="item-release-info"]//tr[th[normalize-space(.)="'.$label.'"]]/td')->item(0));
            if($value!=='')$facts[$label]=$value;
        }
        if(preg_match('/^(20\d{2})\.(\d{1,2})\.(\d{1,2})$/D',$facts['発売日']??'',$m)&&checkdate((int)$m[2],(int)$m[3],(int)$m[1])){
            $date=sprintf('%04d年%d月%d日',$m[1],$m[2],$m[3]);
            $facts['発売日']=$date;
        }
        $price=$facts['販売価格']??'';
    }elseif($source==='aiplanning'){
        $price=lw_text($x->query('//p[@class="product__price"]')->item(0));
    }elseif($source==='eyeup'){
        $price=lw_text($x->query('//*[contains(@class,"fs-c-productPrice--selling")]//*[contains(@class,"fs-c-price__value")]')->item(0));
        $number=lw_text($x->query('//*[contains(@class,"fs-c-productNumber__number")]')->item(0));
        if($number!=='')$facts['商品番号']=$number;
    }else{
        $title=lw_text($x->query('//h1[@class="product-name"]')->item(0));
        $brand=lw_text($x->query('//h1[@class="product-name"]/following::a[normalize-space(.)="サンアート"][1]')->item(0));
        if(!$brand||!lw_kcompany_sanrio($title.' '.lw_text($x->query('//body')->item(0))))throw new RuntimeException('サンアートのサンリオ商品を確認できませんでした。');
        $text=lw_text($x->query('//body')->item(0));
        $note=lw_text($x->query('//*[@class="preOrder-note"]/span')->item(0));
        if(preg_match('/出荷予定[：:]\s*([^）)]+)/u',$note,$m))$facts['卸出荷予定']=$m[1];
        if(preg_match('/登録日[：:]\s*(20\d{2}\/\d{1,2}\/\d{1,2})/u',$text,$m))$facts['卸掲載登録日']=$m[1];
        preg_match_all('/JAN[：:]\s*(\d{13})/u',$text,$jans);
        preg_match_all('/メーカー品番[：:]\s*([a-zA-Z0-9_-]+)/u',$text,$codes);
        if(count(array_unique($jans[1]))===1)$jan=$jans[1][0];
        if(count(array_unique($codes[1]))===1)$code=$codes[1][0];
        $publicPhoto=lw_sunart_public_photo($url,$title,$jan);
        $photo=$publicPhoto['image']??'';
        if($photo)$facts['写真出典']=$publicPhoto['source'];
    }
    if($title==='')throw new RuntimeException('商品名を確認できませんでした。');
    if($price!==''&&!isset($facts['販売価格']))$facts['公式表示価格']=$price;
    if($code!=='')$facts['型番']=$code;
    if($jan!=='')$facts['JAN']=$jan;
    $facts=['商品名'=>$title]+$facts;
    $checked=gmdate('c');
    $images=$photo?[$photo]:[];
    $galleryPath=['ftoys'=>'//ul[@class="item-main-img"]//img/@src','eyeup'=>'//img/@data-main-image-url'][$source]??'';
    if($galleryPath!==''){
        foreach($x->query($galleryPath) as $node){
            $image=lw_official_image($node->nodeValue);
            if($image&&!in_array($image,$images,true))$images[]=$image;
            if(count($images)>=12)break;
        }
    }
    $item=lw_official_item($source,$url,$title,'',$photo);
    $item['manufacturerInfo']=['url'=>$url,'facts'=>$facts,'text'=>implode("\n",$facts),'checkedAt'=>$checked];
    $item['productInfo']=['jan'=>$jan,'itemCode'=>$code,'images'=>$images,'checkedAt'=>$checked];
    return $item;
}
function lw_official_list(string $html,string $source): array {
    if(isset(lw_retailer_sources()[$source]))return lw_retailer_list($html,$source);
    $x=lw_doc($html);$items=[];
    if($source==='kcompany')return lw_kcompany_list($x);
    if(in_array($source,['ftoys','aiplanning','eyeup'],true))return lw_new_brand_list($x,$source);
    if($source==='nakajima'){
        $links=$x->query('//div[contains(concat(" ",normalize-space(@class)," ")," new-product-wrap ")]//a[@class="product-image-link"]');
        foreach($links as $link){
            $url=lw_retailer_url('https://nakajima-market.com/',$link->getAttribute('href'));
            if(!preg_match('~^https://nakajima-market\.com/view/item/[0-9]{12}$~D',$url))continue;
            $title=lw_text($x->query('../a[@class="product-name-link"]//span[@class="product-caption"]',$link)->item(0));
            if(!preg_match('/サンリオ|キティ|クロミ|マイメロ|シナモ|ポムポムプリン|ポチャッコ|ハンギョドン|タキシードサム|けろけろけろっぴ|けろっぴ|こぎみゅん|バッドばつ丸|ばつ丸|ぐでたま|ウサハナ|はぴだんぶい|あひるのペックル|リトルツインスターズ|キキララ|マシュマロみたいなふわふわにゃんこ/u',$title))continue;
            $photo=$x->query('.//img[@src]',$link)->item(0);
            $image=lw_official_image($photo?->getAttribute('src')??'');
            if($image)$items[$url]=lw_official_item($source,$url,$title,'',$image);
        }
    } else {
        $links=$x->query('//*[@id="r_searchList"]//p[@class="name"]/a');
        foreach($links as $link){
            if(!preg_match('~^/shop/shopdetail\.html\?brandcode=([0-9]{12})(?:&|$)~D',$link->getAttribute('href'),$m))continue;
            $title=lw_text($link);if($title==='')continue;
            $url='https://store.tkj.jp/shopdetail/'.$m[1].'/';
            $image=$x->query('../../../div[@class="imgWrap"]//img',$link)->item(0);
            $items[$url]=lw_official_item($source,$url,$title,'',$image?lw_official_image($image->getAttribute('src')):'');
        }
    }
    if(!$links->length)throw new RuntimeException('公式の候補一覧を確認できませんでした。');
    return ['items'=>array_values($items),'nextPage'=>null];
}
function lw_official_detail(string $html,string $url,string $source): array {
    if(isset(lw_epoch_announcements()[$url]))return lw_epoch_announcement($html,$url);
    if(isset(lw_retailer_sources()[$source]))return lw_retailer_enriched($html,$url,$source);
    $x=lw_doc($html);
    if($source==='kcompany')return lw_kcompany_detail($x,$url);
    if(in_array($source,['ftoys','aiplanning','eyeup','sunart'],true))return lw_new_brand_detail($x,$url,$source);
    if($source==='nakajima'&&str_contains($url,'/view/item/')){
        $title=lw_text($x->query('//div[@class="detail-right"]//h2[@class="product-name"]')->item(0));
        if(!$title)throw new RuntimeException('公式の商品名を確認できませんでした。');
        $images=[];
        foreach($x->query('//figure[@class="detail-image"]//img[@src]') as $photo){
            $image=lw_official_image($photo->getAttribute('src'));
            if($image)$images[$image]=true;
        }
        $item=lw_official_item($source,$url,$title,'',array_key_first($images)??'');
        $checked=gmdate('c');
        $item['productInfo']=['images'=>array_slice(array_keys($images),0,12),'checkedAt'=>$checked];
        $item['manufacturerInfo']=['url'=>$url,'facts'=>['商品名'=>$title],'text'=>$title,'checkedAt'=>$checked];
        return $item;
    }
    $title=lw_meta($x,'property','og:title');
    if($title==='')throw new RuntimeException('公式の商品情報を確認できませんでした。');
    $title=preg_replace('/-宝島チャンネル$/u','',$title);
    $image=lw_official_image(lw_meta($x,'property','og:image'));
    $facts=['商品名'=>$title];
    if($source==='takarajima'){
        foreach($x->query('//body//text()[contains(.,"【発売日：") and not(ancestor::script or ancestor::style)]') as $node){
            if(preg_match('~【発売日：(20[0-9]{2})/([0-9]{1,2})/([0-9]{1,2})】~u',$node->nodeValue,$m)&&checkdate((int)$m[2],(int)$m[3],(int)$m[1])){
                $facts['発売日']=$m[1].'年'.$m[2].'月'.$m[3].'日';break;
            }
        }
    }
    if($source==='nakajima'){
        foreach($x->query('//div[@class="info-detail-section"]//a[@href]') as $link){
            $productUrl=$link->getAttribute('href');
            if(!preg_match('~^https://nakajima-market\.com/view/item/[0-9]{12}$~D',$productUrl))continue;
            try{
                $product=lw_doc(lw_fetch($productUrl));
                $imageNode=$product->query('//ul[@class="item-image-large"]//img')->item(0);
                if($imageNode)$image=lw_official_image($imageNode->getAttribute('src'));
                $name=lw_meta($product,'property','og:title');
                if($name!=='')$facts['商品名']=$name;
            }catch(RuntimeException $e){
                // The verified announcement remains available if a shop item has been removed.
            }
            break;
        }
    }
    $item=lw_official_item($source,$url,$title,'',$image);
    $item['productInfo']=['images'=>$image?[$image]:[],'checkedAt'=>gmdate('c')];
    $item['manufacturerInfo']=['url'=>$url,'facts'=>$facts,'text'=>implode("\n",$facts),'checkedAt'=>gmdate('c')];
    return $item;
}

// Fail explicitly if a payload cannot be encoded; never send or cache an empty body.
function lw_json(array $data): string {return json_encode($data,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);}

if (defined('LW_TEST_ONLY')) return;
$config=require __DIR__.'/config.php';
$cron=PHP_SAPI==='cli' && in_array('--refresh',$argv??[],true);
$origin=$_SERVER['HTTP_ORIGIN']??'';
if ($origin && in_array($origin,$config['allowed_origins']??[],true)) {header('Access-Control-Allow-Origin: '.$origin);header('Vary: Origin');}
header('Access-Control-Allow-Headers: Authorization, Content-Type');header('Access-Control-Allow-Methods: GET, POST, OPTIONS');header('Content-Type: application/json; charset=utf-8');header('Cache-Control: no-store');
if (($_SERVER['REQUEST_METHOD']??'')==='OPTIONS') {http_response_code(204);exit;}
function lw_out(array $data,int $code=200): void {
    try{$body=lw_json($data);}catch(JsonException $e){$code=502;$body=lw_json(['ok'=>false,'error'=>'取得データの文字コードを確認できませんでした。新着商品を再確認してください。']);}
    http_response_code($code);echo $body;exit;
}
$expected=(string)($config['sync_key']??'');$token='';
if(preg_match('/^Bearer\s+(.+)$/i',$_SERVER['HTTP_AUTHORIZATION']??'',$m))$token=trim($m[1]);
if(!$cron && (!$expected || !$token || !hash_equals($expected,$token)))lw_out(['ok'=>false,'error'=>'Unauthorized'],401);
if(!$cron && ($_SERVER['REQUEST_METHOD']??'')!=='GET' && !(($_GET['action']??'')==='settings' && ($_SERVER['REQUEST_METHOD']??'')==='POST'))lw_out(['ok'=>false,'error'=>'GET required'],405);
try {
    if(!$cron && ($_GET['action']??'')==='settings'){
        if(($_SERVER['REQUEST_METHOD']??'')==='POST'){
            if(!in_array($origin,$config['allowed_origins']??[],true))lw_out(['ok'=>false,'error'=>'許可されたアプリから設定してください。'],403);
            $raw=file_get_contents('php://input',false,null,0,4097);if(strlen($raw)>4096)lw_out(['ok'=>false,'error'=>'設定が長すぎます。'],400);
            $input=json_decode($raw,true);if(!is_array($input))lw_out(['ok'=>false,'error'=>'設定を確認してください。'],400);
            lw_save_settings($input);
        }
        lw_out(['ok'=>true,'configured'=>count(lw_settings())===3]);
    }
    if(!class_exists('DOMDocument') || !function_exists('curl_init'))throw new RuntimeException('PHPのDOM・cURL拡張が必要です。');
    $action=$cron?'list':($_GET['action']??'list');
    $character='';
    if ($action==='list') {
        $page=$cron?1:filter_var($_GET['page']??1,FILTER_VALIDATE_INT);
        if($page===false||$page<1||$page>20)lw_out(['ok'=>false,'error'=>'ページ番号が不正です。'],400);
        $source=(string)($_GET['source']??'lovely');if(!in_array($source,array_merge(['lovely','hatakeyama','gourmandise','skater','fashion','sanrio-house',...array_keys(LW_MARKET_SHOPS)],array_keys(array_filter(lw_official_sources(),static fn(array $config):bool=>isset($config['list'])))),true))lw_out(['ok'=>false,'error'=>'情報元が不正です。'],400);
        if($source==='sanrio-house'&&$page!==1)lw_out(['ok'=>false,'error'=>'ページ番号が不正です。'],400);
        if($source!=='bandai_toys'&&isset(lw_official_sources()[$source])&&$page!==1)lw_out(['ok'=>false,'error'=>'ページ番号が不正です。'],400);
        if(!$cron&&isset($_GET['character'])){
            $character=lw_character_keyword($_GET['character']);
            if($source!=='sanrio'||$character==='')lw_out(['ok'=>false,'error'=>'キャラ名を確認してください。'],400);
        }
        $marketCode=LW_MARKET_SHOPS[$source]['code']??null;
        $url=$marketCode!==null?'https://www.rakuten.co.jp/'.$marketCode.'/?page='.$page.($character!==''?'&character='.rawurlencode($character):''):match($source){
            'sanrio-house'=>LW_SANRIO_HOUSE_LIST,
            'fashion'=>'https://www.rakuten.co.jp/?fashion-page='.$page,
            'skater'=>lw_skater_page_url($page),
            'gourmandise'=>lw_gour_page_url($page),
            'hatakeyama'=>lw_hat_page_url($page),
            default=>lw_official_sources()[$source]['list']??lw_page_url($page),
        };
    }
    elseif(in_array($action,['detail','image','affiliate'],true)){
        $requestedUrl=(string)($_GET['url']??'');
        $url=(($_GET['source']??'')==='fashion'?lw_fashion_url($requestedUrl):'')
            ?:(lw_market_shop($requestedUrl)?$requestedUrl:lw_article_url($requestedUrl));
        if(!$url)lw_out(['ok'=>false,'error'=>'記事URLが不正です。'],400);
    }
    else lw_out(['ok'=>false,'error'=>'Unknown action'],400);
    $fashion=($_GET['source']??'')==='fashion'&&!lw_brandavenue_url($url);
    if($action==='list'&&$source==='bandai_toys'&&$page>1)$url.='?p='.$page.'&sort_key=&sort=&q=';
    $marketShop=$action==='list'?(LW_MARKET_SHOPS[$source]??null):lw_market_shop($url);
    $useRakutenApi=$fashion||$marketShop!==null;
    $rakutenSettings=$useRakutenApi?lw_settings():[];$rakutenCode=$useRakutenApi&&$action!=='list'?(string)($_GET['code']??''):'';
    if($useRakutenApi&&!$rakutenSettings)throw new RuntimeException('楽天の商品の取得には「使い方・API設定」で楽天API設定を保存してください。既存の下書きは保持しています。');
    if($useRakutenApi&&$action!=='list'&&!($fashion?preg_match('/^[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+$/D',$rakutenCode):lw_market_item_code($rakutenCode,$marketShop)))lw_out(['ok'=>false,'error'=>'公式店の商品コードを確認できません。新着一覧から選び直してください。'],400);
    if($action==='image'&&$marketShop&&isset($_GET['photoProof'],$_GET['photo'])){
        $photoIndex=filter_var($_GET['index']??null,FILTER_VALIDATE_INT);
        $photo=$photoIndex!==false&&$photoIndex!==null?lw_market_verified_photo($url,$rakutenCode,$photoIndex,(string)$_GET['photo'],(string)$_GET['photoProof'],$marketShop,$expected,time()):'';
        if($photo==='')lw_out(['ok'=>false,'error'=>'写真の確認情報が更新されました。商品一覧を更新してからお試しください。'],400);
        [$bytes,$mime]=lw_photo_bytes($photo,true);
        header('Content-Type: '.$mime);header('X-Content-Type-Options: nosniff');echo $bytes;exit;
    }
    // Shared public discovery cache lives outside the web directory. At most one fetch per URL per 15 minutes.
    $cacheRevision=(lw_skater_article_url($url)||lw_gour_article_url($url))?'3439-api-product-url':(lw_skater_list_url($url)?'3430-utf8-titles':(lw_gour_list_url($url)?'3422-thumbnails':'3420-manufacturer'));
    if(lw_hat_list_url($url)||lw_hat_article_url($url))$cacheRevision='3553-hat-image-filenames';
    if(lw_official_source($url)==='takara')$cacheRevision='retailer-takara-photo-2';
    if(lw_official_source($url)==='gakken')$cacheRevision=$action==='list'?'gakken-list-1':'gakken-detail-1';
    if(lw_official_source($url)==='epoch')$cacheRevision='retailer-epoch-sanrio-1';
    if(lw_official_source($url)==='shobido')$cacheRevision='3754-shobido-gallery';
    if($url===LW_SANRIO_HOUSE_LIST)$cacheRevision='sanrio-house-photo-host';
    if(lw_official_source($url)==='sunart')$cacheRevision='sunart-public-photos-1';
    $cache=sys_get_temp_dir().'/sph-lw-'.hash('sha256',__DIR__.'|'.$cacheRevision.'|'.$url.'|'.$rakutenCode.'|'.($useRakutenApi?hash('sha256',json_encode($rakutenSettings)):'').'|'.(lw_gour_article_url($url)||lw_skater_article_url($url)?hash('sha256',json_encode(lw_settings())):'')).'.json';
    $lock=fopen($cache.'.lock','c');if(!$lock || !flock($lock,LOCK_EX))throw new RuntimeException('キャッシュを準備できませんでした。');
    $force=$action==='detail' && ($_GET['refresh']??'')==='1';
    if($force && is_file($cache) && filemtime($cache)>time()-5){flock($lock,LOCK_UN);fclose($lock);lw_out(['ok'=>false,'error'=>'直前に照合しました。5秒ほど待ってから再照合してください。'],429);}
    $result=!$force && !$cron && is_file($cache)&&filemtime($cache)>time()-900?json_decode((string)file_get_contents($cache),true):null;
    if(is_array($result)&&!empty($result['partial'])&&filemtime($cache)<=time()-60)$result=null;
    if(is_array($result)&&!empty($result['item']['retryRetailer'])&&filemtime($cache)<=time()-5)$result=null;
    if (!is_array($result)) {
        if($url===LW_SANRIO_HOUSE_LIST){
            $result=['ok'=>true,'fetchedAt'=>gmdate('c'),'trackingVersion'=>2,'items'=>lw_sanrio_house_list(lw_fetch($url))];
        }elseif($fashion){
            $result=array_merge(['ok'=>true,'fetchedAt'=>gmdate('c'),'source'=>'楽天ファッション'],lw_fashion_data(lw_gour_search($action==='list'?'サンリオ Rakuten Fashion':'',$rakutenSettings,'fashion',$action==='list'?$page:1,$rakutenCode),$rakutenSettings,$action==='list'?$page:1,$action==='list'?'':$url,$rakutenCode));
        }elseif($marketShop){
            $marketPage=$action==='list'?$page:1;
            $data=lw_gour_search($action==='list'?($character?:$marketShop['keyword']):'',$rakutenSettings,$marketShop['code'],$marketPage,$rakutenCode);
            $result=array_merge(['ok'=>true,'fetchedAt'=>gmdate('c'),'source'=>$marketShop['name']],lw_market_data($data,$rakutenSettings,$marketShop,$marketPage,$action==='list'?'':$url,$rakutenCode));
        }else{
        $official=lw_official_source($url);
        $officialList=null;
        if($action==='list'&&$official==='takara'){
            try{$officialList=lw_retailer_list(lw_fetch($url),'takara');}
            catch(RuntimeException $e){
                $officialList=lw_retailer_list(lw_fetch(lw_retailer_sources()['takara']['fallback']),'takara',true);
            }
        }elseif($action==='list'&&$official==='bandai_toys'){
            $officialList=lw_retailer_list(lw_fetch($url),'bandai_toys',false,$page);
        }elseif($action==='list'&&$official==='sunart')$officialList=lw_sunart_list($url);
        elseif($action==='list'&&$official==='epoch')$officialList=lw_epoch_list($url);
        else $html=lw_fetch($url,$official==='beverly'?4000000:1500000);
        $result=['ok'=>true,'fetchedAt'=>gmdate('c'),'source'=>$official?lw_official_sources()[$official]['name']:(lw_skater_article_url($url)||lw_skater_list_url($url)?'スケーター':(lw_gour_article_url($url)||lw_gour_list_url($url)?'グルマンディーズ':(lw_hat_article_url($url)||lw_hat_list_url($url)?'畑山商事':'Lovely Fancy')))];
        if($action==='list'){
            if($official)$result=array_merge($result,$officialList??lw_official_list($html,$official));
            elseif($source==='hatakeyama')$result=array_merge($result,lw_hat_discover($html,$page));
            elseif($source==='gourmandise')$result=array_merge($result,lw_gour_list($html,$page));
            elseif($source==='skater')$result=array_merge($result,lw_skater_list($html,$page));
            else{$result['items']=lw_list($html,true);$result['nextPage']=lw_next_page($html,$page);}
            $result['page']=$page;
        }else $result['item']=lw_enriched($html,$url);
        }
        $encoded=lw_json($result);$tmp=$cache.'.tmp';file_put_contents($tmp,$encoded);chmod($tmp,0600);rename($tmp,$cache);
    }
    flock($lock,LOCK_UN);fclose($lock);
    if($action==='affiliate'){
        $info=$result['item']['productInfo']??null;
        if(!$info)lw_out(['ok'=>false,'error'=>'楽天の商品情報を確認できませんでした。リンクを手動で入力できます。'],400);
        $settings=lw_settings();if(!$settings)lw_out(['ok'=>false,'error'=>'楽天API設定を保存すると自動入力できます。'],400);
        if(!empty($result['item']['matchedAffiliate']))lw_out(['ok'=>true,'affiliate'=>$result['item']['matchedAffiliate']]);
        lw_out(['ok'=>true,'affiliate'=>lw_affiliate((string)$info['itemCode'],$settings,$info)]);
    }
    if($action==='image'){
        $index=filter_var($_GET['index']??null,FILTER_VALIDATE_INT);
        $images=$result['item']['productInfo']['images']??[];
        if($index===false||$index===null||!isset($images[$index]))lw_out(['ok'=>false,'error'=>'商品画像が見つかりません。'],400);
        [$bytes,$mime]=lw_photo_bytes($images[$index],$marketShop!==null);
        header('Content-Type: '.$mime);header('X-Content-Type-Options: nosniff');echo $bytes;exit;
    }
    if($marketShop&&$expected!==''){
        $expires=time()+86400;
        if($action==='list')$result['items']=array_map(static fn(array $item):array=>lw_market_photo_proofs($item,$marketShop,$expected,$expires),$result['items']??[]);
        elseif(isset($result['item']))$result['item']=lw_market_photo_proofs($result['item'],$marketShop,$expected,$expires);
    }
    lw_out($result);
} catch (Throwable $e) { lw_out(['ok'=>false,'error'=>$e->getMessage()],502); }
