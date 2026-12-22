const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{let b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});try{
let page=await b.newPage({viewport:{width:390,height:844}});
let html=fs.readFileSync('/tmp/check796','utf8');
await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:html}):r.abort());
await page.goto('https://sanrio-fan.site/character-cinnamoroll/');
let cards=page.locator('.sf-rakuten-product-card'),sel=page.locator('[data-sf-catalog-category]');
await page.waitForSelector('#sf796more:enabled',{timeout:5000});assert.equal(await cards.count(),30);
await page.locator('#sf796more').evaluate(x=>x.click());assert.equal(await cards.count(),60);
let sum=0;for(let v of (await sel.locator('option').evaluateAll(a=>a.map(x=>x.value))).filter(Boolean)){
await sel.selectOption(v);while(await page.isVisible('#sf796more'))await page.locator('#sf796more').evaluate(x=>x.click());
assert(await cards.evaluateAll((a,v)=>a.every(x=>x.dataset.category===v),v));sum+=await cards.count()}
assert.equal(sum,400);
await sel.selectOption('');assert.equal(await cards.count(),30);let id=fs.readFileSync('/tmp/lastid','utf8');await page.evaluate(id=>location.hash=id,id);await page.waitForSelector('#'+id,{timeout:4000});assert.equal(await cards.count(),400);console.log('pass 30/60, filter',sum,'last hash',id)
}finally{await b.close()}})()