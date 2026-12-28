/* Read-only product grouping. Never rewrite originals, affiliate URLs or drafts. */
(function(root){
 'use strict';
 const norm=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const clean=v=>String(v||'').normalize('NFKC').replace(/https?:\/\/\S+/gi,' ').replace(/[#＃@＠][^\s]+/g,' ');
 const unique=a=>[...new Set(a.filter(Boolean))];
 const overlap=(a,b)=>a.some(x=>b.includes(x));
 const knownName='ポムポムプリンマスコットコレクション',shortCollection='マスコットコレクション';
 const knownCharacters=[['プリン',/ポムポムプリン|pompompurin/iu],['キティ',/ハローキティ|hello\s*kitty/iu],['クロミ',/クロミ|kuromi/iu],['シナモン',/シナモロール|シナモンロール|cinnamoroll/iu],['マイメロ',/マイメロディ|my\s*melody/iu],['ポチャッコ',/ポチャッコ|pochacco/iu],['ハンギョドン',/ハンギョドン|hangyodon/iu],['キキララ',/リトルツインスターズ|キキララ|little\s*twin\s*stars/iu],['タキシードサム',/タキシードサム|tuxedo\s*sam/iu]];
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
  const collection=collectionInfo(item,display),alias=collection.alias;
  // Retain the short exact collection title as evidence only alongside a
  // matching photo or the reviewed character-specific alias, never by itself.
  const shortNames=unique([display,item.productName,item.productInfo?.name,title].map(norm)).filter(n=>n===shortCollection);
  const images=unique([...(Array.isArray(item.images)?item.images:[]),item.image,item.thumbnail].map(photoKey));
  const urls=unique([item.url,item.sourceUrl,item.productUrl,item.amazon,item.rakuten,item.affiliateUrl,item.link,...(String(item.text||item.body||'').match(/https?:\/\/[^\s<>"'「」【】、。]+/gu)||[])].map(urlKey));
  const variants=unique((raw.match(/(?:第\s*\d+\s*[巻弾]|\d+\s*巻|(?:vol\.?|ver\.?)\s*\d+|限定版|特装版|(?:タイプ|種類|type)\s*[:：]\s*[a-z0-9ァ-ヶー一-龠.-]+|[a-z0-9]+\s*タイプ|新色|新カラー|改訂版|新版|増補版|電子版|(?:カラー|色|サイズ|型番)\s*[:：]\s*[a-z0-9ァ-ヶー一-龠.-]+|(?:ピンク|ブルー|レッド|ホワイト|ブラック|グリーン|イエロー|パープル)(?:系|色|ver\.))/giu)||[]).map(norm)).sort();
  const brands=unique((raw.match(makers)||[]).map(norm));
  return {names,alias,collection,shortNames,images,urls,variants,brands,body:norm(body)};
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
 function conflict(a,b){
  for(const ns of ['asin:','rakuten:']){
   const aa=a.urls.filter(x=>x.startsWith(ns)),bb=b.urls.filter(x=>x.startsWith(ns));
   if(aa.length&&bb.length&&!overlap(aa,bb))return true;
  }
  return false;
 }
 function same(a,b){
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
 const keys=id=>[...id.names.map(x=>'name:'+x),...id.shortNames.map(x=>'short-name:'+x),...id.images.map(x=>'image:'+x),...id.urls.map(x=>'url:'+x),...(id.alias?['alias:'+id.alias]:[])];
 const api={identity,same,compatible,collectionMatch,collectionLabel,group,stats,photoKey,urlKey,keys};root.sphProductGroup=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
