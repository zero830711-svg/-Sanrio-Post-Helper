const test=require('node:test');
const assert=require('node:assert/strict');
const update=require('../scripts/news-flash.cjs');
const now=Date.parse('2026-12-15T17:00:00Z');
const ip4={source:'IP4',title:'サンリオキャラクターズ カップケーキマスコットライト',url:'https://www.ip4.co.jp/cupsuletoy/2026-12-sanrio-cupcakelight/',date:'',schedule:'2026年12月'};

test('IP4 silently baselines on rollout without resetting existing sources',()=>{
 const previous=update({}, {'サンリオ公式':[{title:'前回',url:'https://www.sanrio.co.jp/news/old/'}]},now);
 const next=update(previous,{'サンリオ公式':[{title:'今回',url:'https://www.sanrio.co.jp/news/new/',date:'2026-12-16'}],IP4:[ip4]},now+1);
 assert.equal(next.sourceCount,9);
 assert.deepEqual(next.active,['サンリオ公式','IP4']);
 assert.equal(next.seen.IP4.length,1);
 assert.deepEqual(next.rows.map(x=>x.title),['今回']);
 assert.equal(next.rows[0].date,'2026-12-16');
});

test('IP4 reports new capsules once with the original month, not a day inferred from detection',()=>{
 const previous=update({}, {IP4:[]},now);
 const current=update(previous,{IP4:[ip4,ip4]},now+1);
 assert.deepEqual(current.rows,[{...ip4,category:'カプセルトイ',at:now+1,pushUntil:now+3600001}]);
 const outage=update(current,{},now+2);
 assert.equal(outage.seen.IP4.length,1);
 assert.deepEqual(update(outage,{IP4:[ip4]},now+3).rows,current.rows);
 assert.deepEqual(update(current,{IP4:[ip4]},now+86400001).rows,[]);
});

const HOUR=3600000;
const press=(label,date)=>({title:label,url:'https://prtimes.jp/main/html/rd/p/'+label+'.html',date});
const official=(label,date)=>({title:label,url:'https://www.sanrio.co.jp/news/'+label+'/',date});
test('stale articles from the December 15 backlog stay visible but are not pushed',()=>{
 const detected=Date.parse('2026-12-16T01:53:34+09:00');
 const morning=press('old-press','2026-12-15T09:10:00+0900');
 const yesterday=official('yesterday','2026/12/15');
 const old=official('older','2026/12/03');
 const recent=press('fresh-press','2026-12-16T01:43:34+0900');
 const previous=update({}, {'PR TIMES':[press('seen','')],'サンリオ公式':[official('seen','')]},detected-17*HOUR);
 const result=update(previous,{'PR TIMES':[morning,recent],'サンリオ公式':[yesterday,old]},detected);
 assert.equal(result.rows.length,4);
 assert.deepEqual(result.rows.filter(row=>row.pushUntil).map(row=>[row.title,row.pushUntil]),[[recent.title,detected+50*60000]]);
});

test('date-only publication uses JST day bounds, not an invented clock time',()=>{
 const detected=Date.parse('2026-12-16T00:15:00+09:00');
 const yesterday=official('yesterday','2026/12/15');
 const today=official('today','2026/12/16');
 const old=official('older','2026/12/14');
 const future=official('future','2026/12/17');
 const previous=update({}, {'サンリオ公式':[official('seen','')]},detected-5*60000);
 const result=update(previous,{'サンリオ公式':[yesterday,today,old,future]},detected);
 assert.deepEqual(result.rows.filter(row=>row.pushUntil).map(row=>[row.title,row.pushUntil]),[
  [yesterday.title,Date.parse('2026-12-16T01:00:00+09:00')-1],[today.title,detected+HOUR]
 ]);
});

test('migration and source-specific recovery never promote legacy or undated backlog',()=>{
 const legacy={seen:{IP4:[]},checked:now-1000,rows:[{title:'old',at:now-1000,url:'https://example.com/old'}]};
 const first=update(legacy,{IP4:[ip4]},now);
 assert.ok(first.rows.every(row=>!row.pushUntil));
 assert.equal(first.sourceChecked.IP4,now);
 const second=update(first,{'PR TIMES':[press('seen','')]},now+HOUR);
 const newIP4={...ip4,url:'https://www.ip4.co.jp/cupsuletoy/new/'};
 const recovery=update(second,{IP4:[ip4,newIP4]},now+HOUR+1000);
 assert.ok(recovery.rows.every(row=>!row.pushUntil));
 const resumed=update(recovery,{IP4:[ip4,newIP4,{...newIP4,url:'https://www.ip4.co.jp/cupsuletoy/later/'}]},now+HOUR+2000);
 assert.equal(resumed.rows.filter(row=>row.pushUntil).length,1);
});

test('partial feed success does not reset the per-source recovery clock',()=>{
 const first=update({}, {IP4:[ip4]},now);
 const partial=update(first, {IP4:[{...ip4,url:ip4.url+'partial/'}]},now+5000,new Set());
 assert.equal(partial.sourceChecked.IP4,now);
 assert.ok(partial.rows.every(row=>!row.pushUntil));
});
