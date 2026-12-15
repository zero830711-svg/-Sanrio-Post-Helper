const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const script=fs.readFileSync('flash.js','utf8');
async function renderSnapshot(localStatus){
 const called=[],nodes=new Map();
 const node=()=>({textContent:'',children:[],style:{},append(){},replaceChildren(){},removeAttribute(){}});
 const $=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
 const checked=Date.now();
 vm.runInNewContext(script,{
  URL,Date,AbortSignal,CustomEvent:class {},$,newsState:{marks:{}},setInterval(){},
  document:{hidden:false,createElement:node,addEventListener(){},dispatchEvent(){}},
  DEFAULT_CLOUD_API_URL:'https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/api2580.php',
  fetch:async(url,options)=>{
   const u=new URL(url);called.push(u.toString());assert.equal(options.credentials,undefined);
   const local=u.hostname==='fan-info.zombie.jp';
   const status=local?localStatus:200;
   return {status,ok:status===200,json:async()=>({checked,active:[local?'IP4':'サンリオ公式'],sourceCount:9,rows:[]})};
  },
 });
 await new Promise(resolve=>setImmediate(resolve));
 return {called,$};
}
test('browser reads the host snapshot before any GitHub request',async()=>{
 const {called,$}=await renderSnapshot(200);
 assert.equal(called.length,1);
 assert.match(called[0],/flash-push\.php\?action=snapshot$/);
 assert.match($('flashDetail').textContent,/IP4（カプセルトイ）/);
});
test('browser uses GitHub only before the local snapshot or endpoint is initialized',async()=>{
 for(const status of [404,405]){
  const {called,$}=await renderSnapshot(status);
  assert.equal(called.length,2);
  assert.match(called[1],/^https:\/\/raw\.githubusercontent\.com/);
  assert.match($('flashDetail').textContent,/サンリオ公式/);
 }
 const {called,$}=await renderSnapshot(500);
 assert.equal(called.length,1);
 assert.match($('flashStatus').textContent,/取得できません/);
});
