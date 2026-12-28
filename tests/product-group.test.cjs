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
