const {test,expect}=require('@playwright/test');
const now=Date.parse('2026-12-30T20:10:00Z');
const base='https://example.org/products/';
test('Today displays actual count, releases before wholesale variants and retains original controls',async({page})=>{
 await page.clock.setFixedTime(new Date(now));
 const items=[
  {source:'GoodsMart（卸）',title:'ボンボンドロップシール ミニ チェック ハローキティ ピンク (型番：S8825653)',url:base+'pink',schedule:'2027年6月 発売予定（卸掲載）',at:now-3600000},
  {source:'GoodsMart（卸）',title:'ボンボンドロップシール ミニ チェック ハローキティ 赤 (型番：S8825645)',url:base+'red',schedule:'2027年6月 発売予定（卸掲載）',at:now-3600000},
  {source:'サンリオ公式',title:'今日のニュース',url:'https://www.sanrio.co.jp/news/goods/example/',at:now-60000,image:'https://example.org/photo.png'}
 ];
 await page.route('**/flash-push.php?**',r=>r.fulfill({json:{checked:now,active:['GoodsMart','サンリオ公式'],rows:items}}));
 await page.route(/^https:\/\//,r=>r.fulfill({json:{ok:true,items:[]}}));
 // Re-register the more specific route after the catch-all.
 await page.route('**/flash-push.php?**',r=>r.fulfill({json:{checked:now,active:['GoodsMart','サンリオ公式'],rows:items}}));
 await page.goto('/');
 await page.evaluate(()=>{window.sphRecallToday=async(_,draw)=>draw([{title:'明日発売の商品',label:'明日 発売',date:'1/1',source:'公式',image:'https://example.org/photo.png',url:'https://example.org/product/tomorrow',open:()=>{}}]);});
 await page.route('https://example.org/photo.png',r=>r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jFZsAAAAASUVORK5CYII=','base64')}));
 await page.evaluate(()=>document.dispatchEvent(new Event('sph-work-refresh')));
 await expect(page.locator('#todayActionTop')).toContainText('明日発売の商品');
 await expect(page.locator('#workQuick [data-work-go=todayActionTop]')).toHaveText('発売・予約 1件');
 await expect(page.locator('#flashStatus')).toContainText('投稿準備 1件・先行発見 1件');
 await page.locator('#todayMonitoring>summary').click();
 await expect(page.locator('#todayFlashMonitoring').getByText('先行発見（卸掲載・7日より先） 1件')).toBeVisible();
 await expect(page.locator('#todayFlashMonitoring').getByText(/S8825653/)).toBeHidden();
 await page.locator('#todayFlashMonitoring').getByText('先行発見（卸掲載・7日より先） 1件').click();
 await page.locator('#todayFlashMonitoring').getByText('ボンボンドロップシール ミニ チェック ハローキティ（2種）').click();
 await expect(page.locator('#todayFlashMonitoring a[href$="/pink"]')).toBeVisible();
 await expect(page.locator('#todayFlashMonitoring a[href$="/red"]')).toBeVisible();
 expect(await page.locator('#todayActionTop').evaluate(el=>el.compareDocumentPosition(document.querySelector('#flashBox'))&Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  for(const b of await page.locator('#workQuick button').all())expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
 }
 await expect(page.locator('#todayModeDetails')).not.toHaveAttribute('open','');
});
test('empty discovery separates current stock from new results and preserves filters',async({page})=>{
 await page.route(/^https:\/\//,r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.goto('/');
 await page.locator('#todayModeDetails>summary').click();
 await page.locator('#todayModes').getByRole('button',{name:'意外な新作',exact:true}).click();
 await expect(page.locator('#todayHomePanel')).toHaveAttribute('data-empty-stock','true');
 await expect(page.locator('#todayFeed')).toContainText('新作とは別');
 await expect(page.locator('#todayFeed').getByRole('button',{name:'公式情報を再確認'})).toBeVisible();
 await expect(page.locator('#sanrioAmazonToday')).toBeVisible();
 await page.locator('#workQuick [data-work-go=todayNow]').click();
 await expect(page.locator('#todayHomePanel')).toHaveAttribute('data-feed','focus');
 await expect(page.locator('#todayHomePanel')).toHaveAttribute('data-empty-stock','false');
});
test('zero-result auto recovery refreshes once and keeps only verified buyable Amazon cards in a separate section',async({page})=>{
 await page.clock.setFixedTime(new Date(now));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route(/^https:\/\//,r=>r.fulfill({json:{ok:true,items:[]}}));
 const tag='test-22',checkedAt=Math.floor(now/1000);
 const item={asin:'B000000001',title:'スケーター サンリオ ハローキティ 弁当箱',maker:'スケーター',seller:'Amazon.co.jp',inStock:true,checkedAt,price:880,image:'https://m.media-amazon.com/images/I/test.jpg',url:'https://www.amazon.co.jp/dp/B000000001?tag='+tag};
 const old={...item,asin:'B000000002',url:'https://www.amazon.co.jp/dp/B000000002?tag='+tag,checkedAt:checkedAt-1900};
 await page.route('**/amazon-creators.php?**',r=>r.fulfill({json:{ok:true,configured:true,partnerTag:tag,makerChecks:[{maker:item.maker,checkedAt,count:1}],items:[item,old],nextAt:0}}));
 await page.goto('/');
 await expect(page.locator('#sanrioAmazonReference article')).toHaveCount(1);
 await page.evaluate(()=>{window.retryCount=0;window.newsLoad=async()=>{window.retryCount++;return true};lovelyWatch.refresh=async()=>true;});
 await page.locator('#todayModeDetails>summary').click();
 await page.locator('#todayModes').getByRole('button',{name:'本日発見',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.retryCount)).toBe(1);
 await expect(page.locator('#todayFeed')).not.toContainText('弁当箱');
 await expect(page.locator('#sanrioAmazonReference article')).toHaveCount(1);
 await page.locator('#sanrioAmazonToday').evaluate(e=>e.closest('details')?.setAttribute('open',''));
 await expect(page.locator('#sanrioAmazonReference summary')).toBeVisible();
 await expect(page.locator('#sanrioAmazonReference a').filter({hasText:'Amazonで確認'})).toHaveAttribute('href',item.url);
 await page.locator('#todayModes').getByRole('button',{name:'意外な新作',exact:true}).click();
 await page.locator('#sanrioAmazonToday').evaluate(e=>e.closest('details')?.setAttribute('open',''));
 await expect(page.locator('#sanrioAmazonReference summary')).toBeVisible();
 expect(await page.evaluate(()=>window.retryCount)).toBe(1);
});
