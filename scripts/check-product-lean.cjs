const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
 try{
 const before=fs.readFileSync('/tmp/sfproductbefore','utf8'),html=fs.readFileSync('/tmp/sfproductcheck','utf8'),assets=JSON.parse(fs.readFileSync('/tmp/sfproduct-assets.json','utf8')),url=process.argv[2];
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2sAAAAASUVORK5CYII=','base64');
 async function page(body,width,enabled=true){
  let p=await b.newPage({viewport:{width,height:844},javaScriptEnabled:enabled});
  let errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>{
   let q=r.request(),u=q.url();
   if(q.isNavigationRequest())return r.fulfill({contentType:'text/html',body});
   if(assets[u])return r.fulfill({contentType:assets[u][1],body:fs.readFileSync(assets[u][0])});
   if(q.resourceType()==='image')return r.fulfill({contentType:'image/png',body:png});
   return r.abort();
  });
  await p.goto(url);return [p,errs];
 }
 for(let width of [390,1280]){
  let [old,oldErrors]=await page(before,width);
  const purchase=await old.locator('a.sf-detail-buy').evaluateAll(a=>a.map(x=>[x.href,x.rel]));
  assert(purchase.length>0);
  const related=await old.locator('.sf-detail-related a').evaluateAll(a=>a.map(x=>x.href));
  const table=await old.locator('.sf-detail table').innerText();
  const image=await old.locator('.sf-detail-gallery img').first().evaluate(x=>x.dataset.src||x.src);
  await old.close();
  let [p,errors]=await page(html,width);
  assert(await p.locator('#sf-cocoon-cache-css').evaluate(x=>x.sheet.cssRules.length>100));
  assert.deepEqual(await p.locator('a.sf-detail-buy').evaluateAll(a=>a.map(x=>[x.href,x.rel])),purchase);
  assert.deepEqual(await p.locator('.sf-detail-related a').evaluateAll(a=>a.map(x=>x.href)),related);
  assert.equal(await p.locator('.sf-detail table').innerText(),table);
  assert.equal(await p.locator('.sf-detail-gallery img').first().evaluate(x=>x.src),image);
  assert(await p.locator('img').evaluateAll(a=>a.every(x=>x.src.startsWith('https://')&&!x.hasAttribute('data-src'))));
  assert(await p.locator('a.sf-detail-buy').first().isVisible());
  assert(errors.every(x=>oldErrors.includes(x)),JSON.stringify({oldErrors,errors}));
  await p.close();
  console.log('pass viewport',width,'purchase',purchase.length,'related',related.length,'product data preserved');
 }
 let [plain]=await page(html,390,false);
 assert(await plain.locator('.sf-detail-gallery img').first().isVisible());
 assert(await plain.locator('img').evaluateAll(a=>a.every(x=>x.src.startsWith('https://'))));
 await plain.close();console.log('pass no-JS images');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
