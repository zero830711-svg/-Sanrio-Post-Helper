/* Today only. Deterministic angles from official/cached titles; no requests and no AI. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.surprisePicks=api;
})(globalThis,()=>{
 'use strict';
 const rare=/マシュマロみたいなふわふわにゃんこ|ウィッシュミーメル|マイスウィートピアノ|ニャニィニュニェニョン|チャーミーキティ|シュガーバニーズ|チャーミー\s*キティ|あひるのペックル|ウサハナ|チョコキャット|マロンクリーム|おさるのもんきち|コロコロクリリン|みんなのたあ坊|ゴロピカドン|KIRIMIちゃん\.?|はなまるおばけ/i;
 const sanrio=/サンリオ(?:キャラクターズ)?|Sanrio(?:\s+characters)?|ハローキティ|マイメロディ|クロミ|シナモロール|ポムポムプリン|ポチャッコ|ハンギョドン|けろけろけろっぴ|バッドばつ丸|タキシードサム|リトルツインスターズ|こぎみゅん|ぐでたま/i;
 const crossover=/東海道新幹線|新幹線|日本郵便|郵便局|JR(?:東日本|東海|西日本|九州)|ゴジラ|初音ミク|クレヨンしんちゃん|ちいかわ|ドムドムハンバーガー|森永ラムネ|ピュレグミ|クッピーラムネ|かえるのピクルス|パペットスンスン/i;
 const practical=[
  /調味料(?:入れ|ボトル)|ホットサンドメーカー|中華まん(?:ケース|蒸し器)|メジャーマグ|計量マグ|耐熱ボード/,
  /卓上加湿器|フードウォーマー|ミニ炊飯器|電気ケトル|温湿度計|ワイヤレス充電(?:器|スタンド)|コネクタチャーム|モバイルバッテリー/,
  /防災(?:ポーチ|セット)|セーフティガジェットポーチ|自転車(?:ベル|ライト)|目覚まし時計|キッチンタイマー|印鑑ケース|ぬい撮り(?:ポーチ|スタンド)|トレカ(?:収納|ケース)|寿司湯呑(?:み)?/,
 ];
 const jst=stamp=>new Date(stamp+9*3600000).toISOString().slice(0,10);
 const clean=v=>String(v||'').normalize('NFKC').replace(/\s+/g,' ').trim();
 const product=/グッズ|アイテム|マスコット|ぬいぐるみ|チャーム|ポーチ|フィギュア|ケース|キーホルダー|アクリル|ステッカー|ワッペン|バッグ|シャツ|ボールペン|雑貨|クッション|ソックス|焼き菓子|カプセルトイ|スクイーズ|アクスタ|シュシュ|シール|カレンダー|シャンプー|リップ|玩具|キャニスター/;
 const older=/再入荷|再販(?:売)?|再登場|再発売|予約再開|受付再開|販売再開|すでに発売|発売延期|販売終了|回収|リコール|販売中止|発売中止|(?:【更新】|\[更新\])/;
 function localDay(value,now){
  if(!value)return '';
  const m=String(value).match(/^(\d{4})([-/])(\d{1,2})\2(\d{1,2})(.*)$/);
  if(!m)return '';
  const [,y,,month,day,tail]=m;
  const date=y+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0');
  const base=Date.parse(date+'T00:00:00Z');
  if(!Number.isFinite(base)||new Date(base).toISOString().slice(0,10)!==date)return '';
  if(!tail)return date;
  if(!/^T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.test(tail))return '';
  const real=Date.parse(date+tail+(/(?:Z|[+-]\d{2}:?\d{2})$/.test(tail)?'':'+09:00'));
  return Number.isFinite(real)&&real<=now?jst(real):'';
 }
 function angle(item){
  const title=clean(item.title),lessSeen=title.match(rare)?.[0],character=title.match(sanrio)?.[0]||lessSeen;
  if(!character||older.test(title))return null;
  const partner=title.match(crossover)?.[0];
  const form=practical.map(re=>title.match(re)?.[0]).find(Boolean);
  const hasProduct=form||product.test(title);
  const isCrossover=partner&&/(?:コラボ|共同企画|共同開発|×)/.test(title);
  if(!hasProduct)return null;
  if(isCrossover)return {score:4,reason:'「'+partner+'」との組み合わせが見出しに明記',opening:'🎀 '+character+'と'+partner+'の組み合わせ、どんなグッズ？'};
  if(form){
   const opening=/寿司湯呑/.test(form)?'🍣 お寿司屋さん気分の湯呑に、'+character+'🎀':
    /コネクタチャーム/.test(form)?'🔌 コネクタにちょこん。'+character+'のコネクタチャーム🎀':
    /中華まん/.test(form)?'🥟 肉まんのおともに、'+character+'の'+form+'🎀':
    /メジャーマグ|計量マグ/.test(form)?'🥄 量るときにも使える、'+character+'の'+form+'🎀':
    '💡 '+character+'のデザイン、'+form+'にもあるんです。';
   return {score:3,reason:'商品名から用途が伝わる「'+form+'」',opening};
  }
  if(lessSeen)return {score:2,reason:'「'+lessSeen+'」の名前が見出しに登場',opening:'🎀 '+lessSeen+'のグッズを探している人に届けたい一品。'};
  return null;
 }
 function sameId(a,b){
  const compatible=(x,y)=>x.length===1&&y.length===1&&x[0]===y[0];
  for(const prefix of ['jan:','asin:','rakuten:']){
   if(compatible((a.ids||[]).filter(i=>i.startsWith(prefix)),(b.ids||[]).filter(i=>i.startsWith(prefix))))return true;
  }
  return false;
 }
 function choose(entries,now=Date.now(),sameStory=()=>false){
  const day=jst(now),selected=[];
  const same=(a,b)=>a.item.url===b.item.url||(a.urlKey&&a.urlKey===b.urlKey)||sameId(a,b)||sameStory(a.item,b.item);
  const handled=entries.filter(x=>x.handled);
  const ranked=entries.flatMap((entry,index)=>{
   if(entry.handled||!entry.eligible||!entry.item?.title||entry.item.overseas||entry.item.instagram)return [];
   const explicitlyDated=!!entry.item.date;
   // A dated old page is never made fresh just by re-reading it, unless today's exact release is confirmed.
   const fresh=localDay(entry.item.date,now)===day||entry.releaseToday===true;
   const a=fresh&&angle(entry.item);
   return a?[{...entry,...a,index,explicitlyDated}]:[];
  }).sort((a,b)=>b.score-a.score||Number(b.explicitlyDated)-Number(a.explicitlyDated)||a.index-b.index);
  for(const entry of ranked){
   if(handled.some(x=>same(entry,x))||selected.some(x=>same(entry,x)))continue;
   selected.push(entry);
   if(selected.length===3)break;
  }
  return selected;
 }
 return {choose,angle,localDay};
});
