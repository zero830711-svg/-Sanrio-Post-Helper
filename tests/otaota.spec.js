const {test,expect}=require('@playwright/test');
// Existing interaction cases exercise the expanded sections. The compact-news
// suite separately checks the real collapsed initial state and user clicks.
test.beforeEach(async({page})=>{
 await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
  for(const id of ['otaNewsSourcePicker'])document.getElementById(id).open=true;
 }));
});

const otaFixturePng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=','base64');
test.beforeEach(async({page})=>{
 await page.route('**/*',r=>r.request().resourceType()==='image'&&/^https:\/\//.test(r.request().url())?r.fulfill({contentType:'image/png',body:otaFixturePng}):r.fallback());
});
test.beforeEach(async({page})=>{
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:Object.fromEntries(['info','kitan','amiami','ensky','seven','movie','chiikawapark','mogumogu','namco','taito','lawson','family','bakery','ccp','talking_odm','anymy','furyu','gourmandise','gashaonline','stale','shindaikin','bandai_capsule','parade_caps','parade_prize','chiikawaland','marui_events','tokyo_bangai','abema_market','gigo','sega','takashimaya_kyoto','sogo_omiya','yz_goods','shobido','sunstar','lec','yamaka','morishita','ckrestaurant','ramenbuta','suizokukan','marimo','kamio','smallplanet','marushin','osk','beverly','tamadenco','sunarrow','skater','bushiroad','agatsuma','epoch','maxfactory','heart','marumiya','dreams'].map(k=>[k,{items:[],failed:[]}]))}}));
});

test.beforeEach(async({page})=>{await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date()),candidates:[]}}))});
test('otaota drafts and posting marks stay independent of Sanrio data',async({page})=>{
 const item={url:'https://prtimes.jp/main/html/rd/p/000000001.000000001.html',title:'ちいかわ 新商品',date:'2026-10-30',source:'PR TIMES',image:'https://prcdn.freetls.fastly.net/release_image/1/1/test.png'};let aiCalls=0;
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');localStorage.setItem('sanrioNewsMarks',JSON.stringify({'https://example.com/sanrio':'done'}));});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>{let a=new URL(r.request().url()).searchParams.get('action');if(a==='draft'){aiCalls++;return r.fulfill({json:{ok:true,text:'💖 新しいグッズです'}})}return r.fulfill({json:{ok:true,items:[item],failed:[],fetchedAt:'2026-10-30T00:00:00Z'}})});
 await page.goto('/');await page.locator('#accountOta').click();await expect(page.locator('#otaPanel')).toBeVisible();await expect(page.locator('#accountOta')).toHaveText('ちいかわfan info');await expect(page.locator('#otaHeader .badge')).toHaveText('ちいかわfan info');await expect(page.locator('[data-ota-category]')).toHaveCount(0);await expect(page.locator('#homeTodayTab')).toBeHidden();await page.locator('#otaRefresh').click();await expect(page.locator('#otaList')).toContainText('ちいかわ');await expect(page.locator('#otaList .ota-thumb')).toHaveAttribute('src',item.image);await expect(page.locator('#otaList')).toContainText('発表 10/30');await expect(page.locator('[data-ota-filter="all"]')).toHaveAttribute('aria-pressed','true');await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();expect(aiCalls).toBe(0);await page.locator('#otaText').fill('自分で編集した文章');await page.locator('#otaBack').click();await page.reload();await expect(page.locator('#otaPanel')).toBeVisible();await page.locator('[data-ota-filter="draft"]').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();await expect(page.locator('#otaText')).toHaveValue('自分で編集した文章');await page.locator('#otaDone').click();await page.locator('#accountSanrio').click();await expect(page.locator('#homeTodayTab')).toBeVisible();expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('sanrioNewsMarks')))).toEqual({'https://example.com/sanrio':'done'});
});
test('otaota editor saves reply and shows article photos with explicit rights confirmation',async({page})=>{
 const url='https://prtimes.jp/main/html/rd/p/000000001.000000001.html',photo='https://prcdn.freetls.fastly.net/release_image/1/1/test.png';let aiCalls=0,imageCalls=0;
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>{const a=new URL(r.request().url()).searchParams.get('action');if(a==='draft'){aiCalls++;return r.fulfill({json:{ok:true,text:'💖 生成文'}})}return r.fulfill({json:{ok:true,items:[{url,title:'ちいかわ 新商品',date:'2026-10-30',image:photo}],failed:[],fetchedAt:'2026-10-30T00:00:00Z'}})});
 await page.route('**/news.php?**',r=>{const a=new URL(r.request().url()).searchParams.get('action');if(a==='image'){imageCalls++;return r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=','base64')})}return r.fulfill({json:{ok:true,item:{url,title:'ちいかわ 新商品',images:[photo],facts:[{text:'11月発売予定'}]}}})});
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();await expect(page.locator('#otaImages img')).toHaveCount(1);expect(aiCalls).toBe(0);await openChiikawaReply(page);await page.locator('#otaReply').fill('自分の返信 https://example.com/search?q=original');await page.getByLabel('写真1を選択').check();await expect.poll(()=>imageCalls).toBe(1);await expect(page.locator('#otaShare')).toBeEnabled();await page.locator('#otaBack').click();await page.reload();await page.locator('[data-ota-filter="draft"]').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();await expect(page.locator('#otaReply')).toHaveValue('自分の返信 https://example.com/search?q=original');await expect(page.getByLabel('写真1を選択')).toBeChecked();
});
test('free-account count includes source URL and blocks overlong sharing without changing drafts',async({page})=>{
 const url='https://prtimes.jp/main/html/rd/p/000000001.000000001.html';
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');window.shareCalls=[];Object.defineProperty(navigator,'share',{configurable:true,value:async d=>window.shareCalls.push(d.text)});});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[{url,title:'ちいかわ 新商品',date:'2026-10-30'}],failed:[],fetchedAt:'2026-10-30T00:00:00Z'}}));
 await page.route('**/news.php?**',r=>r.fulfill({json:{ok:true,item:{url,images:[],facts:[]}}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await page.locator('#otaText').fill('あ'.repeat(130));await expect(page.locator('#otaCount')).toContainText('260 / 280');await page.locator('#otaIncludeLink').check();await expect(page.locator('#otaCount')).toContainText('文字数を超えています');await page.locator('#otaShare').click();expect(await page.evaluate(()=>window.shareCalls)).toEqual([]);await expect(page.locator('#otaText')).toHaveValue('あ'.repeat(130));
 await page.locator('#otaText').fill('あ'.repeat(100));await page.locator('#otaShare').click();expect(await page.evaluate(()=>window.shareCalls.length)).toBe(1);expect(await page.evaluate(()=>window.shareCalls[0])).toContain(url);
 await openChiikawaReply(page);await page.locator('#otaReply').fill('あ'.repeat(141));await expect(page.locator('#otaReplyCount')).toContainText('282 / 280');
});
test('combine four or eight selected article photos and restore the selection',async({page})=>{
 const url='https://prtimes.jp/main/html/rd/p/000000001.000000001.html';const photos=Array.from({length:8},(_,i)=>`https://prcdn.freetls.fastly.net/release_image/1/1/photo${i}.png`);
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');window.shared=[];Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});Object.defineProperty(navigator,'share',{configurable:true,value:async d=>{window.shared.push((d.files||[]).map(f=>({name:f.name,type:f.type,size:f.size})));}})});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[{url,title:'ちいかわ 新商品',date:'2026-10-30'}],failed:[],fetchedAt:'2026-10-30T00:00:00Z'}}));
 await page.route('**/news.php?**',r=>{const action=new URL(r.request().url()).searchParams.get('action');if(action==='image')return r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=','base64')});return r.fulfill({json:{ok:true,item:{url,images:photos,facts:[]}}})});
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();await expect(page.locator('#otaImages img')).toHaveCount(8);await page.locator('#otaText').fill('新商品');await page.locator('[data-ota-collage-size="4"]').click();
 for(let i=1;i<=4;i++)await page.getByLabel(`写真${i}を選択`).check();await expect(page.locator('#otaPhotoStatus')).toContainText('共有用 1枚を準備', {timeout:20000});await expect(page.locator('#otaCollagePreview img')).toHaveCount(1);await page.locator('#otaShare').click();expect((await page.evaluate(()=>window.shared))[0]).toHaveLength(1);for(let i=1;i<=4;i++)await page.getByLabel(`写真${i}を選択`).uncheck();await page.locator('#otaShare').click();expect((await page.evaluate(()=>window.shared))[1]).toHaveLength(0);for(let i=1;i<=4;i++)await page.getByLabel(`写真${i}を選択`).check();
 for(let i=5;i<=8;i++)await page.getByLabel(`写真${i}を選択`).check();await expect(page.locator('#otaPhotoStatus')).toContainText('共有用 2枚を準備', {timeout:20000});await page.locator('#otaShare').click();expect((await page.evaluate(()=>window.shared))[2]).toHaveLength(2);
 await page.locator('#otaBack').click();await page.reload();await page.locator('[data-ota-filter="draft"]').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();await expect(page.locator('[data-ota-collage-size="4"]')).toHaveAttribute('aria-pressed','true');await expect(page.getByLabel('写真8を選択')).toBeChecked();await expect(page.locator('#otaPhotoStatus')).toContainText('共有用 2枚を準備',{timeout:20000});
});
test('mobile jumps between body, photos and share without altering the draft',async({page})=>{
 const url='https://prtimes.jp/main/html/rd/p/000000001.000000001.html';
 const photos=[1,2].map(n=>'https://prcdn.freetls.fastly.net/release_image/1/1/photo'+n+'.png');
 await page.setViewportSize({width:390,height:750});
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  window.calls=[];
  Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
  Object.defineProperty(navigator,'share',{configurable:true,value:async d=>window.calls.push({text:d.text,files:d.files?.length??0})});
 });
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/chiikawa-collect.php?**',r=>r.fulfill({json:{ok:true,feeds:{},asOf:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date()),candidates:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[{url,title:'ちいかわ 新商品',source:'PR TIMES'}],failed:[]}}));
 await page.route('**/news.php?**',r=>new URL(r.request().url()).searchParams.get('action')==='image'?
  r.fulfill({contentType:'image/png',body:otaFixturePng}):r.fulfill({json:{ok:true,item:{url,images:photos,facts:[]}}}));
 await page.route('https://prcdn.freetls.fastly.net/**',r=>r.fulfill({contentType:'image/png',body:otaFixturePng}));
 await page.goto('/');
 await page.locator('#accountOta').click();
 await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 const nav=page.getByRole('navigation',{name:'投稿準備の移動'});
 await nav.getByRole('button',{name:'本文へ'}).click();
 await expect(page.locator('#otaBodyStart')).toBeFocused();
 await page.locator('#otaText').fill('手直しした投稿文');
 await nav.getByRole('button',{name:'写真へ'}).click();
 await expect(page.locator('#otaPhotosTitle')).toBeFocused();
 await expect(nav).toBeInViewport();
 const photo=n=>page.getByRole('checkbox',{name:'写真'+n+'を選択'});
 await expect(photo(1)).not.toBeChecked();
 await expect(photo(2)).not.toBeChecked();
 await photo(1).check();
 await photo(2).check();
 await photo(1).uncheck();
 await expect(nav.getByRole('button',{name:'写真へ（1枚選択中）'})).toBeInViewport();
 await nav.getByRole('button',{name:'共有へ'}).click();
 await expect(page.locator('#otaShareStart')).toBeFocused();
 await expect(page.locator('#otaShare')).toBeInViewport();
 expect(await page.evaluate(()=>window.calls)).toEqual([]);
 await page.locator('#otaShare').click();
 expect(await page.evaluate(()=>window.calls)).toEqual([{text:'手直しした投稿文',files:1}]);
 await page.locator('#otaBackBottom').click();
 await page.reload();
 await page.locator('[data-ota-filter="draft"]').click();
 await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue('手直しした投稿文');
 await expect(photo(1)).not.toBeChecked();
 await expect(photo(2)).toBeChecked();
});

test('saved photos survive slow or failed article detail, then return on retry',async({page})=>{
 const url='https://prtimes.jp/main/html/rd/p/000000001.000000001.html';
 const photo='https://prcdn.freetls.fastly.net/release_image/1/1/photo1.png';
 let mode='slow',release,requested=false;
 const gate=new Promise(resolve=>release=resolve);
 await page.addInitScript(({url,photo})=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  if(!localStorage.getItem('otaotaNewsV1'))localStorage.setItem('otaotaNewsV1',JSON.stringify({[url]:{
   item:{url,title:'ちいかわ 新商品',source:'PR TIMES'},text:'保存済みの本文',photos:[photo]
  }}));
 },{url,photo});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/chiikawa-collect.php?**',r=>r.fulfill({json:{ok:true,feeds:{},asOf:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date()),candidates:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[{url,title:'ちいかわ 新商品',source:'PR TIMES'}],failed:[]}}));
 await page.route('**/news.php?**',async r=>{
  if(new URL(r.request().url()).searchParams.get('action')==='image')return r.fulfill({contentType:'image/png',body:otaFixturePng});
  if(mode==='slow'){requested=true;await gate;return r.fulfill({status:503,json:{ok:false}}).catch(()=>{});}
  return mode==='fail'?r.fulfill({status:503,json:{ok:false}}):r.fulfill({json:{ok:true,item:{url,images:[photo],facts:[]}}});
 });
 await page.route('https://prcdn.freetls.fastly.net/**',r=>r.fulfill({contentType:'image/png',body:otaFixturePng}));
 await page.goto('/');
 await page.locator('#accountOta').click();
 const open=()=>page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 const savedPhotos=()=>page.evaluate(url=>JSON.parse(localStorage.getItem('otaotaNewsV1'))[url].photos,url);
 await open();
 await expect.poll(()=>requested).toBe(true);
 await expect(page.locator('#otaShare')).toBeDisabled();
 await page.locator('#otaText').fill('読み込み中に編集');
 expect(await savedPhotos()).toEqual([photo]);
 await page.locator('#otaBack').click();
 expect(await savedPhotos()).toEqual([photo]);
 mode='fail';release();
 await open();
 await expect(page.locator('#otaPhotoStatus')).toContainText('選択を保持しています');
 await expect(page.locator('#otaShare')).toBeDisabled();
 await page.locator('#otaText').fill('エラー後も編集');
 expect(await savedPhotos()).toEqual([photo]);
 mode='ok';
 await page.locator('#otaDetailRetry').click();
 await expect(page.getByRole('checkbox',{name:'写真1を選択'})).toBeChecked();
 await expect(page.locator('#otaShare')).toBeEnabled();
 await expect(page.locator('#otaText')).toHaveValue('エラー後も編集');
});

test('manual entry form is absent from otaota news',async({page})=>{
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('#otaManualTitle, #otaManualUrl, #otaManualAdd')).toHaveCount(0);
 await expect(page.locator('#otaList')).toBeVisible();
});

test('saved draft flags new facts only from the same live official listing without rewriting its content',async({page})=>{
 const url='https://chiikawamarket.jp/products/single-listing';
 const photo='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/unmodified.png';
 const old={url,title:'ちいかわ 抱っこぬいぐるみ【2027年1月18日発売】',source:'ちいかわマーケット',market:true,manual:true,price:'1,650円',image:photo};
 const current={...old,title:'ちいかわ 抱っこぬいぐるみ【2027年1月25日発売予定】',price:'1,980円'};
 let phase='snapshot';
 await page.setViewportSize({width:390,height:750});
 await page.addInitScript(({url,old,photo})=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  if(!localStorage.getItem('otaotaNewsV1'))localStorage.setItem('otaotaNewsV1',JSON.stringify({[url]:{
   item:old,text:'手直しした投稿文',reply:'自分で編集した返信',photos:[photo]
  }}));
 },{url,old,photo});
 await page.route('https://cdn.shopify.com/**',r=>r.fulfill({body:otaFixturePng,contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'}}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>{
  const market=new URL(r.request().url()).searchParams.get('action')==='market';
  const items=phase==='missing'?[{...old,title:'ちいかわ 抱っこぬいぐるみ',price:''},
   {...current,url:'https://chiikawamarket.jp/products/different-listing'}]:[current];
  return r.fulfill({json:{ok:true,items:market?items:[],failed:[],snapshot:market&&phase==='snapshot'}});
 });
 await page.goto('/');
 await page.locator('#accountOta').click();
 const openDraft=async()=>{
  await page.locator('[data-ota-filter="draft"]').click();
  await expect(page.locator('#otaRefresh')).toBeEnabled();
  await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 };
 const panel=page.locator('#otaListingUpdate');
 await openDraft();
 await expect(panel).toBeHidden(); // previous-data cache is not confirmation
 phase='missing';await page.reload();await openDraft();
 await expect(panel).toBeHidden(); // missing field isn't a change, and a different listing can't supply it
 phase='changed';await page.reload();await openDraft();
 await expect(panel).toBeVisible();
 await expect(panel).toContainText('発売日：2027/1/18 → 2027/1/25');
 await expect(panel).toContainText('掲載価格：1,650円 → 1,980円');
 await expect(panel.getByRole('link',{name:/公式ページ/})).toHaveAttribute('href',url);
 await expect(page.locator('#otaText')).toHaveValue('手直しした投稿文');
 await expect(page.locator('#otaReply')).toHaveValue('自分で編集した返信');
 await expect(page.getByRole('checkbox',{name:'写真1を選択'})).toBeChecked();
 await page.locator('#otaText').fill('差分を見ながら手で直した本文');
 await expect(panel).toBeVisible();
 await panel.getByRole('button',{name:'差分を確認した'}).click();
 await expect(panel).toBeHidden();
 await page.reload();await openDraft();
 await expect(panel).toBeHidden();
 await expect(page.locator('#otaText')).toHaveValue('差分を見ながら手で直した本文');
 await expect(page.locator('#otaReply')).toHaveValue('自分で編集した返信');
 await expect(page.getByRole('checkbox',{name:'写真1を選択'})).toBeChecked();
});

test('filters unrelated fashion candidates while retaining character goods',async({page})=>{
 const items=[{url:'https://prtimes.jp/1',title:'韓国発ベビー・キッズ服ブランド「モイモルン」POP UP STORE'},{url:'https://prtimes.jp/2',title:'THE FRANKIE SHOPが、H BEAUTY&YOUTHにてPOPUPを開催'},{url:'https://prtimes.jp/3',title:'Able Carry POP-UPイベントを開催'},{url:'https://prtimes.jp/4',title:'ちいかわの新作グッズとポップアップ'}];
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items,failed:[],fetchedAt:'2026-11-05T00:00:00Z'}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();
 await expect(page.locator('#otaList')).toContainText('ちいかわ');await expect(page.locator('#otaList')).not.toContainText('モイモルン');await expect(page.locator('#otaList')).not.toContainText('FRANKIE');await expect(page.locator('#otaList')).not.toContainText('Able Carry');
});

test('AI draft uses actual link setting for length checks',async({page})=>{
 const url='https://prtimes.jp/main/html/rd/p/000000001.000000001.html',text='あ'.repeat(130);
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/news.php?**',r=>r.fulfill({json:{ok:true,item:{images:[],facts:[]}}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:new URL(r.request().url()).searchParams.get('action')==='draft'?{ok:true,text}:{ok:true,items:[{url,title:'ちいかわ 新商品'}],failed:[],fetchedAt:'2026-11-07T00:00:00Z'}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await page.locator('#otaAi').click();await expect(page.locator('#otaOfficialAiText')).toHaveValue(text);await page.locator('#otaOfficialAiUse').click();await expect(page.locator('#otaText')).toHaveValue(text);
 await page.locator('#otaText').fill('元の文章');await page.locator('#otaIncludeLink').check();await page.locator('#otaAi').click();await expect(page.locator('#otaText')).toHaveValue('元の文章');await expect(page.locator('#otaEditorStatus')).toContainText('長すぎます');
});

test('excludes game and specified franchise news while retaining character goods',async({page})=>{
 const items=[{url:'https://prtimes.jp/1',title:'11月6日より初展示！ TEKKEN 8 ニーナ フィギュア'},{url:'https://prtimes.jp/2',title:'仮面ライダーカブト エポスカード 誕生'},{url:'https://prtimes.jp/3',title:'ノーゲーム・ノーライフ 白 のフィギュア'},{url:'https://prtimes.jp/4',title:'ちいかわと一緒にスポーツを楽しめるイベント'},{url:'https://prtimes.jp/5',title:'ディズニー新作ぬいぐるみ登場'},{url:'https://prtimes.jp/6',title:'ちいかわの新作ゲームを配信開始'}];
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items,failed:[],fetchedAt:'2026-11-07T00:00:00Z'}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();const list=page.locator('#otaList');await expect(list).toContainText('ちいかわと一緒');await expect(list).not.toContainText('ディズニー');await expect(list).not.toContainText('TEKKEN');await expect(list).not.toContainText('仮面ライダー');await expect(list).not.toContainText('ノーゲーム');await expect(list).not.toContainText('新作ゲーム');
});

test('limits every status to Chiikawa without deleting saved data',async({page})=>{
 const items=[{url:'https://prtimes.jp/a',title:'ちいかわ 新作'},{url:'https://prtimes.jp/b',title:'ポケモン 新商品'},{url:'https://prtimes.jp/c',title:'ディズニー 新作'}, {url:'https://prtimes.jp/d',title:'一般記事'}, {url:'https://prtimes.jp/e',title:'ハチワレの新作',otaTopic:'chiikawa'}];
 const saved=Object.fromEntries([
 {item:{url:'https://prtimes.jp/saved-a',title:'ちいかわ 保存済み'},text:'保存した本文',rakuten:'https://example.com/search?q=original'},
 ...['draft','done','skip'].map(state=>({item:{url:'https://prtimes.jp/saved-'+state,title:'別作品 '+state,otaTopic:'pokemon'},state,text:'他作品の本文'}))
 ].map(v=>[v.item.url,v]));
 await page.addInitScript(saved=>{localStorage.setItem('sanrioCloudSyncKey','test-key');if(!localStorage.getItem('otaotaNewsV1'))localStorage.setItem('otaotaNewsV1',JSON.stringify(saved));},saved);
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items,failed:[],fetchedAt:'2026-11-07T00:00:00Z'}}));await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();let list=page.locator('#otaList');await expect(list).toContainText('ちいかわ 新作');await expect(list).toContainText('ハチワレの新作');await expect(list).not.toContainText('ポケモン');await expect(list).not.toContainText('ディズニー');await expect(list).not.toContainText('一般記事');
 for(const state of ['draft','done','skip','everything']){await page.locator('[data-ota-filter="'+state+'"]').click();await expect(list).not.toContainText('別作品');}
 await page.locator('[data-ota-filter="draft"]').click();await expect(list).toContainText('ちいかわ 保存済み');await list.getByRole('button',{name:'投稿準備'}).click();await expect(page.locator('#otaText')).toHaveValue('保存した本文');await expect(page.locator('#otaRakuten')).toHaveValue('https://example.com/search?q=original');await page.locator('#otaBack').click();
 const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('otaotaNewsV1')));for(const state of ['draft','done','skip'])expect(after['https://prtimes.jp/saved-'+state]).toEqual(saved['https://prtimes.jp/saved-'+state]);
});

test('manufacturer source tabs keep candidates separate',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));await page.route('**/otaota.php?**',r=>{const a=new URL(r.request().url()).searchParams.get('action');if(a==='manufacturer_detail')return r.fulfill({json:{ok:true,item:{images:['https://www.bandai.co.jp/candy/published/bnc_files/product/h78/000000486850hk-product-main.jpg'],facts:[]}}});if(a==='draft')return r.fulfill({json:{ok:true,text:'ちいかわの新商品です #ちいかわ'}});if(a==='manufacturer_image')return r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=','base64')});const item=a==='bandai'?{url:'https://www.bandai.co.jp/candy/products/2026/4570117923098000.html',title:'ちいかわ 缶バッジ',source:'バンダイ',otaTopic:'chiikawa',manufacturer:true,manual:true,thumbnail:'https://www.bandai.co.jp/candy/published/bnc_files/product/h78/000000486850hk-product-main.jpg'}:a==='takara'?{url:'https://www.takaratomy-arts.co.jp/items/item.html?n=Y904455',title:'ちいかわ フィギュア',source:'タカラトミーアーツ',otaTopic:'chiikawa',manufacturer:true,manual:true}:{url:'https://prtimes.jp/main/html/rd/p/1.2.html',title:'ちいかわ 新商品',source:'PR TIMES'};return r.fulfill({json:{ok:true,items:[item],failed:[],fetchedAt:'2026-11-07T00:00:00Z'}})});
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();await expect(page.locator('#otaList')).toContainText('ちいかわ 新商品');await page.locator('[data-ota-source="bandai"]').click();await expect(page.locator('#otaList')).toContainText('ちいかわ 缶バッジ');await expect(page.locator('#otaList .ota-thumb')).toHaveAttribute('src','https://www.bandai.co.jp/candy/published/bnc_files/product/h78/000000486850hk-product-main.jpg');await expect(page.locator('#otaList')).not.toContainText('ちいかわ 新商品');await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();await expect(page.locator('#otaSource')).toHaveAttribute('href','https://www.bandai.co.jp/candy/products/2026/4570117923098000.html');await expect(page.locator('#otaAi')).toBeEnabled();await expect(page.locator('#otaImages img')).toHaveCount(1);await page.locator('#otaAi').click();await expect(page.locator('#otaOfficialAiText')).toHaveValue('ちいかわの新商品です #ちいかわ');await page.locator('#otaOfficialAiUse').click();await expect(page.locator('#otaText')).toHaveValue('ちいかわの新商品です #ちいかわ');await page.getByLabel('写真1を選択').check();await expect(page.locator('#otaPhotoStatus')).toContainText('準備しました');await page.locator('#otaBack').click();await page.locator('[data-ota-source="takara"]').click();await expect(page.locator('#otaList')).toContainText('ちいかわ フィギュア');
});

test('shows acquired and filtered counts and explains an empty status',async({page})=>{
 const url='https://prtimes.jp/main/html/rd/p/1.2.html', item={url,title:'ちいかわ 新作グッズ',source:'PR TIMES'};
 await page.addInitScript(({item})=>{localStorage.setItem('sanrioCloudSyncKey','test-key');localStorage.setItem('otaotaNewsV1',JSON.stringify({[item.url]:{item,state:'done'}}))},{item});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[item],fetchedAt:'2026-11-07T00:00:00Z'}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();
 await expect(page.locator('#otaStatus')).toContainText('取得 1件');await expect(page.locator('#otaStatus')).toContainText('現在の条件：0件');await page.getByRole('button',{name:'すべての投稿状況を見る'}).click();await expect(page.locator('#otaList')).toContainText('ちいかわ');await expect(page.locator('#otaStatus')).toContainText('現在の条件：1件');
});
test('retries detail and photo failures without losing the edited draft',async({page})=>{
 const url='https://www.bandai.co.jp/candy/products/2026/4570117923098000.html',photo='https://www.bandai.co.jp/candy/published/a.jpg';let details=0,images=0;
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>{const a=new URL(r.request().url()).searchParams.get('action');if(a==='manufacturer_detail'){details++;return r.fulfill(details===1?{status:500,json:{ok:false,error:'取得失敗'}}:{json:{ok:true,item:{images:[photo],facts:[]}}})}if(a==='manufacturer_image'){images++;return r.fulfill(images===1?{status:500,body:'error'}:{contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=','base64')})}return r.fulfill({json:{ok:true,items:[{url,title:'ちいかわ 新作グッズ',source:'バンダイ',manufacturer:true,manual:true}],fetchedAt:'2026-11-07T00:00:00Z'}})});
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('[data-ota-source="bandai"]').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();await page.locator('#otaText').fill('編集中の文章');
 await expect(page.locator('#otaDetailRetry')).toBeVisible();await page.locator('#otaDetailRetry').click();await expect(page.locator('#otaImages img')).toHaveCount(1);await page.getByLabel('写真1を選択').check();await expect(page.locator('#otaPhotoRetry')).toBeVisible();await page.locator('#otaPhotoRetry').click();await expect(page.locator('#otaPhotoStatus')).toContainText('準備しました');await expect(page.locator('#otaText')).toHaveValue('編集中の文章');
});

test('warns about a similar candidate from a previously viewed source without hiding it',async({page})=>{
 const title='ちいかわ きらきらリボンチャームグミ 新発売';
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>{const a=new URL(r.request().url()).searchParams.get('action');const item=a==='bandai'?{url:'https://www.bandai.co.jp/candy/products/2026/1.html',source:'バンダイ',title}:{url:'https://prtimes.jp/main/html/rd/p/1.2.html',source:'PR TIMES',title};return r.fulfill({json:{ok:true,items:[item],fetchedAt:'2026-11-07T00:00:00Z'}})});
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();await page.locator('[data-ota-source="bandai"]').click();await expect(page.locator('#otaList')).toContainText('似た候補があります');await expect(page.locator('#otaList')).toContainText(title);await expect(page.locator('#otaList').getByRole('button',{name:'投稿準備'})).toBeVisible();
});

test('rejects the former character categories and retains only Chiikawa',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 const items=[['おぱんちゅうさぎ','opanchu'],['ピングー','pingu'],['mofusand','mofusand'],['Pingu','pingu'],['リラックマ','sanx'],['すみっコぐらし','sanx'],['サンリオ','chiikawa'],['ちいかわ','chiikawa']].map(([name,otaTopic],i)=>({url:'https://prtimes.jp/'+i,title:name+' 新作',source:'PR TIMES',otaTopic}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items,failed:[],fetchedAt:'2026-11-07T00:00:00Z'}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();await expect(page.locator('#otaList .ota-row')).toHaveCount(1);await expect(page.locator('#otaList')).toContainText('ちいかわ');
});

test('all sources load on entry, distinguish failure, and preserve the official product editor',async({page})=>{
 await page.setViewportSize({width:320,height:700});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 const url='https://chiikawamarket.jp/products/4571609413806',img='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/sample.jpg?v=123';
 const official={url,title:'ちいかわ マスコット',source:'ちいかわマーケット',market:true,manual:true,schedule:'予約商品（受付状況は公式ページへ）',date:'2026-12-18T11:00:00+09:00',price:'3,080円',image:img};
 const requests=new Set();
 await page.route('**/otaota.php?**',r=>{const a=new URL(r.request().url()).searchParams.get('action');requests.add(a);if(a==='takara')return r.fulfill({status:502,json:{ok:false}});return r.fulfill({json:{ok:true,items:a==='market'?[official]:a==='list'?[{url:'https://prtimes.jp/a',title:'ちいかわ イベント',source:'PR TIMES',date:'2026-12-17'}]:[],failed:[]}})});
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('[data-ota-source=any]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#otaList .ota-row')).toHaveCount(2);
 await expect(page.locator('#otaList .ota-row').first()).toContainText('公式掲載 12/18');
 await expect(page.locator('#otaList .ota-thumb').first()).toHaveAttribute('src',img);
 await expect(page.locator('#otaStatus')).toContainText('取得できなかった情報元：タカラトミーアーツ');
 expect([...requests].sort()).toEqual(['bandai','list','market','takara']);
 expect(await page.locator('#otaPanel').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 await page.locator('[data-ota-source=takara]').click();await expect(page.locator('#otaList')).toContainText('確認できなかった情報元');
 await page.locator('[data-ota-source=bandai]').click();await expect(page.locator('#otaList')).toContainText('取得した情報元に候補はありません');
 await page.locator('[data-ota-source=market]').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaSource')).toHaveAttribute('href',url);await expect(page.locator('#otaAi')).toBeDisabled();
 await page.locator('#otaText').fill('保存テスト');await page.locator('#otaBack').click();
 await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();await expect(page.locator('#otaText')).toHaveValue('保存テスト');
});

test('Chiikawa Market allows immediate selection and shares only selected originals by explicit action',async({page})=>{
 const title='ちいかわ ちいプラ ちいかわと自転車【2026年12月18日先行予約・2026年12月25日発売】',url='https://chiikawamarket.jp/products/4571609412267';
 const image1='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/official1.png?v=10',image2=image1.replace('official1','official2');
 const item={title,url,source:'ちいかわマーケット',market:true,manual:true,price:'1,650円',date:'2026-12-18T11:00:00+09:00',image:image1,images:[image1,image2,'https://other.example/wrong.png']};
 let downloads=0;
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');window.shares=[];Object.defineProperty(navigator,'share',{configurable:true,value:async d=>window.shares.push({text:d.text,files:(d.files||[]).map(f=>f.name)})});Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true})});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[item]:[],failed:[]}}));
 await page.route('https://cdn.shopify.com/**',r=>{if(r.request().resourceType()==='fetch')downloads++;return r.fulfill({headers:{'content-type':'image/png','access-control-allow-origin':'*'},body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=','base64')})});
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaImages img')).toHaveCount(2);await expect(page.getByLabel('写真1を選択')).toBeEnabled();await expect(page.locator('#otaMarketRightsCheck')).toHaveCount(0);await expect(page.locator('#otaMarketRightsNote')).toBeVisible();expect(downloads).toBe(0);
 await expect(page.locator('#otaAi')).toBeHidden();await expect(page.locator('#otaCollageControls')).toBeVisible();
 await page.locator('#otaMarketDraft').click();
 const text=await page.locator('#otaText').inputValue();
 expect(text).toContain('先行予約：2026年12月18日');expect(text).toContain('発売日：2026年12月25日');expect(text).toContain('1,650円');expect(text).not.toContain('予約受付中');
 await page.locator('#otaText').fill('既存の編集内容');await page.locator('#otaMarketDraft').click();await expect(page.locator('#otaText')).toHaveValue('既存の編集内容');
 await page.getByLabel('写真2を選択').check();await expect(page.locator('#otaPhotoStatus')).toContainText('1枚を準備しました');
 expect(downloads).toBe(1);expect(await page.evaluate(()=>window.shares.length)).toBe(0);
 await page.locator('#otaShare').click();await expect.poll(()=>page.evaluate(()=>window.shares)).toEqual([{text:'既存の編集内容',files:['chiikawa-photo-2.png']}]);
 await page.locator('#otaBack').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.getByLabel('写真2を選択')).toBeChecked();await expect(page.locator('#otaShare')).toBeEnabled();expect(await page.evaluate(()=>window.shares.length)).toBe(1);
});

test('builds two-up, four-up, and six-up collages as soon as official market photos are selected',async({page})=>{
 const url='https://chiikawamarket.jp/products/4571609412267';
 const photos=Array.from({length:7},(_,i)=>'https://cdn.shopify.com/s/files/1/0626/7142/1681/files/p'+i+'.png');
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');window.preparedFiles=[];Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});Object.defineProperty(navigator,'share',{configurable:true,value:async d=>window.preparedFiles.push((d.files||[]).map(f=>f.name))})});
 const pixels=await page.evaluate(async()=>Promise.all(['#f00000','#0040ff','#00c000'].map(async color=>{const c=document.createElement('canvas');c.width=400;c.height=200;const g=c.getContext('2d');g.fillStyle=color;g.fillRect(0,0,400,200);return c.toDataURL('image/png').split(',')[1]})));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[{url,title:'ちいかわ 写真サンプル',source:'ちいかわマーケット',market:true,manual:true,images:photos}]:[],failed:[]}}));
 await page.route('https://cdn.shopify.com/**',r=>{const n=photos.indexOf(r.request().url());return r.fulfill({headers:{'content-type':'image/png','access-control-allow-origin':'*'},body:Buffer.from(pixels[n%3]||pixels[0],'base64')})});
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaImages img')).toHaveCount(7);
 await page.locator('#otaText').fill('ちいかわ');
 await page.getByRole('button',{name:'2枚を上下'}).click();
 await page.getByLabel('写真1を選択').check();await page.getByLabel('写真2を選択').check();
 await expect(page.locator('#otaCollageRightsCheck')).toHaveCount(0);
 await expect(page.locator('#otaCollageNote')).toContainText('加工が許可されている写真');
 expect(await page.evaluate(()=>window.preparedFiles.length)).toBe(0);
 const preview=page.locator('#otaCollagePreview img').first();
 const colors=()=>preview.evaluate(async img=>{await img.decode();const cv=document.createElement('canvas');cv.width=img.naturalWidth;cv.height=img.naturalHeight;const g=cv.getContext('2d');g.drawImage(img,0,0);return [0.25,0.75].map(y=>{const p=g.getImageData(Math.floor(cv.width/2),Math.floor(cv.height*y),1,1).data;return p[0]>p[2]?'red':'blue'});});
 await expect(preview).toBeVisible();expect(await colors()).toEqual(['red','blue']);
 await page.getByRole('button',{name:'上下を入れ替え'}).click();await expect(preview).toBeVisible();expect(await colors()).toEqual(['blue','red']);
 await page.getByRole('button',{name:'4枚ずつ'}).click();
 for(let i=3;i<=4;i++)await page.getByLabel('写真'+i+'を選択').check();
 await expect(page.locator('#otaPhotoStatus')).toContainText('写真 4枚から共有用 1枚');
 expect(await preview.evaluate(async i=>{await i.decode();return [i.naturalWidth,i.naturalHeight]})).toEqual([1600,1600]);
 await page.getByRole('button',{name:'余白を詰める'}).click();
 await expect(page.locator('#otaCollageCompact')).toHaveAttribute('aria-pressed','true');
 await expect(preview).toBeVisible();expect(await preview.evaluate(async i=>{await i.decode();return i.naturalHeight})).toBeLessThan(1600);
 await page.getByRole('button',{name:'6枚ずつ'}).click();
 for(let i=5;i<=7;i++)await page.getByLabel('写真'+i+'を選択').check();
 await expect(page.locator('#otaPhotoStatus')).toContainText('写真 7枚から共有用 2枚');
 expect(await preview.evaluate(async i=>{await i.decode();return [i.naturalWidth,i.naturalHeight]})).toEqual([1600,2400]);
 await page.locator('#otaShare').click();await expect.poll(()=>page.evaluate(()=>window.preparedFiles)).toEqual([['news-collage-1.png','chiikawa-photo-7.png']]);
});

test('shows three database-backed picks, restores drafts and skips handled candidates without auto posting',async({page})=>{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 await page.setViewportSize({width:320,height:700});
 const candidate=(id,reason='release_today')=>({item:{url:'https://chiikawamarket.jp/products/test-'+id,dailyKey:'item-'+id,title:'ちいかわ 当日候補 '+id,source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',price:'1,650円'},reason,date,facts:{release:date,price:'1,650円'}});
 const choices=[candidate(1),candidate(1),candidate(2),candidate(3),candidate(4),candidate(5),candidate(6)];
 await page.addInitScript(items=>{localStorage.setItem('sanrioCloudSyncKey','test-key');localStorage.setItem('otaotaNewsV1',JSON.stringify({[items[2].item.url]:{item:items[2].item,state:'done'},[items[3].item.url]:{item:items[3].item,state:'skip'},[items[4].item.url]:{item:items[4].item,text:'編集済みの本文'}}));window.sends=0;Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{window.sends++}});},choices);
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates:choices}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const list=page.locator('#otaTodayList');await expect(list.locator('.ota-row')).toHaveCount(3);
 for(const title of ['当日候補 1','当日候補 4','当日候補 5'])await expect(list).toContainText(title);
 for(const title of ['当日候補 2','当日候補 3','当日候補 6'])await expect(list).not.toContainText(title);
 await list.getByRole('button',{name:'続きから'}).click();await expect(page.locator('#otaText')).toHaveValue('編集済みの本文');await page.locator('#otaBack').click();
 await list.locator('.ota-row').first().getByRole('button',{name:'投稿準備'}).click();await expect(page.locator('#otaText')).toHaveValue(/発売情報.*1,650円/s);
 expect(await page.evaluate(()=>window.sends)).toBe(0);await page.locator('#otaDone').click();await expect(list).toContainText('当日候補 6');await expect(list).not.toContainText('当日候補 1');
});

test('bundles verified series without mixing product types and marks only selected products',async({page})=>{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const product=(id,title,price='770円')=>({url:'https://chiikawamarket.jp/products/'+id,dailyKey:id,title,source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date:date+'T10:00:00+09:00',price,image:'https://cdn.shopify.com/s/files/1/0626/7142/1681/files/'+id+'.png'});
 const items=[product('strap-a','ちいかわ ラバーストラップキーホルダー（ちいかわ）'),product('strap-b','ちいかわ ラバーストラップキーホルダー（ハチワレ）'),product('strap-c','ちいかわ ラバーストラップキーホルダー（うさぎ）'),product('tee-a','ちいかわ Tシャツ ハチワレ（刺繍シンプルシリーズ） ネイビー','2,750円'),product('tee-b','ちいかわ Tシャツ うさぎ（刺繍シンプルシリーズ） ブラウン','3,080円'),product('sweat-a','ちいかわ ハーフジップスウェット トリオ（刺繍シンプルシリーズ）モクグレー','5,500円'),product('mirror-x','ちいかわ 手鏡 くりまんじゅう')];
 const candidates=items.map(item=>({item,reason:'listed',date,facts:{price:item.price}}));
 await page.setViewportSize({width:390,height:760});
 await page.addInitScript(a=>{localStorage.setItem('sanrioCloudSyncKey','test-key');localStorage.setItem('otaotaNewsV1',JSON.stringify({[a[1].url]:{item:a[1],text:'ハチワレの単品下書き'}}));window.sharing=0;Object.defineProperty(navigator,'share',{configurable:true,value:async()=>window.sharing++});},items);
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const deck=page.locator('#otaTodayList');await expect(deck.locator('.ota-row')).toHaveCount(4);
 await expect(deck.getByRole('button',{name:'まとめて投稿準備'})).toHaveCount(2);
 await expect(deck.locator('.ota-row').nth(2)).toContainText('ハーフジップスウェット');
 await page.locator('#otaNewsTab').click();await expect(page.locator('#otaList').getByRole('button',{name:'まとめて投稿準備'})).toHaveCount(2);await page.locator('#otaTodayTab').click();
 const straps=deck.locator('.ota-row').first();
 await expect(straps).toContainText('商品を個別に見る（3件）');
 await straps.getByRole('button',{name:'まとめて投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/公式掲載価格：各770円/);
 await expect(page.locator('#otaOfficialAiMake')).toBeVisible();
 await expect(page.locator('#otaSeriesMembers a')).toHaveCount(3);
 await expect(page.locator('#otaImages img')).toHaveCount(3);
 await expect(page.getByLabel('写真1を選択')).toBeEnabled();
 await page.getByLabel('うさぎを投稿に含める').uncheck();
 await expect(page.locator('#otaImages img')).toHaveCount(2);
 await expect(page.locator('#otaText')).not.toHaveValue(/うさぎ/);
 await page.locator('#otaText').fill('シリーズ紹介・編集した本文');
 await page.locator('#otaSeriesAdd summary').click();await page.locator('#otaSeriesQuery').fill('手鏡');
 await page.getByRole('button',{name:/手鏡 くりまんじゅうを追加/}).click();
 await expect(page.locator('#otaText')).toHaveValue('シリーズ紹介・編集した本文');
 await page.locator('#otaBack').click();
 await deck.locator('.ota-row').first().getByRole('button',{name:'シリーズの続きから'}).click();
 await expect(page.locator('#otaText')).toHaveValue('シリーズ紹介・編集した本文');
 await expect(page.getByLabel('うさぎを投稿に含める')).not.toBeChecked();
 await expect(page.getByLabel(/手鏡 くりまんじゅうを投稿に含める/)).toBeChecked();
 await page.getByRole('button',{name:'選んだ商品を投稿済みにする'}).click();
 const state=await page.evaluate(()=>({saved:JSON.parse(localStorage.getItem('otaotaNewsV1')),sharing:window.sharing}));
 expect(state.saved[items[0].url].state).toBe('done');expect(state.saved[items[1].url].text).toBe('ハチワレの単品下書き');
 expect(state.saved[items[2].url]?.state).toBeUndefined();expect(state.saved[items[6].url].state).toBe('done');expect(state.sharing).toBe(0);
 await deck.getByRole('button',{name:'まとめて投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/ハチワレ・ネイビー 2,750円.*うさぎ・ブラウン 3,080円/s);
 await expect(page.locator('#otaText')).not.toHaveValue(/掲載価格：各/);
});

test('series representative photos are opt-in, additive, and honor excluded variants on mobile',async({page})=>{
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const img=(name,query='')=>'https://cdn.shopify.com/s/files/1/0626/7142/1681/files/'+name+'.png'+query;
 const product=(id,character,photo,images=[])=>({url:'https://chiikawamarket.jp/products/'+id,dailyKey:id,title:'ちいかわ ラバーストラップキーホルダー（'+character+'）',
  source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date:day+'T10:00:00+09:00',image:photo,images});
 const products=[product('one','ちいかわ',img('one'),[img('one-detail')]),product('two','ハチワレ',img('two')),
  product('three','うさぎ',img('shared','?v=100')),product('four','モモンガ',img('shared','?v=200')),product('five','ラッコ',img('five'))];
 await page.setViewportSize({width:320,height:690});
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');window.shares=0;Object.defineProperty(navigator,'share',{configurable:true,value:async()=>window.shares++});});
 await page.route('https://cdn.shopify.com/**',r=>r.fulfill({body:otaFixturePng,contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'}}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?products:[],failed:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 const group=page.locator('#otaList .ota-row').filter({hasText:'ラバーストラップキーホルダー'});
 await group.getByRole('button',{name:'まとめて投稿準備'}).click();
 const add=page.getByRole('button',{name:'各商品の代表写真を追加'});
 const check=(url)=>page.locator('#otaImages .news-photo').filter({has:page.locator('img[src="'+url+'"]')}).getByRole('checkbox');
 const chosen=()=>page.locator('#otaImages .news-photo:has(input:checked) img').evaluateAll(items=>items.map(i=>i.src));
 await expect(add).toBeVisible();
 expect(await chosen()).toEqual([]);
 await page.getByLabel('モモンガを投稿に含める').uncheck();
 await page.getByLabel('ラッコを投稿に含める').uncheck();
 await page.locator('[data-ota-collage-size="2"]').click();
 await expect(add).toBeDisabled();
 await page.locator('[data-ota-collage-size="0"]').click();
 await check(img('one-detail')).check();
 await add.click();
 await expect(page.locator('#otaSeriesPhotoResult')).toHaveText('1枚を追加しました。');
 expect(await chosen()).toEqual([img('one-detail'),img('two')]);
 await check(img('two')).uncheck();
 await expect(add).toBeDisabled();
 await page.locator('#otaBack').click();
 await page.reload();
 await group.getByRole('button',{name:'シリーズの続きから'}).click();
 expect(await chosen()).toEqual([img('one-detail')]);
 await expect(add).toBeDisabled();
 await page.getByLabel('ラッコを投稿に含める').check();
 await add.click();
 expect(await chosen()).toEqual([img('one-detail'),img('five')]);
 await expect(check(img('shared','?v=100'))).not.toBeChecked();
 expect(await page.evaluate(()=>window.shares)).toBe(0);
});

test('keeps the best daily item and adds distinct topics without hiding today deadlines',async({page})=>{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const candidate=(id,title,reason='listed',source='ちいかわマーケット')=>({item:{url:(source==='PR TIMES'?'https://prtimes.jp/main/html/rd/p/':'https://chiikawamarket.jp/products/')+id,dailyKey:id,title,source,market:source!=='PR TIMES',manual:true,otaTopic:'chiikawa',date:date+'T10:00:00+09:00'},reason,date,facts:reason.includes('release')?{release:date}:{}});
 let rows=[candidate('bike-a','ちいかわ ちいプラ ちいかわと自転車','release_soon'),candidate('bike-b','ちいかわ ちいプラ ハチワレと自転車','release_soon'),candidate('tee','ちいかわ Tシャツ'),candidate('sweat','ちいかわ ハーフジップスウェット'),candidate('beauty','ちいかわ はさんであがるヒートカーラー','announced','PR TIMES')];
 await page.addInitScript(item=>{localStorage.setItem('sanrioCloudSyncKey','test-key');localStorage.setItem('otaotaNewsV1',JSON.stringify({[item.url]:{item,text:'編集中のシャツ投稿'}}));},rows[2].item);
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates:rows}}));
 await page.setViewportSize({width:320,height:760});
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const deck=page.locator('#otaTodayList'),cards=deck.locator('.ota-row');
 await expect(cards).toHaveCount(3);
 await expect(cards.nth(0)).toContainText('ちいプラ 自転車');
 await expect(cards.nth(0)).toContainText('商品を個別に見る（2件）');
 await expect(cards.nth(1).locator('.ota-today-check')).toHaveText('本文あり ・ 写真は要確認 ・ 日付は要確認');
 await expect(cards.nth(2)).toContainText('ヒートカーラー');
 await expect(deck).not.toContainText('ハーフジップスウェット');
 expect(await deck.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 rows=[...rows,candidate('deadline1','ちいかわ パーカー','release_today'),candidate('deadline2','ちいかわ ソックス','release_today'),candidate('deadline3','ちいかわ トレーナー','release_today')];
 await page.locator('#otaTodayRefresh').click();
 await expect(deck.getByText(/今日発売/)).toHaveCount(3);
 await expect(deck).not.toContainText('ヒートカーラー');
});

test('distinguishes official saved-data times from unavailable sources without treating either as a fresh fetch',async({page})=>{
 const fetchedAt=new Date(Date.now()-30*60*1000).toISOString();
 const localTime=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(fetchedAt));
 const market={url:'https://chiikawamarket.jp/products/goods-fixture',title:'ちいかわ ラバーストラップ',source:'ちいかわマーケット',market:true};
 let snapshot=true;
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>{
  const action=new URL(r.request().url()).searchParams.get('action');
  if(action==='market')return r.fulfill(snapshot?{json:{ok:true,items:[market],failed:['market-live'],snapshot:true,fetchedAt}}:{status:503,json:{ok:false}});
  if(action==='takara')return r.fulfill({status:503,json:{ok:false}});
  return r.fulfill({json:{ok:true,items:[],failed:[],fetchedAt}});
 });
 await page.goto('/');await page.locator('#accountOta').click();
 const status=page.locator('#otaStatus');
 await expect(status).toContainText('ちいかわマーケット：前回取得 '+localTime+'を表示中');
 await expect(status).toContainText('取得できなかった情報元：タカラトミーアーツ');
 await expect(status).not.toContainText('取得できなかった情報元：ちいかわマーケット');
 snapshot=false;await page.locator('#otaRefresh').click();
 await expect(status).toContainText('取得できなかった情報元：ちいかわマーケット、タカラトミーアーツ');
 await expect(page.locator('#otaList')).toContainText('ちいかわ ラバーストラップ');
});

test('shows all five added feeds, merges matching JAN only, and separates reservation listing from launch',async({page})=>{
 const date='2026-12-19T10:00:00+09:00';
 const market={url:'https://chiikawamarket.jp/products/4571609412267',source:'ちいかわマーケット',title:'ちいかわ 自転車グッズ',otaTopic:'chiikawa',market:true,manual:true,date,officialProductCode:'4571609412267'};
 const fixture=(extraSource,source,url,title,schedule,verifiedJan)=>({extraSource,source,url,title,otaTopic:'chiikawa',manual:true,schedule,verifiedJan});
 const info=fixture('info','ちいかわインフォ','https://chiikawa-info.jp/p26/event/index.html','ちいかわ 冬のイベント','開催期間：2026年12月19日〜12月23日');
 const kitan=fixture('kitan','キタンクラブ','https://kitan.jp/products/chiikawa_mini/','ちいかわ ミニカプセル','発売時期：2027年1月上旬');
 const amiami=fixture('amiami','あみあみ','https://www.amiami.jp/top/detail/detail?gcode=GOODS-04863262','ちいかわ 自転車グッズ（販売店表記）','予約掲載 ・ 販売元の発売表記：2027年4月（日付未定）','4571609412267');
 const ensky=fixture('ensky','エンスカイ','https://www.ensky.co.jp/item/1234.html','ちいかわ 自転車グッズ','発売時期：2027年4月','4571609412260');
 const seven=fixture('seven','セブン‐イレブン','https://www.sej.co.jp/cmp/ck2612.html','ちいかわ コラボフェア','企画の詳細は公式へ');
 let requests=0;
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[market]:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>{requests++;return r.fulfill({json:{ok:true,feeds:Object.fromEntries([info,kitan,amiami,ensky,seven].map(m=>[m.extraSource,{items:[m],failed:[]}]))}});});
 await page.setViewportSize({width:320,height:760});
 await page.goto('/');await page.locator('#accountOta').click();
 const list=page.locator('#otaList');
 await expect(list).toContainText('同じ商品：あみあみ');
 await expect(list).not.toContainText('販売店表記');
 expect(requests).toBe(1);
 for(const m of [info,kitan,amiami,ensky,seven]){
  const filter=page.locator('[data-ota-source="'+m.extraSource+'"]');
  await expect(filter).toBeVisible();await filter.click();await expect(list).toContainText(m.title);
 }
 await page.locator('[data-ota-source="amiami"]').click();
 await list.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/予約掲載.*日付未定/);
 await expect(page.locator('#otaText')).not.toHaveValue(/予約開始/);
 await expect(page.locator('#otaRelatedSources a')).toHaveAttribute('href',market.url);
 await expect(page.locator('#otaSource')).toHaveText('あみあみの予約掲載を確認');
 await expect(page.locator('#otaAi')).toBeHidden();
 await page.locator('#otaDone').click();
 await page.locator('[data-ota-source="any"]').click();
 await expect(list).not.toContainText('販売店表記');
 await expect(list.locator('strong').filter({hasText:'ちいかわ 自転車グッズ'})).toHaveCount(1);
 expect(await page.locator('.ota-filter').first().evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 await page.locator('#accountSanrio').click();await expect(page.locator('[data-ota-source="info"]')).toBeHidden();
});

test('posted state survives the real update button even if the full draft store is out of space',async({page})=>{
 const item={url:'https://www.bandai.co.jp/candy/products/2026/4570117923098000.html',title:'ちいかわ テストグミ',source:'バンダイ',otaTopic:'chiikawa',manufacturer:true,manual:true};
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){if(k==='otaotaNewsV1')throw new DOMException('fixture quota','QuotaExceededError');return set.call(this,k,v);};
 });
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='bandai'?[item]:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates:[{item,reason:'release_today',date,facts:{release:date}}]}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const deck=page.locator('#otaTodayList');await deck.getByRole('button',{name:'投稿準備'}).click();
 await page.getByRole('button',{name:'投稿済み',exact:true}).click();
 await expect(deck).not.toContainText(item.title);
 await Promise.all([page.waitForURL(u=>u.searchParams.has('refresh')),page.locator('#forceLatest').click()]);
 await expect(page.locator('#otaTodayStatus')).toContainText('未投稿候補はありません');
 await expect(deck).not.toContainText(item.title);
 await page.locator('#otaNewsTab').click();await page.locator('[data-ota-filter="done"]').click();
 await expect(page.locator('#otaList')).toContainText(item.title);
});

test('series posting survives an update in IndexedDB when both normal stores are full; unchecked members remain available',async({page})=>{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const make=(id,char)=>({url:'https://chiikawamarket.jp/products/strap-'+id,title:'ちいかわ ラバーストラップキーホルダー（'+char+'）',source:'ちいかわマーケット',otaTopic:'chiikawa',market:true,manual:true,date:date+'T10:00:00+09:00'});
 const rows=[make('a','ちいかわ'),make('b','ハチワレ'),make('c','うさぎ')];
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){if(k==='otaotaNewsV1'||k==='otaotaPostingV1')throw new DOMException('fixture quota','QuotaExceededError');return set.call(this,k,v);};
 });
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?rows:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates:rows.map(item=>({item,reason:'listed',date,facts:{}}))}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const deck=page.locator('#otaTodayList');await deck.getByRole('button',{name:'まとめて投稿準備'}).click();
 await page.getByLabel('うさぎを投稿に含める').uncheck();
 await page.getByRole('button',{name:'選んだ商品を投稿済みにする'}).click();
 await expect(deck).toContainText('（うさぎ）');
 await Promise.all([page.waitForURL(u=>u.searchParams.has('refresh')),page.locator('#forceLatest').click()]);
 await expect(deck.locator('strong')).toHaveText(rows[2].title);
 await page.locator('#otaNewsTab').click();await page.locator('[data-ota-filter="done"]').click();
 const list=page.locator('#otaList');
 await expect(list).toContainText(rows[0].title);
 await expect(list).toContainText(rows[1].title);
 await expect(list).not.toContainText(rows[2].title);
 await list.locator('article').filter({hasText:rows[0].title}).getByRole('button',{name:'戻す'}).click();
 await expect(list).not.toContainText(rows[0].title);
 const prevRefresh=new URL(page.url()).searchParams.get('refresh');
 await Promise.all([page.waitForURL(u=>u.searchParams.has('refresh')&&u.searchParams.get('refresh')!==prevRefresh),page.locator('#forceLatest').click()]);
 await expect(deck).toContainText('商品を個別に見る（2件）');
 await expect(deck).not.toContainText('ハチワレ');
});

test('an existing Market posting mark follows the same checksum-valid handle when the reservation suffix changes',async({page})=>{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const original={url:'https://chiikawamarket.jp/products/4571609412267-01',title:'ちいかわ 自転車（予約）',source:'ちいかわマーケット',otaTopic:'chiikawa',market:true,manual:true};
 const next={...original,url:'https://chiikawamarket.jp/products/4571609412267',title:'ちいかわ 自転車（発売）'};
 const other={...original,url:'https://chiikawamarket.jp/products/test-other',title:'ちいかわ 別の自転車商品'};
 await page.addInitScript(item=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  if(!localStorage.getItem('otaotaNewsV1'))localStorage.setItem('otaotaNewsV1',JSON.stringify({[item.url]:{item,state:'done'}}));
 },original);
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[next,other]:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates:[next,other].map(item=>({item,reason:'release_today',date,facts:{release:date}}))}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('#otaTodayList strong')).toHaveText(other.title);
 await expect(page.locator('#otaList')).not.toContainText(next.title);
});

test('prioritizes evidenced launch dates and builds a copy-only weekly calendar without guessing dates',async({page})=>{
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const day=n=>{const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const source=(id,title,reason='listed',facts={},date=today)=>({item:{url:'https://chiikawamarket.jp/products/'+id,title,source:'ちいかわマーケット',manual:true,market:true,otaTopic:'chiikawa'},reason,date,facts});
 const general=source('sweat','ちいかわ 新着スウェット');
 const release=source('gummy','ちいかわ テストグミ','listed',{release:day(2)});
 const reservation=source('plush','ちいかわ テストぬいぐるみ','reservation_soon',{reservation:day(1)},day(1));
 const event=source('event','ちいかわ テストイベント','event_start_soon',{event_start:day(4)},day(4));
 const uncertain=source('unknown','ちいかわ 日付未定カプセル','listed',{release:day(2).slice(0,7)+'/下旬'});
 const tooLate=source('later','ちいかわ 期間外テスト','release_soon',{release:day(7)},day(7));
 await page.setViewportSize({width:320,height:760});
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');window.weekCopied=[];window.xShares=0;
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>window.weekCopied.push(v)}});
  Object.defineProperty(navigator,'share',{configurable:true,value:async()=>window.xShares++});
 });
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:today,candidates:[general,release,uncertain,reservation],weekly:[event,reservation,release,tooLate,uncertain]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('#otaTodayList strong')).toHaveText([reservation.item.title,general.item.title,release.item.title]);
 await page.locator('#otaWeekToggle').click();
 const week=page.locator('#otaWeekText');
 await expect(week).toHaveValue(/これから7日のちいかわ.*予約開始｜テストぬいぐるみ.*発売｜テストグミ.*開催開始｜テストイベント/s);
 await expect(week).not.toHaveValue(/日付未定|期間外/);
 await expect(page.locator('#otaWeekLinks li')).toHaveCount(3);
 await expect(page.locator('#otaWeekReply')).toHaveValue(/products\/plush.*products\/gummy.*products\/event/s);
 await page.getByRole('button',{name:'まとめ本文をコピー'}).click();
 await page.getByRole('button',{name:'公式リンクをコピー'}).click();
 expect(await page.evaluate(()=>window.weekCopied.length)).toBe(2);
 expect(await page.evaluate(()=>window.xShares)).toBe(0);
 expect(await page.locator('#otaWeek').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
});

test('the seven-day draft prepares verified Bandai and Market originals and shares only the selected photos',async({page})=>{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const url='https://www.bandai.co.jp/candy/products/2026/4570117933547000.html';
 const img='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/weekly-bike.png';
 const bandai={url,title:'アニメちいかわ ヤーッ!!グミ',source:'バンダイ',manufacturer:true,manual:true,otaTopic:'chiikawa'};
 const market={url:'https://chiikawamarket.jp/products/weekly-bike',title:'ちいかわ ちいプラ 自転車',source:'ちいかわマーケット',market:true,manual:true,image:img,images:[img],otaTopic:'chiikawa'};
 const unsupported={url:'https://prtimes.jp/main/html/rd/p/000000475.000057928.html',title:'ちいかわ 対象外の写真',source:'PR TIMES',image:'https://example.test/not-an-official-image.png',otaTopic:'chiikawa'};
 let entries=[bandai,market,unsupported].map(item=>({item,reason:'release_today',date,facts:{release:date}}));
 const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=','base64');
 const photo={headers:{'content-type':'image/png','access-control-allow-origin':'*'},body:image};
 let bandaiImageRequests=0,marketImageRequests=0;
 await page.setViewportSize({width:320,height:760});
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');window.weekShares=[];
  Object.defineProperty(navigator,'share',{configurable:true,value:async d=>window.weekShares.push({text:d.text,names:d.files.map(f=>f.name)})});
  Object.defineProperty(navigator,'canShare',{configurable:true,value:d=>d.files.length>0});
 });
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>{
  const q=new URL(r.request().url()).searchParams;
  if(q.get('action')==='manufacturer_image'){
   expect(q.get('url')).toBe(url);expect(q.get('index')).toBe('0');bandaiImageRequests++;
   return r.fulfill(photo);
  }
  return r.fulfill({json:{ok:true,items:[],failed:[]}});
 });
 await page.route(img,r=>{if(r.request().resourceType()==='fetch')marketImageRequests++;return r.fulfill(photo);});
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates:entries,weekly:entries}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('#otaWeekToggle')).toContainText('3件');
 expect(bandaiImageRequests).toBe(0);expect(marketImageRequests).toBe(0);
 await page.locator('#otaWeekToggle').click();
 const photos=page.locator('#otaWeekPhotos');
 await expect(photos.locator('img')).toHaveCount(2);
 await expect(page.locator('#otaWeekPhotoStatus')).toContainText('2枚');
 expect(bandaiImageRequests).toBe(1);expect(marketImageRequests).toBe(1);
 await expect(photos.getByRole('button',{name:/対象外/})).toHaveCount(0);
 expect(await page.evaluate(()=>window.weekShares.length)).toBe(0);
 await photos.getByRole('button',{name:/ヤーッ/}).click();
 await expect(page.locator('#otaWeekPhotoStatus')).toContainText('1枚');
 await page.getByRole('button',{name:'まとめ本文＋写真を共有',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.weekShares[0]?.names)).toEqual(['chiikawa-week-2.png']);
 expect(await page.evaluate(()=>window.weekShares[0].text)).toContain('これから7日のちいかわ');
 expect(await photos.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 // A fresh weekly deck inserts another product but must not reselect an excluded photo.
 const newPhoto=img.replace('weekly-bike','weekly-extra');
 const newItem={...market,url:'https://chiikawamarket.jp/products/weekly-extra',title:'ちいかわ 追加グッズ',image:newPhoto,images:[newPhoto]};
 await page.route(newPhoto,r=>r.fulfill(photo));
 entries=[{item:newItem,reason:'release_today',date,facts:{release:date}},...entries];
 await page.locator('#otaRefresh').click();
 await expect(page.locator('#otaWeekToggle')).toContainText('4件');
 await expect(photos.locator('img')).toHaveCount(3);
 await expect(photos.getByRole('button',{name:/ヤーッ/})).toHaveAttribute('aria-pressed','false');
 expect(bandaiImageRequests).toBe(1);expect(marketImageRequests).toBe(1);
 await page.reload();
 await page.locator('#otaWeekToggle').click();
 await expect(photos.getByRole('button',{name:/ヤーッ/})).toHaveAttribute('aria-pressed','false');
 await expect(page.locator('#otaWeekPhotoStatus')).toContainText('2枚を選択中');
});

test('adds accessible source groups and retains retailer timing without reposting the same product twice',async({page})=>{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const bandai={url:'https://www.bandai.co.jp/candy/products/2026/4570117933547000.html',title:'アニメちいかわ ヤーッ!!グミ',source:'バンダイ',manufacturer:true,manual:true,otaTopic:'chiikawa',date};
 const family={url:'https://www.family.co.jp/goods/charakuji/4754152.html',title:bandai.title,source:'ファミリーマート',extraSource:'family',manual:true,otaTopic:'chiikawa',date,schedule:'発売日：2026年12月21日（月）午後から順次発売'};
 const prize={url:'https://bandainamco-am.co.jp/game_center/prize/detail.html?prize=P15708',title:'ちいかわ ふわふわクッション',source:'ナムコ',extraSource:'namco',manual:true,otaTopic:'chiikawa',date,dateFacts:{appearance:date},schedule:'景品登場（店舗により異なる）'};
 const entry={item:prize,reason:'appearance_today',date,facts:{appearance:date}};
 await page.setViewportSize({width:320,height:740});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>{
   const a=new URL(r.request().url()).searchParams.get('action');
   return r.fulfill({json:{ok:true,items:a==='bandai'?[bandai]:[],failed:[]}});
 });
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{
  family:{items:[family],failed:[]},namco:{items:[prize],failed:[]}
 }}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates:[entry],weekly:[entry]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('#otaTodayList')).toContainText('今日から登場');
 const list=page.locator('#otaList');
 await expect(list).toContainText('同じ商品：ファミリーマート');
 await expect(list.locator('strong').filter({hasText:bandai.title})).toHaveCount(1);
 await list.locator('article').filter({hasText:bandai.title}).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaRelatedSources')).toContainText('午後から順次発売');
 await page.locator('#otaBack').click();
 await page.locator('#otaMoreSources summary').click();
 const buttons=page.locator('#otaMoreSources [data-ota-source]');
 await expect(buttons).toHaveCount(51);
 for(const key of ['ckrestaurant','ramenbuta','suizokukan'])await expect(page.locator('[data-ota-source="'+key+'"]')).toHaveCount(1);
 await expect(page.locator('#otaMoreSources summary')).toHaveText('追加の情報元（51）');
 await expect(buttons.filter({hasText:'東京駅一番街'})).toHaveCount(1);
 await page.locator('[data-ota-source="family"]').click();
 await expect(list).toContainText('午後から順次発売');
 await expect(page.locator('#otaStatus a')).toHaveText('掲載元を開く');
 expect(await page.locator('#otaMoreSources').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 await page.locator('#accountSanrio').click();
 await expect(page.locator('#otaMoreSources')).toBeHidden();
});

test('shows early gacha arrivals separately, in order, without converting wholesale delivery into a retail launch',async({page})=>{
 const item=(k,source,url,title,schedule,expectedArrival,preorderStatus)=>({extraSource:k,source,url,title,schedule,expectedArrival,preorderStatus,manual:true,otaTopic:'chiikawa'});
 const first=item('stale','STALE（ガチャ予約）','https://www.stale.jp/product/11222','ちいかわ 予約店のガチャ','入荷予定：2027年3月', '2027-03','closed');
 const second=item('shindaikin','シンダイキン（ガチャ卸）','https://shindaikin.jp/b2b-products/?product_id=22867','ちいかわ ペタぬい2','卸出荷予定：2027年4月','2027-04','closed');
 const noDate=item('stale','STALE（ガチャ予約）','https://www.stale.jp/product/11223','ちいかわ 日程不明のガチャ','入荷時期は確認できません',null,'unknown');
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{stale:{items:[noDate,first],failed:[]},shindaikin:{items:[second],failed:[]},gashaonline:{items:[],failed:[]}}}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('#otaAdvanceToggle')).toHaveText('先行発見：ガチャ（3件）');
 await page.locator('#otaAdvanceToggle').click();
 await expect(page.locator('#otaAdvanceList strong')).toHaveText([noDate.title]);
 const history=page.locator('#otaAdvanceHistory');
 await expect(history).toHaveText('終了・日程経過分も表示（2件）');
 await history.click();
 await expect(history).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#otaAdvanceList strong')).toHaveText([first.title,second.title,noDate.title]);
 await expect(page.locator('#otaAdvanceList')).toContainText('予約受付終了');
 await expect(page.locator('#otaTodayList')).not.toContainText(second.title);
 await page.locator('#otaAdvanceList article').filter({hasText:second.title}).getByRole('button',{name:'下書き'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/卸出荷予定：2027年4月[\s\S]*店頭発売日・在庫は未確認/);
 await expect(page.locator('#otaSource')).toHaveAttribute('href',second.url);
});

test('an official capsule period does not become a wholesale date or unknown release in the post draft',async({page})=>{
 const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
 const item={source:'バンダイ公式ガチャ',extraSource:'bandai_capsule',url:'https://www.bandai.co.jp/catalog/item.php?jan_cd=4582770055139000',title:'ちいかわ マカロンミラーチャーム',dateFacts:{release:now+'/下旬'},schedule:'メーカー公式の発売時期：12月下旬発売',otaTopic:'chiikawa',manual:true};
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{bandai_capsule:{items:[item],failed:[]},stale:{items:[],failed:[]},gashaonline:{items:[],failed:[]},shindaikin:{items:[],failed:[]}}}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaAdvanceToggle').click();
 await expect(page.locator('#otaAdvanceList')).toContainText('メーカー公式の発売情報');
 await page.locator('#otaAdvanceList').getByRole('button',{name:'下書き'}).click();
 await expect(page.locator('#otaSource')).toHaveText('バンダイ公式ガチャの公式ページを確認');
 await expect(page.locator('#otaText')).toHaveValue(/メーカー公式の発売時期/);
 await expect(page.locator('#otaText')).not.toHaveValue(/店頭発売日・在庫は未確認|卸の出荷予定/);
 await expect(page.locator('#otaText')).toHaveValue(/取扱店舗・在庫は未確認/);
});

test('puts tomorrow ticket and reservation openings ahead of today launches and never fills with closed or handled picks',async({page})=>{
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const day=n=>{const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const mk=(id,title,reason,facts)=>({item:{url:'https://chiikawamarket.jp/products/'+id,title:'ちいかわ '+title,source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa'},reason,date:today,facts});
 const released=mk('released','今日発売グミ','release_today',{release:today});
 const booked=mk('booked','明日ぬい予約','reservation_soon',{reservation:day(1)});
 const tickets={item:{url:'https://www.sogo-seibu.jp/omiya/topics/chiikawa-2612',title:'ちいかわ 整理券つき催事',source:'そごう大宮店',extraSource:'sogo_omiya',manual:true,otaTopic:'chiikawa',schedule:'整理券受付開始：'+day(1)},reason:'admission_soon',date:day(1),facts:{admission:day(1),event_start:day(4)}};
 const closed=mk('closed','予約受付終了のマスコット','reservation_today',{reservation:today});
 const handled=mk('done','すでに投稿した予約','reservation_today',{reservation:today});
 const uncertain=mk('uncertain','未確認の予約掲載','listing_found',{});
 let candidates=[released,tickets,closed,handled,booked,uncertain];
 await page.addInitScript(item=>{localStorage.setItem('sanrioCloudSyncKey','fixture');localStorage.setItem('otaotaNewsV1',JSON.stringify({[item.url]:{item,state:'done'}}));},handled.item);
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:today,candidates}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('#otaTodayTitle')).toHaveText('今日の投稿候補');
 await expect(page.locator('#otaTodayList article strong')).toHaveText([tickets.item.title,booked.item.title,released.item.title]);
 await expect(page.locator('#otaTodayList')).toContainText('明日整理券受付開始');
 await expect(page.locator('#otaTodayList')).not.toContainText('すでに投稿した予約');
 candidates=[closed,handled,uncertain];await page.locator('#otaRefresh').click();
 await expect(page.locator('#otaTodayList article')).toHaveCount(0);
 await expect(page.locator('#otaTodayStatus')).toContainText('未投稿候補はありません');
});

test('a live future gacha can be recommended, but a closed or stale listing stays out of recommendations',async({page})=>{
 const now=new Date(),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(now);
 const month=today.slice(0,7);
 const mk=(id,title,status)=>({url:'https://shindaikin.jp/b2b-products/?product_id='+id,title:'ちいかわ '+title,source:'シンダイキン（ガチャ卸）',extraSource:'shindaikin',otaTopic:'chiikawa',manual:true,schedule:'卸の出荷予定：'+month,expectedArrival:month,preorderStatus:status});
 const live=mk(22,'ガチャ先行予約','open'),closed=mk(23,'終了したガチャ','closed');
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','fixture'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 let stale=false;
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{shindaikin:{items:[live,closed],failed:stale?['shindaikin']:[],snapshot:stale}}}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 await expect(page.locator('#otaTodayList article strong')).toHaveText([live.title]);
 await expect(page.locator('#otaTodayList')).toContainText('店頭発売日は未確認');
 await page.locator('#otaTodayList').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/卸の出荷予定/);
 await page.locator('#otaBack').click();stale=true;await page.locator('#otaTodayRefresh').click();
 await expect(page.locator('#otaTodayList article')).toHaveCount(0);
 await page.locator('#otaNewsTab').click();await page.locator('#otaAdvanceToggle').click();
 await expect(page.locator('#otaAdvanceList')).not.toContainText('終了したガチャ');
 await expect(page.locator('#otaAdvanceList')).toContainText('前回取得分・受付状況は要確認');
 await page.locator('#otaAdvanceHistory').click();
 await expect(page.locator('#otaAdvanceList')).toContainText('終了したガチャ');
});

test('Chiikawa manufacturer arrivals are their own view: exact maker choices, credible dates, manual draft, and unchanged news',async({page})=>{
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const day=n=>{const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const pkg=(key,source,url,name,release,added)=>({title:'ちいかわ '+name,source,extraSource:key,url,manual:true,otaTopic:'chiikawa',dateFacts:release?{release}:{},schedule:release?'発売時期：'+release:'',firstCollectedAt:added?added+'T01:00:00Z':undefined});
 const bandaiToy={url:'https://toy.bandai.co.jp/ja/item/fixture/',title:'ちいかわ バンダイおもちゃ',source:'バンダイ',manufacturer:true,manual:true,otaTopic:'chiikawa',schedule:'発売時期：'+day(5).replace(/-(\d\d)-(\d\d)/,(_,m,d)=>'年'+Number(m)+'月'+Number(d)+'日')};
 const capsule=pkg('bandai_capsule','バンダイ公式ガチャ','https://www.bandai.co.jp/catalog/item.php?jan_cd=4582770055139000','バンダイガチャ',day(4),day(-2));
 const ensky=pkg('ensky','エンスカイ','https://www.ensky.co.jp/item/1234.html','エンスカイ発売近い',day(1),day(-3));
 const older=pkg('ensky','エンスカイ','https://www.ensky.co.jp/item/5678.html','エンスカイ発売予定が遠い',day(20),day(-1));
 const noDate=pkg('ensky','エンスカイ','https://www.ensky.co.jp/item/9012.html','エンスカイ日付不明',null,null);
 const seen=pkg('ensky','エンスカイ','https://www.ensky.co.jp/item/55.html','エンスカイ投稿済み',day(1),day(-1));
 const venue={url:'https://www.sogo-seibu.jp/omiya/topics/chiikawa-2612',title:'ちいかわ 催事のみ掲載',extraSource:'sogo_omiya',source:'そごう大宮店',manual:true,otaTopic:'chiikawa'};
 await page.setViewportSize({width:320,height:740});
 await page.addInitScript(item=>{localStorage.setItem('sanrioCloudSyncKey','fixture');if(!localStorage.getItem('otaotaNewsV1'))localStorage.setItem('otaotaNewsV1',JSON.stringify({[item.url]:{item,state:'done'}}));window.sent=0;Object.defineProperty(navigator,'share',{configurable:true,value:async()=>window.sent++});},seen);
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='bandai'?[bandaiToy]:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{bandai_capsule:{items:[capsule],failed:[]},ensky:{items:[ensky,noDate,older,seen],failed:[]},sogo_omiya:{items:[venue],failed:[]},kitan:{items:[],failed:[]}}}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 await expect(page.locator('#otaToday')).toBeVisible();await page.locator('#otaMakerTab').click();
 const list=page.locator('#otaMakerList');
 await expect(page.locator('#otaToday')).toBeHidden();
 await expect(list).toContainText(capsule.title);await expect(list).toContainText(bandaiToy.title);
 await expect(list).not.toContainText(venue.title);
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="bandai"]').click();
 await expect(list.locator('strong')).toHaveCount(2);
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="ensky"]').click();
 await expect(list.locator('strong')).toHaveText([older.title,ensky.title,noDate.title]);
 await expect(list).toContainText('初回取得');
 await expect(list).not.toContainText(seen.title);
 await page.locator('[data-ota-maker-sort="release"]').click();
 await expect(list.locator('strong')).toHaveText([ensky.title,older.title,noDate.title]);
 await page.locator('[data-ota-maker-view="soon"]').click();
 await expect(list.locator('strong')).toHaveText([ensky.title]);
 await list.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/エンスカイ発売近い/);
 await page.locator('#otaText').fill('ちいかわ メーカー別の編集中の本文');
 await page.locator('#otaBack').click();
 await expect(page.locator('[data-ota-maker="ensky"]')).toHaveAttribute('aria-pressed','true');
 await page.reload();
 await expect(page.locator('#otaMakerView')).toBeVisible();
 await expect(list.locator('strong')).toHaveText([ensky.title]);
 await list.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue('ちいかわ メーカー別の編集中の本文');
 expect(await page.evaluate(()=>window.sent)).toBe(0);
 await page.locator('#otaBack').click();
 await page.locator('[data-ota-maker-view="all"]').click();
 await expect(list).toContainText(seen.title);await expect(list).toContainText('投稿済み');
 await page.locator('#otaNewsTab').click();
 await expect(page.locator('#otaMakerView')).toBeHidden();await expect(page.locator('#otaToday')).toBeHidden();await expect(page.locator('#otaNewsView')).toBeVisible();
 await page.locator('#accountSanrio').click();await expect(page.locator('#otaTabs')).toBeHidden();
});

test('shows an official manufacturer outage and a healthy empty source differently',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','fixture'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{kitan:{items:[],failed:[]},sega:{items:[],failed:['sega']}}}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaMakerTab').click();
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="sega"]').click();
 await expect(page.locator('#otaMakerStatus')).toContainText('取得できなかった情報元：セガプラザ');
 await expect(page.locator('#otaMakerStatus')).not.toContainText('この条件に合う商品はありません');
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="kitan"]').click();
 await expect(page.locator('#otaMakerStatus')).toContainText('この条件に合う商品はありません');
 await expect(page.locator('#otaMakerStatus')).not.toContainText('取得できなかった情報元');
});

test('new Chiikawa makers show only their official products and distinguish catalog entries from release dates',async({page})=>{
 const item={url:'https://www.sho-bionlinestore.jp/c/character/charaChiikawa/CW02102',title:'ちいかわ ミルキーファー ミニトート',source:'粧美堂',extraSource:'shobido',manual:true,otaTopic:'chiikawa',price:'3,630円',catalogRank:1};
 const d={url:'https://www.dreams6-shop.com/SHOP/HIP67007.html',title:'HIPPERS CHIIKAWA ヒッパーズ ちいかわ',source:'ドリームズ',extraSource:'dreams',otaTopic:'chiikawa',catalogOnly:true,manual:true,image:'https://image1.shopserve.jp/dreams6-shop.com/pic-labo/llimg/hippers_chiikawa_pkg.png'};
 const h={url:'https://heart-ltd.jp/product/112100/',title:'ちいかわチョコラッピング缶',source:'ハート',extraSource:'heart',otaTopic:'chiikawa',catalogOnly:true,manual:true,dateFacts:{release:'2027-01-11'},price:'2268円'};
 const m={url:'https://www.marumiya.co.jp/cms/web/viewitem/5943/1',title:'アニメちいかわ ほうれんそうのポタージュ',source:'丸美屋',extraSource:'marumiya',otaTopic:'chiikawa',catalogOnly:true,manual:true,schedule:'メーカー掲載の販売期間（予定）：2026年10月22日〜2027年2月28日'};
 const e={url:'https://epoch.jp/ty/whip/item/w166.php',title:'ちいかわ きらめきスイーツDX',source:'エポック社',extraSource:'epoch',catalogOnly:true,manual:true,otaTopic:'chiikawa'};
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','fixture'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{shobido:{items:[item],failed:[]},epoch:{items:[e],failed:[]},heart:{items:[h],failed:[]},marumiya:{items:[m],failed:[]},dreams:{items:[d],failed:[]}}}}));
 await page.setViewportSize({width:320,height:740});
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaMakerTab').click();
 await expect(page.locator('#otaMakerView [data-ota-maker]')).toHaveCount(35);
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="shobido"]').click();
 const list=page.locator('#otaMakerList');await expect(list.locator('strong')).toHaveText([item.title]);
 await expect(list).toContainText('3,630円');
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="epoch"]').click();
 await expect(list.locator('strong')).toHaveText([e.title]);
 await expect(list).toContainText('公式カタログ掲載');
 await expect(list).not.toContainText('発売時期：');
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="heart"]').click();await expect(list.locator('strong')).toHaveText([h.title]);
 await expect(list).toContainText('2268円');await expect(list).toContainText('発売時期：');
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="dreams"]').click();await expect(list.locator('strong')).toHaveText([d.title]);
 await expect(list.locator('img')).toHaveAttribute('src',d.image);
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="marumiya"]').click();await expect(list.locator('strong')).toHaveText([m.title]);
 await expect(list).toContainText('販売期間（予定）：');await expect(list).not.toContainText('発売時期：');
 await page.locator('[data-ota-maker-view="soon"]').click();
 await expect(list.locator('strong')).toHaveCount(0);
 expect(await page.locator('#otaMakerView').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
});

test('Kamakura poster is visible, official file fallback works, saved text stays, nothing attaches itself',async({page})=>{
 const url='https://www.chiikawamogumogu.jp/2026/12/01/post-2848/';
 const image='https://www.chiikawamogumogu.jp/prod/wp-content/uploads/2026/11/'+encodeURIComponent('鎌倉HPヘッダー画像.png');
 const base={url,title:'ちいかわもぐもぐ本舗 鎌倉店 OPEN！',source:'ちいかわもぐもぐ本舗',extraSource:'mogumogu',otaTopic:'chiikawa',manual:true};
 const row={...base,image,images:[image]};
 await page.addInitScript(({url,base})=>{
  localStorage.setItem('sanrioCloudSyncKey','fixture');
  localStorage.setItem('otaotaNewsV1',JSON.stringify({[url]:{item:base,text:'編集済みの本文'}}));
  window.photoShares=[];
  Object.defineProperty(navigator,'share',{configurable:true,value:async({text,files})=>window.photoShares.push({text,count:files?.length||0})});
  Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
 },{url,base});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{mogumogu:{items:[row],failed:[]}}}}));
 await page.route(/^https:\/\/www\.chiikawamogumogu\.jp\/prod\/wp-content\/uploads\//,r=>r.fulfill({status:403,body:'unavailable'}));
 let requests=0;
 await page.route('**/chiikawa-collect.php?source=photo&**',r=>{
  const params=new URL(r.request().url()).searchParams;expect(params.get('feed')).toBe('mogumogu');expect(params.get('url')).toBe(url);expect(params.get('image')).toBe(image);
  requests++;return r.fulfill({contentType:'image/png',body:otaFixturePng});
 });
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('#otaList article').filter({hasText:base.title}).locator('img')).toHaveAttribute('src',/^blob:/);
 await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue('編集済みの本文');
 await expect(page.locator('#otaImages img')).toHaveAttribute('src',/^blob:/);
 await expect(page.getByLabel('写真1を選択')).not.toBeChecked();
 await expect(page.locator('#otaShare')).toHaveText('本文だけ共有');
 await page.getByLabel('写真1を選択').check();
 await expect(page.locator('#otaPhotoStatus')).toContainText('選んだ写真 1枚を準備しました。');
 await page.locator('#otaShare').click();
 await expect.poll(()=>page.evaluate(()=>window.photoShares)).toEqual([{text:'編集済みの本文',count:1}]);
 expect(requests).toBeGreaterThan(0);
});

test('compact manufacturer filters surface a complete candidate in the first phone screen',async({page})=>{
 const item={url:'https://heart-ltd.jp/product/112100/',title:'ちいかわチョコラッピング缶',source:'ハート',extraSource:'heart',otaTopic:'chiikawa',catalogOnly:true,manual:true};
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','fixture'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{heart:{items:[item],failed:[]}}}}));
 for(const [width,height] of [[320,650],[390,750]]){
  await page.setViewportSize({width,height});
  await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaMakerTab').click();
  const makers=page.locator('#otaMakerView [data-ota-maker]');
  await expect(makers).toHaveCount(35);
  const row=page.locator('#otaMakerList article').first();await expect(row).toContainText(item.title);
  const box=await row.boundingBox();expect(box.y+box.height).toBeLessThan(height);
  await openChiikawaPicker(page);
  const sizes=await makers.evaluateAll(buttons=>buttons.map(b=>[b.offsetWidth,b.offsetHeight,b.offsetTop]));
  expect(sizes.every(([w,h])=>w>=34&&h>=44)).toBe(true);
  expect(new Set(sizes.map(v=>v[2])).size).toBeLessThanOrEqual(width===320?8:7);
  expect(await page.locator('#otaMakerView').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
  await openChiikawaPicker(page);await page.getByRole('button',{name:'ハート',exact:true}).click();await expect(row).toContainText(item.title);
  await openChiikawaPicker(page);await page.locator('[data-ota-maker="all"]').click();
 }
});

test('Chiikawa looks up Rakuten and Amazon in the open draft, uses only tagged links and keeps PR disclosure once',async({page})=>{
 const name='ちいかわ マカロンミラーチャーム';
 const item={url:'https://www.bandai.co.jp/catalog/item.php?jan_cd=4582770055139000',title:name,source:'バンダイ公式ガチャ',extraSource:'bandai_capsule',manual:true,otaTopic:'chiikawa',dateFacts:{release:'2026-12/下旬'}};
 const rakuten='https://hb.afl.rakuten.co.jp/hgc/12345678.12345678.12345678.12345678/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ffixture%2Fmatching%2F';
 const tag='fixture-22',amazon='https://www.amazon.co.jp/dp/B012345678?tag='+tag;
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','fixture'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{bandai_capsule:{items:[item],failed:[]}}}}));
 const rakQueries=[];
 await page.route('**/product-flow.php?action=affiliate-search',r=>{
  rakQueries.push(r.request().postDataJSON().keywords);
  return r.fulfill({json:{ok:true,items:[{title:name,shop:'テスト店舗',url:'https://item.rakuten.co.jp/fixture/matching/',affiliate:rakuten},{title:'紹介リンクのない商品',url:'https://item.rakuten.co.jp/fixture/plain/'}]}});
 });
 let amazonFailed=false;
 await page.route('**/amazon-creators.php?action=search',r=>{
  expect(r.request().postDataJSON().keywords).toBe('4582770055139');
  return amazonFailed?r.fulfill({status:502,json:{ok:false,error:'service issue'}}):r.fulfill({json:{ok:true,partnerTag:tag,items:[{title:name,url:amazon},{title:'別タグは使わない',url:'https://www.amazon.co.jp/dp/B087654321?tag=other-22'}]}});
 });
 await page.route('**/amazon-creators.php?action=settings',r=>r.fulfill({json:{ok:true,partnerTag:tag}}));
 await page.setViewportSize({width:320,height:650});
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaMakerTab').click();await page.locator('#otaMakerList').getByRole('button',{name:'投稿準備'}).click();
 await page.locator('#otaText').fill('自分で編集した本文');
 await openChiikawaReply(page);await page.locator('#otaReply').fill('編集した返信\n'+item.url);
 await page.locator('#otaAdvanced > summary').click();await page.getByRole('button',{name:'楽天で探す',exact:true}).click();
 const results=page.locator('#otaAffiliateResults');
 await expect(results.locator('article')).toHaveCount(1);
 expect(rakQueries).toEqual(['4582770055139']);
 await page.getByRole('button',{name:'商品名で探す',exact:true}).click();
 await expect.poll(()=>rakQueries).toEqual(['4582770055139',name]);
 await results.getByRole('button',{name:'このリンクを返信へ'}).click();
 await expect(page.locator('#otaReply')).toHaveValue('編集した返信\n'+item.url+'\n\n🛍️ 楽天\n'+rakuten+'\n\n#pr');
 await page.getByRole('button',{name:'Amazonで探す',exact:true}).click();
 await expect(results.locator('article')).toHaveCount(1);
 await results.getByRole('button',{name:'このリンクを返信へ'}).click();
 let reply=await page.locator('#otaReply').inputValue();
 expect(reply).toContain(amazon);expect(reply.match(/#pr/g)).toHaveLength(1);
 expect(reply).not.toContain('other-22');
 await expect(page.locator('#otaText')).toHaveValue('自分で編集した本文');
 amazonFailed=true;await page.getByRole('button',{name:'Amazonで探す',exact:true}).click();
 await expect(page.locator('#otaAffiliateSearchStatus')).toContainText('検索結果リンクは使えます');
 await page.getByRole('button',{name:'検索結果リンクを返信へ'}).click();
 reply=await page.locator('#otaReply').inputValue();
 expect(reply).not.toContain(amazon);expect(reply).toContain(rakuten);expect(reply).toContain('tag=fixture-22');expect(reply.match(/#pr/g)).toHaveLength(1);
 expect(await page.locator('#otaEditor').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 await page.locator('#otaBack').click();await page.reload();
 await page.locator('#otaMakerList').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaReply')).toHaveValue(reply);
});

test('Chiikawa affiliate lookup keeps a failed Rakuten offer search separate from a usable search link',async({page})=>{
 const item={url:'https://heart-ltd.jp/product/112100/',title:'ちいかわチョコラッピング缶',source:'ハート',extraSource:'heart',otaTopic:'chiikawa',manual:true};
 const search='https://hb.afl.rakuten.co.jp/hgc/12345678.12345678.12345678.12345678/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2Ffixture%2F';
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','fixture'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{heart:{items:[item],failed:[]}}}}));
 await page.route('**/product-flow.php?action=affiliate-search',r=>r.fulfill({status:502,json:{ok:false,error:'test outage'}}));
 await page.route('**/product-flow.php?action=affiliate-search-link',r=>r.fulfill({json:{ok:true,searchAffiliate:search}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaMakerTab').click();await page.locator('#otaMakerList').getByRole('button',{name:'投稿準備'}).click();
 await openChiikawaReply(page);await page.locator('#otaReply').fill('あ'.repeat(138));
 await page.locator('#otaAdvanced > summary').click(); await page.getByRole('button',{name:'楽天で探す',exact:true}).click();
 await expect(page.locator('#otaAffiliateResults article')).toHaveCount(0);
 await page.getByRole('button',{name:'検索結果リンクを返信へ'}).click();
 await expect(page.locator('#otaAffiliateStatus')).toContainText('280を超える');
 await expect(page.locator('#otaReply')).toHaveValue('あ'.repeat(138));
 await openChiikawaReply(page);await page.locator('#otaReply').fill('短い返信');
 await page.getByRole('button',{name:'検索結果リンクを返信へ'}).click();
 await expect(page.locator('#otaReply')).toHaveValue('短い返信\n\n🛍️ 楽天で検索\n'+search+'\n\n#pr');
});

test('manufacturer series groups the verified characters but keeps prices, individual drafts and attachment ownership',async({page})=>{
 const pkg=(id,title,price,release)=>({url:'https://www.goodsmile.com/ja/product/'+id,title,source:'マックスファクトリー',extraSource:'maxfactory',otaTopic:'chiikawa',manual:true,price,dateFacts:release?{release}:{},image:'https://www.goodsmile.com/gsc-webrevo-sdk-storage-prd/product/image/'+id+'/photo.jpg'});
 const rabbit=pkg('12139','ちいかわ ねんどろいど うさぎ','5,800円','2027-03');
 const chi=pkg('12137','ねんどろいど ちいかわ','5,800円','2027-04');
 const chestnut=pkg('14444','ちいかわ ねんどろいど くりまんじゅう','6,200円');
 const boxed=pkg('22345','ちいかわ ねんどろいど うさぎ 特製セット','9,900円');
 const dreams=(id,name)=>({url:'https://www.dreams6-shop.com/SHOP/VRT'+id+'.html',title:'ふんばるず ちいかわ -'+name+'-',source:'ドリームズ',extraSource:'dreams',otaTopic:'chiikawa',manual:true});
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','fixture');Object.defineProperty(navigator,'share',{value:async()=>{},configurable:true});});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{maxfactory:{items:[rabbit,chestnut,chi,boxed],failed:[]},dreams:{items:[dreams('42897','ちいかわ'),dreams('42898','ハチワレ')],failed:[]}}}}));
 const photos=[];
 await page.route('**/chiikawa-collect.php?source=photo&**',r=>{
  const q=new URL(r.request().url()).searchParams;photos.push([q.get('url'),q.get('image')]);
  return r.fulfill({contentType:'image/png',body:otaFixturePng});
 });
 await page.setViewportSize({width:320,height:690});
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaMakerTab').click();
 await expect(page.locator('#otaMakerList > article')).toHaveCount(3);
 await expect(page.locator('#otaMakerList > .ota-maker-series')).toHaveCount(2);
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="maxfactory"]').click();
 const list=page.locator('#otaMakerList'),group=list.locator('.ota-maker-series');
 await expect(list.locator(':scope > article')).toHaveCount(2);
 await expect(group.locator('.ota-row-info strong')).toHaveText('ちいかわ ねんどろいど');
 await expect(list).toContainText('特製セット');
 await group.locator('summary').click();
 await expect(group.getByRole('link',{name:'くりまんじゅうの公式ページ'})).toHaveAttribute('href',chestnut.url);
 await expect(group).toContainText('6,200円');await expect(group).toContainText('2027年3月');
 await group.getByRole('button',{name:'うさぎを個別に投稿準備'}).click();
 await expect(page.locator('#otaTitle')).toHaveText(rabbit.title);
 await page.locator('#otaText').fill('うさぎの個別下書き');
 await page.locator('#otaBack').click();
 await group.getByRole('button',{name:'まとめて投稿準備'}).click();
 await expect(page.locator('#otaTitle')).toHaveText('ちいかわ ねんどろいど');
 await expect(page.locator('#otaSeriesAdd')).toBeHidden();
 await expect(page.locator('#otaText')).not.toHaveValue(/発売時期/);
 await expect(page.locator('#otaReply')).toHaveValue(new RegExp(chi.url));
 await page.getByLabel('うさぎを投稿に含める').uncheck();
 await expect(page.locator('#otaReply')).not.toHaveValue(new RegExp(rabbit.url));
 await expect(page.locator('#otaImages img')).toHaveCount(2);
 const card=page.locator('#otaImages .news-photo').filter({has:page.locator('img[src="'+chestnut.image+'"]')});
 await card.locator('input').check();
 await expect.poll(()=>photos).toContainEqual([chestnut.url,chestnut.image]);
 await page.locator('#otaText').fill('シリーズの下書き');
 await page.locator('#otaBack').click();
 await group.getByRole('button',{name:'シリーズの続きから'}).click();
 await expect(page.locator('#otaText')).toHaveValue('シリーズの下書き');
 await expect(page.getByLabel('うさぎを投稿に含める')).not.toBeChecked();
 await page.locator('#otaDone').click();
 await expect(list.locator(':scope > article')).toHaveCount(2);
 await expect(list).not.toContainText('くりまんじゅう');
 await expect(list).toContainText('ねんどろいど うさぎ');
 expect(await list.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
});
test('Parade appears as an official capsule manufacturer, not a wholesale preorder',async({page})=>{
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const item={url:'https://www.parade-inc.net/products/c261205',title:'ちいかわクリニック 巾着ポーチ',source:'パレード公式ガチャ',extraSource:'parade_caps',otaTopic:'chiikawa',manual:true,dateFacts:{release:day},schedule:'メーカー公式の発売時期：'+day+'より順次発売予定',price:'500円'};
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{parade_caps:{items:[item],failed:[]}}}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await page.locator('#otaAdvanceToggle').click();
 const list=page.locator('#otaAdvanceList');
 await expect(list).toContainText('メーカー公式の発売情報');
 await expect(list).not.toContainText('予約受付中');
 await list.getByRole('button',{name:'下書き',exact:true}).click();
 await expect(page.locator('#otaText')).toHaveValue(/メーカー公式の発売時期/);
 await expect(page.locator('#otaSource')).toHaveAttribute('href',item.url);
 await page.locator('#otaMakerTab').click();
 await openChiikawaPicker(page);await page.getByRole('button',{name:'パレード',exact:true}).click();
 await expect(page.locator('#otaMakerList').getByText(item.title,{exact:true})).toBeVisible();
});
test('Chiikawa Land first sale does not appear as ticket application opening',async({page})=>{
 const asOf='2026-12-29',first='2027-01-01';
 await page.clock.setFixedTime(new Date('2026-12-29T03:00:00Z'));
 const item={url:'https://chiikawa-info.jp/chiikawa_happybag27/index.html',title:'ちいかわらんど ハッピーバッグ2027 初売り案内',source:'ちいかわらんど',extraSource:'chiikawaland',otaTopic:'chiikawa',manual:true,dateFacts:{first_sale:first},schedule:'国内16店舗の初売り：1/1・1/2・1/3（店舗別）。入店チケットの申込方法・受付状況は公式案内へ'};
 const entry={item,reason:'first_sale_soon',date:first,facts:{first_sale:first}};
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf,candidates:[entry],weekly:[entry]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{chiikawaland:{items:[item],failed:[]}}}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 await expect(page.locator('#otaTodayList')).toContainText('初売り間近（店舗別）');
 await expect(page.locator('#otaTodayList')).not.toContainText('受付開始');
 await page.locator('#otaNewsTab').click();await page.locator('#otaWeekToggle').click();
 await expect(page.locator('#otaWeekText')).toHaveValue(/1\/1 初売り開始（店舗別）/);
 await page.locator('#otaTodayTab').click();await page.locator('#otaTodayList').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/国内16店舗の初売り：1\/1・1\/2・1\/3/);
});

test('verified same prize occupies one slot, keeps store dates and links, and preserves posting state',async({page})=>{
 const d=new Date(Date.now()+86400000),day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(d);
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const title='ちいかわ おかおBIGシリコンポーチ';
 const row=(url,source,extraSource,schedule,image='')=>({url,source,extraSource,schedule,image,title,manual:true,otaTopic:'chiikawa',dateFacts:{appearance:day}});
 const namco=row('https://bandainamco-am.co.jp/game_center/prize/detail.html?prize=P15716','ナムコ','namco','12月25日から順次');
 const taito=row('https://www.taito.co.jp/prize/0480548310','タイトー','taito','12月25日登場','https://www.taito.co.jp/Content/images/zone/prize/480548310.jpg');
 const gigo=row('https://www.gigo.co.jp/prizes/k0g305130','GiGO','gigo','店舗ごとに異なります');
 const different={...gigo,url:'https://www.gigo.co.jp/prizes/different'};
 const wrongTitle={...gigo,title:title+' ミニ'};
 await page.setViewportSize({width:390,height:750});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{namco:{items:[namco]},taito:{items:[taito]},gigo:{items:[gigo,different,wrongTitle]}}}}));
 // Deliberately omit GiGO from the daily response; its official link comes from the news feed.
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:today,
  candidates:[namco,taito,different].map(item=>({item,reason:'appearance_soon',facts:item.dateFacts}))}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const picks=page.locator('#otaTodayList .ota-row'),news=page.locator('#otaList .ota-row');
 await expect(picks).toHaveCount(2);
 await expect(news).toHaveCount(3);
 const group=picks.filter({hasText:'取扱店・登場日（3社）'});
 const newsGroup=news.filter({hasText:'取扱店・登場日（3社）'});
 await expect(newsGroup).toHaveCount(1);
 await expect(group).toHaveCount(1);
 await expect(group.locator('.ota-thumb')).toHaveAttribute('src',taito.image);
 await group.locator('summary').click();
 for(const store of [namco,taito,gigo]){
  await expect(group.getByRole('link',{name:store.source+'の取扱店'})).toHaveAttribute('href',store.url);
  await expect(group).toContainText(store.schedule);
 }
 await group.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaRelatedSources a')).toHaveCount(3);
 for(const store of [namco,taito,gigo])await expect(page.locator('#otaReply')).toHaveValue(new RegExp(store.url.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
 await openChiikawaReply(page);await page.locator('#otaReply').fill('自分で編集した返信');
 await page.locator('#otaBack').click();
 await group.getByRole('button',{name:'続きから'}).click();
 await expect(page.locator('#otaReply')).toHaveValue('自分で編集した返信');
 await page.locator('#otaDone').click();
 await expect(picks).toHaveCount(1);
 await page.reload();
 await expect(picks).toHaveCount(1);
 await page.locator("#otaNewsTab").click();await page.locator("#otaMoreSources > summary").click();
 await page.locator('[data-ota-source="namco"]').click();
 await expect(news).toHaveCount(0);
 await page.locator('#otaNewsTab').click();await page.locator('[data-ota-filter="done"]').click();
 await expect(news).toHaveCount(1);
});

test('an official lottery deadline outranks a release and disappears at the confirmed time',async({page})=>{
 const date='2026-12-24',facts={admission:'2026-12-21',booking_deadline:date,bookingDeadlineAt:date+'T18:00:00+09:00'};
 const fixture={item:{url:'https://www.chiikawamogumogu.jp/2026/12/10/post-2908/',title:'鎌倉店 事前入店予約のスケジュールについて',source:'ちいかわもぐもぐ本舗',extraSource:'mogumogu',manual:true,otaTopic:'chiikawa',schedule:'入店抽選：2026/12/21 18:00〜2026/12/24 18:00 ／ 入店対象：2027/1/4〜2027/1/11'},reason:'booking_deadline_today',date,facts};
 const other={item:{url:'https://chiikawamarket.jp/products/release',title:'ちいかわ 今日発売テスト',source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa'},reason:'release_today',date,facts:{release:date}};
 await page.clock.setFixedTime(new Date(date+'T17:59:00+09:00'));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates:[other,fixture],weekly:[other,fixture]}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const picks=page.locator('#otaTodayList article');await expect(picks.first()).toContainText('今日18:00 抽選締切');
 await page.locator('#otaNewsTab').click();await page.locator('#otaWeekToggle').click();
 await expect(page.locator('#otaWeekText')).toHaveValue(/12\/24 抽選締切 18:00/);
 await page.locator('#otaTodayTab').click();await picks.first().getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/入店抽選：2026\/12\/21 18:00〜2026\/12\/24 18:00 ／ 入店対象：2027\/1\/4〜2027\/1\/11/);
 await page.locator('#otaBack').click();
 await page.clock.setFixedTime(new Date(date+'T18:00:00+09:00'));
 await page.locator('#otaTodayRefresh').click();
 await expect(picks).toHaveCount(1);await expect(picks.first()).toContainText('今日発売テスト');
 await expect(page.locator('#otaWeekText')).not.toHaveValue(/抽選締切/);
});

test('Tokyo First Avenue venue filter keeps exact event dates but does not claim ticket availability',async({page})=>{
 const url='https://www.tokyoeki-1bangai.co.jp/event/detail/index_cd-001281.html';
 const item={url,title:'ちいかわスタンプラリー',extraSource:'tokyo_bangai',source:'東京駅一番街',otaTopic:'chiikawa',manual:true,dateFacts:{event_start:'2026-11-27',event_end:'2026-12-24'},schedule:'開催：2026/11/27〜2026/12/24 ・ 会場：東京駅一番街'};
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{tokyo_bangai:{items:[item],failed:[]}}}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await page.locator('#otaMoreSources summary').click();
 await page.locator('[data-ota-source="tokyo_bangai"]').click();
 const list=page.locator('#otaList');
 await expect(list).toContainText('ちいかわスタンプラリー');
 await expect(list).toContainText('2026/11/27〜2026/12/24');
 await expect(list).not.toContainText('予約開始');
 await list.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaSource')).toHaveAttribute('href',url);
 await expect(page.locator('#otaImages img')).toHaveCount(0);
});

test('additional exact official prize pairs group without collapsing lookalike listings or source filters',async({page})=>{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date()),appearance=new Date(Date.now()-2*86400000).toISOString().slice(0,10);
 const fixtures={
  namco:[['P15702','ちいかわ シーサー超BIGぬいぐるみ'],['P15708','ちいかわ ふわふわクッション']],
  taito:[['0480548110','ちいかわ シーサー超BIGぬいぐるみ'],['0480548010','ちいかわ ふわふわクッション']],
  gigo:[['k0u313256','ちいかわ シーサー超BIGぬいぐるみ'],['k0w316057','ちいかわ ふわふわクッション'],['k0w316139','ちいかわ プレミアムドームクッション‐ラッコ&古本屋‐'],['other-return','ちいかわ ふわふわクッション']],
  sega:[['D123541','ちいかわ　プレミアムドームクッション‐ラッコ＆古本屋‐']]
 };
 const origins={namco:['ナムコ','https://bandainamco-am.co.jp/game_center/prize/detail.html?prize='],taito:['タイトー','https://www.taito.co.jp/prize/'],gigo:['GiGO','https://www.gigo.co.jp/prizes/'],sega:['セガプラザ','https://segaplaza.jp/prize/']};
 const feeds=Object.fromEntries(Object.entries(fixtures).map(([key,items])=>[key,{failed:[],items:items.map(([id,title])=>({url:origins[key][1]+id+(key==='sega'?'/':''),title,source:origins[key][0],extraSource:key,manual:true,otaTopic:'chiikawa',dateFacts:{appearance},schedule:'登場予定：'+appearance}))}]));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds}}));
 await page.goto('/');await page.locator('#accountOta').click();
 const rows=page.locator('#otaList article');
 await expect(page.locator('#otaMore')).toContainText('あと1枠');
 await page.locator('#otaMore').click();
 await expect(rows).toHaveCount(4);
 await expect(rows.filter({hasText:'取扱店・登場日（3社）'})).toHaveCount(2);
 await expect(rows.filter({hasText:'ラッコ'}).locator('summary')).toHaveText('取扱店・登場日（2社）');
 await expect(rows.filter({hasText:'ふわふわクッション'})).toHaveCount(2);
 await page.locator('[data-ota-filter="everything"]').click();
 await expect(page.locator('#otaMore')).toContainText('あと1枠');
 await page.locator('#otaMoreSources summary').click();await page.locator('[data-ota-source="taito"]').click();
 await expect(rows).toHaveCount(2);
});

test('leaving the app open does not leave a just-expired lottery pinned',async({page})=>{
 const date='2026-12-24',start=new Date(date+'T17:59:00+09:00');
 const item={url:'https://www.chiikawamogumogu.jp/2026/12/10/post-2908/',title:'鎌倉店 入店抽選',source:'ちいかわもぐもぐ本舗',extraSource:'mogumogu',manual:true,otaTopic:'chiikawa',schedule:'入店抽選：12/24 18:00まで'};
 const entry={item,reason:'booking_deadline_today',date,facts:{booking_deadline:date,bookingDeadlineAt:date+'T18:00:00+09:00'}};
 await page.clock.install({time:start});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates:[entry],weekly:[entry]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('#otaTodayList')).toContainText('今日18:00 抽選締切');
 await page.clock.fastForward(61500);
 await expect(page.locator('#otaTodayList article')).toHaveCount(0);
 await expect(page.locator('#otaWeekToggle')).toHaveText('これから7日のちいかわ');
});

test('a venue final day can be recommended without treating the end of a visit-reservation range as a booking deadline',async({page})=>{
 const date='2026-12-24';
 const venue={item:{url:'https://www.tokyoeki-1bangai.co.jp/event/detail/index_cd-001281.html',title:'ちいかわスタンプラリー',source:'東京駅一番街',extraSource:'tokyo_bangai',manual:true,otaTopic:'chiikawa',schedule:'開催：2026/11/27〜2026/12/24'},date,reason:'event_end_today',facts:{event_start:'2026-11-27',event_end:date}};
 const target={item:{url:'https://www.chiikawamogumogu.jp/2026/12/04/post-2857/',title:'ちいかわ京都伏見店の入店予約案内',source:'ちいかわもぐもぐ本舗',extraSource:'mogumogu',manual:true,otaTopic:'chiikawa',schedule:'入店予約対象日：2026/12/23〜2026/12/24'},date,reason:'event_end_today',facts:{event_start:'2026-12-23',event_end:date}};
 await page.clock.setFixedTime(new Date(date+'T15:00:00+09:00'));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates:[target,venue],weekly:[target,venue]}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const picks=page.locator('#otaTodayList article');
 await expect(picks).toHaveCount(1);await expect(picks.first()).toContainText('今日が開催最終日');
 await expect(picks.first()).toContainText(venue.item.title);
 await page.locator('#otaNewsTab').click();await page.locator('#otaWeekToggle').click();
 await expect(page.locator('#otaWeekText')).toHaveValue(/入店予約の対象最終日/);
 await expect(page.locator('#otaWeekText')).not.toHaveValue(/抽選締切/);
 await page.locator('#otaTodayTab').click();await picks.first().getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/12\/24が公式案内の最終日。時間・入場条件は公式へ/);
});

test('the explicit text-only fallback never removes a photo that failed to load',async({page})=>{
 const url='https://chiikawamarket.jp/products/photo-fallback-visible',photo='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/failed-draft-photo.png';
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const item={url,title:'ちいかわ 写真失敗のときも下書きを保持',source:'ちいかわマーケット',date:day,market:true,manual:true,otaTopic:'chiikawa',image:photo};
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');window.sharedTextOnly=[];
  Object.defineProperty(navigator,'share',{configurable:true,value:async v=>window.sharedTextOnly.push({text:v.text,count:v.files?.length||0})});
 });
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>{const a=new URL(r.request().url()).searchParams.get('action');return r.fulfill({json:{ok:true,items:a==='market'?[item]:[],failed:[]}});});
 await page.route(photo,r=>r.request().resourceType()==='fetch'?r.fulfill({status:503}):r.fulfill({contentType:'image/png',body:otaFixturePng}));
 await page.goto('/');await page.locator('#accountOta').click();
 await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await page.locator('#otaText').fill('手直しした投稿文');
 await page.getByLabel('写真1を選択').check();
 await expect(page.locator('#otaShare')).toBeDisabled();
 await expect(page.locator('#otaShareTextOnly')).toBeVisible();
 await page.locator('#otaShareTextOnly').click();
 expect(await page.evaluate(()=>window.sharedTextOnly)).toEqual([{text:'手直しした投稿文',count:0}]);
 await page.locator('#otaBack').click();
 await page.reload();
 await page.locator('[data-ota-filter="draft"]').click();
 await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.getByLabel('写真1を選択')).toBeChecked();
 await expect(page.locator('#otaText')).toHaveValue('手直しした投稿文');
});

test('fast posting lookups preserve prior draft marks and update across open tabs',async({page})=>{
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const item=(handle,title,officialProductCode)=>({url:'https://chiikawamarket.jp/products/'+handle,title,source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date:day,...(officialProductCode?{officialProductCode}:{})});
 const a=item('journal-clear','ちいかわ 戻した候補'),b=item('legacy-retail','ちいかわ 同じJANの候補','4571609412267');
 const bOld=item('legacy-mfg','ちいかわ 以前の同じJAN','4571609412267');
 const c=item('series-child-stays','ちいかわ 個別下書きは維持');
 const d=item('series-child-done','ちいかわ シリーズで投稿済み');
 const series={seriesId:'legacy-series',url:c.url,seriesMembers:[c,d]};
 const id='url:'+a.url,clear={id:a.url,item:a,state:'clear',keys:[id],time:2};
 await page.addInitScript(({a,bOld,c,series,clear})=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  localStorage.setItem('otaotaNewsV1',JSON.stringify({
   [a.url]:{item:a,state:'done'},[bOld.url]:{item:bOld,state:'done'},[c.url]:{item:c,text:'個別で準備中'},'legacy-series':{item:series,state:'done'}
  }));
  localStorage.setItem('otaotaPostingV1',JSON.stringify([clear]));
 },{a,bOld,c,series,clear});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[a,b,c,d]:[],failed:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 const list=page.locator('#otaList');
 await expect(list).toContainText(a.title);
 await expect(list).toContainText(c.title);
 await expect(list).not.toContainText(b.title);
 await expect(list).not.toContainText(d.title);
 await page.evaluate(row=>window.dispatchEvent(new StorageEvent('storage',{key:'otaotaPostingV1',newValue:JSON.stringify([row])})),{id:a.url,item:a,state:'skip',keys:[id],time:3});
 await expect(list).not.toContainText(a.title);
 await page.locator('[data-ota-filter="skip"]').click();
 await expect(list).toContainText(a.title);
});

test('the Parade prize catalog is a manufacturer reference, not a fourth retailer or an exact launch day',async({page})=>{
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date()),title='ちいかわ おかおBIGシリコンポーチ';
 const sample=[
  ['namco','ナムコ','https://bandainamco-am.co.jp/game_center/prize/detail.html?prize=P15716','12月25日から順次'],
  ['taito','タイトー','https://www.taito.co.jp/prize/0480548310','12月25日登場'],
  ['gigo','GiGO','https://www.gigo.co.jp/prizes/k0g305130','展開予定：12月25日'],
  ['parade_prize','パレード公式プライズ','https://www.parade-inc.net/products/p261207','2026年12月下旬より順次展開予定']
 ];
 const items=sample.map(([extraSource,source,url,schedule],i)=>({extraSource,source,url,schedule,title,manual:true,otaTopic:'chiikawa',dateFacts:{appearance:i===3?'2026-12/下旬':today}}));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:Object.fromEntries(items.map(item=>[item.extraSource,{items:[item],failed:[]}]))}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:today,
  candidates:items.slice(0,3).map(item=>({item,reason:'appearance_today',date:today,facts:item.dateFacts}))}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const picks=page.locator('#otaTodayList article');
 await expect(picks).toHaveCount(1);
 await expect(picks.locator('summary')).toHaveText('取扱店・登場日（3社）＋メーカー公式');
 await expect(page.locator('#otaList article')).toHaveCount(1);
 await picks.locator('summary').click();
 const manufacturer=picks.getByRole('link',{name:'パレードの商品情報'});
 await expect(manufacturer).toHaveAttribute('href',sample[3][2]);
 await expect(manufacturer.locator('..')).toContainText(sample[3][3]);
 await expect(picks.getByRole('link',{name:'タイトーの取扱店'}).locator('..')).toContainText(sample[1][3]);
 await picks.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaReply')).toHaveValue(/取扱店・メーカー公式情報[\s\S]*www\.parade-inc\.net\/products\/p261207/);
 await expect(page.locator('#otaReply')).toHaveValue(/タイトー（\d{1,2}\/\d{1,2} 登場案内）/);
 await expect(page.locator('#otaReply')).toHaveValue(/パレード公式プライズ（12月下旬 順次展開予定）/);
 await expect(page.locator('#otaReplyCount')).not.toContainText('文字数を超えています');
});

test('Parade prizes keep the official rollout period separate from early gacha and store stock',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-20T03:00:00Z'));
 const item={url:'https://www.parade-inc.net/products/p261207',title:'ちいかわ おかおBIGシリコンポーチ',source:'パレード公式プライズ',extraSource:'parade_prize',otaTopic:'chiikawa',manual:true,dateFacts:{appearance:'2026-12/下旬'},schedule:'メーカー公式の展開時期：2026年12月下旬より 順次展開予定'};
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{parade_prize:{items:[item],failed:[]}}}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('#otaAdvanceList')).not.toContainText(item.title);
 await page.locator('#otaMakerTab').click();
 await openChiikawaPicker(page);await page.getByRole('button',{name:'パレード',exact:true}).click();
 const list=page.locator('#otaMakerList');
 await expect(list).toContainText(item.title);
 await expect(list).toContainText('2026年12月下旬');
 await list.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/2026年12月下旬.*順次展開予定/);
 await expect(page.locator('#otaText')).not.toHaveValue(/在庫あり|12月25日|発売日/);
 await expect(page.locator('#otaSource')).toHaveAttribute('href',item.url);
});

test('undoing an accidental local posting mark retains the edited body and photos after reload',async({page})=>{
 const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const img='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/undo-fixture.png';
 const item={url:'https://chiikawamarket.jp/products/undo-fixture',title:'ちいかわ 投稿済み操作を戻せる候補',source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date:now,image:img};
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');window.shared=0;
  Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{window.shared++}});
 });
 await page.route(img,r=>r.fulfill({contentType:'image/png',body:otaFixturePng}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[item]:[],failed:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 const news=page.locator('#otaList article');
 await news.getByRole('button',{name:'投稿準備'}).click();
 await page.locator('#otaText').fill('まだ投稿していない本文');
 await openChiikawaReply(page);await page.locator('#otaReply').fill('残しておく返信');
 await page.getByLabel('写真1を選択').check();
 await page.locator('#otaDone').click();
 const status=page.locator('#otaPostingStatus');
 await expect(status).toContainText('投稿済みにしました');
 await expect(news).toHaveCount(0);
 await status.getByRole('button',{name:'直前の記録を戻す'}).click();
 await expect(status).toContainText('Xの投稿は変更していません');
 await expect(news).toHaveCount(1);
 expect(await page.evaluate(()=>window.shared)).toBe(0);
 await page.reload();
 await news.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue('まだ投稿していない本文');
 await expect(page.locator('#otaReply')).toHaveValue('残しておく返信');
 await expect(page.getByLabel('写真1を選択')).toBeChecked();
});

test('weekly body and reply are editable and survive changed official dates without silent replacement',async({page})=>{
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const tomorrow=new Date(new Date(today+'T00:00:00Z').getTime()+86400000).toISOString().slice(0,10);
 const row=(id,title,date)=>({item:{url:'https://chiikawamarket.jp/products/'+id,title,source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa'},date,reason:'release_soon',facts:{release:date}});
 const old=row('before-week-edit','ちいかわ 最初の発売予定',today),next=row('after-week-edit','ちいかわ 更新後の発売予定',tomorrow);
 let candidates=[old];
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');window.weekCopies=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async x=>window.weekCopies.push(x)}});});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:today,candidates,weekly:candidates}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await page.locator('#otaWeekToggle').click();
 const body=page.locator('#otaWeekText'),reply=page.locator('#otaWeekReply'),hint=page.locator('#otaWeekEditStatus');
 await expect(body).toHaveValue(/最初の発売予定/);
 await body.fill('今日用に書き直した週まとめ');
 await reply.fill('公式リンクの前に補足');
 await expect(hint).toContainText('この端末に保存');
 candidates=[next];await page.locator('#otaRefresh').click();
 await expect(page.locator('#otaWeekLinks')).toContainText('更新後の発売予定');
 await expect(hint).toContainText('手入力は残しています');
 await expect(body).toHaveValue('今日用に書き直した週まとめ');
 await expect(reply).toHaveValue('公式リンクの前に補足');
 await page.reload();await page.locator('#otaWeekToggle').click();
 await expect(body).toHaveValue('今日用に書き直した週まとめ');
 await page.locator('#otaWeekCopyReply').click();
 expect(await page.evaluate(()=>window.weekCopies)).toEqual(['公式リンクの前に補足']);
 await body.fill('あ'.repeat(150));
 await expect(page.locator('#otaWeekTextCount')).toContainText('300 / 280');
 await page.locator('#otaWeekResetText').click();
 await expect(body).toHaveValue(/更新後の発売予定/);
 await expect(reply).toHaveValue(/after-week-edit/);
 await expect(hint).toBeHidden();
});

test('YZ STORE exposes a confirmed online goods order and no apparel or stock promises',async({page})=>{
 const date='2027-01-07',url='https://yz-store.com/pages/9090-chiikawa';
 const item={url,title:'9090 × ちいかわ 第二弾 オンライン受注グッズ',source:'YZ STORE（9090）',extraSource:'yz_goods',manual:true,otaTopic:'chiikawa',schedule:'グッズ受注：2027/01/08 11:00（日本時間）〜2027/02/28 ・ オンライン（詳細は公式）',dateFacts:{reservation:'2027-01-08'}};
 await page.clock.setFixedTime(new Date(date+'T10:00:00+09:00'));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{yz_goods:{items:[item],failed:[]}}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates:[{item,facts:item.dateFacts,reason:'reservation_soon',date:'2027-01-08'}]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('#otaTodayList')).toContainText('明日予約開始');
 await page.locator('#otaMoreSources summary').click();
 await page.locator('[data-ota-source="yz_goods"]').click();
 const list=page.locator('#otaList');
 await list.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/1\/08 11:00.*2\/28/);
 await expect(page.locator('#otaText')).not.toHaveValue(/在庫あり|店舗販売|アパレル/);
 await expect(page.locator('#otaSource')).toHaveAttribute('href',url);
 await expect(page.locator('#otaImages img')).toHaveCount(0);
});

test('a mistaken skip in the filtered news list can be undone from a visible toast',async({page})=>{
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const row=(k,title)=>({url:'https://chiikawamarket.jp/products/skip-'+k,title,source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date:day});
 const item=row('target','ちいかわ 取り消し確認キーホルダー');
 await page.setViewportSize({width:320,height:650});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[row('other','ちいかわ 検索外のぬいぐるみ'),item]:[],failed:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await page.locator('[data-ota-source="market"]').click();
 await page.locator('#otaProductSearch').fill('取り消し確認');
 const rowList=page.locator('#otaList article');
 await rowList.getByRole('button',{name:'見送り'}).click();
 await expect(rowList).toHaveCount(0);
 const notice=page.locator('#otaPostingStatus');
 const undo=notice.getByRole('button',{name:'直前の記録を戻す'});
 await expect(undo).toBeVisible();
 const box=await undo.boundingBox();expect(box.y+box.height).toBeLessThan(650);
 await undo.click();
 await expect(rowList).toContainText(item.title);
 await expect(page.locator('#otaProductSearch')).toHaveValue('取り消し確認');
 await expect(page.locator('[data-ota-source="market"]')).toHaveAttribute('aria-pressed','true');
});

test('filtering the photo gallery to chosen originals never changes the draft selection',async({page})=>{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date()),prefix='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/';
 const item={url:'https://chiikawamarket.jp/products/photo-review-fixture',title:'ちいかわ 写真の選択だけを確認',source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date,images:[prefix+'candidate-one.png',prefix+'candidate-two.png',prefix+'candidate-three.png']};
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route(prefix+'*',r=>r.fulfill({contentType:'image/png',body:otaFixturePng}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[item]:[],failed:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 const gallery=page.locator('#otaImages'),toggle=page.locator('#otaPhotoReviewToggle');
 await expect(toggle).toBeHidden();await expect(gallery.locator('img')).toHaveCount(3);
 await page.getByLabel('写真1を選択').check();await page.getByLabel('写真3を選択').check();
 await toggle.click();await expect(toggle).toHaveAttribute('aria-pressed','true');
 await expect(gallery.locator('img')).toHaveCount(2);
 await expect(page.getByLabel('写真1を選択')).toBeChecked();await expect(page.getByLabel('写真3を選択')).toBeChecked();
 await toggle.click();await expect(gallery.locator('img')).toHaveCount(3);
 await toggle.click();
 await page.getByLabel('写真3を選択').click();
 await expect(page.getByLabel('写真3を選択')).toHaveCount(0);
 await page.getByLabel('写真1を選択').click();
 await expect(toggle).toBeHidden();await expect(gallery.locator('img')).toHaveCount(3);
 await expect(gallery.locator('input:checked')).toHaveCount(0);
});

test('weekly summary lets the user replace a planned item without overwriting edited text',async({page})=>{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const make=(i)=>({item:{url:'https://chiikawamarket.jp/products/week-plan-'+i,title:'ちいかわ 候補番号'+i,source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa'},date,reason:'release_today',facts:{release:date}});
 const candidates=[1,2,3,4,5].map(make);
 await page.setViewportSize({width:320,height:650});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:date,candidates,weekly:candidates}}));
 await page.goto('/');await page.locator('#accountOta').click();
 const picker=page.locator('#otaWeekPicker'),body=page.locator('#otaWeekText');
 await page.locator('#otaWeekToggle').click();await picker.locator('summary').click();
 await expect(picker.locator('input:checked')).toHaveCount(4);
 await expect(body).not.toHaveValue(/候補番号5/);
 await picker.getByLabel(/候補番号5/).click();
 await expect(picker.locator('input:checked')).toHaveCount(4);
 await expect(page.locator('#otaWeekPickerStatus')).toContainText('先に1件外す');
 await picker.getByLabel(/候補番号1/).uncheck();
 await picker.getByLabel(/候補番号5/).check();
 await expect(body).toHaveValue(/候補番号5/);
 await expect(body).not.toHaveValue(/候補番号1/);
 await expect(page.locator('#otaWeekReply')).toHaveValue(/week-plan-5/);
 await body.fill('編集中の手書き文を維持');
 await picker.getByLabel(/候補番号2/).uncheck();
 await expect(body).toHaveValue('編集中の手書き文を維持');
 await expect(page.locator('#otaWeekEditStatus')).toContainText('手入力は残しています');
 await page.reload();await page.locator('#otaWeekToggle').click();await picker.locator('summary').click();
 await expect(picker.getByLabel(/候補番号5/)).toBeChecked();
 await expect(picker.getByLabel(/候補番号1/)).not.toBeChecked();
 await expect(body).toHaveValue('編集中の手書き文を維持');
 await page.locator('#otaWeekAutoPick').click();
 await expect(picker.getByLabel(/候補番号1/)).toBeChecked();
 await expect(body).toHaveValue('編集中の手書き文を維持');
});

test('source health is compact and can retry one failed source without reloading healthy sources',async({page})=>{
 const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 let calls={market:0,list:0},recovered=false;
 await page.setViewportSize({width:320,height:650});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>{
  const action=new URL(r.request().url()).searchParams.get('action');
  if(action==='market'){
   calls.market++;
   if(!recovered)return r.fulfill({status:503,json:{ok:false}});
   return r.fulfill({json:{ok:true,items:[{url:'https://chiikawamarket.jp/products/source-ready',title:'ちいかわ 取得が戻った新商品',source:'ちいかわマーケット',market:true,date:now}],failed:[]}});
  }
  if(action==='list')calls.list++;
  return r.fulfill({json:{ok:true,items:[],failed:[]}});
 });
 await page.goto('/');await page.locator('#accountOta').click();
 const health=page.locator('#otaFeedHealth');
 await expect(health.locator('summary')).toHaveText('取得状況（要確認 1元）');
 await expect(health.getByRole('button',{name:'要確認の情報元を再取得'})).toBeHidden();
 await health.locator('summary').click();
 await expect(health).toContainText('取得できなかった情報元：ちいかわマーケット');
 const previous=calls.list;
 recovered=true;
 await health.getByRole('button',{name:'要確認の情報元を再取得'}).click();
 await expect(health).toBeHidden();await expect(page.locator('#otaList')).toContainText('取得が戻った新商品');
 expect(calls.market).toBe(2);expect(calls.list).toBe(previous);
});

test('returning from a draft keeps the filtered list and scroll position after paging',async({page})=>{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const rows=Array.from({length:25},(_,i)=>({
  url:'https://chiikawamarket.jp/products/scroll-fixture-'+i,
  title:'ちいかわ 投稿確認用商品 '+String(i+1).padStart(2,'0'),source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date
 }));
 await page.setViewportSize({width:320,height:650});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?rows:[],failed:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await page.locator('[data-ota-source="market"]').click();
 await page.locator('#otaProductSearch').fill('投稿確認用商品');
 await page.locator('#otaMore').click();await page.locator('#otaMore').click();
 const buttons=page.locator('#otaList article').getByRole('button',{name:'投稿準備'});
 const entry=buttons.nth(6);
 await entry.evaluate(el=>el.scrollIntoView({block:'center'}));
 const before=await page.evaluate(()=>window.scrollY);
 expect(before).toBeGreaterThan(650);
 await entry.click();
 await page.locator('#otaText').fill('編集中の本文');
 await page.locator('#otaBackBottom').click();
 await expect(page.locator('#otaProductSearch')).toHaveValue('投稿確認用商品');
 await expect(page.locator('[data-ota-source="market"]')).toHaveAttribute('aria-pressed','true');
 await expect(entry).toBeInViewport();
 await expect.poll(async()=>Math.abs(await page.evaluate(()=>window.scrollY)-before)).toBeLessThan(4);
 await entry.click();await expect(page.locator('#otaText')).toHaveValue('編集中の本文');
 await page.locator('#otaDone').click();
 await expect(page.locator('#otaPostingStatus')).toContainText('投稿済みにしました');
 await expect.poll(async()=>Math.abs(await page.evaluate(()=>window.scrollY)-before)).toBeLessThan(5);
});

test('explicitly cleared series copy stays empty on variant changes and after reopening',async({page})=>{
 const prefix='https://chiikawamarket.jp/products/';
 const items=['ちいかわ','ハチワレ'].map((name,i)=>({
  url:prefix+(i?'4571609412274':'4571609412267'),title:'ちいかわ ちいプラ '+name+'と自転車【2026年12月25日発売】',
  source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date:'2026-12-18T10:00:00+09:00'
 }));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?items:[],failed:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 const open=page.locator('#otaList').getByRole('button',{name:'まとめて投稿準備'});
 await open.click();
 const body=page.locator('#otaText'),reply=page.locator('#otaReply');
 await expect(body).not.toHaveValue('');
 await expect(reply).not.toHaveValue('');
 await body.fill('');await openChiikawaReply(page);await reply.fill('');
 await page.locator('#otaSeriesMembers input').last().uncheck();
 await expect(body).toHaveValue('');await expect(reply).toHaveValue('');
 await page.locator('#otaBackBottom').click();
 await page.reload();
 await page.locator('#otaList').getByRole('button',{name:/まとめて投稿準備|シリーズの続きから/}).click();
 await expect(body).toHaveValue('');await expect(reply).toHaveValue('');
});

test('shows a visible warning instead of silently claiming an unavailable draft store saved',async({page})=>{
 const item={url:'https://chiikawamarket.jp/products/store-quota-fixture',title:'ちいかわ 保存テストグッズ',source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date:'2026-12-18T10:00:00+09:00'};
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  const write=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){if(window.failDraftWrite&&k==='otaotaNewsV1')throw new DOMException('Quota','QuotaExceededError');return write.call(this,k,v);};
  const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){if(window.failDraftWrite&&this.transaction.db.name==='chiikawaDraftRescue')throw new DOMException('Quota','QuotaExceededError');return put.apply(this,args);};
 });
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[item]:[],failed:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await page.evaluate(()=>{window.failDraftWrite=true;});
 await page.locator('#otaText').fill('この本文はまだ保存できていません');
 await page.locator('#otaBackBottom').click();
 await expect(page.locator('#otaPostingStatus')).toContainText('端末に確実に保存できていません');
 await expect(page.locator('#otaPostingStatus')).toBeInViewport();
 await page.locator('#forceLatest').click();await expect(page.locator('#otaPostingStatus')).toContainText('更新せず');expect(new URL(page.url()).searchParams.has('refresh')).toBe(false);
 const shelf=page.locator('#otaDraftShelf');await shelf.locator('summary').click();
 await shelf.locator('#otaDraftShelfList button').first().click();
 await expect(page.locator('#otaText')).toHaveValue('この本文はまだ保存できていません');
 await page.evaluate(()=>{window.failDraftWrite=false;});await page.locator('#otaBackBottom').click();
 await expect(page.locator('#otaPostingStatus')).toBeHidden();
});

test('photo preview displays originals, navigates without selecting, and restores mobile focus',async({page})=>{
 const prefix='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/';
 const images=[prefix+'enlarge-original-one.png',prefix+'enlarge-original-two.png'];
 const item={url:'https://chiikawamarket.jp/products/enlarge-fixture',title:'ちいかわ 拡大表示の確認',source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date:'2026-12-18T10:00:00+09:00',images};
 await page.setViewportSize({width:320,height:650});
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');window.sharedCount=0;Object.defineProperty(navigator,'share',{configurable:true,value:async()=>window.sharedCount++});});
 await page.route(prefix+'*',r=>r.fulfill({contentType:'image/png',body:otaFixturePng}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[item]:[],failed:[]}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await page.getByRole('checkbox',{name:'写真2を選択'}).check();
 const open=page.getByRole('button',{name:'写真2を拡大'});
 const preview=page.locator('#otaPhotoPreview');
 await open.click();await expect(preview).toBeVisible();
 await expect(preview.locator('img')).toHaveAttribute('src',images[1]);
 await expect(preview.locator('#otaPreviewStatus')).toContainText('選択済み');
 await expect(preview.getByRole('button',{name:'前の写真'})).toBeDisabled();
 await preview.getByRole('button',{name:'次の写真'}).click();
 await expect(preview.locator('img')).toHaveAttribute('src',images[0]);
 await expect(preview.locator('#otaPreviewStatus')).toHaveText('未選択 ／ 1 × 1 px（元画像が小さいです）');
 await expect(preview.getByRole('button',{name:'次の写真'})).toBeDisabled();
 await expect(preview.getByRole('button',{name:'閉じる'})).toBeInViewport();
 await page.keyboard.press('Escape');await expect(preview).toBeHidden();await expect(open).toBeFocused();
 await expect(page.getByRole('checkbox',{name:'写真2を選択'})).toBeChecked();
 await expect(page.getByRole('checkbox',{name:'写真1を選択'})).not.toBeChecked();
 expect(await page.evaluate(()=>window.sharedCount)).toBe(0);
});

test('fetching one batch of sources repaints the visible Chiikawa news list at most twice',async({page})=>{
 let release;const gate=new Promise(resolve=>{release=resolve;});
 const market={url:'https://chiikawamarket.jp/products/render-batch-fixture',title:'ちいかわ 一覧の初期候補',source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date:'2026-12-18'};
 const seven={url:'https://www.sej.co.jp/cmp/ck2612.html',title:'ちいかわ 同時取得で追加',source:'セブン‐イレブン',extraSource:'seven',manual:true,otaTopic:'chiikawa'};
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[market]:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',async r=>{await gate;await r.fulfill({json:{ok:true,feeds:{seven:{items:[seven],failed:[]}}}});});
 await page.goto('/');await page.locator('#accountOta').click();
 const list=page.locator('#otaList');
 await expect(list).toContainText(market.title);
 await list.evaluate(el=>{
  window.chiiPaintRecords=0;
  new MutationObserver(records=>{window.chiiPaintRecords+=records.filter(record=>record.removedNodes.length).length;}).observe(el,{childList:true});
 });
 release();await expect(list).toContainText(seven.title);
 await expect(page.locator('#otaRefresh')).toBeEnabled();
 const repaintCount=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(window.chiiPaintRecords)))));
 console.log('Source batch visible-list redraws:',repaintCount);
 expect(repaintCount).toBeGreaterThanOrEqual(1);
 expect(repaintCount).toBeLessThanOrEqual(2);
});

test('saved draft can check the same official listing on demand without editing the draft',async({page})=>{
 const row={url:'https://chiikawamarket.jp/products/refresh-facts-fixture',title:'ちいかわ 再照合キーホルダー【2026年12月22日発売】',source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date:'2026-12-18T10:00:00+09:00',price:'770円'};
 let mode='initial',requests=[];
 await page.setViewportSize({width:320,height:650});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>{
  const action=new URL(r.request().url()).searchParams.get('action');
  requests.push(action);
  return r.fulfill({json:{ok:true,items:action==='market'?[{...row,price:mode==='initial'?'770円':mode==='changed'?'880円':'990円'}]:[],failed:mode==='snapshot'&&action==='market'?['market']:[],snapshot:mode==='snapshot'&&action==='market'}});
 });
 await page.goto('/');await page.locator('#accountOta').click();
 const prepare=page.locator('#otaList').getByRole('button',{name:'投稿準備'});
 await prepare.click();
 const body=page.locator('#otaText'),reply=page.locator('#otaReply'),button=page.locator('#otaFactCheckButton');
 await expect(button).toBeHidden();
 await body.fill('手直しした本文');await openChiikawaReply(page);await reply.fill('手直しした返信');
 await page.locator('#otaBack').click();
 const shelf=page.locator('#otaDraftShelf');await shelf.locator('summary').click();await shelf.locator('#otaDraftShelfList button').first().click();
 await expect(button).toBeVisible();
 await expect(page.locator('#otaRefresh')).toBeHidden();
 mode='changed';requests=[];
 await button.click();
 await expect(page.locator('#otaFactCheckStatus')).toContainText('差分があります');
 await expect(page.locator('#otaListingUpdateRows')).toContainText('770円 → 880円');
 expect(requests).toEqual(['market']);
 await expect(body).toHaveValue('手直しした本文');await expect(reply).toHaveValue('手直しした返信');
 await page.locator('#otaListingUpdateSeen').click();
 await expect(page.locator('#otaFactCheckStatus')).toContainText('確認済み');
 mode='snapshot';requests=[];
 await button.click();
 await expect(page.locator('#otaFactCheckStatus')).toContainText('照合できませんでした');
 await expect(page.locator('#otaListingUpdate')).toBeHidden();
 await expect(body).toHaveValue('手直しした本文');
 expect(requests).toEqual(['market']);
});

test('weekly summary offers official retailer photos without automatically attaching them',async({page})=>{
 const day=n=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date(Date.now()+86400000*n));
 const market={url:'https://chiikawamarket.jp/products/weekly-media-example',title:'ちいかわ 週まとめ公式グッズ',source:'ちいかわマーケット',otaTopic:'chiikawa',market:true,manual:true,image:'https://cdn.shopify.com/s/files/1/0626/7142/1681/files/weekly-media-example.png'};
 const images=['salad','seafood-cutlet'].map(name=>'https://www.sej.co.jp/library/contents/products/ehomaki2027/img/items/'+name+'-no-text.jpg');
 const seven={url:'https://www.sej.co.jp/products/ehomaki.html',title:'セブンのちいかわ恵方巻',source:'セブン‐イレブン',otaTopic:'chiikawa',extraSource:'seven',manual:true,image:images[0],images};
 const weekly=[{item:market,reason:'release_soon',date:day(1),facts:{release:day(1)}},{item:seven,reason:'reservation_soon',date:day(1),facts:{reservation:day(1)}}];
 const allowed=[];
 await page.setViewportSize({width:320,height:650});
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');window.shared=[];Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});Object.defineProperty(navigator,'share',{configurable:true,value:async x=>window.shared.push(x.files.length)});});
 await page.route(market.image,r=>r.fulfill({contentType:'image/png',body:otaFixturePng}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:day(0),candidates:weekly,weekly}}));
 await page.route('**/chiikawa-collect.php?source=photo&**',r=>{const u=new URL(r.request().url());allowed.push([u.searchParams.get('feed'),u.searchParams.get('url'),u.searchParams.get('image')]);return r.fulfill({contentType:'image/png',body:otaFixturePng});});
 await page.goto('/');await page.locator('#accountOta').click();
 const toggle=page.locator('#otaWeekToggle');await expect(toggle).toContainText('2件');
 expect(allowed).toEqual([]);
 await toggle.click();
 const chosen=page.locator('#otaWeekPhotos').getByRole('button',{name:market.title+'の写真'});
 const extra=page.locator('#otaWeekPhotos').getByRole('button',{name:seven.title+'の写真 1',exact:true});
 const second=page.locator('#otaWeekPhotos').getByRole('button',{name:seven.title+'の写真 2',exact:true});
 await expect(chosen).toHaveAttribute('aria-pressed','true');
 await expect(extra).toHaveAttribute('aria-pressed','false');
 await expect(second).toHaveAttribute('aria-pressed','false');
 await expect(page.locator('#otaWeekPhotoStatus')).toContainText('追加候補 2枚');
 expect(allowed.map(a=>a.join(' ')).sort()).toEqual(images.map(u=>['seven',seven.url,u].join(' ')).sort());
 await extra.click();await expect(extra).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#otaWeekPhotoStatus')).toContainText('公式写真 2枚');
 expect(await page.evaluate(()=>window.shared)).toEqual([]);
 await page.locator('#otaWeekShare').click();
 expect(await page.evaluate(()=>window.shared)).toEqual([2]);
 await page.reload();await expect(toggle).toContainText('2件');
 await toggle.click();await expect(extra).toHaveAttribute('aria-pressed','true');
});

test('weekly series links distinguish same-shop character variants without changing their official URLs',async({page})=>{
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const ids=['4571609412267','4571609412274'];
 const weekly=['ちいかわ','ハチワレ'].map((name,i)=>({item:{url:'https://chiikawamarket.jp/products/'+ids[i],title:'ちいかわ ちいプラ '+name+'と自転車',source:'ちいかわマーケット',market:true,manual:true,otaTopic:'chiikawa',date:'2026-12-18T11:00:00+09:00'},reason:'release_today',date:today,facts:{release:today}}));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:today,candidates:weekly,weekly}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await page.locator('#otaWeekToggle').click();
 const list=page.locator('#otaWeekLinks');
 await expect(list.locator('li')).toHaveCount(1);
 await expect(list.getByRole('link',{name:'ちいかわマーケット（ちいかわ）'})).toHaveAttribute('href',weekly[0].item.url);
 await expect(list.getByRole('link',{name:'ちいかわマーケット（ハチワレ）'})).toHaveAttribute('href',weekly[1].item.url);
});

test('weekly sharing waits for a selected failed photo to be retried or explicitly removed',async({page})=>{
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const root='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/';
 const items=['available','broken'].map(x=>({url:'https://chiikawamarket.jp/products/weekly-'+x,title:'ちいかわ 写真の確認 '+x,source:'ちいかわマーケット',otaTopic:'chiikawa',market:true,manual:true,image:root+'weekly-'+x+'.png'}));
 const weekly=items.map(item=>({item,reason:'release_today',date:today,facts:{release:today}}));
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');window.shares=[];Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});Object.defineProperty(navigator,'share',{configurable:true,value:async d=>window.shares.push(d.files.length)});});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route(items[0].image,r=>r.fulfill({contentType:'image/png',body:otaFixturePng}));
 await page.route(items[1].image,r=>r.fulfill({status:503,body:''}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:today,candidates:weekly,weekly}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await expect(page.locator('#otaWeekToggle')).toContainText('2件');await page.locator('#otaWeekToggle').click();
 const ignore=page.locator('#otaWeekDropFailed'),share=page.locator('#otaWeekShare');
 await expect(ignore).toBeVisible();await expect(share).toBeDisabled();
 expect(await page.evaluate(()=>window.shares)).toEqual([]);
 await ignore.click();await expect(share).toBeEnabled();await expect(ignore).toBeHidden();
 await share.click();expect(await page.evaluate(()=>window.shares)).toEqual([1]);
});

test('short news draft uses verified opening and pickup dates without replacing or posting by default',async({page})=>{
 const seven={url:'https://www.sej.co.jp/products/ehomaki.html',title:'セブンのちいかわ恵方巻',source:'セブン‐イレブン',manual:true,otaTopic:'chiikawa',extraSource:'seven',
  schedule:'店頭・7NOW予約開始：2026/12/21 10:01／受取：2/1〜2/3／サラダ429.84円・海老カツ462.24円（税込）',dateFacts:{reservation:'2026-12-21'}};
 await page.clock.setFixedTime(new Date('2026-12-20T15:00:00+09:00'));
 await page.setViewportSize({width:320,height:650});
 await page.addInitScript(()=>{localStorage.setItem('sanrioCloudSyncKey','test-key');window.copyCalls=[];window.shareCalls=0;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>window.copyCalls.push(t)}});Object.defineProperty(navigator,'share',{configurable:true,value:async()=>window.shareCalls++});});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{seven:{items:[seven],failed:[]}}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:'2026-12-20',candidates:[{item:seven,facts:seven.dateFacts,date:'2026-12-21',reason:'reservation_soon'}]}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 await page.locator('#otaTodayList').getByRole('button',{name:'投稿準備'}).click();
 const body=page.locator('#otaText'),reply=page.locator('#otaReply'),short=page.locator('#otaShortDraft'),candidate=short.locator('textarea');
 await body.fill('自分の本文');await openChiikawaReply(page);await reply.fill('自分の返信');
 await short.locator('summary').click();
 await expect(candidate).toHaveValue(/^📅 12\/21 10:01 店頭・7NOWで予約開始[\s\S]*429.84円・海老カツ462.24円（税込）[\s\S]*受取：2\/1〜2\/3/);
 await expect(candidate).not.toHaveValue(/発売日|在庫あり/);
 const value=await candidate.inputValue();expect([...value].length).toBeLessThanOrEqual(145);
 await short.getByRole('button',{name:'速報案をコピー'}).click();
 expect(await page.evaluate(()=>window.copyCalls.at(-1))).toBe(value);
 await expect(body).toHaveValue('自分の本文');
 await short.getByRole('button',{name:'投稿本文に使う'}).click();
 await expect(body).toHaveValue(value);await expect(reply).toHaveValue('自分の返信');
 await short.getByRole('button',{name:'元の本文に戻す'}).click();
 await expect(body).toHaveValue('自分の本文');
 expect(await page.evaluate(()=>window.shareCalls)).toBe(0);
});

test('gacha defaults to actionable source records and does not let ended duplicates hide a verified maker listing',async({page})=>{
 const title='ちいかわ マカロンミラーチャーム';
 const official={extraSource:'bandai_capsule',source:'バンダイ公式ガチャ',url:'https://www.bandai.co.jp/catalog/item.php?jan_cd=4582770055139000',title,verifiedJan:'4582770055139',dateFacts:{release:'2027-02'},schedule:'メーカー公式の発売時期：2027年2月',manual:true,otaTopic:'chiikawa'};
 const closed={...official,extraSource:'shindaikin',source:'シンダイキン（ガチャ卸）',url:'https://shindaikin.jp/b2b-products/?product_id=22867',dateFacts:{},expectedArrival:'2027-01',preorderStatus:'closed',schedule:'卸出荷予定：2027年1月'};
 const ended={...closed,url:'https://shindaikin.jp/b2b-products/?product_id=22868',title:'ちいかわ 終了済みの別ガチャ',verifiedJan:''};
 await page.clock.setFixedTime(new Date('2026-12-20T15:00:00+09:00'));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{bandai_capsule:{items:[official],failed:[]},shindaikin:{items:[closed,ended],failed:[]}}}}));
 await page.goto('/');await page.locator('#accountOta').click();
 const toggle=page.locator('#otaAdvanceToggle');
 await expect(toggle).toContainText('2件');await toggle.click();
 const list=page.locator('#otaAdvanceList');
 await expect(list.locator('article')).toHaveCount(1);
 await expect(list).toContainText('バンダイ公式ガチャ');
 await expect(list).not.toContainText('卸出荷予定');
 await page.locator('#otaAdvanceHistory').click();
 await expect(list.locator('article')).toHaveCount(2);
 await expect(list).toContainText(ended.title);
 await expect(list.getByText(title,{exact:true})).toHaveCount(1);
});

test('open Chiikawa news refreshes the dated recommendations at Tokyo midnight',async({page})=>{
 const before='2026-12-20',after='2026-12-21';
 const start=new Date('2026-12-20T14:59:10Z');
 await page.clock.install({time:start});
 await page.clock.pauseAt(new Date('2026-12-20T14:59:12Z'));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 let calls=0;
 await page.route('**/chiikawa-collect.php?source=today',r=>{
  const day=++calls===1?before:after;
  const item={title:'ちいかわ '+(day===before?'前日グミ':'当日グミ'),url:'https://www.bandai.co.jp/candy/products/2026/'+(day===before?'4570117933547000':'4570117933548000')+'.html',source:'バンダイ',otaTopic:'chiikawa'};
  return r.fulfill({json:{ok:true,asOf:day,candidates:[{item,reason:'release_today',date:day,facts:{release:day}}],weekly:[]}});
 });
 await page.goto('/');
 await page.locator('#accountOta').click();
 await expect(page.locator('#otaTodayList')).toContainText('前日グミ');
 expect(calls).toBe(1);
 await page.clock.fastForward(49_000);
 await expect(page.locator('#otaTodayList')).toContainText('当日グミ');
 await expect(page.locator('#otaTodayList')).not.toContainText('前日グミ');
 expect(calls).toBe(2);
});

test('when mixed sharing is unsupported, the chosen photo can be shared separately without clearing the draft',async({page})=>{
 const url='https://chiikawamarket.jp/products/photo-only-fallback',photo='https://cdn.shopify.com/s/files/1/0626/7142/1681/files/photo-only-fallback.png';
 const item={url,title:'ちいかわ 共有テスト商品',source:'ちいかわマーケット',date:'2026-12-20',market:true,manual:true,otaTopic:'chiikawa',images:[photo]};
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  window.chiikawaShares=[];
  Object.defineProperty(navigator,'canShare',{configurable:true,value:v=>!!v.files?.length&&!v.text});
  Object.defineProperty(navigator,'share',{configurable:true,value:async v=>window.chiikawaShares.push({text:v.text||'',files:v.files.map(f=>f.name)})});
 });
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:new URL(r.request().url()).searchParams.get('action')==='market'?[item]:[],failed:[]}}));
 await page.route(photo,r=>r.fulfill({contentType:'image/png',body:otaFixturePng,headers:{'access-control-allow-origin':'*'}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await page.locator('#otaText').fill('編集した投稿本文');
 const photoSelect=page.getByLabel('写真1を選択');
 if(!await photoSelect.isChecked())await photoSelect.check();
 const share=page.locator('#otaShare'),photosOnly=page.locator('#otaSharePhotosOnly');
 await expect(photosOnly).toBeHidden();
 await expect(share).toBeEnabled();
 await share.click();
 await expect(photosOnly).toBeVisible();
 expect(await page.evaluate(()=>window.chiikawaShares)).toEqual([]);
 await photosOnly.click();
 await expect.poll(()=>page.evaluate(()=>window.chiikawaShares)).toEqual([{text:'',files:['chiikawa-photo-1.png']}]);
 await expect(page.locator('#otaText')).toHaveValue('編集した投稿本文');
 await expect(photoSelect).toBeChecked();
 await photoSelect.uncheck();
 await expect(photosOnly).toBeHidden();
});

test('official Christmas Market general orders show the public window without ticket-holder conditions',async({page})=>{
 const day='2026-12-25',start='2026-12-26',source='ちいかわクリスマスマーケット';
 const url='https://contents-abema.com/chiikawa-christmas-market/news/#goods-sellout-apology';
 const item={url,title:source+' グッズの一般受注',source,extraSource:'abema_market',otaTopic:'chiikawa',manual:true,
  schedule:'一般受注：2026/12/26〜2027/01/10（チケット不要）',publicOrderEnd:'2027-01-10',dateFacts:{reservation:start}};
 const entry={item,reason:'reservation_soon',date:start,facts:item.dateFacts};
 await page.clock.setFixedTime(new Date(day+'T10:00:00+09:00'));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{abema_market:{items:[item],failed:[]}}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:day,candidates:[entry],weekly:[entry]}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const card=page.locator('#otaTodayList article').first();
 await expect(card).toContainText('明日一般受注開始');
 await page.locator('#otaNewsTab').click();await page.locator('#otaWeekToggle').click();
 await expect(page.locator('#otaWeekText')).toHaveValue(/12\/26 一般受注開始/);
 await page.locator('#otaTodayTab').click();await card.getByRole('button',{name:'投稿準備'}).click();
 const body=page.locator('#otaText');
 await expect(body).toHaveValue(/2026\/12\/26〜2027\/01\/10（チケット不要）/);
 await expect(body).not.toHaveValue(/12:00|23:59|払い戻し/);
 await expect(page.locator('#otaReply')).toHaveValue(/chiikawa-pocket-goods-store\.com/);
 await expect(page.locator('#otaImages img')).toHaveCount(0);
});

test('GiGO and Mogumogu official AI previews preserve edits until applied',async({page})=>{
 const now='2026-12-21',items=[
  {url:'https://www.gigo.co.jp/prizes/k0g305130',title:'ちいかわ おかおBIGシリコンポーチ',source:'GiGO',extraSource:'gigo',schedule:'12/25登場予定'},
  {url:'https://www.chiikawamogumogu.jp/2026/12/04/post-2857/',title:'京都伏見店 入店予約実施のお知らせ',source:'ちいかわもぐもぐ本舗',extraSource:'mogumogu',schedule:'入店予約対象日：2026/12/25〜2027/01/11'}
 ].map(i=>({...i,otaTopic:'chiikawa',manual:true,date:now}));
 const preview='🎀 公式情報から作った投稿案\n#ちいかわ';let calls=0;
 await page.clock.setFixedTime(new Date(now+'T09:00:00+09:00'));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:Object.fromEntries(items.map(i=>[i.extraSource,{items:[i],failed:[]}]))}}));
 await page.route('**/otaota.php?**',async r=>{
  if(new URL(r.request().url()).searchParams.get('action')!=='draft')return r.fulfill({json:{ok:true,items:[],failed:[]}});
  const payload=r.request().postDataJSON();expect(payload).toMatchObject({url:items[calls++].url,rich:true});expect(JSON.stringify(payload)).not.toContain('編集中の本文');expect(JSON.stringify(payload)).not.toContain('自分の返信');
  return r.fulfill({json:{ok:true,text:preview}});
 });
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();
 for(const item of items){
  await page.locator('#otaList article').filter({hasText:item.title}).getByRole('button',{name:'投稿準備'}).click();
  await page.locator('#otaText').fill('編集中の本文');
  await openChiikawaReply(page);await page.locator('#otaReply').fill('自分の返信');
  await page.locator('#otaOfficialAiMake').click();
  await expect(page.locator('#otaOfficialAiText')).toHaveValue(preview);
  await expect(page.locator('#otaText')).toHaveValue('編集中の本文');
  await page.locator('#otaOfficialAiUse').click();
  await expect(page.locator('#otaText')).toHaveValue(preview);
  await expect(page.locator('#otaReply')).toHaveValue('自分の返信');
  await page.locator('#otaBack').click();
 }
 expect(calls).toBe(2);
});

test('listing AI appears on Shobido and Parade and sends only official URL and listing facts',async({page})=>{
 const rows=[
  {url:'https://www.sho-bionlinestore.jp/c/character/charaChiikawa/CW03044',title:'ちいかわ トラベルシリーズ＜キャリーオンバッグ＞',source:'粧美堂',extraSource:'shobido',price:'4,400円'},
  {url:'https://www.parade-inc.net/products/p261207',title:'ちいかわ おかおBIGシリコンポーチ',source:'パレード公式プライズ',extraSource:'parade_prize',schedule:'登場時期：2026年12月下旬'}
 ].map(i=>({...i,otaTopic:'chiikawa',manual:true,date:'2026-12-21'}));const calls=[];
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:Object.fromEntries(rows.map(i=>[i.extraSource,{items:[i],failed:[]}]))}}));
 await page.route('**/otaota.php?**',r=>{
  if(new URL(r.request().url()).searchParams.get('action')!=='listing_draft')return r.fulfill({json:{ok:true,items:[],failed:[]}});
  const body=r.request().postDataJSON();calls.push(body);return r.fulfill({json:{ok:true,text:'お出かけ前にチェック\n'+body.title+'\n'+body.lines.join('\n')+'\n#ちいかわ'}});
 });
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaRefresh').click();
 for(const row of rows){
  await page.locator('#otaList article').filter({hasText:row.title}).getByRole('button',{name:'投稿準備'}).click();
  await page.locator('#otaText').fill('送信しない私の下書き');
  await expect(page.locator('#otaOfficialAiMake')).toBeVisible();await page.locator('#otaOfficialAiMake').click();
  await expect(page.locator('#otaOfficialAiText')).toHaveValue(/お出かけ前にチェック/);
  await expect(page.locator('#otaText')).toHaveValue('送信しない私の下書き');
  await page.locator('#otaOfficialAiUse').click();
  await expect(page.locator('#otaText')).toHaveValue(/お出かけ前にチェック/);await page.locator('#otaBack').click();
 }
 expect(calls).toHaveLength(2);for(let i=0;i<2;i++){expect(calls[i]).toMatchObject({kind:'single',title:rows[i].title,rich:true,url:rows[i].url,source:rows[i].extraSource});expect(JSON.stringify(calls[i])).not.toContain('送信しない私の下書き');}expect(calls[0].lines).toContain('掲載価格：4,400円');expect(calls[1].lines).toContain(rows[1].schedule);
});

test('weekly listing AI keeps selected dates and does not send or overwrite the edited weekly draft',async({page})=>{
 const now='2026-12-21',item={url:'https://www.gigo.co.jp/prizes/k0g305130',title:'ちいかわ おかおBIGシリコンポーチ',source:'GiGO',extraSource:'gigo',otaTopic:'chiikawa',manual:true};
 const card={item,date:'2026-12-25',reason:'appearance_soon',facts:{appearance:'2026-12-25'}};
 await page.clock.setFixedTime(new Date(now+'T09:00:00+09:00'));await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:now,candidates:[card],weekly:[card]}}));
 await page.route('**/otaota.php?**',r=>{
  if(new URL(r.request().url()).searchParams.get('action')!=='listing_draft')return r.fulfill({json:{ok:true,items:[],failed:[]}});
  const body=r.request().postDataJSON();
  expect(body.kind).toBe('week');expect(body.lines.join(' ')).toContain('12/25');expect(JSON.stringify(body)).not.toContain('私の週間メモ');
  return r.fulfill({json:{ok:true,text:['気になる予定をまとめました',body.title,...body.lines,'#ちいかわ'].join('\n')}});
 });
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaWeekToggle').click();await page.locator('#otaWeekText').fill('私の週間メモ');
 await page.locator('#otaWeekAiMake').click();await expect(page.locator('#otaWeekAiText')).toHaveValue(/12\/25/);
 await expect(page.locator('#otaWeekText')).toHaveValue('私の週間メモ');
 const originalReply=await page.locator('#otaWeekReply').inputValue();
 await page.locator('#otaWeekAiUse').click();await expect(page.locator('#otaWeekText')).toHaveValue(/12\/25/);
 await expect(page.locator('#otaWeekReply')).toHaveValue(originalReply);
});

async function openChiikawaPicker(page){const details=page.locator('#otaMakerPicker');if(!await details.evaluate(el=>el.open))await details.locator('summary').click();}
async function openChiikawaReply(page){const details=page.locator('#otaReplyDetails');if(!await details.evaluate(el=>el.open))await details.locator('summary').click();}

test('Parade prize opens all five original gallery photos from the maker draft and restores selection',async({page})=>{
 const url='https://www.parade-inc.net/products/p261206';
 const prefix='https://www.parade-inc.net/wp-parade/wp-content/uploads/2026/12/chiikawa_yakiniku_sushi_and_crab_mascot_';
 const gallery=Array.from({length:5},(_,i)=>prefix+String(i+1).padStart(2,'0')+'-1.jpg');
 const item={url,title:'ちいかわ 焼肉・お寿司・カニ マスコット',source:'パレード公式プライズ',extraSource:'parade_prize',manual:true,otaTopic:'chiikawa',image:gallery[0].replace('.jpg','-900x900.jpg'),dateFacts:{appearance:'2026-12/下旬'}};
 await page.setViewportSize({width:390,height:750});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','fixture'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{parade_prize:{items:[item],failed:[]}}}}));
 let galleryRequests=0;
 await page.route('**/chiikawa-collect.php?source=gallery&**',async r=>{
  const u=new URL(r.request().url());
  expect(u.searchParams.get('url')).toBe(url);expect(u.searchParams.get('feed')).toBe('parade_prize');
  if(++galleryRequests===1)return r.fulfill({status:502,json:{ok:false}});
  return r.fulfill({json:{ok:true,images:[...gallery,gallery[0]]}});
 });
 await page.route('**/chiikawa-collect.php?source=photo&**',r=>r.fulfill({contentType:'image/png',body:otaFixturePng}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaMakerTab').click();
 const row=page.locator('#otaMakerList article').filter({hasText:item.title});
 await row.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaImages img')).toHaveCount(1);
 await expect(page.locator('#otaGalleryNote')).toContainText('追加写真を取得できませんでした');
 await page.locator('#otaText').fill('編集済みの本文');
 await page.locator('#otaGalleryNote').getByRole('button',{name:'再取得'}).click();
 await expect(page.locator('#otaGalleryNote')).toContainText('取得した商品写真 5枚');
 await expect(page.locator('#otaImages img')).toHaveCount(5);
 expect(await page.locator('#otaImages img').evaluateAll(els=>els.map(i=>i.src))).toEqual(gallery);
 await page.locator('#otaBatch').click();
 await expect(page.locator('#otaPhotoStatus')).toContainText('選んだ写真 5枚を準備しました');
 await page.locator('#otaBack').click();
 await row.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaGalleryNote')).toContainText('取得した商品写真 5枚');
 await expect(page.locator('#otaImages input:checked')).toHaveCount(5);
 await expect(page.locator('#otaText')).toHaveValue('編集済みの本文');
});

test('Chiikawa share controls stay in document flow and never cover the photo selection or links',async({page})=>{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const url='https://prtimes.jp/main/html/rd/p/000000001.000000001.html';
 const images=Array.from({length:4},(_,i)=>'https://prcdn.freetls.fastly.net/release_image/1/1/photo'+i+'.png');
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');window.sent=[];
  Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
  Object.defineProperty(navigator,'share',{configurable:true,value:async d=>window.sent.push({text:d.text,files:d.files?.length||0})});
 });
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/chiikawa-collect.php?**',r=>r.fulfill({json:{ok:true,feeds:{},asOf:date,candidates:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[{url,title:'ちいかわ 写真4枚の新商品',source:'PR TIMES',date}],failed:[]}}));
 await page.route('**/news.php?**',r=>new URL(r.request().url()).searchParams.get('action')==='image'?
  r.fulfill({contentType:'image/png',body:otaFixturePng}):r.fulfill({json:{ok:true,item:{url,images,facts:[]}}}));
 await page.route('https://prcdn.freetls.fastly.net/**',r=>r.fulfill({contentType:'image/png',body:otaFixturePng}));
 await page.setViewportSize({width:390,height:750});
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaList').getByRole('button',{name:'投稿準備'}).click();
 await page.locator('#otaText').fill('写真4枚の投稿文');
 const nav=page.locator('#otaEditorJump'),share=page.locator('#otaShareStart');
 await expect(share).toHaveCSS('position','static');
 await nav.getByRole('button',{name:'写真へ'}).click();
 await expect(page.locator('#otaImages img')).toHaveCount(4);
 await page.locator('[data-ota-collage-size="4"]').click();
 await page.locator('#otaBatch').click();
 await expect(page.locator('#otaPhotoStatus')).toContainText('共有用 1枚を準備',{timeout:20000});
 // This fourth photo was covered by the former fixed share block.
 const fourth=page.getByRole('checkbox',{name:'写真4を選択'});
 await fourth.scrollIntoViewIfNeeded();
 await fourth.uncheck();
 await fourth.check();
 await expect(fourth).toBeChecked();
 const relative=await page.evaluate(()=>{const share=document.getElementById('otaShareStart').getBoundingClientRect(),gallery=document.getElementById('otaImages').getBoundingClientRect(),affiliate=document.getElementById('otaAffiliate').getBoundingClientRect();return {share:share.top,gallery:gallery.bottom,affiliate:affiliate.bottom}});
 expect(relative.share).toBeGreaterThan(relative.gallery);
 expect(relative.share).toBeGreaterThan(relative.affiliate);
 await nav.getByRole('button',{name:'リンク',exact:true}).click();
 await expect(page.locator('#otaAffiliate')).toBeInViewport();
 await nav.getByRole('button',{name:'共有へ'}).click();
 await expect(share).toBeFocused();
 await expect(page.locator('#otaShare')).toBeInViewport();
 await expect(page.locator('#otaShare')).toBeEnabled();
 await page.locator('#otaShare').click();
 await expect.poll(()=>page.evaluate(()=>window.sent)).toEqual([{text:'写真4枚の投稿文',files:1}]);
 // Narrower phones still use a normal, tappable share group.
 await page.setViewportSize({width:320,height:650});
 await nav.getByRole('button',{name:/写真へ/}).click();
 await expect(share).toHaveCSS('position','static');
 await page.getByRole('checkbox',{name:'写真4を選択'}).uncheck();
 await expect(page.getByRole('checkbox',{name:'写真4を選択'})).not.toBeChecked();
});

test('Agatsuma opens five verified detail photos instead of the old 288px listing image',async({page})=>{
 const url='https://www.agatsuma.co.jp/product/chiikawa/2171';
 const thumb='https://agatsuma.co.jp/product/new_goods/image/chiikawa/list-thumb.png';
 const gallery=Array.from({length:5},(_,i)=>'https://www.agatsuma.co.jp/_next/image?'+new URLSearchParams({url:'https://agatsuma.co.jp/product/new_goods/image/chiikawa/detail-'+i+'.jpg',w:'1920',q:'90'}));
 const item={url,title:'ラブあみ ちいかわ マスコットメーカー',source:'アガツマ',extraSource:'agatsuma',manual:true,otaTopic:'chiikawa',image:thumb,catalogOnly:true};
 await page.setViewportSize({width:390,height:750});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','fixture'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{agatsuma:{items:[item],failed:[]}}}}));
 await page.route('https://*.agatsuma.co.jp/**',r=>r.fulfill({contentType:'image/png',body:otaFixturePng}));
 await page.route('**/chiikawa-collect.php?source=gallery&**',async r=>{
  expect(new URL(r.request().url()).searchParams.get('feed')).toBe('agatsuma');
  return r.fulfill({json:{ok:true,images:gallery}});
 });
 await page.route('**/chiikawa-collect.php?source=photo&**',r=>r.fulfill({contentType:'image/png',body:otaFixturePng}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaMakerTab').click();
 const row=page.locator('#otaMakerList article').filter({hasText:item.title});
 await row.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaGalleryNote')).toContainText('取得した商品写真 5枚');
 await expect(page.locator('#otaImages img')).toHaveCount(5);
 expect(await page.locator('#otaImages img').evaluateAll(els=>els.map(i=>i.src))).toEqual(gallery);
 await page.locator('#otaImages button.ota-photo-zoom').first().click();
 await expect(page.locator('#otaPhotoPreviewTitle')).toHaveText('写真 1 / 5');
 await page.locator('#otaPreviewClose').click();
 await page.locator('#otaBatch').click();
 await expect(page.locator('#otaPhotoStatus')).toContainText('選んだ写真 5枚を準備しました');
});
