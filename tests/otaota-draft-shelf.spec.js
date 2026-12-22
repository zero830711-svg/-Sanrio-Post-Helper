const {test,expect}=require('@playwright/test');

test('recent Chiikawa drafts resume across tabs and hide after marking, without external share',async({page})=>{
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const market=(key,title)=>({url:'https://chiikawamarket.jp/products/'+key,title,source:'ちいかわマーケット',otaTopic:'chiikawa',market:true,date:day});
 const old=market('old-pouch','ちいかわ ポーチ 新色');
 const omitted=market('old-posted','ちいかわ 投稿済みポーチ');
 const skipped=market('old-skipped','ちいかわ 見送りポーチ');
 const maker={url:'https://www.ensky.co.jp/item/1111',title:'ちいかわ メーカーの新商品',source:'エンスカイ',otaTopic:'chiikawa',manufacturer:true,extraSource:'ensky',manual:true,firstCollectedAt:new Date().toISOString()};
 const seriesRow=(id,name)=>({...maker,url:'https://www.goodsmile.com/ja/product/'+id,title:'ちいかわ ねんどろいど '+name,source:'マックスファクトリー',extraSource:'maxfactory'});
 const seriesA=seriesRow(1111,'ハチワレ'),seriesB=seriesRow(1112,'うさぎ');
 const series={...seriesA,title:'ちいかわ ねんどろいど',seriesMaker:'maxfactory',seriesRoot:'maker-series:maxfactory:chiikawa-nendoroid',seriesId:'maker-series:maxfactory:chiikawa-nendoroid',seriesOptions:[seriesA,seriesB],seriesMembers:[seriesB]};
 const replyOnly=market('only-reply','ちいかわ 返信だけ準備');
 const saved={
  [old.url]:{item:old,text:'以前入力した本文',reply:'以前入力した返信'},
  [series.seriesId]:{item:series,text:'うさぎだけにした本文',reply:'シリーズの返信'},
  [replyOnly.url]:{item:replyOnly,reply:'返信欄に入れた独自メモ'},
  [omitted.url]:{item:omitted,text:'投稿済み本文',state:'done'},
  [skipped.url]:{item:skipped,text:'見送り済み本文',state:'skip'},
  'https://example.com/hi':{item:{url:'https://example.com/hi',title:'サンリオのメモ',otaTopic:'sanrio'},text:'サンリオ本文'}
 };
 await page.setViewportSize({width:320,height:690});
 await page.addInitScript(({saved})=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  if(!localStorage.getItem('otaotaNewsV1'))localStorage.setItem('otaotaNewsV1',JSON.stringify(saved));
  window.shares=0;Object.defineProperty(navigator,'share',{configurable:true,value:async()=>window.shares++});
 },{saved});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{ensky:{items:[maker],failed:[]}}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:day,candidates:[]}}));
 await page.goto('/');
 const shelf=page.locator('#otaDraftShelf'),summary=page.locator('#otaDraftShelfSummary');
 await expect(shelf).toBeHidden();
 await page.locator('#accountOta').click();
 await expect(summary).toHaveText('下書きの続き（3件）');
 await summary.click();
 await expect(shelf).toContainText(replyOnly.title);
 await expect(shelf).not.toContainText(omitted.title);
 await expect(shelf).not.toContainText(skipped.title);
 await expect(shelf).not.toContainText('サンリオのメモ');
 await shelf.getByRole('button',{name:'ちいかわ ねんどろいどの下書きを開く'}).click();
 await expect(page.locator('#otaText')).toHaveValue('うさぎだけにした本文');
 await expect(page.getByRole('checkbox',{name:'うさぎを投稿に含める'})).toBeChecked();
 await expect(page.getByRole('checkbox',{name:'ハチワレを投稿に含める'})).not.toBeChecked();
 await page.locator('#otaBack').click();
 await page.locator('#otaMakerTab').click();
 await expect(summary).toHaveText('下書きの続き（3件）');
 await page.locator('#otaMakerList .ota-row').filter({hasText:maker.title}).getByRole('button',{name:'投稿準備'}).click();
 await page.locator('#otaText').fill('メーカーの自分の下書き');
 await openChiikawaReply(page);await page.locator('#otaReply').fill('メーカーの自分の返信');
 await page.locator('#otaBack').click();
 await expect(summary).toHaveText('下書きの続き（4件）');
 await expect(shelf.locator('li').first()).toContainText(maker.title);
 await expect(shelf.locator('li')).toHaveCount(3);
 await page.locator('#otaDraftShelfMore').click();
 await expect(shelf.locator('li')).toHaveCount(4);
 await page.locator('#otaNewsTab').click();
 await shelf.getByRole('button',{name:maker.title+'の下書きを開く'}).click();
 await expect(page.locator('#otaText')).toHaveValue('メーカーの自分の下書き');
 await expect(page.locator('#otaReply')).toHaveValue('メーカーの自分の返信');
 await page.locator('#otaDone').click();
 await expect(summary).toHaveText('下書きの続き（3件）');
 await expect(shelf).not.toContainText(maker.title);
 await page.reload();
 await expect(summary).toHaveText('下書きの続き（3件）');
 await summary.click();
 await expect(shelf).not.toContainText(maker.title);
 await shelf.getByRole('button',{name:old.title+'の下書きを開く'}).click();
 await expect(page.locator('#otaText')).toHaveValue('以前入力した本文');
 await expect(page.locator('#otaReply')).toHaveValue('以前入力した返信');
 expect(await page.evaluate(()=>window.shares)).toBe(0);
});

async function openChiikawaPicker(page){const details=page.locator('#otaMakerPicker');if(!await details.evaluate(el=>el.open))await details.locator('summary').click();}
async function openChiikawaReply(page){const details=page.locator('#otaReplyDetails');if(!await details.evaluate(el=>el.open))await details.locator('summary').click();}
