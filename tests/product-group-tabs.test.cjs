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
