const {test,expect}=require('@playwright/test');

test('今日の投稿候補は日本時間の日付と取得を区別し、使用済みや前回取得した商品を除く',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-11T16:00:00Z'));
  const source='ビバリー';
  const product=(key,title,schedule='',extra={})=>({
    url:'https://be-en.co.jp/products/'+key,title,source,date:'',schedule,products:[],productIds:[],...extra
  });
  const reservation=product('reservation','予約のキティ','予約開始：2026年12月12日',{facts:{発売日:'2026年12月15日'}});
  const release=product('release','発売間近のクロミ','発売日：2026年12月16日');
  const later=product('later','来週発売のシナモン','発売日：2026年12月19日');
  const old=product('old','前回のポチャッコ');
  const used=product('used','紹介済みのキティ','発売日：2026年12月12日');
  const month=product('month','月だけのマイメロ','発売予定：2026年12月');
  const market=product('rakuten','楽天のウサハナ','発売日：2026年12月12日',{
    source:'サンキューマート公式 楽天市場店',
    url:'https://item.rakuten.co.jp/thank-you-mart/12345/',
    catalogUpdate:true,
    productInfo:{itemCode:'thank-you-mart:12345'}
  });
  const firstSeen=Object.fromEntries([reservation,release,later,old,used,month].map(item=>[item.url,'2026-12-10T00:00:00Z']));
  await page.addInitScript(({firstSeen,usedUrl})=>{
    localStorage.setItem('sanrioCloudSyncKey','test-key');
    localStorage.setItem('sphLovelyDiscoveryV1',JSON.stringify({firstSeen,hidden:{[usedUrl]:'used'}}));
  },{firstSeen,usedUrl:used.url});
  for(const endpoint of ['api2580','archive-media-batch','news']){
    await page.route('**/'+endpoint+'.php?**',route=>route.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}}));
  }
  await page.route('**/lovely-watch.php?**',route=>{
    const q=new URL(route.request().url()).searchParams;
    if(q.get('action')==='detail')return route.fulfill({json:{ok:true,item:release}});
    const items=q.get('source')==='beverly'?[reservation,release,later,old,used,month]:q.get('source')==='thankyou-shop'?[market]:[];
    return route.fulfill({json:{ok:true,items}});
  });
  await page.goto('/');
  await page.getByRole('tab',{name:'新着商品',exact:true}).click();
  const panel=page.locator('#lovelyTodayProducts');
  const primary=panel.locator('#lovelyTodayPrimary');
  await expect(primary.locator('.lovely-today-reason')).toHaveText([
    '今日予約開始 · 12月12日 ／ 発売 12月15日','発売間近 · 12月16日','初回取得 · 12月12日'
  ]);
  await expect(primary.locator('.lovely-row-title')).toHaveText([reservation.title,release.title,market.title]);
  await panel.getByText('ほかの候補（1件）').click();
  await expect(panel.locator('#lovelyTodayExtra')).toContainText(later.title);
  await panel.getByText('ほかの候補（1件）').click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  if(!await page.locator('#lovelySourceButtons').isVisible())await page.locator('#lovelyPanel .compact-sources > summary').click();await page.locator('#lovelySourceButtons [data-source="beverly"]').click();
  await expect(primary.locator('.lovely-row-title')).toHaveText([reservation.title,release.title]);
  await panel.getByRole('button',{name:'投稿準備',exact:true}).last().click();
  await expect(page.locator('#lovelyTitle')).toHaveText(release.title);
  await page.locator('#lovelyBack').click();
  if(!await page.locator('#lovelySourceButtons').isVisible())await page.locator('#lovelyPanel .compact-sources > summary').click();await page.locator('#lovelySourceButtons [data-source="thankyou-shop"]').click();
  await expect(panel.locator('.lovely-row-title')).toHaveText([market.title]);
  await page.clock.setFixedTime(new Date('2026-12-11T16:00:10Z'));
  await page.locator('#lovelyRefresh').click();
  await expect(page.locator('#lovelyRefresh')).toBeEnabled();
  await expect(panel).toBeHidden();
  await expect(page.locator('#lovelyList')).toContainText(market.title);
});
