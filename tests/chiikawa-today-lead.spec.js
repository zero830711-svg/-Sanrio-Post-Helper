const {test,expect}=require('@playwright/test');
// Existing interaction cases exercise the expanded sections. The compact-news
// suite separately checks the real collapsed initial state and user clicks.
test.beforeEach(async({page})=>{
 await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
  for(const id of ['otaNewsSourcePicker'])document.getElementById(id).open=true;
 }));
});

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
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const deck=page.locator('#otaTodayList'),cards=deck.locator('.ota-row'),lead=deck.locator('.ota-today-lead');
 await expect(cards.locator('strong')).toHaveText(picks.map(x=>x.title));
 await expect(lead).toHaveCount(1);
 await expect(lead).toContainText('掲載元の写真あり・利用可否は要確認');
 expect(await lead.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 const open=lead.getByRole('button',{name:'投稿準備'});
 expect((await open.boundingBox()).height).toBeGreaterThanOrEqual(44);
 const preview=lead.getByRole('button',{name:'おすすめ候補の写真欄を開く'});
 expect((await preview.boundingBox()).width).toBeGreaterThanOrEqual(44);
 await preview.click();
 await expect(page.locator('#otaPhotosTitle')).toBeFocused();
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
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const lead=page.locator('.ota-today-lead');
 await expect(lead).toContainText('写真を取得できませんでした');
 await expect(lead).not.toContainText('掲載元の写真あり');
 await expect(lead.getByRole('button',{name:'おすすめ候補の写真欄を開く'})).toBeDisabled();
 await expect(lead.getByRole('button',{name:'投稿準備'})).toBeEnabled();
});

test('an equal-date candidate can supply a photo preview, but never jumps a booking cutoff',async({page})=>{
 const date='2026-12-24';
 const bare={url:'https://chiikawamarket.jp/products/plain-priority-fixture',title:'ちいかわ 掲載元の写真なし',source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa'};
 const photographed={...bare,url:'https://chiikawamarket.jp/products/photo-priority-fixture',title:'ちいかわ 写真つきの同日候補',image:'https://cdn.shopify.com/s/files/1/0626/7142/1681/files/tie-break.png'};
 const cutoff={item:{url:'https://www.chiikawamogumogu.jp/2026/12/10/post-2908/',title:'鎌倉店 入店抽選',source:'ちいかわもぐもぐ本舗',extraSource:'mogumogu',manual:true,otaTopic:'chiikawa',schedule:'入店抽選：12/24 18:00まで'},reason:'booking_deadline_today',date,facts:{booking_deadline:date,bookingDeadlineAt:date+'T18:00:00+09:00'}};
 let candidates=[bare,photographed].map(item=>({item,reason:'release_today',date,facts:{release:date}}));
 await page.clock.setFixedTime(new Date(date+'T12:00:00+09:00'));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates,weekly:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const lead=page.locator('.ota-today-lead');
 await expect(lead).toContainText(photographed.title);
 candidates.push(cutoff);await page.locator('#otaTodayRefresh').click();
 await expect(lead).toContainText('今日18:00 抽選締切');
});

test('additional today candidates keep the top three intact and filter by verified schedule type',async({page})=>{
 const localDay=n=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date(Date.now()+n*86400000));
 const row=(i,kind,n)=>{const day=localDay(n),facts={[kind]:day};return {item:{url:'https://chiikawamarket.jp/products/today-more-'+i,title:'ちいかわ 追加候補商品'+i,source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date:localDay(0),dateFacts:facts},reason:kind+'_soon',date:day,facts};};
 const candidates=[row(1,'reservation',0),row(2,'release',0),row(3,'appearance',0),row(4,'event_start',2),...Array.from({length:7},(_,i)=>row(5+i,'release',3))];
 await page.setViewportSize({width:320,height:650});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:localDay(0),candidates,weekly:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const top=page.locator('#otaTodayList article'),more=page.locator('#otaTodayMore'),rows=page.locator('#otaTodayMoreList article');
 await expect(top).toHaveCount(3);
 await expect(top.first()).toContainText('追加候補商品1');
 await expect(more).toBeVisible();await expect(rows).toHaveCount(0);
 await more.locator('summary').click();await expect(rows).toHaveCount(5);
 await expect(rows.first()).toContainText('追加候補商品4');
 await more.getByRole('button',{name:'もっと見る（あと3件）'}).click();await expect(rows).toHaveCount(8);
 await more.getByRole('button',{name:'イベント',exact:true}).click();await expect(rows).toHaveCount(1);
 await expect(rows).toContainText('追加候補商品4');
 await expect(top).toHaveCount(3);
 await more.getByRole('button',{name:'ガチャ先行',exact:true}).click();await expect(rows).toHaveCount(0);
 await expect(page.locator('#otaTodayMoreStatus')).toContainText('この種類の追加候補はありません');
 await more.getByRole('button',{name:'イベント',exact:true}).click();
 await rows.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaTitle')).toContainText('追加候補商品4');
 await page.locator('#otaText').fill('追加候補の下書き');
 await page.locator('#otaBackBottom').click();await expect(rows).toContainText('追加候補商品4');
 await expect(more.getByRole('button',{name:'イベント',exact:true})).toHaveAttribute('aria-pressed','true');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('recent official announcement is not buried by duplicate routine store visits',async({page})=>{
 const today='2026-12-24',tomorrow='2026-12-25';
 const official={url:'https://odm-shop.talking.design/blogs/news/ck-usagi-hbd-2026',title:'ちいかわ HAPPY BIRTHDAYうさぎ 新商品',source:'Talking ODM',extraSource:'talking_odm',otaTopic:'chiikawa',manual:true,dateFacts:{announced:'2026-12-22',release:'2026-12-23'},schedule:'発売日：2026-12-23 / 受注生産',image:'https://cdn.shopify.com/s/files/1/0786/0538/6009/files/usagi.png'};
 const visits=[1,2,3].map(i=>({item:{url:`https://www.chiikawamogumogu.jp/2026/12/15/post-${i}/`,title:`ちいかわ 入店予約 店舗${i}`,source:'ちいかわもぐもぐ本舗',extraSource:'mogumogu',manual:true,otaTopic:'chiikawa',schedule:'入店予約対象日：12/25〜1/11'},date:tomorrow,reason:'event_start_soon',facts:{event_start:tomorrow,event_end:'2027-01-11'}}));
 await page.clock.setFixedTime(new Date(today+'T23:00:00+09:00'));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route(official.image,r=>r.fulfill({contentType:'image/png',body:png}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{talking_odm:{items:[official],failed:[]}}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:today,candidates:visits}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 await expect(page.locator('#otaTodayList .ota-today-lead')).toContainText(official.title);
 await expect(page.locator('#otaTodayList .ota-row')).toHaveCount(2);
 await expect(page.locator('#otaTodayList')).toContainText('新発表');
 await expect(page.locator('#otaList .ota-row').first()).toContainText(official.title);
 await page.locator('#otaTodayList .ota-today-lead').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaTitle')).toHaveText(official.title);
 await expect(page.locator('#otaOfficialAiMake')).toBeVisible();
 await expect(page.locator('#otaOfficialAiMake')).toBeEnabled();
});

test('daily growth slots include a future official dated collection, today launch, and tomorrow notice without duplicate or automatic posting',async({page})=>{
 const today='2026-12-25',tomorrow='2026-12-26',future='2027-01-08';
 const photo='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/growth-fixture.png';
 const product=(id,title,extra={})=>({url:'https://chiikawamarket.jp/products/'+id,title,source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',image:photo,...extra});
 const nowItem=product('growth-today','ちいかわ 今日の発売マスコット');
 const later=product('growth-tomorrow','ちいかわ 明日の発売ポーチ');
 const preview=product('growth-future','ちいかわ 「おモチ」なオデマスコット',{date:'2026-12-24T18:00:00+09:00',dateFacts:{release:future},releaseCollection:'https://chiikawamarket.jp/collections/20270108',schedule:'発売予定：'+future,offerAvailable:false,price:'1,210円'});
 const falsePreview=product('growth-invalid','ちいかわ 誤った発売予定',{...preview,url:'https://chiikawamarket.jp/products/growth-invalid',title:'ちいかわ 誤った発売予定',releaseCollection:'https://example.com/collections/20270108'});
 await page.clock.setFixedTime(new Date(today+'T09:00:00+09:00'));
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');window.posts=0;Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{window.posts++}})});
 await page.setViewportSize({width:320,height:700});
 await page.route(photo,r=>r.fulfill({contentType:'image/png',body:png}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[preview,falsePreview]:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:today,candidates:[{item:nowItem,date:today,reason:'release_today',facts:{release:today}},{item:later,date:tomorrow,reason:'release_soon',facts:{release:tomorrow}},{item:preview,date:'2026-12-24',reason:'listed',facts:{release:future,offerAvailable:false}}],weekly:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const cards=page.locator('#otaTodayList article');
 await expect(cards).toHaveCount(3);
 await expect(cards.nth(0)).toContainText('朝：今日の注目情報');
 await expect(cards.nth(1)).toContainText('昼：速報・新発表');
 await expect(cards.nth(1)).toContainText('発売予定・公式掲載');
 await expect(cards.nth(1)).toContainText('1/8');
 await expect(cards.nth(2)).toContainText('夜：明日の予定');
 await expect(page.locator('#otaTodayList')).not.toContainText('誤った発売予定');
 await cards.nth(1).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/2027年1月8日/);
 await expect(page.locator('#otaRelatedSources').getByRole('link',{name:'発売日一覧を確認'})).toHaveAttribute('href',preview.releaseCollection);
 await expect(page.locator('#otaText')).not.toHaveValue(/販売中|在庫あり/);
 expect(await page.evaluate(()=>window.posts)).toBe(0);
});
