const {test,expect}=require('@playwright/test');
const board=require('../today-organization.js');
const product='https://item.rakuten.co.jp/shop1/kitty/';
const affiliate='https://hb.afl.rakuten.co.jp/hgc/12345678.12345678.12345678.12345678/?pc='+encodeURIComponent(product);
const blog='https://sanrio-fan.site/sf-daily-product-0123456789abcdef0123/';
const item={title:'ハローキティ マスコット',url:product};
const pair=(a,b,ak='blog',bk='reuse')=>board.matches(board.identity(a,ak),board.identity(b,bk));
test('exact product identity, search URL, variant, character, comparison and original-group boundaries',()=>{
 expect(pair(item,{title:item.title,rakuten:affiliate})).toBe(true);
 expect(pair(item,{title:item.title,rakuten:'https://a.r10.to/short'})).toBe(false);
 expect(pair(item,{title:item.title,rakuten:'https://search.rakuten.co.jp/search/mall/kitty/'})).toBe(false);
 expect(pair(item,{title:'クロミ マスコット',rakuten:product})).toBe(false);
 expect(pair({...item,url:product+'?variantId=1'},{...item,url:product+'?variantId=2'})).toBe(false);
 expect(pair({...item,url:product+'?variantId=1'},item)).toBe(false);
 expect(pair({...item,comparison:[item,{url:product+'other'}]},item)).toBe(false);
 expect(pair({title:'キティ',asin:'B012345678'},{title:'キティ',amazon:'https://www.amazon.co.jp/dp/B012345678?tag=a-22'})).toBe(true);
 expect(pair({title:'キティ',asin:'B012345678'},{title:'キティ',amazon:'https://www.amazon.co.jp/s?k=キティ'})).toBe(false);
 expect(pair({title:'同じ記事',url:'https://maker.test/news/goods/1/'},{title:'同じ記事',url:'https://maker.test/news/goods/1/'},'recall','new')).toBe(true);
 expect(board.matches(board.identity({...item,id:'same'},'restock'),board.identity({title:'違う見出し',id:'same'},'reuse'))).toBe(true);
 expect(board.matches(board.identity(item,'blog'),board.identity({...item,id:'a'},'reuse',[{...item,id:'a'},{title:'クロミ',url:'https://item.rakuten.co.jp/shop1/other/',id:'b'}]))).toBe(false);
});
async function setup(page){
 const now=new Date().toISOString(),daily={...item,code:'shop1:kitty',displayTitle:item.title,image:'https://image.rakuten.co.jp/shop1/kitty.jpg',affiliate,price:1200,shopLabel:'楽天公式店',checkedAt:now,blogUrl:blog};
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/daily-pipeline.php',r=>r.fulfill({json:{ok:true,checkedAt:now,publishedCount:1,items:[daily]}}));
 await page.route('**/daily-pipeline.php?**',r=>r.fulfill({json:{ok:true,rows:[]}}));
 await page.route('**/amazon-creators.php?**',r=>r.fulfill({json:{ok:true,configured:false,items:[]}}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/news.php?**',r=>r.fulfill({json:{ok:true,items:[],sourceStatuses:{}}}));
 await page.route('**/lovely-watch.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.goto('/');await page.locator('#homeTodayTab').click();
 await expect(page.locator('#todayDailyPipelineList article')).toHaveCount(1);
 await page.evaluate(async ({product,title})=>{
  const postedAt='2026-08-01T00:00:00Z',make=(id,name,link)=>({id,title:name,text:name+'。サンリオ商品について、詳細と購入先を紹介します。',rakuten:link,postedAt,impressions:10000,urlClicks:500});
  await dbDeleteMany((await dbGetAll()).map(x=>x.id));
  await dbPutMany([make('exact-match',title,product),make('unknown-search','ハローキティ シール','https://search.rakuten.co.jp/search/mall/kitty/'),make('different','クロミ マスコット','https://item.rakuten.co.jp/shop1/other/')]);
  await renderToday();
 },{product,title:item.title});
 return daily;
}
test('iPhone Today board orders four sections and shows each exact product once; duplicate opens original',async({page})=>{
 await setup(page);
 const daily=page.locator('#todayDailyPipelineList article');
 const duplicate=page.locator('#todayList article').filter({hasText:item.title});
 const other=page.locator('#todayList article').filter({hasText:'クロミ マスコット'});
 await expect(daily).toBeVisible();
 await page.locator('#todayList > details[data-reuse-group]').first().locator('summary').first().click();
 await expect(duplicate).toHaveAttribute('data-today-secondary','true');
 await expect(duplicate).toBeHidden();
 await expect(other).toBeVisible();
 const toggle=page.locator('#todayDuplicateToggle');
 await expect(toggle).toBeVisible();await toggle.click();await expect(duplicate).toBeVisible();
 await duplicate.getByRole('button',{name:'投稿準備'}).click();await expect(page.locator('#detailTitle')).toHaveText(item.title);await page.locator('#closeDetailModal').click();
 // Restore normal focus view and check the compact navigation on narrow iPhone.
 await toggle.click();await expect(duplicate).toBeHidden();
 for(const width of [320,390]){
  await page.setViewportSize({width,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  for(const b of await page.locator('#workQuick button').all())expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(()=>['todayNow','todayDailyPipeline','todaySignals','todayReuseHeading'].map(id=>(document.getElementById(id).closest('.today-compact-category')||document.getElementById(id)).getBoundingClientRect().top).every((top,i,a)=>i===0||top>a[i-1]))).toBe(true);
 }
 // Repost mode deliberately reveals all original candidates, independently of
 // the Today dedup toggle.
 await page.locator('#workQuick [data-work-go=todayReuseHeading]').click();await expect(duplicate).toBeVisible();
 expect(await page.evaluate(async()=> (await dbGetAll()).map(x=>x.id).sort())).toEqual(['different','exact-match','unknown-search']);
});
test('urgent duplicate of published blog retains a compact direct path instead of a full duplicate row',async({page})=>{
 await setup(page);
 await page.evaluate(async()=>{
  const original=(await dbGetAll()).find(r=>r.id==='exact-match');todayOps.save(original,'waiting');todayOps.save(original,'available');await renderToday();
 });
 const urgent=page.locator('#workRestocks [data-today-card=restock]');
 await expect(urgent).toHaveAttribute('data-today-secondary','true');await expect(urgent).toBeHidden();
 const compact=page.locator('#workRestocks .today-duplicate-note button');
 await expect(compact).toBeVisible();await expect(compact).toContainText('再入荷確認');
 await compact.click();await urgent.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#detailTitle')).toHaveText(item.title);
});
