const assert=require('node:assert/strict');
const {test}=require('node:test');
const {parsePost,addRecord,addAlertRecord,updateRecord,readRecords,readAlertSnapshot,makePrompt}=require('../instagram-import.js');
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
