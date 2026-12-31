const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context={window:{},document:{addEventListener(){}},Date,URL,Map,Set,WeakMap,Number,JSON,console};
vm.createContext(context);vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../today-action-insights.js'),'utf8'),context);
const a=context.window.sphActionInsights,now=Date.parse('2026-12-31T02:00:00Z'),domain='https://sanrio-fan.site',url=domain+'/stand/',post='1234567890123456789';
const meta=(latest='2026-12-29')=>({status:'ok',latest});
function data(){
 const site={domain,status:'ok',healthAt:'2026-12-31T00:00:00Z',sources:{gsc_query:meta(),gsc_page:meta(),ga4_affclick:meta()},
 periods:{7:{search:{queryObserved:7,pageObserved:7,queries:[{key:'ハンギョドン スマホスタンド',impressions:120},{key:'サンリオグッズ',impressions:500},{key:'シナモン バッグ',impressions:2}],pages:[{key:url,impressions:100}],improve:[{key:url,impressions:100,position:9}]},ga:{affiliate:{observed:4,pages:[{url,amazon:15,rakuten:null},{url:domain+'/unknown/',amazon:null,rakuten:null}]}}}},index:{entries:[{url,verdict:'FAIL',coverage:'検出 - 未登録',scan:'2026-12-30',crawl:null},{url:domain+'/old/',verdict:'PASS',scan:'2026-11-01'}]},
 ext_search:{day:'2026-12-31',data:{at:'2026-12-31T00:00:00Z',GetPageStats:{state:'ok',rows:[{day:'2026-12-29',Page:url,Impressions:40}]} }},
 bing_url_info:{day:'2026-12-31',data:{at:'2026-12-31T00:00:00Z',rows:[{url,state:'ok',crawl:'2026-12-29T00:00:00Z',isPage:true}]}}};
 return {ok:true,schema:1,sites:{sanrio:site},xSearch:{at:'2026-12-31T00:00:00Z',end:'2026-12-30',profiles:{sanrio_fan_jp:{verified:true,posts:{state:'ok',rows:[['2026-12-28','https://x.com/sanrio_fan_jp/status/'+post,1,40],['2026-12-29','https://x.com/sanrio_fan_jp/status/'+post,1,40],['2026-12-30','https://x.com/sanrio_fan_jp/status/'+post,1,40]]}}}}};
}
test('bounded evidence only, exact URL and post ID; generic/small query excluded',()=>{
 const s=a.signals(data(),now),item={title:'ハンギョドン スマホスタンド',postId:post};
 const v=a.score(item,s,url);assert.equal(v.bonus,12);assert.equal(v.reasons.length,4);
 assert.equal(a.score({title:'サンリオグッズ'},s,'https://evil.test/stand/').bonus,0);
 assert.equal(a.score({title:'シナモン バッグ'},s,domain+'/unknown/').bonus,0);
 assert.equal(a.score({title:'別商品'},s,domain+'/stand-other/').bonus,0);
});
test('stale, incomplete, thresholded, low-sample sources cannot influence ranking',()=>{
 const d=data(),s=d.sites.sanrio;s.healthAt='2026-12-01';d.xSearch.at='2026-12-01';
 assert.equal(a.score({title:'ハンギョドン スマホスタンド',postId:post},a.signals(d,now),url).bonus,0);
 const e=data();e.sites.sanrio.sources.gsc_query.thresholded=true;e.sites.sanrio.periods[7].ga.affiliate.observed=1;e.sites.sanrio.periods[7].search.pageObserved=2;e.xSearch.profiles.sanrio_fan_jp.posts.rows=e.xSearch.profiles.sanrio_fan_jp.posts.rows.slice(0,1);
 assert.equal(a.score({title:'ハンギョドン スマホスタンド',postId:post},a.signals(e,now),url).bonus,0);
});
test('Google index verdict and Bing exposure/crawl kept distinct; no invented zero',()=>{
 const s=data().sites.sanrio,rows=a.comparisons(s,'7',now);assert.equal(rows.length,1);
 assert.equal(rows[0].google,'検出 - 未登録');assert.equal(rows[0].bingImpressions,40);assert.equal(rows[0].bingCrawl,'2026-12-29');assert.equal(rows[0].opportunity,true);
 assert.equal(rows[0].googleCrawl,null);assert.equal(Object.hasOwn(rows[0],'bingIndexed'),false);
 s.ext_search.data.GetPageStats.state='http403';s.bing_url_info.data.rows[0].state='http429';
 const r=a.comparisons(s,'7',now)[0];assert.equal(r.bingImpressions,null);assert.equal(r.bingCrawl,null);assert.equal(r.opportunity,false);
});
test('one SEO suggestion per URL, exact domain only',()=>{
 const d=data();d.sites.sanrio.periods[7].search.improve.push({key:'https://evil.test/stand/',impressions:1000,position:5});
 const candidates=a.seoCandidates(d,now);assert.equal(candidates.length,1);assert.equal(candidates[0].url,url);assert.match(candidates[0].reason,/Bing/);
});
test('publication metrics only for exact URL and not double-counted with rolling metrics',()=>{
 const d=data(),s=d.sites.sanrio;
 s.periods[7].ga.affiliate.pages[0].amazon=4;s.lifecycle={state:'ok',at:'2026-12-31T00:00:00Z',learning:[{url,search:{observed:7,matched:5,impressions:120},affiliate:{observed:5,matched:3,amazon:30,rakuten:null}}]};
 const v=a.score({title:'無関係の商品'},a.signals(d,now),url);
 assert.equal(v.bonus,7);assert.match(v.reasons[0],/公開後7日/);
 assert.equal(a.score({title:'無関係の商品'},a.signals(d,now),domain+'/other/').bonus,0);
 s.lifecycle.learning[0].affiliate.matched=1;s.lifecycle.learning[0].search.matched=1;
 assert.equal(a.signals(d,now).life.size,0);
});
test('SEO queue respects actual modification warmup and known trial',()=>{
 const d=data(),s=d.sites.sanrio;s.lifecycle={state:'ok',at:'2026-12-31T00:00:00Z',recentUpdates:[url]};
 s.index.entries.push({url:domain+'/older/',published:'2026-10-01',coverage:'Google に認識されていません',scan:'2026-12-30',verdict:'NEUTRAL',sitemapReported:false});
 s.index.entries.push({url:domain+'/sanrio-nui-bags/',published:'2026-09-01',coverage:'検出 - インデックス未登録',scan:'2026-12-30',verdict:'NEUTRAL'});
 const q=a.seoQueue(d,now);
 assert.equal(q.ready.length,1);assert.match(q.ready[0].reason,/公開[0-9]+日/);
 assert.equal(q.hold.length,2);assert.ok(q.hold.some(v=>v.url===url));
});
test('themes require available exact product, duplicates and expired offers rejected',()=>{
 const mk=(id,keys,x={})=>({id,title:'ハンギョドン スマホスタンド',available:true,photos:true,hasLink:true,productKeys:keys,open(){},...x});
 const rows=[mk('a',['asin:A']),mk('duplicate',['asin:A']),mk('article-only',['article:'+url]),mk('b',['gtin:B']),mk('expired',['asin:C'],{expires:now-1}),mk('sold',['asin:D'],{available:false})];
 const t=a.demandThemes(rows,a.signals(data(),now).terms,now);
 assert.equal(t.length,1);assert.deepEqual(Array.from(t[0].products,r=>r.id),['a','b']);
});
