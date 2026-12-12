const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');const s=fs.readFileSync('news.js','utf8');
let backup;const storage=new Map(),ctx={newsMarkDatabase:async value=>{if(value!==undefined)backup=JSON.parse(JSON.stringify(value));return backup;},URL,Date,Set,Map,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},cloudSettings:()=>({url:'https://example.com/api2580.php'}),DEFAULT_CLOUD_API_URL:'',X_PHOTO_LIMIT:20,newsState:{drafts:new Map(),marks:{},seen:null,unread:new Set(),unreadOnly:false,added:new Set()},$:()=>null};vm.createContext(ctx);vm.runInContext(s.slice(0,s.indexOf('function newsReadMarks')),ctx);vm.runInContext(s.slice(s.indexOf('function newsDateLabel'),s.indexOf('function newsGroups')),ctx);
const a={tipsOnly:true,title:'同じサンリオ商品名',url:'https://gashapon.jp/products/detail.php?jan_code=4582770054712000'},b={...a,url:'https://gashapon.jp/products/detail.php?jan_code=4570118183781000'};assert.equal(ctx.newsSameStory(a,b),false);assert.equal(ctx.newsSameStory(a,{...a,url:a.url+'&utm_source=x'}),true);
ctx.newsTrackItems([a]);assert.equal(ctx.newsState.added.size,0);ctx.newsTrackItems([a,b]);assert.equal(ctx.newsState.added.size,1);assert.equal(ctx.newsState.unread.has(ctx.newsArticleKey(b.url)),true);assert.equal(ctx.newsState.unread.has(ctx.newsArticleKey(a.url)),false);assert.ok(ctx.newsState.seen[ctx.newsArticleKey(b.url)]>0);
const item={...a,images:['https://example.com/a.png','https://example.com/b.png']};ctx.newsState.drafts.set(item.url,{item,text:'保存文',selected:[1,0],aiDrafts:[{text:'1'},{text:'2'},{text:'3'}],aiChoice:1});assert.equal(ctx.newsSaveDrafts(),true);const restored=ctx.newsReadDrafts().get(item.url);assert.equal(restored.text,'保存文');assert.equal(JSON.stringify(restored.selected),'[1,0]');assert.equal(restored.aiChoice,1);assert.equal(restored.aiPending,false);assert.equal(restored.files[0],null);
(async()=>{
 await ctx.newsRestoreDrafts();
 ctx.localStorage.setItem=()=>{throw Error('quota')};
 ctx.newsState.drafts.get(item.url).text='容量不足でも残す本文';
 ctx.newsSaveDrafts();
 await vm.runInContext('newsDraftStorage.get(newsStorageKey("Drafts")).queue',ctx);
 assert.equal(backup.entries[0].text,'容量不足でも残す本文');
 vm.runInContext('newsDraftStorage.clear();newsState.drafts=newsReadDrafts()',ctx);
 await ctx.newsRestoreDrafts();
 assert.equal(ctx.newsState.drafts.get(item.url).text,'容量不足でも残す本文');
 ctx.localStorage.getItem=()=>'{broken';
 assert.equal(ctx.newsReadDrafts().size,0);
 console.log('Product identities, draft restoration, NEW baseline and storage fallback passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
