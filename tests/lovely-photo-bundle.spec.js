const {test,expect}=require('@playwright/test');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGP43zHzPwgzwBgAcEwMfWyXKDkAAAAASUVORK5CYII=','base64');
const one={source:'ティーズファクトリー',url:'https://store.shopping.yahoo.co.jp/tsfa-shop/sr-123.html',title:'サンリオキャラクターズ テスト商品'};
const two={...one,url:'https://store.shopping.yahoo.co.jp/tsfa-shop/sr-456.html',title:'二つ目の商品'};
const media=count=>Array.from({length:count},(_,i)=>'https://item-shopping.c.yimg.jp/i/n/tsfa-shop_sr-123_'+i);
async function setup(page,count=3){
 const calls=[];
 let jpeg;
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  window.photoShares=[];
  Object.defineProperty(navigator,'canShare',{configurable:true,value:payload=>!!payload.files?.length});
  Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{
   await Promise.all(data.files.map(async file=>({name:file.name,type:file.type,bytes:[...new Uint8Array(await file.arrayBuffer())]}))).then(files=>window.photoShares.push({keys:Object.keys(data),files}));
   if(window.simulatePhotoCancel)throw new DOMException('Cancelled','AbortError');
  }});
 });
 const ok=r=>r.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}});
 for(const endpoint of ['api2580','archive-media-batch','news'])await page.route('**/'+endpoint+'.php?**',ok);
 await page.route('https://item-shopping.c.yimg.jp/**',r=>r.fulfill({contentType:'image/png',body:png}));
 await page.route('**/lovely-watch.php?**',async r=>{
  const q=new URL(r.request().url()).searchParams,action=q.get('action'),url=q.get('url');
  if(action==='detail'){
   const item=url===one.url?one:two;
   return r.fulfill({json:{ok:true,item:{...item,needsReview:true,products:[],productIds:[],
    manufacturerInfo:{facts:{商品名:item.title}},productInfo:{title:item.title,url:'',specs:{},contents:[],checkedAt:'2026-12-15T12:00:00Z',images:url===one.url?media(count):media(1)}}}});
  }
  if(action==='image'){
   const i=Number(q.get('index'));calls.push({url,i});
   return r.fulfill({contentType:i===1?'image/jpeg':'image/png',body:i===1?jpeg:png});
  }
  return r.fulfill({json:{ok:true,items:q.get('source')==='tsfa'?[one,two]:[]}});
 });
 await page.goto('/');
 jpeg=Buffer.from(await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=2;c.height=2;
  const ctx=c.getContext('2d');ctx.fillStyle='#ff8899';ctx.fillRect(0,0,2,2);return c.toDataURL('image/jpeg').split(',')[1];
 }),'base64');
 await page.getByRole('tab',{name:'新着商品',exact:true}).click();
 await openProduct(page,one);
 return {calls,jpeg};
}
async function openProduct(page,item){
 await page.locator('#lovelyList').locator('[data-lovely-select="'+item.url+'"]').click();
 await expect(page.locator('#lovelyPhotoBundle')).toBeVisible();
}
const checkbox=(p,i)=>p.locator('#lovelyProductInfo [data-lovely-image="'+i+'"]');

test('新着の写真まとめはリンクなしでも写真だけを元形式・選択順で、タップ時に共有する',async({page})=>{
 const {calls,jpeg}=await setup(page);
 const panel=page.locator('#lovelyPhotoBundle'),share=panel.getByRole('button',{name:'写真を共有'});
 await expect(page.locator('#lovelyLinkSummary')).toContainText('紹介リンク：未設定');
 await expect(share).toBeDisabled();
 await checkbox(page,1).check();
 await checkbox(page,0).check();
 await expect(page.locator('#lovelyPhotoBundleCount')).toContainText('2枚準備済み');
 await expect(share).toBeEnabled();
 await expect(checkbox(page,2)).not.toBeChecked();
 expect(await page.evaluate(()=>window.photoShares)).toEqual([]);

 await expect(share).toBeEnabled();
 expect(await share.evaluate(button=>button.closest('section').previousElementSibling.id)).toBe('lovelyPhotoCount');
 for(const width of [320,375,390]){
  await page.setViewportSize({width,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect((await share.boundingBox()).height).toBeGreaterThanOrEqual(44);
 }
 await page.evaluate(()=>window.simulatePhotoCancel=true);
 await share.tap();
 await expect(page.locator('#lovelyPhotoBundleStatus')).toHaveText('共有をキャンセルしました。');
 expect((await page.evaluate(()=>window.photoShares))[0]).toEqual({keys:['files'],files:[
  {name:'product-2.jpg',type:'image/jpeg',bytes:[...jpeg]},
  {name:'product-1.png',type:'image/png',bytes:[...png]}
 ]});
 expect(calls.map(x=>x.i).sort()).toEqual([0,1]);
 expect(await page.evaluate(url=>JSON.parse(localStorage.getItem('sphLovelyDiscoveryV1')).hidden?.[url],one.url)).toBeUndefined();
 await checkbox(page,1).uncheck();

 await expect(share).toBeEnabled();

 await page.evaluate(()=>window.simulatePhotoCancel=false);
 await share.tap();
 await expect(page.locator('#lovelyPhotoBundleStatus')).toHaveText('共有画面を閉じました。');
 expect((await page.evaluate(()=>window.photoShares))[1].files.map(f=>f.name)).toEqual(['product-1.png']);
 await page.locator('#lovelyBack').click();await openProduct(page,two);

 await expect(share).toBeDisabled();
 await page.locator('#lovelyBack').click();await openProduct(page,one);
 await expect(checkbox(page,0)).toBeChecked();
 await expect(page.locator('#lovelyPhotoBundleCount')).toContainText('1枚準備済み');

 expect(calls.map(x=>x.i).sort()).toEqual([0,1]);
});

test('写真は最大20枚で、21枚目は取得も共有もしない',async({page})=>{
 const {calls}=await setup(page,21);
 await page.locator('#lovelyProductInfo [data-lovely-image]').evaluateAll(inputs=>inputs.forEach(input=>input.click()));
 await expect(checkbox(page,20)).not.toBeChecked();
 await expect(page.locator('#lovelyPhotoBundleCount')).toContainText('20枚準備済み');
 await expect(page.locator('#lovelyPhotoBundleShare')).toBeEnabled();

 await page.locator('#lovelyPhotoBundleShare').tap();
 await expect(page.locator('#lovelyPhotoBundleStatus')).toHaveText('共有画面を閉じました。');
 expect(calls).toHaveLength(20);
 expect(calls.some(x=>x.i===20)).toBe(false);
 expect((await page.evaluate(()=>window.photoShares))[0].files).toHaveLength(20);
});

test('新着でニュースと同じまとめ方を選び、完成画像だけを共有',async({page})=>{
 await setup(page,6);
 await page.locator('#lovelyPickAll').click();
 const preview=page.locator('#lovelyCollagePreview img');
 for(const [size,count] of [[2,3],[4,2],[6,1]]){
  await page.locator('[data-lovely-size="'+size+'"]').click();
  await expect(preview).toHaveCount(count);
 }
 await page.locator('#lovelyCollageCompact').click();
 await expect(preview).toHaveCount(1);
 await page.locator('#lovelyPhotoBundleShare').tap();
 await expect.poll(()=>page.evaluate(()=>window.photoShares[0]?.files.map(f=>f.name))).toEqual(['news-collage-1.png']);
 await page.locator('#lovelyPickNone').click();
 await expect(preview).toHaveCount(0);
 await expect(page.locator('#lovelyPhotoBundleShare')).toBeDisabled();
 await page.locator('#lovelyProductInfo .lovely-product-images img').first().tap();
 await expect(checkbox(page,0)).toBeChecked();
});

test('31枚の公式写真は全件表示し、最後の写真も選べる',async({page})=>{
 const {calls}=await setup(page,31);
 await expect(page.locator('#lovelyGalleryCount')).toContainText('掲載写真 31枚 ／ 選択は最大20枚');
 await expect(page.locator('#lovelyPickAll')).toHaveText('最大20枚を選択');
 await expect(page.locator('#lovelyProductInfo [data-lovely-image]')).toHaveCount(31);
 await checkbox(page,30).check();
 await expect(page.locator('#lovelyPhotoBundleCount')).toContainText('1枚準備済み');
 expect(calls.map(x=>x.i)).toEqual([30]);
 await page.locator('#lovelyPhotoBundleShare').tap();
 await expect(page.locator('#lovelyPhotoBundleStatus')).toHaveText('共有画面を閉じました。');
});
