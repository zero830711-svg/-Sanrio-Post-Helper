const {test,expect}=require('@playwright/test');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=','base64');
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());

test('today lead has a source preview and opens the existing draft without selecting photos',async({page})=>{
 const photo='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/today-readiness.png';
 const item=(id,extra={})=>({url:'https://chiikawamarket.jp/products/today-lead-'+id,dailyKey:'today-lead-'+id,title:'ちいかわ おすすめ見本 '+id,source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',...extra});
 const picks=[item(1,{image:photo}),item(2)];
 await page.setViewportSize({width:320,height:700});
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');window.sharedCount=0;Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{window.sharedCount++}})});
 await page.route(photo,r=>r.fulfill({contentType:'image/png',body:png}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:day(),candidates:picks.map((item,index)=>({item,date:day(),reason:index?'appearance_today':'reservation_today',facts:index?{appearance:day()}:{reservation:day()}}))}}));
 await page.goto('/');await page.locator('#accountOta').click();
 const deck=page.locator('#otaTodayList'),cards=deck.locator('.ota-row'),lead=deck.locator('.ota-today-lead');
 await expect(cards.locator('strong')).toHaveText(picks.map(x=>x.title));
 await expect(lead).toHaveCount(1);
 await expect(lead).toContainText('掲載元の写真あり・利用可否は要確認');
 expect(await lead.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 const open=lead.getByRole('button',{name:'投稿準備'});
 expect((await open.boundingBox()).height).toBeGreaterThanOrEqual(44);
 await open.click();
 await expect(page.locator('#otaTitle')).toHaveText(picks[0].title);
 await expect(page.locator('#otaText')).toHaveValue(/予約開始/);
 await expect(page.getByRole('checkbox',{name:'写真1を選択'})).not.toBeChecked();
 await page.locator('#otaText').fill('執筆済みのオリジナル本文');
 await page.locator('#otaBack').click();
 await lead.getByRole('button',{name:'続きから'}).click();
 await expect(page.locator('#otaText')).toHaveValue('執筆済みのオリジナル本文');
 expect(await page.evaluate(()=>window.sharedCount)).toBe(0);
});

test('a broken source photo does not turn into a ready or approved label',async({page})=>{
 const photo='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/today-missing.png';
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route(photo,r=>r.fulfill({status:404,body:''}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:day(),candidates:[{item:{url:'https://chiikawamarket.jp/products/broken-lead',dailyKey:'broken-lead',title:'ちいかわ 画像がない予約',source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',image:photo},reason:'reservation_today',facts:{reservation:day()}}]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 const lead=page.locator('.ota-today-lead');
 await expect(lead).toContainText('写真を取得できませんでした');
 await expect(lead).not.toContainText('掲載元の写真あり');
 await expect(lead.getByRole('button',{name:'投稿準備'})).toBeEnabled();
});
