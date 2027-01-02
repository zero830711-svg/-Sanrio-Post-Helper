const {test,expect}=require('@playwright/test');
const {execFileSync}=require('node:child_process');
const script=execFileSync(process.env.PHP_BIN||'php',['tests/sanrio-blog-metrics.php','--script'],{encoding:'utf8'});
const origin='https://sanrio-fan.site';
async function setup(page,context,privacy=false){
 const events=[];
 await page.addInitScript(({privacy})=>{
  Object.defineProperty(navigator,'webdriver',{get:()=>false,configurable:true});
  Object.defineProperty(navigator,'globalPrivacyControl',{get:()=>privacy,configurable:true});
  Object.defineProperty(navigator,'doNotTrack',{get:()=>null,configurable:true});
 },{privacy});
 await context.route('https://hb.afl.rakuten.co.jp/**',r=>r.fulfill({body:'local mock'}));
 await context.route('https://www.amazon.co.jp/**',r=>r.fulfill({body:'local mock'}));
 await page.route(origin+'/wp-json/sf-metrics/v1/count',r=>{events.push({body:r.request().postDataJSON(),headers:r.request().headers()});return r.fulfill({status:204});});
 await page.route(origin+'/fixture',r=>r.fulfill({contentType:'text/html',body:'<div class="sf-daily-layout"><a data-testid="rk" href="https://hb.afl.rakuten.co.jp/hgc/test" rel="sponsored nofollow" target="_blank">楽天</a><br><a data-testid="am" href="https://www.amazon.co.jp/dp/B000000001" rel="sponsored" target="_blank">Amazon</a><br><button id="view">読む</button><a id="official" href="https://www.amazon.co.jp/dp/B000000002" target="_blank">公式情報（広告ではない）</a></div>'+script}));
 await page.goto(origin+'/fixture');return events;
}
test('first-party aggregate records one trusted visible document and one sponsored click per store, no visitor fields or cookies',async({page,context})=>{
 const events=await setup(page,context);
 await page.locator('#view').dispatchEvent('pointerdown');await page.waitForTimeout(100);expect(events).toHaveLength(0);
 await page.locator('#view').click();await expect.poll(()=>events.length).toBe(1);
 await page.getByTestId('rk').click();await page.getByTestId('rk').click();
 await page.getByTestId('am').click();await page.getByTestId('am').click();
 await page.locator('#official').click();
 await expect.poll(()=>events.length).toBe(3);
 const sum={v:0,a:0,r:0};
 for(const e of events){expect(Object.keys(e.body).sort()).toEqual(['a','id','r','token','v']);expect(e.body.id).toBe(1);expect(e.headers.cookie).toBeFalsy();expect(e.headers.referer).toBeFalsy();for(const k of Object.keys(sum))sum[k]+=e.body[k];}
 expect(sum).toEqual({v:1,a:1,r:1});
});
test('global privacy control opts out without sending any event',async({page,context})=>{
 const events=await setup(page,context,true);
 await page.locator('#view').click();await page.getByTestId('rk').click();await page.waitForTimeout(150);expect(events).toHaveLength(0);
});
test('private Today aggregate distinguishes unavailable, zero clicks on measured article, and partial row',async({page})=>{
 await page.goto('/');await page.locator('#homeOperationsTab').click();
 const section=page.locator('#sanrioBlogMetrics');await expect(section).toHaveCount(1);
 await section.locator('summary').click();await expect(section).toContainText('未取得は0件とは異なります');
 const articleMetrics={source:'first_party_interaction_v1',site:origin+'/',state:'available',fromDate:'2026-12-02',toDate:'2026-12-29',checkedAt:'2026-12-30T01:00:00Z',rows:[
 {url:origin+'/sf-daily-product-aa000000000000000000/',title:'キティ ポーチ',views:24,amazon:0,rakuten:3,days:3,partial:false,saturated:false},
 {url:origin+'/sf-daily-product-bb000000000000000000/',title:'クロミ 文具',views:10,amazon:0,rakuten:0,days:2,partial:true,saturated:false}
 ]};
 await page.evaluate(m=>window.sphDailyMetricsRender({articleMetrics:m,items:[]}),articleMetrics);
 await expect(section).toContainText('GA4のPV・購入件数・売上ではありません');
 await expect(section).toContainText('操作あり閲覧 34');await expect(section).toContainText('Amazon 0クリック');await expect(section).toContainText('楽天 3クリック');
 await expect(section.getByRole('link',{name:'キティ ポーチ'})).toHaveAttribute('href',articleMetrics.rows[0].url);
 await expect(section).toContainText('一部計測／上限：順位評価の対象外');
});
