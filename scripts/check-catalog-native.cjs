const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{let b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});try{
let page=await b.newPage({viewport:{width:390,height:844}});
let html=fs.readFileSync('/tmp/sfcatalogcheck','utf8');
await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:html}):r.request().url().includes('/sf-catalog-assets/cocoon-')?r.fulfill({contentType:'text/css',body:fs.readFileSync('/tmp/sfphase2.css','utf8')}):r.abort());
await page.goto('https://sanrio-fan.site'+process.argv[2]);
if(html.includes('sf-cocoon-cache-css'))assert(await page.locator('#sf-cocoon-cache-css').evaluate(x=>x.sheet.cssRules.length>100));
let cards=page.locator('.sf-rakuten-product-card'),sel=page.locator('[data-sf-catalog-category]');
await page.waitForSelector('#sfcatalogmore:enabled, #sf796more:enabled',{timeout:5000});assert.equal(await cards.count(),30);
await page.locator('#sfcatalogmore, #sf796more').evaluate(x=>x.click());assert.equal(await cards.count(),Math.min(60,Number(process.argv[3])));
assert(await cards.evaluateAll(a=>a.every(x=>x.querySelector('img').src===x.dataset.image)));let sum=0;for(let v of (await sel.locator('option').evaluateAll(a=>a.map(x=>x.value))).filter(Boolean)){
await sel.selectOption(v);while(await page.isVisible('#sfcatalogmore, #sf796more'))await page.locator('#sfcatalogmore, #sf796more').evaluate(x=>x.click());
assert(await cards.evaluateAll((a,v)=>a.every(x=>x.dataset.category===v),v));sum+=await cards.count()}
assert.equal(sum,Number(process.argv[3]));
await sel.selectOption('');assert.equal(await cards.count(),30);let id=process.argv[4];await page.evaluate(id=>location.hash=id,id);await page.waitForSelector('#'+id,{timeout:4000});assert.equal(await cards.count(),Number(process.argv[3]));assert(await cards.evaluateAll(a=>a.every(x=>x.querySelector('img').src===x.dataset.image)));console.log('pass 30/60, filter',sum,'last hash',id)
}finally{await b.close()}})()