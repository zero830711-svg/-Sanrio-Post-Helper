const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const pg=require('../product-group.js'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const title='ポムポムプリン マスコットコレクション',image='https://pbs.twimg.com/media/purin.jpg';
const a={id:'a',title,text:title+' が登場',images:[image],amazon:'https://link.amazon/a',urlClicks:2781,impressions:111687};
const b={id:'b',title,text:title+' が再入荷',images:[image+'?name=large'],rakuten:'https://a.r10.to/b',urlClicks:1950,impressions:130872};
const other={...b,id:'c',text:title+' 限定版'};
const ctx={sphProductGroup:pg,canonicalPostKey:x=>'id:'+x.id,separatedProductIds:new Set(),revenueProductIds:()=>[],todayOps:{title:x=>x.title,productName:x=>({name:x.title,precise:true})},mediaArray:x=>x||[],todayAffiliateLinks:x=>[x.amazon,x.rakuten].filter(Boolean).map(url=>({url,kind:'amazon'})),URL,Map,Set};
test('today actual archive grouping and original preservation',()=>{
 const app=read('app.js'),source=app.slice(app.indexOf('function todayProductVariants('),app.indexOf('function compareTodayPosts('));
 const c=vm.createContext({...ctx});vm.runInContext(source,c);
 const result=c.groupTodayPosts([a,b,other]);assert.equal(result.length,2);assert.equal(result[0].length,2);assert.equal(result[0][0],a);assert.equal(result[0][1],b);assert.equal(pg.stats(result[0]).clicks,4731);assert.equal(c.todayHistoryStats(result[0]),' ・ 合計4,731クリック');
 c.separatedProductIds.add(b.id);assert.equal(c.groupTodayPosts([a,b]).length,2);
});
test('queue actual draft grouping preserves original open callbacks',()=>{
 const source=read('post-queue.js'),c=vm.createContext({...ctx});
 vm.runInContext(source.slice(source.indexOf(' function draftGroups('),source.indexOf(' function renderDrafts(')),c);
 const x={...a,image,body:a.text,open:()=>1},y={...b,image,body:b.text,open:()=>2};
 const groups=c.draftGroups([x,y,other]);assert.equal(groups.length,2);assert.equal(groups[0][1].open(),2);assert.equal(groups[0][0].open(),1);
});
test('recall actual merge keeps different dates and variant rows separate and retains archive snapshots',()=>{
 const code=read('recall.js'),c=vm.createContext({...ctx,state:{drafts:{}},launchKinds:['発売','登場','展開開始'],family:r=>r.kind==='発売'?'launch':r.kind,exactTitle:t=>t,keyUrl:v=>v});
 vm.runInContext(code.slice(code.indexOf(' function mergeCandidates('),code.indexOf(' function priority(')),c);
 const row=(x,day='2026-12-28',source='公式')=>({id:x.id,title:x.title,link:'https://example.com/product/'+x.id,date:day,phase:'本日',kind:'発売',source,image,item:{...x,recallArchive:{posts:[x],links:[]}}});
 const result=c.mergeCandidates([row(a),row(b,'2026-12-28','店舗'),row(other,'2026-12-29')]);
 assert.equal(result.length,2);assert.equal(result[0].originals.length,2);assert.equal(result[0].item.recallArchive.clicks,4731);assert.equal(result[0].item.recallArchive.ctr.toFixed(2),'1.95');assert.equal(result[0].originals[1].item.id,'b');
});

test('reported screenshot: real title parser, abbreviated heading, different archive filenames and retailer IDs',()=>{
 const app=read('app.js'),ops=read('today-ops.js');
 const c=vm.createContext({...ctx,separatedProductIds:new Set(),revenueProductIds:x=>x.productIds||[],singleCandidateCharacter:()=>''});
 // Use real productName/title extraction, not a stub that hands the grouping code a full name.
 vm.runInContext(ops.slice(ops.indexOf(' const cleanName='),ops.indexOf(' function weighted('))+'\nthis.todayOps={title,productName};',c);
 vm.runInContext(app.slice(app.indexOf('function todayProductVariants('),app.indexOf('function compareTodayPosts(')),c);
 const x={...a,title:'再入荷情報',text:'🎀「マスコットコレクション」\n可愛いデザインのラインナップ\n#ポムポムプリン',images:['https://example.com/media/1/first.jpg'],productIds:['asin:B012345678'],amazon:'https://www.amazon.co.jp/dp/B012345678/'};
 const y={...b,title:'商品紹介',text:'ポムポムプリン💛\n「マスコットコレクション」\n#サンリオ',images:['https://example.com/media/2/second.jpg'],productIds:['asin:B012345679','asin:B012345670'],amazon:'https://www.amazon.co.jp/dp/B012345679/'};
 assert.equal(c.todayOps.productName(x).name,'マスコットコレクション');
 assert.equal(c.todayOps.productName(y).name,'マスコットコレクション');
 const groups=c.groupTodayPosts([x,y]);
 assert.equal(groups.length,1);assert.equal(groups[0].length,2);
 assert.equal(pg.stats(groups[0]).clicks,4731);assert.equal(pg.stats(groups[0]).ctr.toFixed(2),'1.95');
 assert.equal(groups[0][0],x);assert.equal(groups[0][1],y);
 for(const other of [{...y,text:y.text.replace('ポムポムプリン','クロミ')},{...y,text:y.text+' 第2弾'},{...y,text:y.text+' 単品'}])assert.equal(c.groupTodayPosts([x,other]).length,2);
 assert.equal(c.groupTodayPosts([{...x,productIds:['gtin:1234567890128']},{...y,productIds:['gtin:1234567890135']}]).length,2);
 c.separatedProductIds.add(y.id);assert.equal(c.groupTodayPosts([x,y]).length,2);c.separatedProductIds.delete(y.id);
});

test('screenshot: PEZ collaboration groups 3 original posts with distinct retailer IDs and reordered media',()=>{
 const app=read('app.js'),ops=read('today-ops.js');
 const c=vm.createContext({...ctx,separatedProductIds:new Set(),revenueProductIds:x=>x.productIds||[],singleCandidateCharacter:()=>''});
 vm.runInContext(ops.slice(ops.indexOf(' const cleanName='),ops.indexOf(' function weighted('))+'\nthis.todayOps={title,productName};',c);
 vm.runInContext(app.slice(app.indexOf('function todayProductVariants('),app.indexOf('function compareTodayPosts(')),c);
 const photos=['a','b','c','d'].map(x=>'https://pbs.twimg.com/media/'+x+'.jpg');
 const x={id:'pez-1',title:'『はぴだんぶい』 × 『PEZ（ペッツ）』 × 『ear PAPILLONNER』',text:'トリプルコラボ',images:photos,productIds:['asin:B012345678','asin:B012345670'],urlClicks:500,impressions:40000};
 const history={...x,id:'pez-2',images:[photos[0]],productIds:['asin:B012345678'],urlClicks:77,impressions:5000};
 const y={id:'pez-3',title:'はぴだんぶい×PEZ×ear PAPILLONNERのトリプルコラボ',text:'バッグなどのアイテムが登場',images:[photos[0],photos[1],photos[3],photos[2]],productIds:['asin:B012345679'],urlClicks:549,impressions:40368};
 for(const order of [[x,history,y],[x,y,history],[y,x,history],[y,history,x],[history,x,y],[history,y,x]]){
  const rows=c.groupTodayPosts(order);assert.equal(rows.length,1);assert.equal(rows[0].length,3);assert.equal(pg.stats(rows[0]).clicks,1126);
 }
 assert.equal(c.groupTodayPosts([x,{...y,productIds:['gtin:1234567890135']},{...x,id:'other',productIds:['gtin:1234567890128'],text:x.text+' 第2弾'}]).length,2);
 c.separatedProductIds.add(y.id);assert.equal(c.groupTodayPosts([x,history,y]).length,2);
});

test('same photo-set rule also applies to queued drafts and same-day recall; different dates stay separate',()=>{
 const photos=['h','i','j','k'].map(x=>'https://pbs.twimg.com/media/'+x+'.jpg');
 const x={id:'p1',title:'『はぴだんぶい』 × 『PEZ（ペッツ）』 × 『ear PAPILLONNER』',images:photos,amazon:'https://www.amazon.co.jp/dp/B012345678/',urlClicks:577,impressions:40000};
 const y={id:'p2',title:'はぴだんぶい×PEZ×ear PAPILLONNERのトリプルコラボ',images:[...photos].reverse(),amazon:'https://www.amazon.co.jp/dp/B012345679/',urlClicks:549,impressions:40368};
 const code=read('post-queue.js'),c=vm.createContext({...ctx});
 vm.runInContext(code.slice(code.indexOf(' function draftGroups('),code.indexOf(' function renderDrafts(')),c);
 const drafts=c.draftGroups([{...x,open:()=>1},{...y,open:()=>2}]);assert.equal(drafts.length,1);assert.equal(drafts[0][0].open(),1);assert.equal(drafts[0][1].open(),2);
 const recall=read('recall.js'),r=vm.createContext({...ctx,state:{drafts:{}},launchKinds:['発売','登場','展開開始'],family:r=>r.kind==='発売'?'launch':r.kind,exactTitle:t=>t,keyUrl:v=>v});
 vm.runInContext(recall.slice(recall.indexOf(' function mergeCandidates('),recall.indexOf(' function priority(')),r);
 const row=(x,day='2026-12-28')=>({id:x.id,title:x.title,link:'https://example.com/product/'+x.id,date:day,phase:'本日',kind:'発売',source:'公式',image:x.images[0],item:{...x,recallArchive:{posts:[x],links:[]}}});
 const groups=r.mergeCandidates([row(x),row(y),row({...y,id:'third'},'2026-12-29')]);
 assert.equal(groups.length,2);assert.equal(groups[0].originals.length,2);assert.equal(groups[0].item.recallArchive.clicks,1126);
});

test('offline PEZ collaboration groups 3 original posts with distinct retailer IDs and reordered media',()=>{
 const app=read('app.js'),ops=read('today-ops.js');
 const c=vm.createContext({...ctx,separatedProductIds:new Set(),revenueProductIds:x=>x.productIds||[],singleCandidateCharacter:()=>''});
 vm.runInContext(ops.slice(ops.indexOf(' const cleanName='),ops.indexOf(' function weighted('))+'\nthis.todayOps={title,productName};',c);
 vm.runInContext(app.slice(app.indexOf('function todayProductVariants('),app.indexOf('function compareTodayPosts(')),c);
 const photos=['a','b','c','d'].map(x=>'https://pbs.twimg.com/media/'+x+'.jpg');
 const x={id:'pez-1',title:'『はぴだんぶい』 × 『PEZ（ペッツ）』 × 『ear PAPILLONNER』',text:'トリプルコラボ',images:photos,productIds:['asin:B012345678','asin:B012345670'],urlClicks:500,impressions:40000};
 const history={...x,id:'pez-2',images:[photos[0]],productIds:['asin:B012345678'],urlClicks:77,impressions:5000};
 const y={id:'pez-3',title:'はぴだんぶい×PEZ×ear PAPILLONNERのトリプルコラボ',text:'バッグなどのアイテムが登場',images:[photos[0],photos[1],photos[3],photos[2]].map(u=>u.replace('/media/','/media/reposted-')),productIds:['asin:B012345679'],urlClicks:549,impressions:40368};
 for(const order of [[x,history,y],[x,y,history],[y,x,history],[y,history,x],[history,x,y],[history,y,x]]){
  const rows=c.groupTodayPosts(order);assert.equal(rows.length,1);assert.equal(rows[0].length,3);assert.equal(pg.stats(rows[0]).clicks,1126);
 }
 assert.equal(c.groupTodayPosts([x,{...y,productIds:['gtin:1234567890135']},{...x,id:'other',productIds:['gtin:1234567890128'],text:x.text+' 第2弾'}]).length,2);
 c.separatedProductIds.add(y.id);assert.equal(c.groupTodayPosts([x,history,y]).length,2);
});
test('today final cards compare displayed four photos across independent groups and refill',()=>{
 const app=read('app.js'),c=vm.createContext({...ctx,separatedProductIds:new Set()});
 vm.runInContext(app.slice(app.indexOf('function todayProductVariants('),app.indexOf('function compareTodayPosts(')),c);
 const pics=['a','b','c','d','e'].map(k=>'https://pbs.twimg.com/media/'+k+'.jpg');
 const first={id:'x',title:'『はぴだんぶい』 × 『PEZ（ペッツ）』 × 『ear PAPILLONNER』',images:pics,urlClicks:500};
 const third={id:'z',title:'はぴだんぶい×PEZ×ear PAPILLONNERのトリプルコラボアイテムが登場',images:['a','b','d','c'].map(k=>'https://pbs.twimg.com/media/new-'+k+'.jpg'),urlClicks:549};
 const rows=[first,{id:'h',title:'サンリオ×HORI',images:[]},third,{id:'p',title:'プリン',images:[]}];
 const groups=new Map([['x',[first,{...first,id:'y',urlClicks:77}]],['z',[third]]]);
 const result=c.distinctTodayCards(rows,groups,x=>x.images.slice(0,4));
 assert.equal(result.length,3);assert.equal(result[1].id,'h');assert.equal(pg.stats(groups.get('x')).clicks,1126);
 for(const text of ['単品','第2弾'])assert.equal(c.distinctTodayCards([first,{...third,text}],new Map(),x=>x.images.slice(0,4)).length,2);
 c.separatedProductIds.add('z');assert.equal(c.distinctTodayCards(rows,new Map(),x=>x.images.slice(0,4)).length,4);
});

test('PEZ overview presentation folds independent product groups without changing identities or original media',()=>{
 const app=read('app.js'),ops=read('today-ops.js');
 const c=vm.createContext({...ctx,separatedProductIds:new Set(),revenueProductIds:x=>x.productIds||[],singleCandidateCharacter:()=>''});
 vm.runInContext(ops.slice(ops.indexOf(' const cleanName='),ops.indexOf(' function weighted('))+'\nthis.todayOps={title,productName};',c);
 vm.runInContext(app.slice(app.indexOf('function todayProductVariants('),app.indexOf('function compareTodayPosts(')),c);
 const imgs=['a','b','c','d','e'].map(k=>'https://pbs.twimg.com/media/'+k+'.jpg');
 const a={id:'overview1',title:'『はぴだんぶい』 × 『PEZ（ペッツ）』 × 『ear PAPILLONNER』',text:'コラボ商品をご紹介。サイズ：A',images:imgs,productIds:['asin:B012345678'],amazon:'https://amzn.to/old-a',urlClicks:500,impressions:40000};
 const h={...a,id:'history',images:[imgs[0]],urlClicks:77,impressions:7000};
 const b={id:'overview2',title:'はぴだんぶい×PEZ×ear PAPILLONNERのトリプルコラボアイテムが登場',text:'コラボ商品。サイズ：B',images:['a','b','d','c'].map(k=>'https://pbs.twimg.com/media/new-'+k+'.jpg'),productIds:['asin:B012345679'],amazon:'https://amzn.to/old-b',urlClicks:549,impressions:40368};
 const groups=new Map([[a.id,[a,h]],[b.id,[b]]]);
 assert.equal(c.groupTodayPosts([a,b]).length,2);
 const result=c.collapseTodaySeries([a,b],groups);
 assert.equal(result.rows.length,1);
 assert.equal(pg.stats(result.seriesById.get(a.id)).clicks,1126);
 assert.equal(groups.get(a.id).length,2);
 assert.equal(groups.get(b.id)[0].amazon,'https://amzn.to/old-b');
 assert.equal(groups.get(b.id)[0].images.length,4);
 const distinct={...b,text:b.text+' 第2弾'};
 assert.equal(c.collapseTodaySeries([a,distinct],new Map([[a.id,[a]],[distinct.id,[distinct]]])).rows.length,2);
 c.separatedProductIds.add(b.id);
 assert.equal(c.collapseTodaySeries([a,b],groups).rows.length,2);
});
