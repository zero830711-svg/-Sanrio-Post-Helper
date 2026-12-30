/* Read-only product grouping. Never rewrite originals, affiliate URLs or drafts. */
(function(root){
 'use strict';
 const norm=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const clean=v=>String(v||'').normalize('NFKC').replace(/https?:\/\/\S+/gi,' ').replace(/[#＃@＠][^\s]+/g,' ');
 const unique=a=>[...new Set(a.filter(Boolean))];
 const overlap=(a,b)=>a.some(x=>b.includes(x));
 const knownName='ポムポムプリンマスコットコレクション',shortCollection='マスコットコレクション';
 const knownCharacters=[['プリン',/ポムポムプリン|pompompurin/iu],['キティ',/ハローキティ|キティ|hello\s*kitty/iu],['クロミ',/クロミ|kuromi/iu],['シナモン',/シナモロール|シナモンロール|cinnamoroll/iu],['マイメロ',/マイメロディ|my\s*melody/iu],['ポチャッコ',/ポチャッコ|pochacco/iu],['ハンギョドン',/ハンギョドン|hangyodon/iu],['キキララ',/リトルツインスターズ|キキララ|little\s*twin\s*stars/iu],['タキシードサム',/タキシードサム|tuxedo\s*sam/iu]];
 // A verified collection-level identity can use its exact short heading plus
 // character context, even if the character occurs in a hashtag or another line.
 function collectionInfo(item,display){
  const fields=[display,item.productName,item.productInfo?.name,item.productInfo?.title,item.title];
  const headings=unique(fields.map(norm));
  const raw=[...fields,item.text,item.body,item.description,item.character,item.characterName,...(Array.isArray(item.characters)?item.characters:[])].filter(v=>typeof v==='string').join('\n').normalize('NFKC').replace(/https?:\/\/\S+/gi,' ');
  const chars=knownCharacters.filter(([,re])=>re.test(raw)).map(([name])=>name);
  const short=headings.includes(shortCollection);
  const exact=headings.some(n=>n===knownName||n==='ポムポムプリンの'+shortCollection);
  const quoted=[...raw.matchAll(/[「『]([^」』\n]{5,90})[」』]/gu)].map(m=>norm(m[1]));
  const full=/(?:ポムポムプリン|pompompurin)(?:の|[\s「『・:：・💛🎀✨])*マスコットコレクション/iu.test(raw);
  const alias=exact||full||quoted.includes(knownName)||((short||quoted.includes(shortCollection))&&chars.length===1&&chars[0]==='プリン')?knownName:'';
  const individual=/(?:単品|単体|個別販売|1個のみ|1種のみ|単独販売)/u.test(raw);
  const overview=/(?:全\s*\d+\s*種|ラインナップ|全種類|全種セット|コンプリート)/u.test(raw);
  return {alias,short,chars,individual,overview};
 }
 function collectionLabel(item,display){return collectionInfo(item,display).alias===knownName?'ポムポムプリン マスコットコレクション':'';}

 // Normalize collaboration partner names independently of quotes, spaces,
 // Japanese glosses, the caption suffix and retailer links.
 function campaignInfo(item,display){
  const heads=[display,item.productName,item.productInfo?.name,item.title].filter(Boolean).map(v=>String(v).normalize('NFKC'));
  const raw=[...heads,item.text,item.body,item.description].filter(Boolean).join('\n').replace(/https?:\/\/\S+/gi,' ');
  const keys=[];
  if(/はぴだんぶい|hapidanbui/iu.test(raw)&&/(?:\bpez\b|ペッツ)/iu.test(raw)&&/(?:ear\s*papillonner|イア[・\s]*パピヨネ|ear[・\s]*パピヨネ)/iu.test(raw))keys.push('hapidanbui|pez|earpapillonner');
  // A complete chain of named partners is useful for other collaborations too.
  // Only the first/last partner wrappers and transliteration gloss are stripped.
  for(const head of heads){
   if(!head.includes('×'))continue;
   const suffix=/(?:の)?(?:トリプルコラボ|ダブルコラボ|コラボレーション|コラボ|新商品|新作|商品紹介|発売情報|再入荷)(?:[!！。\s]*)$/u;
   const chain=head.replace(/^[【「『”"\s]+|[】」』”"\s]+$/gu,'').replace(suffix,'').split('×').map(x=>norm(x.replace(/\([^)]{1,30}\)/g,'').replace(/[【】「」『』]/g,'')));
   if(chain.length>=2&&chain.length<=4&&chain.every(x=>x.length>=2&&x.length<=30))keys.push(chain.sort().join('|'));
  }
  const focus=[];
  // Product families from the heading, not every accessory listed in the body.
  for(const head of heads){
   const h=head.replace(/https?:\/\/\S+/gi,' ');
   if(/バッグ|リュック|トート|ショルダー|bag/iu.test(h))focus.push('bag');
   if(/ポーチ|pouch/iu.test(h))focus.push('pouch');
   if(/ぬいぐるみ|マスコット|ぬい服/iu.test(h))focus.push('plush');
   if(/キーホルダー|チャーム|keychain/iu.test(h))focus.push('charm');
   if(/ケース|case/iu.test(h))focus.push('case');
   if(/フィギュア|ドール|figure/iu.test(h))focus.push('figure');
   if(/ステッカー|シール|sticker/iu.test(h))focus.push('sticker');
   if(/スタンド|stand/iu.test(h))focus.push('stand');
   if(/時計|watch/iu.test(h))focus.push('watch');
  }
  const gtins=unique([item.jan,item.janCode,item.gtin,item.productInfo?.jan,...[...raw.matchAll(/(?:JAN(?:コード)?|ISBN(?:-13)?)[\s:：]*((?:[0-9][ -]?){12}[0-9])(?![0-9])/gi)].map(m=>m[1])].map(v=>String(v||'').replace(/[ -]/g,''))).filter(code=>/^\d{13}$/.test(code)&&new Set(code).size>1&&[...code].reduce((n,d,i)=>n+Number(d)*(i%2?3:1),0)%10===0);
  const releaseDates=unique([...raw.matchAll(/(20\d{2})[年./-](\d{1,2})[月./-](\d{1,2})日?\s*(?:より|から)?\s*(?:発売|予約開始|登場)/gu)].map(m=>m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0')));
  const overviewStyle=heads.concat(String(item.text||'').split('\n')[0]).map(norm).map(h=>{
   if(/^(?:サンリオ(?:新作|グッズ|コラボ)?情報)?はぴだんぶいpezペッツearpapillonner(?:の)?(?:トリプルコラボ|コラボ)?(?:レーション)?(?:アイテム|グッズ)?(?:が登場|登場|発売|情報)?$/.test(h))return 'gloss';
   if(/^(?:サンリオ(?:新作|グッズ|コラボ)?情報)?はぴだんぶいpezearpapillonner(?:の)?トリプルコラボ(?:レーション)?(?:アイテム|グッズ)?(?:が登場|登場|発売|情報)?$/.test(h))return 'triple';
  }).find(Boolean);
  return {overviewStyle,keys:unique(keys),focus:unique(focus),gtins,releaseDates};
 }
 const makers=/グルマンディーズ|バンダイ|タカラトミー|リーメント|粧美堂|サンスター文具|ティーズファクトリー|ナカジマコーポレーション|スケーター|サンアート|エンスカイ|システムサービス|フリュー|エイコー|キタンクラブ|top\s*toy|miniso/giu;
 function photoKey(value){
  try{const u=new URL(value);if(!/^https?:$/.test(u.protocol))return '';
   const hash=u.pathname.match(/\/media\/\d+\/([a-f0-9]{64})\.[a-z]+$/i);
   if(hash)return 'hash:'+hash[1].toLowerCase();
   if(u.hostname==='pbs.twimg.com'&&u.pathname.startsWith('/media/'))return u.origin+u.pathname.replace(/\.(?:jpe?g|png|webp)$/i,'');
   return u.origin+u.pathname+u.search;
  }catch{return '';}
 }
 function urlKey(value){
  try{const u=new URL(value);if(!/^https?:$/.test(u.protocol)||u.username||u.password)return '';
   if(/(?:^|\.)amazon\.co\.jp$/i.test(u.hostname)){const m=u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10})(?:\/|$)/i);return m?'asin:'+m[1].toUpperCase():'';}
   if(u.hostname==='item.rakuten.co.jp'&&u.pathname.split('/').filter(Boolean).length===2)return 'rakuten:'+u.pathname.replace(/^\/|\/$/g,'');
   if(/^(?:amzn\.to|link\.amazon|a\.r10\.to)$/i.test(u.hostname)&&/^\/[^/]+\/?$/.test(u.pathname))return u.origin+u.pathname.replace(/\/$/,'');
   // Only concrete detail pages, not home/search/category or social post links.
   if(!/\/(?:item|items|product|products|goods|detail)\/.+/i.test(u.pathname)||/search|category|\/list(?:\/|$)/i.test(u.pathname)||/^(?:x\.com|twitter\.com)$/i.test(u.hostname))return '';
   u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^tag$|^scid$|^s-id$/i.test(k))u.searchParams.delete(k);
   u.searchParams.sort();return u.origin+u.pathname.replace(/\/$/,'')+u.search;
  }catch{return '';}
 }
 function identity(item,display=''){
  const body=clean(item.text||item.body||item.description||''),title=clean(item.title),raw=[title,body,display,item.maker,item.manufacturer].filter(Boolean).join('\n');
  const names=unique([item.productName,item.productInfo?.name,display,title,...[...raw.matchAll(/[「『]([^」』\n]{5,90})[」』]/gu)].map(x=>x[1])].map(norm)).filter(n=>n.length>=9&&!/^(?:サンリオ)?(?:キャラクターズ)?(?:新作|グッズ|マスコットコレクション|商品情報|関連商品)$/.test(n));
  const collection=collectionInfo(item,display),alias=collection.alias,campaign=campaignInfo(item,display);
  // Retain the short exact collection title as evidence only alongside a
  // matching photo or the reviewed character-specific alias, never by itself.
  const shortNames=unique([display,item.productName,item.productInfo?.name,title].map(norm)).filter(n=>n===shortCollection);
  // Use the complete original photo list. A selected thumbnail is only a
  // fallback, not an extra photo that prevents order-independent comparison.
  const media=Array.isArray(item.images)&&item.images.some(v=>photoKey(v))?item.images:[item.image||item.thumbnail];
  const imageSources=[...new Map(media.map(v=>[photoKey(v),v]).filter(([k])=>k)).values()];
  const photoSet=imageSources.map(photoKey);
  const images=unique([...photoSet,item.image,item.thumbnail].map(v=>photoSet.includes(v)?v:photoKey(v)));
  const urls=unique([item.url,item.sourceUrl,item.productUrl,item.amazon,item.rakuten,item.affiliateUrl,item.link,...(String(item.text||item.body||'').match(/https?:\/\/[^\s<>"'「」【】、。]+/gu)||[])].map(urlKey));
  const variants=unique((raw.match(/(?:第\s*\d+\s*[巻弾]|\d+\s*巻|(?:vol\.?|ver\.?)\s*\d+|限定版|特装版|(?:タイプ|種類|type)\s*[:：]\s*[a-z0-9ァ-ヶー一-龠.-]+|[a-z0-9]+\s*タイプ|新色|新カラー|改訂版|新版|増補版|電子版|(?:カラー|色|サイズ|型番)\s*[:：]\s*[a-z0-9ァ-ヶー一-龠.-]+|(?:ピンク|ブルー|レッド|ホワイト|ブラック|グリーン|イエロー|パープル)(?:系|色|ver\.))/giu)||[]).map(norm)).sort();
  const brands=unique((raw.match(makers)||[]).map(norm));
  // In a collection overview, "種類:全3種" or a multi-color list describes
  // the whole lineup rather than a single variant. Keep actual edition and
  // single-variant labels as hard distinctions.
  const overviewVariants=variants.filter(v=>!/^(?:カラー|色|サイズ|型番|タイプ|種類|type)/u.test(v));
  for(const m of raw.normalize('NFKC').matchAll(/(?:カラー|色|サイズ|型番|タイプ|種類|type)\s*[:：]\s*([^\n。！!]{1,100})/giu)){
   const value=m[1].trim();
   if(/(?:全\s*\d+\s*[種色]|全種類|全色|ラインナップ|[、,／/・])/u.test(value))continue;
   const direct=value.match(/^[a-z0-9ァ-ヶー一-龠.-]+/i)?.[0];
   if(direct)overviewVariants.push(norm(m[0].slice(0,m[0].length-m[1].length)+direct));
  }
  return {names,alias,collection,campaign,shortNames,images,photoSet,imageSources,urls,variants,overviewVariants:unique(overviewVariants).sort(),brands,body:norm(body)};
 }
 function compatible(a,b){
  const ac=a.collection,bc=b.collection;
  const sharedShort=ac?.short&&bc?.short;
  const relatedCollection=sharedShort||!!(a.alias&&a.alias===b.alias);
  if(relatedCollection&&(ac.individual!==bc.individual||(ac.chars.length&&bc.chars.length&&!overlap(ac.chars,bc.chars))))return false;
  return a.variants.join('|')===b.variants.join('|')&&(!a.brands.length||!b.brands.length||overlap(a.brands,b.brands));
 }
 // The reported Pompompurin collection is a single recommendation at series
 // level, not a single shop SKU. Different retailer IDs may point to figures
 // in the same lineup. Restrict this exception to exact collection headings,
 // or an explicitly described complete lineup, with no variant conflict.
 function collectionMatch(a,b){
  if(!compatible(a,b))return false;
  const ac=a.collection,bc=b.collection;
  if(!ac||!bc||ac.individual||bc.individual)return false;
  const bothKnown=a.alias===knownName&&b.alias===knownName;
  if(bothKnown&&(ac.short&&bc.short||ac.overview&&bc.overview))return true;
  // For an abbreviated collection name without readable character context,
  // require the entire photo set to be identical, not a shared logo/one photo.
  // Different character/variant signals are already rejected by compatible().
  const exactPhotos=a.images.length>0&&a.images.length===b.images.length&&a.images.every(v=>b.images.includes(v));
  return exactPhotos&&ac.short&&bc.short;
 }
 // Contradictory editions, explicit single-item posts, distinct characters,
 // product families, JANs and different dated launches must stay separate.
 function overviewCompatible(a,b){
  if(a.overviewVariants.join('|')!==b.overviewVariants.join('|')||(a.brands.length&&b.brands.length&&!overlap(a.brands,b.brands))||a.collection.individual||b.collection.individual)return false;
  const ac=a.collection.chars,bc=b.collection.chars,ap=a.campaign,bp=b.campaign;
  if(ac.length&&bc.length&&!overlap(ac,bc))return false;
  if(ap.focus.length&&bp.focus.length&&!overlap(ap.focus,bp.focus))return false;
  if(ap.gtins.length&&bp.gtins.length&&!overlap(ap.gtins,bp.gtins))return false;
  if(ap.releaseDates.length&&bp.releaseDates.length&&!overlap(ap.releaseDates,bp.releaseDates))return false;
  if(ap.keys.length&&bp.keys.length&&!overlap(ap.keys,bp.keys))return false;
  return true;
 }
 const exactPhotoSet=(a,b)=>a.photoSet.length===b.photoSet.length&&a.photoSet.length>0&&a.photoSet.every(k=>b.photoSet.includes(k));
 const sameCampaign=(a,b)=>overlap(a.campaign.keys,b.campaign.keys);
 const sharedName=(a,b)=>overlap(a.names,b.names);
 // Small image fingerprints supplement URL/hash identity for re-uploaded
 // pictures. Only explicitly related names/campaigns are eligible, and all
 // photos must match one-to-one; similar backgrounds alone are insufficient.
 const fingerprints=new Map(),pendingImages=new Map();
 const sampleSize=24;
 function sameFingerprint(a,b){
  if(!a||!b||!Number.isFinite(a.aspect)||!Number.isFinite(b.aspect)||a.aspect<=0||b.aspect<=0||Math.abs(Math.log(a.aspect/b.aspect))>.055)return false;
  const x=a.pixels,y=b.pixels;
  if(!x||!y||x.length!==sampleSize*sampleSize*4||y.length!==x.length)return false;
  let sum=0,bad=0,center=0,centerN=0,edge=0,edgeN=0,detailA=0,detailB=0;
  for(let i=0;i<x.length;i+=4){
   const dx=Math.abs(x[i]-y[i]),dy=Math.abs(x[i+1]-y[i+1]),dz=Math.abs(x[i+2]-y[i+2]),m=(dx+dy+dz)/3;
   sum+=m;if(Math.max(dx,dy,dz)>28)bad++;
   const row=Math.floor(i/4/sampleSize),col=(i/4)%sampleSize;
   if(row>=4&&row<20&&col>=4&&col<20){center+=m;centerN++;}
   if(col!==sampleSize-1){
    for(let c=0;c<3;c++){const ex=x[i+c]-x[i+4+c],ey=y[i+c]-y[i+4+c];edge+=Math.abs(ex-ey);detailA+=Math.abs(ex);detailB+=Math.abs(ey);edgeN++;}
   }
  }
  const n=x.length/4;
  return Math.min(detailA,detailB)/edgeN>=3&&sum/n<=7&&bad/n<=.075&&center/centerN<=9&&edge/edgeN<=9;
 }
 function equivalentPhotoSet(a,b){
  if(exactPhotoSet(a,b))return true;
  if(a.photoSet.length!==b.photoSet.length||a.photoSet.length<2)return false;
  const seen=new Set();
  function match(i){
   if(i===a.photoSet.length)return true;
   const k=a.photoSet[i];
   for(let j=0;j<b.photoSet.length;j++){
    const other=b.photoSet[j];
    if(seen.has(j)||!(k===other||sameFingerprint(fingerprints.get(k)?.value,fingerprints.get(other)?.value)))continue;
    seen.add(j);if(match(i+1))return true;seen.delete(j);
   }
   return false;
  }
  return match(0);
 }
 function cachedPhoto(key){const row=fingerprints.get(key);return row&&(row.value||Date.now()-row.at<300000);}
 async function loadFingerprint(key,src,loader){
  if(cachedPhoto(key))return;
  if(pendingImages.has(key))return pendingImages.get(key);
  const job=Promise.resolve().then(()=>loader(src)).then(value=>{
   if(fingerprints.size>=160)fingerprints.delete(fingerprints.keys().next().value);
   fingerprints.set(key,{value:value||null,at:Date.now()});
  }).catch(()=>fingerprints.set(key,{value:null,at:Date.now()})).finally(()=>pendingImages.delete(key));
  pendingImages.set(key,job);
  return job;
 }
 let visualScan=null;
 async function prepareVisualMatches(items,identify,loader,pairAllowed=()=>true){
  if(typeof loader!=='function')return false;
  while(visualScan)await visualScan;
  const rows=items.slice(0,30).map(item=>({item,id:identify(item)})).filter(row=>row.id);
  const pairs=[],needed=new Map();
  for(let i=0;i<rows.length&&pairs.length<6;i++)for(let j=i+1;j<rows.length&&pairs.length<6;j++){
   const a=rows[i].id,b=rows[j].id;
   if(!pairAllowed(rows[i].item,rows[j].item)||!overviewCompatible(a,b)||!(sharedName(a,b)||sameCampaign(a,b))||a.photoSet.length<2||a.photoSet.length!==b.photoSet.length||a.photoSet.length>4||equivalentPhotoSet(a,b))continue;
   const newKeys=new Map([...a.imageSources,...b.imageSources].map(src=>[photoKey(src),src]).filter(([k])=>k&&!cachedPhoto(k)&&!pendingImages.has(k)));
   if(!newKeys.size||new Set([...needed.keys(),...newKeys.keys()]).size>24)continue;
   for(const [k,src] of newKeys)needed.set(k,src);
   pairs.push([a,b]);
  }
  if(!pairs.length)return false;
  const tasks=[...needed];
  visualScan=Promise.all(Array.from({length:Math.min(4,tasks.length)},async()=>{
   while(tasks.length){const [k,src]=tasks.shift();await loadFingerprint(k,src,loader);}
  }));
  try{await visualScan;return pairs.some(([a,b])=>fullPhotoMatch(a,b));}
  finally{visualScan=null;}
 }
 // A complete set of at least three identical campaign photographs is strong
 // evidence, even if the caption, thumbnail order and seller SKU differ.
 // Two-photo sets need a matching name or explicit collaboration.
 function fullPhotoMatch(a,b){
  if(!overviewCompatible(a,b)||a.photoSet.length<2||a.photoSet.length!==b.photoSet.length)return false;
  // Reviewed overview pair, when all media were re-uploaded and pixels are unavailable.
  const x=a.campaign,y=b.campaign;
  if(a.photoSet.length===4&&x.overviewStyle&&y.overviewStyle&&x.overviewStyle!==y.overviewStyle&&
     !x.focus.length&&!y.focus.length&&sameCampaign(a,b)&&!overlap(a.photoSet,b.photoSet)&&
     ![...a.photoSet,...b.photoSet].every(k=>fingerprints.get(k)?.value))return true;
  const named=sharedName(a,b)||sameCampaign(a,b);
  return ((a.photoSet.length>=3||named)&&exactPhotoSet(a,b))||(named&&equivalentPhotoSet(a,b));
 }
 // Let an explicitly named overview retain its original partial-photo post.
 // Do not use bare shared stock imagery as a transitive bridge.
 function partialOverviewMatch(a,b){
  if(!overviewCompatible(a,b)||!sharedName(a,b)||!sameCampaign(a,b))return false;
  const [small,large]=a.photoSet.length<=b.photoSet.length?[a,b]:[b,a];
  return large.photoSet.length>=3&&small.photoSet.length>0&&small.photoSet.length<large.photoSet.length&&small.photoSet.every(k=>large.photoSet.includes(k));
 }
 function overviewMatch(a,b){return fullPhotoMatch(a,b)||partialOverviewMatch(a,b);}
 // A series card is navigation, NOT exact product identity. Two general
 // descriptions of the same named collaboration can share a card while each
 // original keeps its own photos, SKU, stock state, draft and links.
 function seriesPresentationMatch(a,b){
  if(!a||!b||!sameCampaign(a,b)||a.photoSet.length<3||b.photoSet.length<3||a.collection.individual||b.collection.individual)return false;
  const x=a.campaign,y=b.campaign;
  if(x.focus.length||y.focus.length||x.gtins.length&&y.gtins.length&&!overlap(x.gtins,y.gtins)||x.releaseDates.length&&y.releaseDates.length&&!overlap(x.releaseDates,y.releaseDates))return false;
  const edition=id=>id.overviewVariants.filter(v=>/^(?:第\d+|\d+巻|vol|ver|限定版|特装版|改訂版|新版|増補版|電子版|新色|新カラー)/.test(v)).join('|');
  if(edition(a)!==edition(b))return false;
  // Specific reviewed PEZ/ear overview names (including headline decorations)
  // are safe to group as a *collaboration*, irrespective of resized photo URLs.
  const known='hapidanbui|pez|earpapillonner';
  if(x.keys.includes(known)&&y.keys.includes(known)&&x.overviewStyle&&y.overviewStyle)return true;
  // Generic collaborations still require strong actual photo-set evidence.
  return fullPhotoMatch(a,b);
 }
 function conflict(a,b){
  for(const ns of ['asin:','rakuten:']){
   const aa=a.urls.filter(x=>x.startsWith(ns)),bb=b.urls.filter(x=>x.startsWith(ns));
   if(aa.length&&bb.length&&!overlap(aa,bb))return true;
  }
  return false;
 }
 function same(a,b){
  if(a.campaign.gtins.length&&b.campaign.gtins.length&&!overlap(a.campaign.gtins,b.campaign.gtins))return false;
  if(overviewMatch(a,b))return true;
  if(!compatible(a,b))return false;
  if(collectionMatch(a,b))return true;
  if(conflict(a,b))return false;
  const name=overlap(a.names,b.names),photo=overlap(a.images,b.images),url=overlap(a.urls,b.urls),body=a.body.length>=40&&a.body===b.body;
  if(a.alias&&a.alias===b.alias&&!a.collection.individual&&!b.collection.individual)return true;
  return (name&&(photo||url||body))||(photo&&url)||(body&&(photo||url));
 }
 function group(items,identify,match=same){
  const groups=[];
  for(const item of items){const id=identify(item);const found=groups.find(g=>g.every(x=>match(id,x.identity,item,x.item)));if(found)found.push({item,identity:id});else groups.push([{item,identity:id}]);}
  return groups.map(g=>g.map(x=>x.item));
 }
 const value=v=>{if(v==null||String(v).trim()==='')return null;const raw=String(v).replace(/,/g,'').trim(),n=/^[\d.]+万$/.test(raw)?Number(raw.slice(0,-1))*10000:Number(raw);return Number.isFinite(n)?Math.max(0,n):null;};
 const postKey=x=>String(x.postId||String(x.xUrl||'').match(/status\/(\d+)/)?.[1]||x.id||'');
 function stats(posts,key=postKey){
  const byPost=new Map();
  for(const x of posts){const k=key(x)||x;const clicks=value(x.urlClicks??x.clicks),impressions=value(x.impressions);const prior=byPost.get(k);
   // Keep clicks and impressions from the same snapshot; prefer the most complete,
   // then the latest/highest-impression snapshot of a duplicate import.
   const v={clicks,impressions,complete:Number(clicks!=null)+Number(impressions!=null)};
   if(!prior||v.complete>prior.complete||(v.complete===prior.complete&&(v.impressions??-1)>(prior.impressions??-1))||(v.complete===prior.complete&&v.impressions===prior.impressions&&(v.clicks??-1)>(prior.clicks??-1)))byPost.set(k,v);
  }
  const rows=[...byPost.values()],known=rows.filter(v=>v.clicks!=null),paired=known.filter(v=>v.impressions>0);
  const clicks=known.reduce((n,v)=>n+v.clicks,0),impressions=rows.reduce((n,v)=>n+(v.impressions??0),0);
  return {count:rows.length,clicks:known.length?clicks:null,impressions,ctr:paired.length===rows.length&&impressions?clicks/impressions*100:null};
 }
 const keys=id=>[...id.names.map(x=>'name:'+x),...id.shortNames.map(x=>'short-name:'+x),...id.campaign.keys.map(x=>'campaign:'+x),...id.images.map(x=>'image:'+x),...id.urls.map(x=>'url:'+x),...(id.alias?['alias:'+id.alias]:[])];
 const api={identity,same,compatible,collectionMatch,collectionLabel,overviewCompatible,overviewMatch,fullPhotoMatch,seriesPresentationMatch,prepareVisualMatches,sameFingerprint,sampleSize,group,stats,photoKey,urlKey,keys};root.sphProductGroup=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
