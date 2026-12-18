const {test,expect}=require('@playwright/test');
const official={source:'サンリオ公式',title:'サンリオ公式の新しいカフェ情報',url:'https://www.sanrio.co.jp/news/goods/source-example',date:'2026-12-18',images:[]};
const pr={source:'PR TIMES',title:'サンリオコラボのアパレル紹介',url:'https://prtimes.jp/main/html/rd/p/123.456.html',date:'2026-12-18',images:[]};
const maker={source:'リーメント',title:'サンリオ ミニチュアのお部屋シリーズ',url:'https://www.re-ment.co.jp/product/r123',date:'2026-12-16',images:[]};
test('情報元一覧が直接開け、メーカーのみを選択し、部分取得失敗時も商品を保持する',async({page})=>{
 let failed=false,retried='';
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/news.php?**',r=>{
  const u=new URL(r.request().url()),action=u.searchParams.get('action');
  if(action==='list-source'){
   retried=u.searchParams.get('source');
   return r.fulfill({json:{ok:true,items:[maker],sourceStatuses:{'リーメント':{state:'ok',count:1}}}});
  }
  return r.fulfill({json:{ok:true,items:failed?[official,pr]:[official,pr,maker],sourceStatuses:{'サンリオ公式':{state:'ok',count:1},'PR TIMES':{state:'ok',count:1},'リーメント':{state:failed?'failed':'ok',count:failed?0:1}}}});
 });
 await page.goto('/');
 await page.getByRole('tab',{name:'新作ニュース',exact:true}).click();
 await expect(page.locator('#newsList article')).toHaveCount(3);
 await expect(page.locator('#newsFilterPanel')).toBeHidden();
 await expect(page.locator('#newsSourceControls')).toBeVisible();
 await page.locator('#newsSourceQuick').getByRole('button',{name:'メーカー・店舗',exact:true}).click();
 await expect(page.locator('#newsList article')).toHaveCount(1);
 await expect(page.locator('#newsList')).toContainText(maker.title);
 await page.locator('#newsSourceDetails summary').click();
 const brand=page.locator('#newsSourceButtons').getByRole('button',{name:'リーメント',exact:true});
 await expect(brand).toContainText('1');
 await brand.click();
 await expect(page.locator('#newsSelectedSourceStatus')).toContainText('取得済み 1件');
 failed=true;await page.locator('#newsRefresh').click();
 await expect(page.locator('#newsSelectedSourceStatus')).toContainText('更新待ち');
 await expect(page.locator('#newsList')).toContainText(maker.title);
 await expect(page.locator('#newsList')).toContainText('前回取得');
 await expect(brand).toContainText('!');
 await page.locator('#newsSourceRefresh').click();
 await expect(page.locator('#newsSelectedSourceStatus')).not.toContainText('更新待ち');
 expect(retried).toBe('リーメント');
 await expect(page.locator('#newsList article')).toHaveCount(1);
 await expect(page.locator('#newsList')).not.toContainText('前回取得');
 await page.locator('#newsSourceDetails summary').click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
