const test=require('node:test'),assert=require('node:assert/strict');
const pg=require('../product-group.js');
const a={id:'1',title:'ポムポムプリン マスコットコレクション',text:'ポムポムプリンの「マスコットコレクション」',images:['https://pbs.twimg.com/media/aaa.jpg?name=small'],amazon:'https://link.amazon/aaa',urlClicks:2781,impressions:111687};
const b={id:'2',title:'再入荷のお知らせ',productName:'ポムポムプリン マスコットコレクション',text:'ポムポムプリン マスコットコレクション が再入荷',images:['https://pbs.twimg.com/media/aaa.png?name=large'],rakuten:'https://a.r10.to/bbb',urlClicks:1950,impressions:130872};
const same=(x,y)=>pg.same(pg.identity(x,x.productName||x.title),pg.identity(y,y.productName||y.title));
test('reported mascot series groups with distinct captions and affiliate links; weighted CTR',()=>{
 assert.equal(same(a,b),true);const stats=pg.stats([a,b]);assert.equal(stats.clicks,4731);assert.equal(stats.count,2);assert.equal(stats.ctr.toFixed(2),'1.95');
 assert.equal(pg.stats([a,b,{...a,urlClicks:2781}]).count,2);
 assert.equal(pg.stats([a,b,{id:'3',urlClicks:1}]).ctr,null);
});
test('different versions, manufacturers, exact SKU conflicts and unrelated search URLs do not merge',()=>{
 assert.equal(same(a,{...b,text:b.text+' 限定版'}),false);
 assert.equal(same({...a,text:a.text+' バンダイ'},{...b,text:b.text+' リーメント'}),false);
 assert.equal(same({...a,amazon:'https://www.amazon.co.jp/dp/B012345678/'},{...b,amazon:'https://www.amazon.co.jp/dp/B012345679/'}),false);
 assert.equal(same({title:'ポムポムプリン ぬいぐるみ',link:'https://www.amazon.co.jp/s?k=プリン'},{title:'ポムポムプリン ぬいぐるみ',link:'https://www.amazon.co.jp/s?k=プリン'}),false);
});
test('common grouping keeps every original and does not chain through a bridge',()=>{
 const x={title:'商品名テストマスコット',image:'https://pbs.twimg.com/media/x.jpg'};
 const y={...x,image:'https://pbs.twimg.com/media/x.jpg',images:['https://pbs.twimg.com/media/y.jpg']};
 const z={...x,image:'https://pbs.twimg.com/media/y.jpg'};
 const groups=pg.group([x,y,z],i=>pg.identity(i,i.title));
 assert.deepEqual(groups,[[x,y],[z]]);
});

test('generic archived heading with character in a hashtag or separate line identifies reviewed collection',()=>{
 const x={id:'x',title:'おすすめグッズ',text:'💛「マスコットコレクション」\nかわいいラインナップ！\n#ポムポムプリン',images:['https://example.com/media/first.jpg']};
 const y={id:'y',title:'再入荷のお知らせ',text:'ポムポムプリン💛\n「マスコットコレクション」\n#サンリオ',images:['https://example.com/media/second.jpg']};
 const a=pg.identity(x,'マスコットコレクション'),b=pg.identity(y,'マスコットコレクション');
 assert.equal(pg.same(a,b),true);
 assert.equal(pg.same(a,pg.identity({...y,text:y.text.replace('ポムポムプリン','クロミ')},'マスコットコレクション')),false);
 assert.equal(pg.same(a,pg.identity({...y,text:y.text+' 第2弾'},'マスコットコレクション')),false);
});
test('same generic collection heading and identical image can match despite different shop links; keep distinct characters',()=>{
 const title='マスコットコレクション',image='https://pbs.twimg.com/media/collection.jpg';
 const x={title,text:'「マスコットコレクション」 ポムポムプリン',image,amazon:'https://www.amazon.co.jp/dp/B012345678/'};
 const y={title,text:'「マスコットコレクション」 ポムポムプリン',image:image+'?name=large',amazon:'https://www.amazon.co.jp/dp/B012345679/'};
 assert.equal(pg.same(pg.identity(x,title),pg.identity(y,title)),true);
 assert.equal(pg.same(pg.identity(x,title),pg.identity({...y,text:y.text.replace('ポムポムプリン','クロミ')},title)),false);
 assert.equal(pg.same(pg.identity(x,title),pg.identity({...y,text:y.text+' 単品'},title)),false);
});

test('exact short heading and identical complete photo set can group even if character context is absent',()=>{
 const title='マスコットコレクション', image='https://pbs.twimg.com/media/generic.jpg';
 const x={title,image,amazon:'https://www.amazon.co.jp/dp/B012345678/'};
 const y={title,image:image+'?name=large',amazon:'https://www.amazon.co.jp/dp/B012345679/'};
 assert.equal(pg.same(pg.identity(x,title),pg.identity(y,title)),true);
 assert.equal(pg.same(pg.identity(x,title),pg.identity({...y,image:'https://pbs.twimg.com/media/different.jpg'},title)),false);
 assert.equal(pg.same(pg.identity(x,title),pg.identity({...y,images:['https://pbs.twimg.com/media/different.jpg']},title)),false);
});

test('same unordered four-photo collection and different captions/SKUs match across any product',()=>{
 const photos=['a','b','c','d'].map(x=>'https://pbs.twimg.com/media/'+x+'.jpg');
 const a={title:'『はぴだんぶい』 × 『PEZ（ペッツ）』 × 『ear PAPILLONNER』',text:'3ブランドのコラボ情報',images:photos,amazon:'https://www.amazon.co.jp/dp/B012345678/'};
 const b={title:'はぴだんぶい×PEZ×ear PAPILLONNERのトリプルコラボ',text:'かわいいアイテムが登場',images:[photos[0],photos[1],photos[3],photos[2]],amazon:'https://www.amazon.co.jp/dp/B012345679/'};
 assert.equal(same(a,b),true);
 assert.equal(same(a,{...b,images:[...photos.slice(0,3),'https://pbs.twimg.com/media/unrelated.jpg']}),false);
 assert.equal(same(a,{...b,text:b.text+' 第2弾'}),false);
 assert.equal(same(a,{...b,text:b.text+' 単品'}),false);
});
test('generic multi-product overview with shared complete photos can match without a hand-written product alias',()=>{
 const images=['e','f','g'].map(x=>'https://pbs.twimg.com/media/'+x+'.jpg');
 const x={title:'コラボ商品情報',text:'人気グッズの紹介',images,amazon:'https://www.amazon.co.jp/dp/B012345678/'};
 const y={title:'キャラクターの新作紹介',text:'コレクションをチェック',images:[...images].reverse(),amazon:'https://www.amazon.co.jp/dp/B012345679/'};
 assert.equal(same(x,y),true);
 assert.equal(same({...x,title:'キティのポーチ'},{...y,title:'クロミのバッグ'}),false);
});

test('whole lineup labels are not variant conflicts, but edition, individual color, dates and JAN still are',()=>{
 const images=['v1','v2','v3'].map(x=>'https://pbs.twimg.com/media/'+x+'.jpg');
 const x={title:'はぴだんぶい×PEZ×ear PAPILLONNER',text:'種類：全3種\nカラー：ブルー、黒、白',images};
 const y={title:'はぴだんぶい×PEZ×ear PAPILLONNERのトリプルコラボ',text:'商品紹介',images:images.slice().reverse()};
 assert.equal(same(x,y),true);
 assert.equal(same({...x,text:'カラー：ブルー'},{...y,text:'カラー：ブラック'}),false);
 assert.equal(same({...x,text:'2026/12/28発売'},{...y,text:'2027/1/20発売'}),false);
 assert.equal(same({...x,jan:'1234567890128'},{...y,jan:'1234567890135'}),false);
});
test('reuploaded photos with changed URLs are compared in a bounded scan; all four must match',async()=>{
 const photos=['a','b','c','d'].map(x=>'https://one.example/reupload/'+x+'.jpg');
 const moved=['a','b','d','c'].map(x=>'https://two.example/reupload/'+x+'.jpg');
 const title='はぴだんぶい×PEZ×ear PAPILLONNERのトリプルコラボ';
 const x={title,images:photos,amazon:'https://www.amazon.co.jp/dp/B012345678/'};
 const y={title,images:moved,amazon:'https://www.amazon.co.jp/dp/B012345679/'};
 const identify=x=>pg.identity(x,x.title);
 const fingerprint=(label,offset=0)=>{const pixels=new Uint8ClampedArray(pg.sampleSize*pg.sampleSize*4);const code=label.charCodeAt(0)-97;
  for(let i=0;i<pixels.length;i+=4){const col=(i/4)%pg.sampleSize,row=Math.floor(i/4/pg.sampleSize);const v=((Math.floor(col/(2+code))+Math.floor(row/(2+code)))%2?200:40)+offset;pixels.set([v,(v+code*33)%256,v,255],i);}
  return {aspect:1,pixels};};
 let requests=0;const loader=async src=>{requests++;return fingerprint(src.match(/([a-z])\.jpg$/)[1],src.includes('two')?2:0);};
 assert.equal(same(x,y),false);
 assert.equal(await pg.prepareVisualMatches([x,y],identify,loader),true);
 assert.equal(requests,8);assert.equal(same(x,y),true);
 assert.equal(await pg.prepareVisualMatches([x,y],identify,loader),false);
 assert.equal(requests,8);
 const z={...y,images:[...moved.slice(0,3),'https://three.example/reupload/z.jpg']};
 assert.equal(await pg.prepareVisualMatches([x,z],identify,async()=>fingerprint('a')),false);
 assert.equal(same(x,z),false);
 const plain={aspect:1,pixels:new Uint8ClampedArray(pg.sampleSize*pg.sampleSize*4).fill(150)};
 assert.equal(pg.sameFingerprint(plain,plain),false);
});
