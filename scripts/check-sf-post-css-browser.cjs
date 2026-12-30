const fs=require('node:fs');const {chromium}=require('playwright-core');
const root=require('node:path').resolve(process.argv[2])+'/';const css=fs.readFileSync(root+'shared.css','utf8'),asset='https://sanrio-fan.site/wp-content/uploads/sf-catalog-assets/cocoon-a784ba69778ee35b721c201a51479dbe7cf25dbce912120ad3da28dc630063e0.css';
(async()=>{const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
try{for(const width of [390,1280])for(const [id,slug] of [[9296,'toptoy-hello-kitty-little-family'],[9379,'sf-daily-product-f056fe85aabb2f30dfb0']]){
 let snapshots=[]; for(const prefix of ['baseline-','after-']){
  let context=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:false});const page=await context.newPage();
  const target='https://sanrio-fan.site/'+slug+'/'; let shared=0;
  await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html; charset=UTF-8',body:fs.readFileSync(root+prefix+id+'.html','utf8')}):r.request().url()===asset?(shared++,r.fulfill({contentType:'text/css; charset=UTF-8',body:css})):r.abort());
  await page.goto(target,{waitUntil:'load',timeout:12000});
  const snap=await page.evaluate(()=>{const selectors=['body','header','main','article','h1','h2','h3','.entry-content','article p','article img','article a','article button','.sf-marketplace-button'];let data={};for(const q of selectors){data[q]=Array.from(document.querySelectorAll(q)).slice(0,15).map(e=>{const s=getComputedStyle(e),b=e.getBoundingClientRect();return [s.display,s.color,s.backgroundColor,s.fontSize,s.fontWeight,s.marginTop,s.paddingTop,s.paddingLeft,s.borderTopWidth,s.lineHeight,s.position,Math.round(b.x*100)/100,Math.round(b.y*100)/100,Math.round(b.width*100)/100,Math.round(b.height*100)/100]})};return data;});
  if(prefix==='after-'&&shared!==1)throw Error('shared stylesheet not requested');snapshots.push(snap);await context.close();}
 if(JSON.stringify(snapshots[0])!==JSON.stringify(snapshots[1]))throw Error('Computed style mismatch '+id+' '+width);console.log('PASS offline computed style comparison',id,width,'sampled DOM elements',Object.values(snapshots[0]).reduce((a,b)=>a+b.length,0));
}}finally{await browser.close()}})().catch(e=>{console.error(e.message);process.exit(1)});
