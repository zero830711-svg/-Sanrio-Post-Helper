const {test,expect}=require('@playwright/test');
const blog='https://sanrio-fan.site/sf-daily-product-0123456789abcdef0123/';
const url='https://item.rakuten.co.jp/sanrio/kitty/';
const partner='https://item.rakuten.co.jp/sanrio/prin/';
const image='https://image.rakuten.co.jp/sanrio/cabinet/kitty.jpg';
const affiliate='https://hb.afl.rakuten.co.jp/hgc/12345678.12345678.12345678.12345678/?pc='+encodeURIComponent(url);
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
function item(comparison=false){
 const base={blogUrl:blog,code:'sanrio:kitty01',url,title:'キティ ポーチ',image,images:[image],affiliate,price:1200,checkedAt:new Date().toISOString(),specs:{サイズ:'約10cm'}};
 if(comparison)base.comparison=[{title:'キティ ポーチ',url,image,price:1200},{title:'プリン ポーチ',url:partner,image:'https://image.rakuten.co.jp/sanrio/cabinet/prin.jpg',price:1500}];
 return base;
}
async function fixture(page,first,resolve){
 let data=[first],calls=[];
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
  Object.defineProperty(navigator,'share',{value:async d=>{window.__shared=d.text;},configurable:true});
 });
 await page.route('**/daily-pipeline.php*',r=>r.fulfill({json:new URL(r.request().url()).searchParams.get('action')==='workspace'?{ok:true,rows:[]}:{ok:true,checkedAt:new Date().toISOString(),publishedCount:data.length,items:data}}));
 await page.route('**/daily-stock-check.php',r=>{
  const targets=r.request().postDataJSON().items;calls.push(targets);
  return r.fulfill({json:{ok:true,items:targets.map(t=>({url:t.url,checkedAt:Math.floor(Date.now()/1000),...resolve(t)}))}});
 });
 await page.route('**/product-flow.php?**',r=>{
  if(new URL(r.request().url()).searchParams.get('action')==='image')return r.fulfill({contentType:'image/png',body:png});
  return r.fulfill({json:{ok:true,entries:[],sources:[],sourceUpdatedAt:Math.floor(Date.now()/1000),enabled:true,rakutenConfigured:true}});
 });
 await page.goto('/');await page.locator('#homeTodayTab').click();
 const shelf=page.locator('#todayDailyPipeline');
 await shelf.getByRole('button',{name:'SNS投稿準備'}).click();
 return {shelf,calls,replace:items=>{data=items}};
}
test('unknown is not sold out, and native sharing waits for confirmed fresh stock',async({page})=>{
 let status='unknown';
 const f=await fixture(page,item(),()=>({status,price:status==='in_stock'?1200:null}));
 await expect(page.locator('#lovelyDailyStockStatus')).toContainText('未確認は在庫切れ扱いにしません');
 await page.locator('#lovelyConfirmed').check();
 await page.locator('#lovelyPostShare').click();
 await expect(page.locator('#lovelyPostStatus')).toContainText('確認中');
 expect(await page.evaluate(()=>window.__shared)).toBeUndefined();
 await expect(page.locator('#lovelyDailyStockCheck')).toBeEnabled();
 expect(await page.evaluate(()=>Object.keys(sphWork.values('stock')).filter(k=>k.startsWith('daily-blog-stock:')).length)).toBe(0);
 status='in_stock';
 await page.locator('#lovelyDailyStockCheck').click();
 await expect(page.locator('#lovelyDailyStockStatus')).toContainText('直前確認済み');
 await page.locator('#lovelyPostShare').click();
 await expect.poll(()=>page.evaluate(()=>window.__shared)).toContain(blog);
 expect(f.calls[0]).toEqual([{url,code:'sanrio:kitty01'}]);
});
test('comparison verifies each URL and stale price cannot be shared without editing',async({page})=>{
 const f=await fixture(page,item(true),t=>({status:'in_stock',price:t.url===url?1300:1500}));
 await expect(page.locator('#lovelyDailyStockStatus')).toContainText('価格が変わりました');
 expect(f.calls[0]).toEqual([{url,code:'sanrio:kitty01'},{url:partner,code:''}]);
 // Manually pasted stale copy must be blocked, even after checking the box.
 await page.locator('#lovelyPostText').fill('キティ 1,200円\nプリン 1,500円\n'+blog+'\n#pr');
 await page.locator('#lovelyConfirmed').check();await page.locator('#lovelyPostShare').click();
 await expect(page.locator('#lovelyPostStatus')).toContainText('現在と異なる価格');
 expect(await page.evaluate(()=>window.__shared)).toBeUndefined();
 await page.locator('#lovelyPostReset').click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(/1,300円/);
 await page.locator('#lovelyConfirmed').check();
 await page.locator('[data-lovely-size="0"]').click();
 await expect(page.locator('#lovelyPhotoCount')).toContainText('2枚選択 ／ 2枚準備済み');
 await page.locator('#lovelyPostShare').click();
 await expect.poll(()=>page.evaluate(()=>window.__shared)).toContain(blog);
});
test('confirmed sold-out comparison is separately held, retained when daily feed changes, and restocked item can reopen',async({page})=>{
 let available=false;
 const f=await fixture(page,item(true),t=>({status:t.url===partner&&!available?'out_of_stock':'in_stock',price:t.url===url?1200:1500}));
 await expect(page.locator('#lovelyDailyStockStatus')).toContainText('再入荷待ちに記録');
 await page.locator('#lovelyPostText').fill('編集済み内容\n'+blog+'\n#pr');
 await page.locator('#lovelyBack').click();
 await expect(f.shelf.getByText('ブログの再入荷待ち・再確認')).toBeVisible();
 await expect(f.shelf.getByRole('button',{name:'SNS投稿準備'})).toHaveCount(0);
 expect(await page.evaluate(()=>Object.values(sphWork.values('stock')).filter(v=>v.dailyTarget).map(v=>({state:v.state,identity:v.identity})))).toEqual([{state:'waiting',identity:JSON.stringify([['rakuten:sanrio:prin'],[partner]])}]);
 expect(await page.evaluate(()=>sphWork.values('daily'))).toEqual({});
 f.replace([]);await page.reload();await page.locator('#homeTodayTab').click();
 await expect(f.shelf.getByText('ブログの再入荷待ち・再確認')).toBeVisible();
 await f.shelf.getByText('ブログの再入荷待ち・再確認').click();
 // Background rating and sync repaint must not close the expanded shelf.
 await page.evaluate(()=>document.dispatchEvent(new Event('sph-ratings-ready')));
 await expect(f.shelf.getByRole('button',{name:'在庫を再確認・投稿準備'})).toBeVisible();
 available=true;await f.shelf.getByRole('button',{name:'在庫を再確認・投稿準備'}).click();
 await expect(page.locator('#lovelyDailyStockStatus')).toContainText('直前確認済み');
 await expect(page.locator('#lovelyPostText')).toHaveValue(/編集済み内容/);
 await expect(page.locator('#lovelyRakuten')).toHaveValue(affiliate);
});
test('unknown stock permits only an explicit neutral blog share without overwriting draft',async({page})=>{
 await fixture(page,item(),()=>({status:'unknown',price:null}));
 await expect(page.locator('#lovelyDailySafeShare')).toBeVisible();
 const original='キティ ポーチ 1,200円 在庫あり 購入可能です。\n'+blog+'\n#pr';
 await page.locator('#lovelyPostText').fill(original);
 await page.locator('#lovelyConfirmed').check();
 await page.locator('#lovelyDailySafeShare').click();
 await expect.poll(()=>page.evaluate(()=>window.__shared)).toContain(blog);
 const shared=await page.evaluate(()=>window.__shared);
 expect(shared).toContain('キティ ポーチ');
 expect(shared).toMatch(/#pr$/);
 expect(shared).not.toMatch(/1,200円|在庫あり|購入可能/);
 await expect(page.locator('#lovelyPostText')).toHaveValue(original);
});
test('API error offers neutral share, but confirmed sold out never offers it even after retry error',async({page})=>{
 let status='out_of_stock';
 await fixture(page,item(),()=>({status,price:null}));
 await expect(page.locator('#lovelyDailyStockStatus')).toContainText('再入荷待ちに記録');
 await expect(page.locator('#lovelyDailySafeShare')).toBeHidden();
 await page.route('**/daily-stock-check.php',r=>r.fulfill({status:400,json:{ok:false}}));
 await page.locator('#lovelyDailyStockCheck').click();
 await expect(page.locator('#lovelyDailyStockStatus')).toContainText('再入荷を確認できるまで共有は保留');
 await expect(page.locator('#lovelyDailySafeShare')).toBeHidden();
 await page.locator('#lovelyConfirmed').check();
 await page.locator('#lovelyPostShare').click();
 expect(await page.evaluate(()=>window.__shared)).toBeUndefined();
});
test('HTTP 400 check failure still supports explicit neutral share for a published blog',async({page})=>{
 await fixture(page,item(),()=>({status:'unknown',price:null}));
 await expect(page.locator('#lovelyDailySafeShare')).toBeVisible();
 await page.route('**/daily-stock-check.php',r=>r.fulfill({status:400,json:{ok:false}}));
 await page.locator('#lovelyDailyStockCheck').click();
 await expect(page.locator('#lovelyDailyStockStatus')).toContainText('確認できませんでした');
 await expect(page.locator('#lovelyDailySafeShare')).toBeVisible();
 await page.locator('#lovelyConfirmed').check();
 await page.locator('#lovelyDailySafeShare').click();
 await expect.poll(()=>page.evaluate(()=>window.__shared)).toContain(blog);
});
