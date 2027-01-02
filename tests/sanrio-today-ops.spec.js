const fs=require('node:fs'),path=require('node:path');
const {test,expect}=require('@playwright/test');
const root=path.resolve(__dirname,'..'),now=Date.parse('2026-12-25T22:00:00Z');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
async function setup(page,items=[],snapshot=null){
 await page.clock.setFixedTime(new Date(now));
 await page.addInitScript(({items,now})=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  localStorage.setItem('sanrioNewsListCacheV3:https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/api2580.php',JSON.stringify({version:1,savedAt:now,items}));
 },{items,now});
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname==='sph.test'){
   const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);
   return file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file,contentType:mime[path.extname(file)]||undefined}):r.fulfill({status:404,body:''});
  }
  if(u.pathname.endsWith('/flash-push.php')&&snapshot)return r.fulfill({json:snapshot});
  if(u.pathname.endsWith('/news.php')){
   if(u.searchParams.get('action')==='detail'){
    const item=items.find(x=>x.url===u.searchParams.get('url'))||items[0];
    return r.fulfill({json:{ok:true,item:{...item,paragraphs:[],facts:item?.facts||[],images:item?.images||[]}}});
   }
   return r.fulfill({json:{ok:true,items,sourceStatuses:{'サンリオ公式':{state:'ok'}}}});
  }
  if(u.pathname.endsWith('/api2580.php'))return r.fulfill({json:{ok:true,items:[]}});
  return r.fulfill({status:404,body:''});
 });
 await page.goto('http://sph.test/',{waitUntil:'load'});
}
test('Sanrio today puts dated release with photo and price first, opens same recall draft and keeps stale flash collapsed',async({page})=>{
 const item={url:'https://toy.bandai.co.jp/ja/item/01_21091/',title:'ぷちとも Sanrio characters みんなでにっぽん',source:'バンダイ おもちゃ',date:'2026/12/22',schedule:'2026年12月26日発売',facts:[{kind:'price',text:'770円（税込）'}],images:['https://bandai-a.akamaihd.net/bc/img/model/xl/1000256423_1.jpg']};
 const stale={checked:now-40*60000,active:['サンリオ公式'],rows:[{title:'以前の速報',source:'サンリオ公式',url:'https://www.sanrio.co.jp/news/goods/previous/',date:'2026/12/25',at:now-3600000}],sourceCount:9};
 const backup={url:'https://www.sanrio.co.jp/news/goods/confirmed-today/',title:'本日の公式掲載 テスト商品',source:'サンリオ公式',date:'2026/12/26',facts:[]};
 await setup(page,[item,backup],stale);
 const top=page.locator('#todayActionTop');
 await expect(top).toContainText('ぷちとも');
 await expect(top).toContainText('770円');
 await expect(top).toContainText('本日');
 const flash=page.locator('#flashBox');
 await expect(flash).toContainText('更新遅れ');
 await expect(flash).toContainText('最終取得');
 await expect(flash.getByText('以前の速報',{exact:false})).toBeHidden();
 await page.locator('#todayMonitoring>summary').click();await expect(page.locator('#todayFlashMonitoring').locator('summary',{hasText:'前回の速報'})).toBeVisible();
 await expect(flash).toContainText('代替確認：本日の公式掲載');
 await expect(flash).toContainText(backup.title);
 for(const width of [320,390]){
  await page.setViewportSize({width,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect((await top.getByRole('button',{name:'投稿準備'}).first().boundingBox()).height).toBeGreaterThanOrEqual(44);
 }
 await top.getByRole('button',{name:'投稿準備'}).first().click();
 await expect(page.locator('#recallEditor')).toBeVisible();
 await expect(page.locator('#recallText')).toHaveValue(/ぷちとも/);
 await page.locator('#recallDone').click();
 await page.getByRole('tab',{name:'今日の候補'}).click();
 await expect(top).not.toContainText('ぷちとも');
});
test('Sanrio today keeps review separate, filters completed sale, preserves archive, searches remainder and matches only exact published blog product',async({page})=>{
 await setup(page);
 await page.evaluate(async()=>{
  await dbDeleteMany((await dbGetAll()).map(x=>x.id));
  const old='2026-08-01T12:00:00Z';
  const make=(id,title,extra={})=>({id,title,text:title+'。商品写真と購入先をご紹介する十分な長さの本文があります。',postedAt:old,impressions:2000,urlClicks:100,...extra});
  const rows=[make('verified','シュガーバニーズ シール帳',{amazon:'https://www.amazon.co.jp/dp/B0HQPGSL37?tag=test'}),make('old-sale','古いセール',{text:'セール 2026年8月31日まで、詳しい商品情報はこちらです。'}),make('manual-ended','終了商品',{rakuten:'https://a.r10.to/example'}),...Array.from({length:8},(_,i)=>make('review'+i,'独立した候補 '+i+' マスコット'))];
  await dbPutMany(rows);
  todayOps.save(rows[0],'available');todayOps.save(rows[2],'ended');
  await todayOps.loadBlog();await renderToday();
 });
 const cards=page.locator('#todayList article.today-news-row');
 await expect(cards).toHaveCount(5);
 await page.locator('#todayList > details[data-reuse-group]').first().locator('summary').first().click();
 await expect(cards.first()).toContainText('販売確認済み');
 await expect(cards.first().getByRole('link',{name:'ブログ記事'})).toHaveAttribute('href','https://sanrio-fan.site/sugarbunnies-mini-sticker-book-keychain/');
 await expect(page.locator('#todayList')).toContainText('販売状況・写真の確認待ち');
 await expect(page.locator('#todayList')).not.toContainText('古いセール');
 await expect(cards.locator('h3').filter({hasText:'終了商品'})).toHaveCount(0);
 expect(await page.evaluate(async()=> (await dbGetAll()).some(x=>x.id==='manual-ended'))).toBe(true);
 await page.locator('#todayMore').click();
 await expect(page.locator('#todayReuseSearch')).toBeVisible();
 await page.locator('#todayReuseSearch').fill('独立した候補 7');
 await expect(cards).toHaveCount(1);
 await expect(cards.first()).toContainText('独立した候補 7');
 expect(await page.evaluate(()=>todayOps.blog({title:'シュガーバニーズ シール帳',text:'似ているだけ'}))).toBeNull();
});
test('Sanrio today exact Rakuten availability uses only same product code and never marks failed search sold out',async({page})=>{
 await setup(page);
 await page.route('**/product-flow.php?action=affiliate-search',route=>route.fulfill({json:{ok:true,items:[{code:'shop:other',url:'https://item.rakuten.co.jp/shop/other/'}]}}));
 const result=await page.evaluate(async()=>{
  const x={id:'exact-rakuten',title:'サンリオ商品',rakuten:'https://item.rakuten.co.jp/shop/exact/',text:'サンリオの商品'};
  const first=await todayOps.checkRakuten(x);
  return [first,todayOps.checkStatus(x).kind];
 });
 expect(result).toEqual([false,'review']);
 await page.route('**/product-flow.php?action=affiliate-search',route=>route.fulfill({json:{ok:true,items:[{code:'shop:exact',url:'https://item.rakuten.co.jp/shop/exact/'}]}}));
 expect(await page.evaluate(async()=>{const x={id:'exact-rakuten',title:'サンリオ商品',rakuten:'https://item.rakuten.co.jp/shop/exact/',text:'サンリオの商品'};return [await todayOps.checkRakuten(x),todayOps.checkStatus(x).kind];})).toEqual([true,'available']);
});
