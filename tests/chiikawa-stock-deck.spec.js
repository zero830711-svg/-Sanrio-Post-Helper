const {test,expect}=require('@playwright/test');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAAF0lEQVR4nGP8f+A0AyHARFDFqKIBUAQAeUACoqVWA9wAAAAASUVORK5CYII=','base64');
const stamp=()=>Math.floor(Date.now()/1000);
const make=(code,title,shop='casmin',maker='スケーター')=>({code:shop+':'+code,title,url:`https://item.rakuten.co.jp/${shop}/${code}/`,affiliate:'https://hb.afl.rakuten.co.jp/hgc/test-link123/?pc='+encodeURIComponent(`https://item.rakuten.co.jp/${shop}/${code}/`),image:`https://thumbnail.image.rakuten.co.jp/@0_mall/${shop}/cabinet/${code}.jpg?_ex=128x128`,shop:maker+' 楽天市場店',maker,price:880,inStock:true});
async function setup(page,rows,history=[],check=()=>({status:'unknown'})){
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const writes=[],calls=[];
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:day,candidates:[]}}));
 await page.route('**/chiikawa-collect.php?source=history',r=>{if(r.request().method()==='POST'){writes.push(...r.request().postDataJSON());return r.fulfill({json:{ok:true,stored:writes.length}})}return r.fulfill({json:{ok:true,entries:history}})});
 await page.route('**/product-flow.php?**',r=>{const a=new URL(r.request().url()).searchParams.get('action');if(a==='image')return r.fulfill({body:png,contentType:'image/png'});if(a==='chiikawa-stock-check'){const {url}=r.request().postDataJSON();calls.push(url);return r.fulfill({json:{ok:true,url,checkedAt:stamp(),...check(url)}})}if(a==='chiikawa-stock')return r.fulfill({json:{ok:true,checkedAt:stamp(),items:rows.filter(x=>x.code.startsWith(r.request().postDataJSON().shop+':'))}});return r.fulfill({json:{ok:true,items:[]}})});
 await page.route('**/amazon-creators.php?**',r=>r.fulfill({json:{ok:true,checkedAt:stamp(),items:[],partnerTag:'test-22'}}));
 await page.route('https://thumbnail.image.rakuten.co.jp/**',r=>r.fulfill({body:png,contentType:'image/png'}));
 await page.route('https://image.rakuten.co.jp/**',r=>r.fulfill({body:png,contentType:'image/png'}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();return {writes,calls};
}
test('paid-stock deck groups explicit variants, offers next five, does not overlap thumbnails',async({page})=>{
 const rows=[...Array.from({length:8},(_,i)=>make('food'+(i+1),'ちいかわ 弁当箱 '+(i+1))),make('stick1','ちいかわ フロッキーぷにぷにステッカー うさぎ S8824371','cocobeaumo','粧美堂'),make('stick2','ちいかわ フロッキーぷにぷにステッカー ハチワレ S8824355','cocobeaumo','粧美堂'),make('towel1','ちいかわ タオル 丸眞','marushin-onlineshop','丸眞')];
 await setup(page,rows);
 await expect(page.locator('#otaTodayList .chi-evergreen-row')).toHaveCount(1);await expect(page.locator('#chiEvergreenNext')).toHaveCount(0);
 await page.locator('[data-ota-today-mode=affiliate]').click();
 const cards=page.locator('#otaTodayList .chi-evergreen-row');await expect(cards).toHaveCount(5);await expect(page.locator('#chiEvergreenNext')).toBeVisible();
 await expect(page.locator('#otaTodayList .chi-stock-variants')).toHaveCount(1);await page.locator('#otaTodayList .chi-stock-variants summary').click();
 await expect(page.locator('#otaTodayList .chi-stock-variant')).toHaveCount(2);
 await page.locator('#chiEvergreenNext').click();await expect(cards).toHaveCount(10);
 expect(await cards.evaluateAll(xs=>xs.every(x=>{const [photo,info,actions]=x.children;const p=photo.getBoundingClientRect(),i=info.getBoundingClientRect(),a=actions.getBoundingClientRect();return p.right<=i.left+1&&i.right<=a.left+1&&a.right<=x.getBoundingClientRect().right+1}))).toBe(true);
 if(!(await page.locator('#otaTodayList .chi-stock-variants').evaluate(x=>x.open)))await page.locator('#otaTodayList .chi-stock-variants summary').click();await page.locator('#otaTodayList .chi-stock-variant').filter({hasText:'ハチワレ'}).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaRakuten')).toHaveValue(rows[9].affiliate);
});
test('waiting hides candidate until a fresh exact listing, restores previous link and keeps history',async({page})=>{
 const item=make('recheck','ちいかわ リップクリーム うさぎ');const time=Date.now()-600000,history=[{id:item.url,keys:['url:'+item.url],state:'done',time:time-40*86400000,item:{url:item.url,title:item.title}},{id:item.url+'#sph-stock-wait',kind:'stock-wait',keys:['stock-wait:'+item.url],state:'skip',time,item:{url:item.url,title:item.title,source:'楽天',manual:true,ideaShop:true,otaTopic:'chiikawa',evergreen:{provider:'rakuten',maker:item.maker,shop:item.shop,image:item.image}}}];
 const original='https://a.r10.to/hOriginal';await page.addInitScript(({item,original,time})=>localStorage.setItem('otaotaNewsV1',JSON.stringify({[item.url]:{state:'done',text:'元の本文を保持',rakuten:original,touchedAt:time-40*86400000,item:{url:item.url,title:item.title,otaTopic:'chiikawa',manual:true,ideaShop:true,source:'楽天'}}})),{item,original,time});
 const {writes,calls}=await setup(page,[],history,()=>({status:'in_stock',item}));
 const card=page.locator('#otaTodayList .chi-evergreen-row');await expect(card).toHaveCount(1,{timeout:20000});expect(calls).toContain(item.url);await expect(card).toContainText('再入荷・在庫確認済み');await card.getByRole('button',{name:'投稿準備'}).click();await expect(page.locator('#otaRakuten')).toHaveValue(original);await expect(page.locator('#otaText')).toHaveValue(new RegExp(original));
 expect(await page.evaluate(url=>JSON.parse(localStorage.getItem('otaotaNewsV1'))[url].text,item.url)).toBe('元の本文を保持');
 await page.locator('#otaDone').click();await expect(card).toHaveCount(0);await expect.poll(()=>writes.some(x=>x.kind==='stock-wait'&&x.state==='clear')).toBe(true);await expect.poll(()=>writes.some(x=>x.id===item.url&&x.state==='done'&&x.postType==='restock')).toBe(true);
});
test('older posted products require exact positive performance; unresolved wait never declares restock',async({page})=>{
 const good=make('good','ちいかわ ハンカチ'),bad=make('bad','ちいかわ タオル'),recent=make('recent','ちいかわ ノート'),waiting=make('wait','ちいかわ シール');const time=Date.now()-300000;
 const history=[good,bad,recent].map((x,i)=>({id:x.url,keys:['url:'+x.url],state:'done',time:time-(i===2?5:40)*86400000,item:{url:x.url,title:x.title}}));history.push({id:waiting.url+'#sph-stock-wait',kind:'stock-wait',keys:['stock-wait:'+waiting.url],state:'skip',time,item:{url:waiting.url,title:waiting.title,source:'楽天',otaTopic:'chiikawa',ideaShop:true,evergreen:{provider:'rakuten',maker:waiting.maker,shop:waiting.shop,image:waiting.image}}});
 await page.addInitScript(()=>localStorage.setItem('chiPerformanceV1',JSON.stringify({'123456789':{tags:['キャラ｜ちいかわ'],products:['rakuten:/casmin/good','rakuten:/casmin/recent'],views:1000,clicks:12,likes:4}})));
 await setup(page,[good,bad,recent],history,()=>({status:'unknown'}));
 const cards=page.locator('#otaTodayList .chi-evergreen-row');await expect(cards).toHaveCount(1);await expect(cards).toContainText('再紹介・過去反応あり');await expect(cards).toContainText('ハンカチ');await expect(page.locator('.chi-stock-waits summary')).toContainText('再入荷待ち（1件）');
});
