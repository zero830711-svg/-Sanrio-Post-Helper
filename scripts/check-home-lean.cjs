const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
 try{
 const before=fs.readFileSync('/tmp/sfhomebefore','utf8'),html=fs.readFileSync('/tmp/sfhomecheck','utf8'),assets=JSON.parse(fs.readFileSync('/tmp/sfhome-assets.json','utf8')),base='https://sanrio-fan.site/';
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2sAAAAASUVORK5CYII=','base64');
 async function page(body,width,enabled=true){
  let p=await b.newPage({viewport:{width,height:844},javaScriptEnabled:enabled,reducedMotion:'reduce'});
  let errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>{
   let q=r.request(),u=q.url();
   if(q.isNavigationRequest())return r.fulfill({contentType:'text/html',body});
   if(assets[u])return r.fulfill({contentType:assets[u][1],body:fs.readFileSync(assets[u][0])});
   if(q.resourceType()==='image')return r.fulfill({contentType:'image/png',body:png});
   return r.abort();
  });
  await p.goto(base);return [p,errs];
 }
 for(let width of [390,1280]){
  let [old,oldErrors]=await page(before,width);await old.waitForTimeout(150);
  let baseline=await old.locator('.sf-live-card').count(),chars=await old.locator('a.sf-char').count();assert(baseline>=1&&chars>=1);
  await old.close();
  let [p,errors]=await page(html,width);
  assert.equal(await p.locator('.sf-live-card').count(),baseline);assert.equal(await p.locator('a.sf-char').count(),chars);
  assert(await p.locator('#sf-cocoon-cache-css').evaluate(x=>x.sheet.cssRules.length>100));
  assert(await p.locator('img').evaluateAll(a=>a.every(x=>x.src.startsWith('https://')&&!x.hasAttribute('data-src'))));
  let pages=await p.locator('.sf-live-page').count();assert(pages>1);
  await p.locator('[data-home-next]').evaluate(x=>x.click());
  await p.waitForFunction(()=>document.querySelector('[data-home-page="1"]').getAttribute('aria-current')==='true');
  await p.locator('[data-home-prev]').evaluate(x=>x.click());
  await p.waitForFunction(()=>document.querySelector('[data-home-page="0"]').getAttribute('aria-current')==='true');
  await p.locator('[data-home-page="'+(pages-1)+'"]').evaluate(x=>x.click());
  await p.waitForFunction(n=>document.querySelector('[data-home-page="'+(n-1)+'"]').getAttribute('aria-current')==='true',pages);
  let save=p.locator('.sf-live-save').first(),url=await save.getAttribute('data-save-url');
  await save.evaluate(x=>x.click());
  assert(await p.evaluate(url=>JSON.parse(localStorage.getItem('sf-favorites-v1')||'[]').some(x=>x.url===url),url));
  await save.evaluate(x=>x.click());
  assert(!(await p.evaluate(url=>JSON.parse(localStorage.getItem('sf-favorites-v1')||'[]').some(x=>x.url===url),url)));
  assert(errors.every(x=>oldErrors.includes(x)),JSON.stringify({oldErrors,errors}));
  await p.locator('#sf-home-q').fill('シナモロール');
  await Promise.all([p.waitForURL(u=>u.pathname==='/goods/'&&u.searchParams.get('q')==='シナモロール'),p.locator('.sf-search button').click()]);
  await p.close();
  console.log('pass viewport',width,'carousel',pages,'products',baseline,'character links',chars,'favorite and search');
 }
 let [plain]=await page(html,390,false);
 assert(await plain.locator('.sf-live-card').count()>0);
 assert(await plain.locator('img').evaluateAll(a=>a.every(x=>x.src.startsWith('https://'))));
 await plain.close();
 console.log('pass no-JS original image sources and product links');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
