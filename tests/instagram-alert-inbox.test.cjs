const assert=require('node:assert/strict');
const {test}=require('node:test');
const {parsePost,addRecord,addAlertRecord,updateRecord,setAlertConfirmation,makeAlertNewsEntries,filterAlertNewsRows,setListState,createInboxStorage,readRecords,readAlertSnapshot,makePrompt}=require('../instagram-import.js');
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
test('Instagram news rows respect All, Instagram, unread, draft, skipped, release and batch filters',()=>{
 const values=new Map(),s={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const snap=readAlertSnapshot(fixture()),rows=()=>makeAlertNewsEntries(snap,s),filter=opts=>filterAlertNewsRows(rows(),opts);
 assert.equal(filter().length,2);assert.equal(filter({source:'Instagram'}).length,2);
 assert.equal(filter({source:'makers'}).length,0);assert.equal(filter({period:'today'}).length,0);assert.equal(filter({batch:true}).length,0);
 assert.equal(filter({filter:'draft'}).length,0);assert.equal(filter({unreadOnly:true}).length,2);
 const item=addAlertRecord(s,rows()[0].url).record;updateRecord(s,item.id,'実物を確認','原文');
 setAlertConfirmation(s,item.id,true);
 assert.equal(filter({unreadOnly:true}).length,1);assert.equal(filter({filter:'draft'}).length,1);
 setListState(s,[rows()[0].code],{skipped:true,reviewed:true});
 assert.equal(filter().length,1);assert.equal(filter({filter:'hidden'}).length,1);assert.equal(filter({filter:'all'}).length,2);
 assert.equal(rows()[0].confirmed,true);assert.equal(rows()[0].title,'実物を確認');
});

test('quota errors cannot prevent opening and temporary use; IndexedDB adapter persists without localStorage writes',async()=>{
 const primary={getItem:()=>null,setItem:()=>{throw Error('QuotaExceededError')}};
 const values=new Map(),db={get:async k=>values.get(k),put:async(k,v)=>values.set(k,v)};
 const s=createInboxStorage(primary,Promise.resolve(db));
 await s.ready;
 const {record}=addAlertRecord(s,'https://www.instagram.com/p/abcde/');assert.equal(readRecords(s)[0].url,record.url);
 assert.equal(await s.flush(),true);
 const next=createInboxStorage(primary,Promise.resolve(db));await next.ready;assert.equal(readRecords(next).length,1);
 let notified=false;const memory=createInboxStorage(primary,Promise.resolve(null),()=>{notified=true;});
 await memory.ready;addAlertRecord(memory,record.url);assert.equal(readRecords(memory).length,1);assert.equal(await memory.flush(),false);assert.equal(notified,true);
});
test('exact reviewed facts become named news rows; indexed snippets never imply verified authorship',()=>{
 const s={getItem:()=>null,setItem:()=>{}};
 const f=fixture();f.rows=[
 {url:'https://www.instagram.com/p/DhmzS0Mxdal/',ownerVerified:true,reviewed:{kind:'official_embed',checkedDay:'2027-01-03',title:'香港 APITA 新年特設売場',memo:'公式の確認メモ'}},
 {url:'https://www.instagram.com/p/abcde/',ownerVerified:false,searchTitle:'検索見出し',searchExcerpt:'検索抜粋です。原文未確認。'},
 {url:'https://www.instagram.com/p/zzzzz/',ownerVerified:true,reviewed:{kind:'untrusted',checkedDay:'2027-01-03',title:'偽',memo:'偽'}}
 ];
 const rows=makeAlertNewsEntries(readAlertSnapshot(f),s);
 assert.equal(rows.length,2);assert.equal(rows[0].title,'香港 APITA 新年特設売場');
 assert.equal(rows[0].reviewedSource.memo,'公式の確認メモ');
 assert.equal(rows[0].draft,false);assert.equal(rows[0].confirmed,false);
 assert.equal(rows[1].title,'検索見出し');assert.equal(rows[1].reviewedSource,null);
 assert.equal(rows[1].confirmed,false);
});
