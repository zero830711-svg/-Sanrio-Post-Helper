const {test}=require('node:test');
const assert=require('node:assert/strict');
const lib=require('../instagram-import.js');
function mem(){const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,v)};}
test('iPhone shared URL is normalized and tracking removed',()=>{
 const p=lib.parsePost('見てね https://www.instagram.com/sanrio_ec_official/p/DgPM6d1k8mj/?igsh=abc');
 assert.equal(p.url,'https://www.instagram.com/p/DgPM6d1k8mj/');
 assert.equal(lib.parsePost('https://instagram.com/reels/ABc123_ef/?utm_source=test').url,'https://www.instagram.com/reel/ABc123_ef/');
});
test('reject profile, private redirect, spoofing, HTTP and multiple links',()=>{
 for(const s of ['https://www.instagram.com/fansanrio_jp/','https://www.instagram.com/share/AbCd1234','https://www.instagram.com.evil.com/p/AbCd1234/','https://www.instagram.com@evil.com/p/AbCd1234/','http://instagram.com/p/AbCd1234/','https://instagram.com/p/AbCd1234/ https://instagram.com/p/QrSt5678/'])assert.throws(()=>lib.parsePost(s));
});
test('same code dedupes per account and preserves notes',()=>{
 const s=mem(),a=lib.addRecord(s,'sanrio','https://instagram.com/p/AbCd1234/?igsh=abc',1);
 assert.equal(a.duplicate,false);
 lib.updateRecord(s,a.record.id,'商品','確認済み情報');
 const b=lib.addRecord(s,'sanrio','https://www.instagram.com/p/AbCd1234/',2);
 assert.equal(b.duplicate,true);assert.equal(b.record.memo,'確認済み情報');
 assert.equal(lib.addRecord(s,'chiikawa','https://instagram.com/p/AbCd1234/',3).duplicate,false);
 assert.equal(lib.readRecords(s).length,2);
 lib.removeRecord(s,a.record.id);assert.equal(lib.readRecords(s).length,1);
});
test('API and iframe URLs only use validated original, no credentials',()=>{
 const r={account:'sanrio',url:'https://instagram.com/p/AbCd1234/?igsh=abc',title:'',memo:''};
 const api=new URL(lib.apiUrl(r));assert.equal(api.hostname,'graph.facebook.com');assert.equal(api.searchParams.get('url'),'https://www.instagram.com/p/AbCd1234/');assert.equal(api.searchParams.has('access_token'),false);
 assert.equal(lib.embedUrl(r),'https://www.instagram.com/p/AbCd1234/embed/captioned/');
 assert.match(lib.makePrompt(r),/推測しない/);
});
test('damaged or full storage is not silently overwritten',()=>{
 const s=mem();s.setItem(lib.KEY,'broken');assert.throws(()=>lib.addRecord(s,'sanrio','https://instagram.com/p/AbCd1234/'));assert.equal(s.getItem(lib.KEY),'broken');
 const t=mem();for(let i=0;i<100;i++)lib.addRecord(t,'sanrio','https://instagram.com/p/Code'+String(i).padStart(3,'0')+'/');
 assert.throws(()=>lib.addRecord(t,'sanrio','https://instagram.com/p/NewCode99/'));assert.equal(lib.readRecords(t).length,100);
});
