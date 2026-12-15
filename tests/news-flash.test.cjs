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
 assert.deepEqual(current.rows,[{...ip4,category:'カプセルトイ',at:now+1}]);
 const outage=update(current,{},now+2);
 assert.equal(outage.seen.IP4.length,1);
 assert.deepEqual(update(outage,{IP4:[ip4]},now+3).rows,current.rows);
 assert.deepEqual(update(current,{IP4:[ip4]},now+86400001).rows,[]);
});
