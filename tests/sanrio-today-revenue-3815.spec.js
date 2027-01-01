const {test,expect}=require('@playwright/test');
const now=Date.parse('2026-12-30T20:21:00Z'),tag='test-22';
const make=(n,title,maker,price)=>({asin:'B'+String(n).padStart(9,'0'),title:maker+' サンリオ '+title,maker,seller:'Amazon.co.jp',inStock:true,checkedAt:Math.floor(now/1000),price,image:'https://m.media-amazon.com/images/I/test.jpg',url:'https://www.amazon.co.jp/dp/B'+String(n).padStart(9,'0')+'?tag='+tag});
const jst=now=>new Date(now+32400000).toISOString().slice(0,10);
async function setup(page,{items=[],daily=null,monitor=null}={}){
 await page.clock.setFixedTime(new Date(now));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route(/^https:\/\//,r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/flash-push.php?**',r=>r.fulfill({json:{checked:now,active:['サンリオ公式'],rows:[]}}));
 await page.route('**/news.php?**',r=>r.fulfill({json:{ok:true,items:[],sourceStatuses:{}}}));
 await page.route('**/daily-pipeline.php*',r=>r.fulfill({json:new URL(r.request().url()).searchParams.get('action')==='workspace'?{ok:true,rows:[]}:daily||{ok:true,items:[],day:jst(now),checkedAt:new Date(now).toISOString(),publishedCount:0}}));
 if(monitor)await page.route('**/restock.php*',r=>r.fulfill({json:monitor}));
 await page.route('**/amazon-creators.php?**',r=>r.fulfill({json:{ok:true,configured:true,partnerTag:tag,makerChecks:[{maker:'スケーター',checkedAt:Math.floor(now/1000),count:2},{maker:'マリモクラフト',checkedAt:Math.floor(now/1000),count:1}],items,nextAt:0}}));
 await page.goto('/');
}
test('Amazon source-only candidates are not counted as ready and remain folded; previous-day blog shows pending rather than today zero',async({page})=>{
 const items=[make(1,'キティ 弁当箱','スケーター',800),make(2,'クロミ ポーチ','マリモクラフト',1700),make(3,'ポチャッコ マグ','スケーター',2500)];
 await setup(page,{items,daily:{ok:true,day:'2026-12-30',checkedAt:'2026-12-30T02:08:00Z',items:[],publishedCount:3}});
 await expect(page.locator('#sanrioAmazonReference article')).toHaveCount(3);
 await expect(page.locator('#workQuick [data-work-go=todayNow]')).not.toHaveText('今すぐ投稿 3件');
 await expect(page.locator('#sanrioAmazonCards [data-today-card=amazon]')).toHaveCount(0);
 await expect(page.locator('#sanrioAmazonReference summary')).toContainText('写真待ち 3件');
 await expect(page.locator('#todayDailyPipelineStatus')).toContainText('本日分の準備待ち');
 await expect(page.locator('#todayDailyPipelineStatus')).toContainText('前回公開 3件');
 await expect(page.locator('#workQuick [data-work-go=todayDailyPipeline]')).toHaveText('ブログ 準備待ち');
 await expect(page.locator('#sanrioAmazonReference')).not.toHaveAttribute('open','');
});
test('fresh exact monitor stock promotes real linked items, negative results remain separate, unbound search and stale data never promote',async({page})=>{
 const at=Math.floor(now/1000),monitor={ok:true,checked:at,checks:{'asin:B000000001':{at,result:'在庫あり'},'asin:B000000002':{at,result:'在庫なし'},'asin:B000000003':{at,result:'在庫あり'},'asin:B000000004':{at:at-3601,result:'在庫あり'}}};
 await setup(page,{monitor});
 const exact={id:'a',title:'ハローキティ お弁当箱',text:'ハローキティのお弁当箱を紹介',amazon:'https://www.amazon.co.jp/dp/B000000001?tag=mine-22',postedAt:'2026-07-01T00:00:00Z',impressions:20000,urlClicks:200};
 const out={...exact,id:'b',title:'クロミ マグカップ',text:'クロミのマグカップをご紹介します。おうちの桌上で使えるサンリオの食器です。詳細は購入先でご確認ください。',amazon:'https://www.amazon.co.jp/dp/B000000002?tag=mine-22'};
 const search={...exact,id:'c',title:'ポチャッコ ポーチ',text:'ポチャッコのポーチをご紹介します。サンリオの雑貨を気になる方は購入先でご確認ください。',amazon:'https://www.amazon.co.jp/s?k=ポチャッコ',productIds:['asin:B000000003']};
 const stale={...exact,id:'d',title:'シナモロール ポーチ',text:'シナモロールのポーチをご紹介します。気になるサンリオ雑貨を購入先でご確認ください。',amazon:'https://www.amazon.co.jp/dp/B000000004?tag=mine-22'};
 const result=await page.evaluate(async({now,exact,out,search,stale})=>{
  await dbDeleteMany((await dbGetAll()).map(x=>x.id));await dbPutMany([exact,out,search,stale]);
  const at=Math.floor(now/1000);
  todayOps.setMonitorChecks({ok:true,checked:at,checks:{'asin:B000000001':{at,result:'在庫あり'},'asin:B000000002':{at,result:'在庫なし'},'asin:B000000003':{at,result:'在庫あり'},'asin:B000000004':{at:at-3601,result:'在庫あり'}}});
  await renderToday();
  return [exact,out,search,stale].map(x=>todayOps.checkStatus(x).kind);
 },{now,exact,out,search,stale});
 expect(result).toEqual(['available','unavailable','review','review']);
 await expect(page.locator('#todayList')).toContainText('Amazon在庫確認');
 await expect(page.locator('#todayList')).not.toContainText('クロミ マグカップ');
 await expect(page.locator('#todayMonitorUnavailableSummary')).toContainText('1件');
 await page.locator('#todayMonitoring>summary').click();await page.locator('#todayMonitorUnavailableSummary').click();
 await expect(page.locator('#todayMonitorUnavailableRows')).toContainText('クロミ マグカップ');
 expect(await page.evaluate(async()=> (await dbGetAll()).find(x=>x.id==='c').amazon)).toBe(search.amazon);
});
test('today blog reports published and pending accurately',async({page})=>{
 const item={code:'shop:kitty',title:'キティ クリップ',url:'https://item.rakuten.co.jp/shop/kitty/',affiliate:'https://hb.afl.rakuten.co.jp/hgc/a.b.c.d/?pc='+encodeURIComponent('https://item.rakuten.co.jp/shop/kitty/'),image:'https://image.rakuten.co.jp/shop/kitty.jpg',blogUrl:'https://sanrio-fan.site/sf-daily-product-0123456789abcdef0123/',price:500,checkedAt:new Date(now).toISOString()};
 await setup(page,{daily:{ok:true,day:jst(now),checkedAt:new Date(now).toISOString(),publishedCount:1,items:[item]}});
 await expect(page.locator('#todayDailyPipelineStatus')).toContainText('本日分：公開済み 1件・未投稿 1件');
 await expect(page.locator('#workQuick [data-work-go=todayDailyPipeline]')).toHaveText('ブログ 1件');
});
test('Amazon ranks across makers, price ranges, practical selection and keeps exact best performer first',()=>{
 const api=require('../sanrio-amazon-today.js');
 const a=make(1,'キティ 通帳ケース','マリモクラフト',4070),b=make(2,'マイスウィートピアノ マグ','マリモクラフト',1760),c=make(3,'クロミ ペンケース','マリモクラフト',1683),d=make(4,'ポチャッコ 充電ケーブル','グルマンディーズ',2800),e=make(5,'シナモロール 文具','サンスター文具',880);
 const result=api.rank([a,b,c,d,e],tag,[],{now,reward:r=>r.asin===a.asin?500:0}).slice(0,3);
 expect(result[0].asin).toBe(a.asin);
 expect(new Set(result.map(x=>x.maker)).size).toBe(3);
 expect(result.some(x=>x.price<=1000)).toBe(true);
 expect(result.some(x=>x.reasons.includes('変わり種・実用品'))).toBe(true);
});
test('PEZ screenshot groups independent overview cards, retains individual original URLs and photos in editor',async({page})=>{
 await setup(page);
 const images=['a','b','c','d','e'].map(k=>'https://pbs.twimg.com/media/'+k+'.jpg');
 const common={postedAt:'2026-06-01T00:00:00Z',impressions:40000};
 const a={...common,id:'pez-one',title:'『はぴだんぶい』 × 『PEZ（ペッツ）』 × 『ear PAPILLONNER』',text:'コラボアイテムをご紹介。サイズ：A',images,amazon:'https://amzn.to/pezOriginalA',urlClicks:500};
 const h={...a,id:'pez-hist',images:[images[0]],urlClicks:77,postedAt:'2026-06-02T00:00:00Z'};
 const b={...common,id:'pez-two',title:'はぴだんぶい×PEZ×ear PAPILLONNERのトリプルコラボアイテムが登場',text:'コラボアイテムをご紹介。サイズ：B',images:['a','b','d','c'].map(k=>'https://pbs.twimg.com/media/reuploaded-'+k+'.jpg'),amazon:'https://amzn.to/pezOriginalB',urlClicks:549};
 await page.evaluate(async rows=>{await dbDeleteMany((await dbGetAll()).map(x=>x.id));await dbPutMany(rows);await renderToday();},[a,h,b]);
 const card=page.locator('#todayList article.today-news-row').filter({hasText:'はぴだんぶい'});
 await expect(card).toHaveCount(1);
 await expect(card).toContainText('1,126クリック');
 await page.locator('#todayList > details[data-reuse-group]').first().locator('summary').first().click();
 await card.locator('.today-originals summary').click();
 await expect(card.locator('.today-original')).toHaveCount(3);
 await card.locator('.today-original button[data-id="pez-one"]').click();
 await expect(page.locator('#detailCandidateTools a[href="https://amzn.to/pezOriginalA"]')).toHaveCount(1);
 await expect(page.locator('#detailCandidateTools a[href="https://amzn.to/pezOriginalB"]')).toHaveCount(0);
 expect(await page.evaluate(()=>detailCurrentItem.images)).toEqual(a.images);
});
