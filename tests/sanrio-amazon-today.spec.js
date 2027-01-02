const {test,expect}=require('@playwright/test');
const api=require('../sanrio-amazon-today.js');
const time=Date.now(),tag='test-22';
const make=(n,title,overrides={})=>({asin:'B'+String(n).padStart(9,'0'),title:'スケーター サンリオ '+title,maker:'スケーター',seller:'Amazon.co.jp',inStock:true,checkedAt:Math.floor(time/1000),price:880,image:'https://m.media-amazon.com/images/I/test.jpg',url:'https://www.amazon.co.jp/dp/B'+String(n).padStart(9,'0')+'?tag='+tag+'&ref_=original',...overrides});
test('rank exact CTR and ASIN commission, exclude unknown stock/conflicting IDs/duplicates/recent posts, diversify characters',()=>{
 const a=make(1,'ハローキティ 弁当箱'),b=make(2,'ハローキティ 水筒'),c=make(3,'クロミ ポーチ'),d=make(4,'シナモロール タオル'),bad=make(5,'ポチャッコ バッグ',{inStock:false}),recent=make(6,'ポムポムプリン ポーチ');
 const posts=[{id:'1',productIds:['asin:'+a.asin],urlClicks:200,impressions:10000,postedAt:'2025-01-01'},{id:'2',productIds:['asin:'+b.asin,'asin:'+c.asin],impressions:10000,urlClicks:9000},{id:'recent',productIds:['asin:'+recent.asin],postedAt:new Date(time-1000).toISOString()}];
 const result=api.rank([b,c,bad,a,d,a,recent],tag,posts,{now:time,reward:r=>r.asin===a.asin?500:0,features:r=>({ch:r.title.match(/ハローキティ|クロミ|シナモロール/)?.[0]})});
 expect(result[0].asin).toBe(a.asin);expect(result[0].reasons.join(' ')).toContain('CTR 2.00%');expect(result[0].reasons.join(' ')).toContain('投稿経由は不明');
 expect(result.slice(0,3).map(r=>r.asin)).toContain(c.asin);expect(result.slice(0,3).map(r=>r.asin)).toContain(d.asin);
 expect(result).toHaveLength(4);expect(result.find(r=>r.asin===b.asin).reasons.join(' ')).not.toContain('9000');
 expect(api.eligible({...a,checkedAt:Math.floor(time/1000)-1801},tag,time)).toBe(false);
 expect(api.eligible({...a,url:a.url.replace('test-22','other-22')},tag,time)).toBe(false);
 expect(api.linkFor({...a,matched:[posts[0]]},null,()=>[{kind:'amazon',url:'https://www.amazon.co.jp/s?k=キティ&tag=mine-22'}])).toBe('https://www.amazon.co.jp/s?k=キティ&tag=mine-22');
 expect(api.linkFor(a,{url:'https://sanrio-fan.site/exact-article/'},()=>[])).toBe('https://sanrio-fan.site/exact-article/');
});
test('Today shows only fresh stock, exact article link, source-only photo in separate reference and no auto publication',async({page})=>{
 const item=make(1,'ハローキティ 弁当箱'),bad=make(2,'クロミ バッグ',{inStock:false});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/daily-pipeline.php?**',r=>r.fulfill({json:{ok:true,items:[],rows:[]}}));
 await page.route('**/data/today-blog-articles.json',r=>r.fulfill({json:{articles:[{title:'テスト商品情報',url:'https://sanrio-fan.site/exact-article/',sources:[],codes:[item.asin]}]}}));
 await page.route('**/amazon-creators.php?**',r=>r.fulfill({json:{ok:true,configured:true,partnerTag:tag,makerChecks:[{maker:item.maker,checkedAt:item.checkedAt,count:1}],items:[item,bad],nextAt:0}}));
 await page.route('https://m.media-amazon.com/**',r=>r.fulfill({status:404}));
 await page.goto('/');
 const section=page.locator('#sanrioAmazonToday');
 await page.locator('#todayMonitoring>summary').click();
 await expect(page.locator('#sanrioAmazonReference article')).toHaveCount(1);
 await expect(section.locator('#sanrioAmazonCards [data-today-card=amazon]')).toHaveCount(0);
 await expect(section.locator('#sanrioAmazonStatus')).toContainText('投稿準備OK 0件');
 await expect(page.locator('#sanrioAmazonReference')).not.toHaveAttribute('open','');
 await expect(page.locator('#sanrioAmazonReference article .san-am-price')).toHaveText('取得時 880円');
 await expect(page.locator('#sanrioAmazonReference article .san-am-stock')).toHaveText('在庫あり');
 await expect(page.locator('#sanrioAmazonReference a').filter({hasText:'既存ブログ'})).toHaveAttribute('href','https://sanrio-fan.site/exact-article/');
 await page.locator('#sanrioAmazonReference summary').click();
 await page.locator('#sanrioAmazonReference').getByRole('button',{name:'写真・本文を準備'}).click();
 await expect(section.locator('#sanrioAmazonFinal')).toHaveValue(/https:\/\/sanrio-fan\.site\/exact-article\//);
 await expect(section.locator('#sanrioAmazonDraftStatus')).toContainText('Amazonの商品確認用画像は投稿に使いません');
 await expect(section.locator('#sanrioAmazonEditor img')).toHaveCount(0);
 await expect(section.getByRole('button',{name:'本文だけ共有'})).toBeVisible();
 await expect(section.getByRole('button',{name:'写真だけ共有'})).toBeDisabled();
 await section.getByRole('button',{name:'一覧へ戻る'}).click();
 await page.locator('#sanrioAmazonReference').getByRole('button',{name:'写真・本文を準備'}).click();
 await section.getByRole('button',{name:'投稿済みにする'}).click();
 await expect(page.locator('#sanrioAmazonReference article')).toHaveCount(0);
});
test('API failure or old stock is never displayed as current offer',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/daily-pipeline.php?**',r=>r.fulfill({json:{ok:true,items:[],rows:[]}}));
 const old=make(1,'シナモロール バッグ',{checkedAt:Math.floor(time/1000)-1900});
 await page.route('**/amazon-creators.php?**',r=>r.fulfill({json:{ok:true,configured:true,partnerTag:tag,makerChecks:[],items:[old],nextAt:Math.floor(time/1000)+600,upstreamStatus:429}}));
 await page.goto('/');
 const section=page.locator('#sanrioAmazonToday');
 await page.locator('#todayMonitoring>summary').click();await expect(section.locator('#sanrioAmazonStatus')).toContainText('API確認保留中');await expect(page.locator('#sanrioAmazonReference article')).toHaveCount(0);
});
test('verified marketplace proof visible, unsupported merchant or expired proof held',async({page})=>{
 const checkedAt=Math.floor(Date.now()/1000),sellerEvidence='https://www.amiami.jp/top/page/t/fakesite.html';
 const item=make(7,'ハローキティ 弁当箱',{seller:'あみあみ',sellerId:'A2DEX23KBU434D',sellerEvidence,jan:'',model:'ABC-123',checkedAt,rakutenMatch:{url:'https://item.rakuten.co.jp/casmin/fixture/',shop:'casmin',kind:'型番',value:'ABC-123',checkedAt}});
 const bad=make(8,'クロミ 弁当箱',{...item,asin:'B000000008',url:'https://www.amazon.co.jp/dp/B000000008?tag=test-22',sellerId:'FAKE'});
 expect(api.eligible(item,tag)).toBe(true);
 expect(api.eligible({...item,rakutenMatch:{...item.rakutenMatch,checkedAt:checkedAt-1801}},tag)).toBe(false);
 expect(api.eligible(bad,tag)).toBe(false);
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/daily-pipeline.php?**',r=>r.fulfill({json:{ok:true,items:[],rows:[]}}));
 await page.route('**/amazon-creators.php?**',r=>r.fulfill({json:{ok:true,configured:true,partnerTag:tag,makerChecks:[{maker:item.maker,checkedAt,count:1,marketHeld:1}],items:[item,bad],nextAt:0}}));
 await page.route('https://m.media-amazon.com/**',r=>r.fulfill({status:404}));
 await page.goto('/');
 const section=page.locator('#sanrioAmazonToday');
 await page.locator('#todayMonitoring>summary').click();
 await expect(page.locator('#sanrioAmazonReference article')).toHaveCount(1);
 await expect(page.locator('#sanrioAmazonReference article')).toContainText('あみあみ');
 await expect(section.locator('#sanrioAmazonStatus')).toContainText('未照合 1件保留');
 await expect(page.locator('#sanrioAmazonReference a').filter({hasText:'楽天同一型番照合'})).toHaveAttribute('href',item.rakutenMatch.url);
 await expect(page.locator('#sanrioAmazonReference a').filter({hasText:'販売店運営元確認'})).toHaveAttribute('href',sellerEvidence);
 await page.locator('#sanrioAmazonReference summary').click();
 await page.locator('#sanrioAmazonReference').getByRole('button',{name:'写真・本文を準備'}).click();
 await expect(section.locator('#sanrioAmazonFinal')).toHaveValue(/amazon.co.jp\/dp\/B000000007\?tag=test-22/);
 await expect(section.locator('#sanrioAmazonEditor img')).toHaveCount(0);
});
test('iPhone Amazon cards keep large photos inside the left column, compact names and accessible actions',async({page})=>{
 const items=[
  make(101,'',{title:'サンアート キャラクター 汁椀茶碗セット ミニサイズ お椀セット マイメロディ',maker:'サンアート',price:1996}),
  make(102,'',{title:'ケイカンパニー(K Company) サンリオキャラクターズ PVCペアキーホルダー マイメロディ・マイスウィートピアノ SAC-PK-MMP H2.6×W1.9×D1.6cm',maker:'ケイカンパニー',model:'SAC-PK-MMP',price:636}),
  make(103,'',{title:'サンスター文具(Sun-Star Stationery) サンリオキャラクターズ グッズ ボンボンドロップシール ミニ 8枚セット',maker:'サンスター文具',price:4400})
 ];
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/daily-pipeline.php?**',r=>r.fulfill({json:{ok:true,items:[],rows:[]}}));
 await page.route('**/data/today-blog-articles.json',r=>r.fulfill({json:{articles:[]}}));
 await page.route('**/amazon-creators.php?**',r=>r.fulfill({json:{ok:true,configured:true,partnerTag:tag,makerChecks:items.map(i=>({maker:i.maker,checkedAt:i.checkedAt,count:1})),items,nextAt:0}}));
 // A large-source-sized photo must not render at its intrinsic width.
 await page.route('https://m.media-amazon.com/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1000"><rect width="1400" height="1000" fill="pink"/></svg>'}));
 await page.goto('/');
 await page.locator('#todayMonitoring>summary').click();
 const cards=page.locator('#sanrioAmazonReference article');
 await expect(cards).toHaveCount(3);
 await expect(page.locator('#todayMonitorSections #sanrioAmazonReference')).toBeVisible();
 await page.locator('#todayMonitorSections #sanrioAmazonReference summary').click();
 await expect(cards.first().locator('img')).toHaveJSProperty('complete',true);
 await page.evaluate(()=>{window.referenceCard=document.querySelector('#sanrioAmazonReference article');document.dispatchEvent(new Event('sph-ratings-ready'));document.dispatchEvent(new Event('sph-work-sync'));});
 await expect.poll(()=>page.evaluate(()=>document.querySelector('#sanrioAmazonReference article')===window.referenceCard)).toBe(true);
 await expect(page.locator('#sanrioAmazonReference')).toHaveAttribute('open','');
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});
  const readBoxes=()=>cards.evaluateAll(nodes=>nodes.map(card=>{
   const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,r:r.right,b:r.bottom,w:r.width,h:r.height}};
   const img=card.querySelector('img'),title=card.querySelector('h3'),actions=[...card.querySelectorAll('.san-am-primary > *')];
   return {card:rect(card),img:rect(img),title:rect(title),actions:actions.map(rect),text:card.textContent}
  }));
  await expect.poll(async()=>(await readBoxes()).filter(b=>b.card.w>0&&b.img.w>0&&b.actions.every(a=>a.h>0)).length).toBe(3);
  const boxes=await readBoxes();
  for(const b of boxes){
   expect(b.img.w).toBeLessThanOrEqual(91);
   expect(b.img.r).toBeLessThanOrEqual(b.title.x);
   expect(b.title.r).toBeLessThanOrEqual(b.card.r+1);
   expect(b.actions).toHaveLength(2);
   expect(b.actions[0].h).toBeGreaterThanOrEqual(44);
   expect(b.actions[1].h).toBeGreaterThanOrEqual(44);
   expect(b.actions[0].r).toBeLessThanOrEqual(b.actions[1].x);
   expect(b.actions[0].y).toBeGreaterThanOrEqual(Math.max(b.img.b,b.title.b));
   expect(b.actions[1].r).toBeLessThanOrEqual(b.card.r+1);
  }
 }
 const pair=cards.filter({has:page.locator('h3[title*="SAC-PK-MMP"]')});
 await expect(pair.locator('h3')).toHaveText('PVCペアキーホルダー マイメロディ・マイスウィートピアノ');
 await expect(pair).toContainText('1,000円以下');
 await expect(cards.filter({has:page.locator('h3[title*="8枚セット"]')}).locator('h3')).toHaveText('ボンボンドロップシール ミニ 8枚セット');
 await expect(pair.getByRole('link',{name:'Amazonで確認'})).toHaveAttribute('href',items[1].url);
 await pair.getByRole('button',{name:'写真・本文を準備'}).click();
 await expect(page.locator('#sanrioAmazonEditor h3')).toHaveText(items[1].title);
 await expect(page.locator('#sanrioAmazonFinal')).toHaveValue(new RegExp(items[1].asin));
});

test('only exact own archive photo qualifies; Amazon thumbnail and conflicting ASIN never qualify',()=>{
 const row=make(11,'マイメロディ ポーチ');
 const good={id:'a',productIds:['asin:'+row.asin],images:['https://pbs.twimg.com/media/good.jpg','https://m.media-amazon.com/images/I/copy.jpg']};
 const bad={...good,id:'b',productIds:['asin:'+row.asin,'asin:B000000012'],images:['https://pbs.twimg.com/media/wrong.jpg']};
 expect(api.archivePhotos({...row,matched:[good,bad]},p=>p.productIds)).toEqual(['https://pbs.twimg.com/media/good.jpg']);
});
test('actual independent photo becomes ready; share includes the prepared file and original link, not thumbnail',async({page})=>{
 const item=make(99,'マイメロディ ルームシューズ'),pics='https://pbs.twimg.com/media/real.jpg';
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');Object.defineProperty(navigator,'canShare',{value:()=>true});Object.defineProperty(navigator,'share',{value:async data=>{window.shared={text:data.text,files:(data.files||[]).map(f=>({name:f.name,type:f.type,size:f.size}))};}});});
 await page.route(/^https:\/\//,r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/amazon-creators.php?**',r=>r.fulfill({json:{ok:true,configured:true,partnerTag:tag,makerChecks:[{maker:item.maker,checkedAt:item.checkedAt,count:1}],items:[item],nextAt:0}}));
 // Mock a byte-decodable independent archive image (not the Amazon hostname).
 await page.route(pics,r=>r.fulfill({headers:{'Access-Control-Allow-Origin':'*','Content-Type':'image/svg+xml'},body:'<svg xmlns="http://www.w3.org/2000/svg" width="900" height="800"><rect width="900" height="800" fill="pink"/></svg>'}));
 await page.goto('/');
 await page.evaluate(async({item,pics})=>{await dbPutMany([{id:'archive-ready',title:item.title,text:'マイメロディ ルームシューズ',amazon:item.url,postedAt:'2025-01-01T00:00:00Z',images:[pics]}]);}, {item,pics});
 await page.reload();
 await expect(page.locator('#sanrioAmazonCards [data-today-card=amazon]')).toHaveCount(1,{timeout:20000});
 await page.locator('#sanrioAmazonCards').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#sanrioAmazonPostPhotos img')).toHaveCount(1);
 await page.getByRole('button',{name:'本文・写真を共有'}).click();
 const shared=await page.evaluate(()=>window.shared);
 expect(shared.text).toContain(item.url);expect(shared.files).toHaveLength(1);expect(shared.files[0].name).toContain(item.asin);
 await expect(page.locator('#sanrioAmazonDraftStatus')).toContainText('共有先で投稿内容を確認');
});
