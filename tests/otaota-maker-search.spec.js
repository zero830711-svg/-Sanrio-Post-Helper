const {test,expect}=require('@playwright/test');

test('maker search starts collapsed, preserves variant groups and filters, and clears at 320px',async({page})=>{
 const tomorrow=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date(Date.now()+86400000));
 const original={source:'マックスファクトリー',extraSource:'maxfactory',manufacturer:true,manual:true,otaTopic:'chiikawa'};
 const series=(id,person,newDate)=>({...original,url:'https://www.goodsmile.com/ja/product/'+id,title:'ちいかわ ねんどろいど '+person,dateFacts:newDate?{release:tomorrow}:{}});
 const rows=[series(2111,'うさぎ',true),series(2112,'ハチワレ',false)];
 const heart={url:'https://heart-ltd.jp/product/345678/',title:'ちいかわ　ＢＩＧクッキー',source:'ハート',extraSource:'heart',manual:true,otaTopic:'chiikawa',dateFacts:{release:tomorrow}};
 const filler={...heart,url:'https://heart-ltd.jp/product/345679/',title:'ちいかわ　マスコット'};
 let feedRequests=0;
 await page.setViewportSize({width:320,height:650});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>{
  feedRequests++;
  return r.fulfill({json:{ok:true,feeds:{maxfactory:{items:rows,failed:[]},heart:{items:[heart,filler],failed:[]}}}});
 });
 await page.goto('/');
 await page.locator('#accountOta').click();
 const toggle=page.getByRole('button',{name:'メーカー商品を検索'}),query=page.getByRole('searchbox',{name:'メーカー別新着を商品名で絞る'}),list=page.locator('#otaMakerList');
 await expect(toggle).toBeHidden();
 await page.locator('#otaMakerTab').click();
 await expect(list.locator('.ota-row')).toHaveCount(3);
 await expect(toggle).toHaveAttribute('aria-expanded','false');
 await expect(query).toBeHidden();
 const a=await list.locator('.ota-row-info').first().boundingBox();
 expect(a.y+a.height).toBeLessThanOrEqual(650);
 const requests=feedRequests;
 await toggle.click();
 await expect(toggle).toHaveAttribute('aria-expanded','true');
 await expect(query).toBeFocused();
 await query.fill('ねんどろいど　はちわれ');
 await expect(list.locator('.ota-row')).toHaveCount(1);
 await expect(list.locator('.ota-maker-series')).toContainText('うさぎ');
 await expect(list.locator('.ota-maker-series')).toContainText('ハチワレ');
 await expect(page.locator('#otaMakerStatus')).toContainText('検索結果 2件（1枠）');
 expect(feedRequests).toBe(requests);
 await page.locator('[data-ota-maker-view="soon"]').click();
 await expect(list.locator('.ota-row')).toHaveCount(0);
 await expect(page.locator('#otaMakerStatus')).toContainText('一致する商品がありません');
 await page.locator('[data-ota-maker-view="all"]').click();
 await page.locator('[data-ota-maker-sort="release"]').click();
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="heart"]').click();
 await expect(query).toHaveValue('ねんどろいど　はちわれ');
 await expect(list.locator('.ota-row')).toHaveCount(0);
 await query.fill('big クッキー');
 await expect(list.locator('.ota-row')).toHaveCount(1);
 await expect(list).toContainText('ＢＩＧクッキー');
 await page.locator('#otaMakerSearchClear').click();
 await expect(query).toHaveValue('');
 await expect(query).toBeFocused();
 await expect(list.locator('.ota-row')).toHaveCount(2);
 await query.fill('マスコット');
 await expect(list.locator('.ota-row')).toHaveCount(1);
 await query.press('Escape');
 await expect(query).toBeHidden();
 await expect(toggle).toBeFocused();
 await expect(list.locator('.ota-row')).toHaveCount(2);
 for(const attr of ['data-ota-maker="heart"','data-ota-maker-view="all"','data-ota-maker-sort="release"'])
  await expect(page.locator('['+attr+']')).toHaveAttribute('aria-pressed','true');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('maker list keeps search, sorting and scroll after closing its draft',async({page})=>{
 const rows=Array.from({length:21},(_,i)=>({
  url:'https://heart-ltd.jp/product/'+(44101+i)+'/',title:'ちいかわ メーカー確認用商品 '+String(i+1).padStart(2,'0'),
  source:'ハート',extraSource:'heart',manual:true,otaTopic:'chiikawa',
  dateFacts:{release:'2027-01-'+String(i+1).padStart(2,'0')}
 }));
 await page.setViewportSize({width:390,height:750});
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{heart:{items:rows,failed:[]}}}}));
 await page.goto('/');await page.locator('#accountOta').click();
 await page.locator('#otaMakerTab').click();
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="heart"]').click();
 await page.locator('[data-ota-maker-sort="release"]').click();
 await page.locator('#otaMakerSearchToggle').click();
 await page.locator('#otaMakerSearch').fill('メーカー確認用商品');
 await page.locator('#otaMakerMore').click();
 const entry=page.locator('#otaMakerList').getByRole('button',{name:'投稿準備'}).nth(14);
 await entry.evaluate(el=>el.scrollIntoView({block:'center'}));
 const before=await page.evaluate(()=>window.scrollY);
 expect(before).toBeGreaterThan(750);
 await entry.click();await expect(page.locator('#otaEditor')).toBeVisible();
 await page.locator('#otaBackBottom').click();
 await expect(page.locator('#otaMakerSearch')).toHaveValue('メーカー確認用商品');
 await expect(page.locator('[data-ota-maker="heart"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('[data-ota-maker-sort="release"]')).toHaveAttribute('aria-pressed','true');
 await expect(entry).toBeInViewport();
 await expect.poll(async()=>Math.abs(await page.evaluate(()=>window.scrollY)-before)).toBeLessThan(5);
});

test('maker new arrivals distinguish an official past resale from a new release',async({page})=>{
 const later=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date(Date.now()+86400000));
 const previous={url:'https://www.goodsmile.com/ja/product/12139',title:'ちいかわ ねんどろいど うさぎ',source:'マックスファクトリー',extraSource:'maxfactory',manufacturer:true,manual:true,otaTopic:'chiikawa',firstCollectedAt:new Date().toISOString(),dateFacts:{release:'2026-07'},catalogOnly:true,schedule:'メーカー公式の二次再販時期：2026年7月'};
 const dated={...previous,url:'https://www.goodsmile.com/ja/product/98765',title:'ちいかわ テスト用の発売予定フィギュア',catalogOnly:false,dateFacts:{release:later},schedule:'メーカーの発売予定'};
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{maxfactory:{items:[previous,dated],failed:[]}}}}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaMakerTab').click();
 await openChiikawaPicker(page);await page.locator('[data-ota-maker="maxfactory"]').click();
 const list=page.locator('#otaMakerList');
 await expect(list.locator('article').first()).toContainText(dated.title);
 await expect(list).toContainText('二次再販時期：2026年7月');
 await expect(list).toContainText('公式カタログ掲載');
 await page.locator('[data-ota-maker-view="soon"]').click();
 await expect(list).toContainText(dated.title);
 await expect(list).not.toContainText(previous.title);
});

async function openChiikawaPicker(page){const details=page.locator('#otaMakerPicker');if(!await details.evaluate(el=>el.open))await details.locator('summary').click();}
async function openChiikawaReply(page){const details=page.locator('#otaReplyDetails');if(!await details.evaluate(el=>el.open))await details.locator('summary').click();}
