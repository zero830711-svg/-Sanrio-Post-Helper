const assert=require('node:assert/strict');
const {test}=require('node:test');
const {parsePost,addRecord,addAlertRecord,updateRecord,setAlertConfirmation,mountAlertPanel,readRecords,readAlertSnapshot,makePrompt}=require('../instagram-import.js');
const fixture=()=>({ok:true,schema:1,account:'sanriogiftgatehk',state:'ok',rows:[
 {url:'https://www.instagram.com/p/abcde/',alertDay:'2027-01-01',firstSeenDay:'2027-01-01',ownerVerified:false},
 {url:'https://www.instagram.com/p/abcde/',alertDay:'2027-01-01',firstSeenDay:'2027-01-01',ownerVerified:false},
 {url:'https://evil.invalid/p/abcde/',ownerVerified:false},
 {url:'https://www.instagram.com/reel/fghij/',ownerVerified:false},
 {url:'https://www.instagram.com/p/zzzzz/',ownerVerified:true}]});
test('candidate snapshot accepts only canonical unverified post URLs and deduplicates',()=>{
 const d=readAlertSnapshot(fixture());assert.equal(d.rows.length,2);assert.equal(d.rows[1].type,'reel');
 assert.throws(()=>readAlertSnapshot({...fixture(),account:'unknown'}));assert.throws(()=>readAlertSnapshot({...fixture(),state:'bad'}));
});
test('candidate import preserves memo, prevents duplicate and leaves other account separate',()=>{
 const values=new Map(),s={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const url='https://www.instagram.com/p/abcde/';
 const first=addRecord(s,'sanrio',url,123);updateRecord(s,first.record.id,'メモ','元投稿');
 addRecord(s,'chiikawa',url,456);
 const result=addAlertRecord(s,url,789);
 assert.equal(result.duplicate,true);assert.equal(result.record.memo,'元投稿');assert.equal(result.record.addedAt,123);assert.equal(result.record.alertCandidate,true);
 assert.equal(readRecords(s).length,2);assert.match(makePrompt(result.record),/投稿者が @sanriogiftgatehk/);
 assert.equal(addAlertRecord(s,url).duplicate,true);assert.equal(readRecords(s).length,2);
});
test('manual links still normalize, profile and non Instagram rejected',()=>{
 assert.equal(parsePost('https://www.instagram.com/p/abcde/?igsh=x').url,'https://www.instagram.com/p/abcde/');
 assert.throws(()=>parsePost('https://www.instagram.com/sanriogiftgatehk/'));
 assert.throws(()=>parsePost('https://instagram.com.evil.invalid/p/abcde/'));
});

test('manual confirmation requires a memo, is local, persists, and expires after change',()=>{
 const values=new Map(),s={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const {record}=addAlertRecord(s,'https://www.instagram.com/p/abcde/',123);
 assert.throws(()=>setAlertConfirmation(s,record.id,true));
 updateRecord(s,record.id,'商品名','本人の原文を確認したメモ');
 assert.equal(setAlertConfirmation(s,record.id,true).alertConfirmed,true);
 assert.equal(readRecords(s)[0].alertConfirmed,true);
 assert.equal(addAlertRecord(s,record.url).record.alertConfirmed,true);
 assert.equal(updateRecord(s,record.id,'商品名','本人の原文を確認したメモ').alertConfirmed,true);
 assert.equal(updateRecord(s,record.id,'商品名','変更メモ').alertConfirmed,false);
 assert.equal(setAlertConfirmation(s,record.id,true).alertConfirmed,true);
 assert.equal(setAlertConfirmation(s,record.id,false).alertConfirmed,false);
 const manual=addRecord(s,'sanrio','https://www.instagram.com/p/ghijk/').record;
 assert.throws(()=>setAlertConfirmation(s,manual.id,true));
});
test('one candidate panel mounts in News and Overseas with same DOM and state',()=>{
 const root={parentNode:null,rows:[1,2,3]},createMount=()=>({append(node){node.parentNode=this;}});
 const news={panel:{hidden:true},mount:createMount()},overseas={panel:{hidden:false},mount:createMount()};
 const views=[news,overseas];
 assert.equal(mountAlertPanel(root,views),overseas);
 assert.equal(root.parentNode,overseas.mount);
 overseas.panel.hidden=true;news.panel.hidden=false;
 assert.equal(mountAlertPanel(root,views),news);
 assert.equal(root.parentNode,news.mount);
 assert.deepEqual(root.rows,[1,2,3]);
 news.panel.hidden=true;assert.equal(mountAlertPanel(root,views),null);
 overseas.panel.hidden=false;assert.equal(mountAlertPanel(root,views),overseas);
 assert.equal(root.parentNode,overseas.mount);
});
