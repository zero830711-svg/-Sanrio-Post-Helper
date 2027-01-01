const {test,expect}=require('@playwright/test');
const now=Date.parse('2027-01-01T23:40:00Z');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jFZsAAAAASUVORK5CYII=','base64');
test('Today exposes max three ready photos, separates sold-out and wholesale, and preserves operation access',async({page})=>{
 await page.clock.setFixedTime(new Date(now));
 await page.route(/^https:\/\//,r=>r.fulfill({json:{ok:true,items:[]}}));
 const official=i=>({source:'サンリオ公式',title:'新商品 '+i,url:'https://www.sanrio.co.jp/news/goods/test-'+i+'/',image:'https://image.example.org/photo-'+i+'.png',at:now-60000});
 const rows=[...Array.from({length:4},(_,i)=>official(i)),{...official(5),title:'予約掲載 在庫なし',schedule:'予約掲載 ／ 店舗在庫なし表示'},{...official(6),title:'写真待ち',image:''},{...official(7),source:'GoodsMart（卸）',title:'卸限定',schedule:'2027年6月 発売予定（卸掲載）'}];
 await page.route('https://image.example.org/**',r=>r.fulfill({contentType:'image/png',body:png}));
 await page.route('**/flash-push.php?**',r=>r.fulfill({json:{checked:now,active:['サンリオ公式'],rows}}));
 await page.goto('/');
 await expect(page.locator('#flashStatus')).toContainText('投稿準備 4件・確認待ち 2件・先行発見 1件');
 await expect(page.locator('#todayTopPicksRows article')).toHaveCount(3);
 await expect(page.locator('#todayTopPicksRows')).not.toContainText('予約掲載 在庫なし');
 await expect(page.locator('#workQuick [data-work-go=todayNow]')).toHaveText('今すぐ投稿 4件');
 await expect(page.locator('#todayMonitoring')).not.toHaveAttribute('open','');
 await page.locator('#todayMonitoring>summary').click();
 await page.locator('#todayFlashMonitoring summary',{hasText:'速報・写真／販売確認待ち'}).click();
 await expect(page.locator('#todayFlashMonitoring')).toContainText('予約掲載 在庫なし');
 await expect(page.locator('#todayFlashMonitoring a[href$="/test-5/"]')).toBeVisible();
 await expect(page.locator('#todayHomePanel #sphInsights')).toHaveCount(0);
 await page.locator('#homeOperationsTab').click();
 await expect(page.locator('#operationsPanel #sphInsights')).toBeVisible();
 await expect(page.locator('#operationsPanel #todaySupport')).toBeVisible();
 await page.locator('#homeTodayTab').click();
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  for(const button of await page.locator('#todayTopPicksRows button').all())expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
 }
});
