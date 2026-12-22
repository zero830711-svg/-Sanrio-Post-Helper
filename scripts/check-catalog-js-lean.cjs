const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
try{
const url='https://sanrio-fan.site'+process.argv[2],n=Number(process.argv[3]),last=process.argv[4],html=fs.readFileSync('/tmp/sfcatalogcheck','utf8'),before=fs.readFileSync('/tmp/sfcatalogbefore','utf8'),assets=JSON.parse(fs.readFileSync('/tmp/sflean-assets.json','utf8'));
const moreSel='#sfcatalogmore, #sf796more',fallbackSel='#sfcatalogall, #sf796all',cardSel='.sf-rakuten-product-card';
async function make(body,js=true){
 const p=await b.newPage({viewport:{width:390,height:844},javaScriptEnabled:js});
 let errors=[];p.on('pageerror',e=>errors.push(String(e.message)));
 await p.route('**/*',r=>{
  const request=r.request(),u=request.url();
  if(request.isNavigationRequest())return r.fulfill({contentType:'text/html',body});
  if(assets[u])return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(assets[u],'utf8')});
  if(u.includes('/sf-catalog-assets/cocoon-'))return r.fulfill({contentType:'text/css',body:fs.readFileSync('/tmp/sfphase2.css','utf8')});
  return r.abort();
 });
 if(js)await p.addInitScript(()=>{window.sfTestDecode=0;const DS=window.DecompressionStream;window.DecompressionStream=new Proxy(DS,{construct(t,args){window.sfTestDecode++;return Reflect.construct(t,args);}});});
 return [p,errors];
}
async function waitCount(p,c){await p.waitForFunction(({c,cardSel})=>document.querySelectorAll(cardSel).length===c,{c,cardSel},{timeout:10000});}
let [old,oldErrors]=await make(before);
await old.goto(url);await old.waitForSelector('#sfcatalogmore:enabled,#sf796more:enabled');await old.waitForTimeout(150);
assert.equal(await old.evaluate(()=>window.sfTestDecode),1);await old.close();
let [p,errors]=await make(html);
await p.goto(url);await p.waitForSelector('#sfcatalogmore:enabled,#sf796more:enabled');await waitCount(p,30);assert.equal(await p.evaluate(()=>window.sfTestDecode),0);
assert(await p.locator(cardSel).evaluateAll(a=>a.every(x=>x.querySelector('img').src===x.dataset.image)));
const sel=p.locator('[data-sf-catalog-category]');
const vals=(await sel.locator('option').evaluateAll(a=>a.map(x=>({v:x.value,t:x.textContent})))).filter(x=>x.v);
let sum=0;
for(let v of vals){
 const count=Number((v.t.match(/([0-9]+)件/)||[])[1]);assert(count>0);
 await sel.selectOption(v.v);await waitCount(p,Math.min(30,count));
 await p.waitForFunction(v=>Array.from(document.querySelectorAll('.sf-rakuten-product-card')).every(x=>x.dataset.category===v),v.v);
 let amount=Math.min(30,count);
 while(amount<count){await p.locator(moreSel).evaluate(x=>x.click());amount=Math.min(count,amount+30);await waitCount(p,amount);}
 sum+=await p.locator(cardSel).count();
}
assert.equal(sum,n);assert.equal(await p.evaluate(()=>window.sfTestDecode),1);
await sel.selectOption('');await waitCount(p,30);await p.locator(moreSel).evaluate(x=>x.click());await waitCount(p,Math.min(60,n));
await p.evaluate(id=>location.hash=id,last);await p.waitForSelector('#'+last);await waitCount(p,n);
assert(await p.locator(cardSel).evaluateAll(a=>a.every(x=>x.querySelector('img').src===x.dataset.image)));
assert.equal(await p.evaluate(()=>window.sfTestDecode),1);
let hasSave=await p.locator('.sf-save').count();if(hasSave){let button=p.locator('.sf-save').first();let old=await button.getAttribute('aria-pressed');await button.evaluate(x=>x.click());assert.notEqual(await button.getAttribute('aria-pressed'),old);await button.evaluate(x=>x.click());}
assert(errors.every(x=>oldErrors.includes(x)),JSON.stringify({oldErrors,errors}));await p.close();
let [direct]=await make(html);await direct.goto(url+'#'+last);await direct.waitForSelector('#'+last);assert.equal(await direct.evaluate(()=>window.sfTestDecode),1);await direct.close();
let [plain]=await make(html,false);await plain.goto(url);assert.equal(await plain.locator(cardSel).count(),30);assert(await plain.locator(fallbackSel).isVisible());await plain.close();
console.log('pass: zero initial decompression, one on demand, all',n,'products, hash, no-JS fallback, favorites',hasSave);
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
