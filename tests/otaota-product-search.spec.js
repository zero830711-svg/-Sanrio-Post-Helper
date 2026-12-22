const {test,expect}=require('@playwright/test');
// Existing interaction cases exercise the expanded sections. The compact-news
// suite separately checks the real collapsed initial state and user clicks.
test.beforeEach(async({page})=>{
 await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
  for(const id of ['otaToday','otaNewsSourcePicker'])document.getElementById(id).open=true;
 }));
});


test('Chiikawa mobile product search preserves groups, source and status filters',async({page})=>{
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const market=(id,title)=>({url:'https://chiikawamarket.jp/products/'+id,title,date:day,market:true,source:'ちいかわマーケット',otaTopic:'chiikawa'});
 const hachi=market('strap-hachi','ちいかわ ラバーストラップキーホルダー（ハチワレ）');
 hachi.officialProductCode='4571609412274';
 const usagi=market('strap-usagi','ちいかわ ラバーストラップキーホルダー（うさぎ）');
 const news={url:'https://prtimes.jp/main/html/rd/p/000000002.000000002.html',title:'ちいかわ うさぎ Ｔシャツ',date:day,source:'PR TIMES'};
 const fillers=Array.from({length:20},(_,i)=>market('box-'+i,'ちいかわ 小物ケース '+i));
 await page.setViewportSize({width:320,height:690});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:day,candidates:[]}}));
 await page.route('**/otaota.php?**',r=>{
  const action=new URL(r.request().url()).searchParams.get('action');
  return r.fulfill({json:{ok:true,items:action==='market'?[...fillers,hachi,usagi]:action==='list'?[news]:[],failed:[]}});
 });
 await page.goto('/');
 const query=page.getByRole('searchbox',{name:'新作ニュースを商品名で絞る'});
 await expect(query).toBeHidden();
 await page.locator('#accountOta').click();
 await expect(page.locator('#otaMore')).toBeVisible();
 await expect(query).toBeVisible();
 const list=page.locator('#otaList');
 await query.fill('うさぎ　すとらっぷ');
 await expect(page.locator('#otaProductSearchStatus')).toContainText('1枠');
 await expect(list.locator('.ota-row')).toHaveCount(1);
 await list.locator('summary').click();
 await expect(list).toContainText('ハチワレ');
 await expect(list).toContainText('うさぎ');
 await expect(page.locator('#otaMore')).toBeHidden();
 await query.fill('４５７１６０９４１２２７４');
 await expect(list.locator('.ota-row')).toHaveCount(1);
 await query.fill('うさぎ　すとらっぷ');
 await page.locator('[data-ota-source="list"]').click();
 await expect(query).toHaveValue('うさぎ　すとらっぷ');
 await expect(list).toContainText('一致する商品がありません');
 await query.fill('うさぎ tシャツ');
 await expect(list.locator('.ota-row')).toHaveCount(1);
 await page.locator('[data-ota-filter="done"]').click();
 await expect(list).toContainText('一致する商品がありません');
 await query.fill('不一致');
 await expect(page.locator('#otaProductSearchStatus')).toContainText('0枠');
 await page.locator('#otaProductSearchClear').click();
 await expect(query).toHaveValue('');
 await expect(query).toBeFocused();
 await expect(page.locator('#otaProductSearchStatus')).toBeHidden();
 await expect(page.locator('[data-ota-source="list"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('[data-ota-filter="done"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('#otaMakerTab').click();
 await expect(query).toBeHidden();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
