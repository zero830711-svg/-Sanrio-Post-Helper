const fs=require('node:fs'),path=require('node:path');
const {test,expect}=require('@playwright/test');
const root=path.resolve(__dirname,'..'),now=Date.parse('2026-12-30T09:00:00Z'),sec=Math.floor(now/1000);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
const url='https://item.rakuten.co.jp/sanrio/kitty/';
const affiliate='https://hb.afl.rakuten.co.jp/hgc/12345678.12345678.12345678.12345678/?pc='+encodeURIComponent(url);
const key='rakuten:sanrio:kitty',id='exact-article';
const item={id,title:'ハローキティ ポーチ',text:'ハローキティ ポーチをご紹介します。可愛いアイテムのサイズを購入先でご確認ください。\n'+affiliate+'\n#pr',rakuten:affiliate,postedAt:'2026-07-02T12:00:00Z',impressions:2000,urlClicks:100};
const event={key,id,title:item.title,oldPrice:1500,price:1200,at:sec-60,checkedAt:sec-30};
async function setup(page,priceDrops=[]){
 await page.clock.setFixedTime(new Date(now));
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__priceCopy=t;}},configurable:true});
 });
 const seeds=[];
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname==='sph.test'){
   const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);
   return file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file,contentType:mime[path.extname(file)]||undefined}):r.fulfill({status:404,body:''});
  }
  if(u.pathname.endsWith('/restock.php')){
   if(u.searchParams.get('action')==='seed'){seeds.push(r.request().postDataJSON());return r.fulfill({json:{ok:true}});}
   return r.fulfill({json:{ok:true,checked:sec,waiting:0,checks:{},priceWatch:1,priceDrops}});
  }
  if(u.pathname.endsWith('/daily-pipeline.php'))return r.fulfill({json:{ok:true,rows:[],items:[]}});
  if(u.pathname.endsWith('/api2580.php'))return r.fulfill({json:{ok:true,items:[]}});
  if(u.pathname.endsWith('/news.php'))return r.fulfill({json:{ok:true,items:[]}});
  return r.fulfill({status:404,body:''});
 });
 await page.goto('http://sph.test/',{waitUntil:'load'});
 await page.evaluate(async row=>{await dbPutMany([row]);await renderToday();},item);
 return seeds;
}
test('confirmed price candidate uses exact original affiliate, suppresses stale/search or posted and preserves archive',async({page})=>{
 // Seed the actual monitor response so its initial asynchronous request
 // cannot replace a synthetic event after the test begins.
 await setup(page,[event]);
 await expect(page.locator('#restockMonitor')).toContainText('確認時点');
 const box=page.locator('#workPriceDrops');
 await expect(box).toContainText('1,500円 → 1,200円');
 const originalButton=await box.getByRole('button',{name:'値下げ案をコピー'}).elementHandle();
 await page.evaluate(async()=>{await sphPriceMonitor.render();await sphPriceMonitor.render();});
 expect(await originalButton.evaluate(el=>el.isConnected)).toBe(true);
 await box.getByRole('button',{name:'値下げ案をコピー'}).click();
 const copy=await page.evaluate(()=>window.__priceCopy);
 expect(copy).toContain(affiliate);expect(copy).toContain('#pr');expect(copy).not.toContain('https://item.rakuten.co.jp/sanrio/kitty/\n');
 expect(await page.evaluate(async()=> (await dbGetAll()).find(i=>i.id==='exact-article').text)).toBe(item.text);
 await page.evaluate(e=>sphPriceMonitor.set({priceDrops:[{...e,checkedAt:e.checkedAt-7*3600,at:e.at-7*3600}]}),event);
 await expect(box).toBeHidden();
 await page.evaluate(e=>sphPriceMonitor.set({priceDrops:[e]}),event);
 await expect(box).toBeVisible();
 await page.evaluate(async()=>{const x=(await dbGetAll()).find(x=>x.id==='exact-article');sphWork.mark(x,'done','test')});
 await expect(box).toBeHidden();
});
test('price link eligibility excludes product-code guesses, search and different products; seed includes verified reward',async({page})=>{
 const seeds=await setup(page);
 const checks=await page.evaluate(({key,affiliate})=>{
  const search='https://search.rakuten.co.jp/search/mall/kitty/';
  return [todayOps.exactPriceLink({rakuten:affiliate},key),todayOps.exactPriceLink({rakuten:search,productCode:'sanrio:kitty'},key),todayOps.exactPriceLink({rakuten:'https://item.rakuten.co.jp/sanrio/other/'},key)];
 },{key,affiliate});
 expect(checks).toEqual([affiliate,'','']);
 await page.evaluate(async()=>{
  localStorage.setItem('sanrioAmazonAffiliateReportsV1',JSON.stringify([{accountId:'owner',start:'2026-12-01',end:'2026-12-30',products:[{asin:'B012345678',commission:250}]}]));
  const row={id:'reward-item',title:'シナモン ポーチ',text:'シナモンの可愛いポーチをご紹介。詳しい商品情報は購入先へ。',amazon:'https://www.amazon.co.jp/dp/B012345678?tag=original-22',postedAt:'2026-07-02T12:00:00Z',impressions:1000,urlClicks:0};
  await dbPutMany([row]);const all=await dbGetAll();lastSeedAt=0;await seedProductMonitor(all);
 });
 await expect.poll(()=>seeds.flat().find(r=>r.id==='reward-item')).toMatchObject({reward:250,clicks:0,priceLink:'https://www.amazon.co.jp/dp/B012345678?tag=original-22'});
});
