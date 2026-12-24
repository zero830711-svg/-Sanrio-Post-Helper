const fs=require('node:fs'),path=require('node:path');
const {test,expect}=require('@playwright/test');
test('再告知は日程別・既存の投稿済み状態とは独立し、X APIなしで動く',async({page})=>{
 const now=Date.parse('2026-12-24T23:00:00Z');
 await page.clock.setFixedTime(new Date(now));
 const listing=(slug,title,schedule)=>({url:'https://www.sanrio.co.jp/news/goods/'+slug+'/',title,source:'サンリオ公式',date:'2026/12/20',schedule,facts:[]});
 const today=listing('today','ハローキティ ポーチ','2026年12月25日発売');
 const tomorrow=listing('tomorrow','クロミ バッグ','2026年12月26日発売');
 const future=listing('future','シナモロール マスコット','2026年12月28日発売');
 const unclear=listing('unclear','ポチャッコ カプセル','2027年1月発売予定');
 const unrelated={...listing('unrelated','しろたん ハッピーバッグ','2026年12月25日発売'),url:'https://prtimes.jp/main/html/rd/p/000000001.000001234.html',source:'PR TIMES'};
 const skipped=listing('skipped','キティ 見送り商品','2026年12月25日発売');
 const marks={[today.url]:{kind:'done'},[skipped.url]:{kind:'skip'}};
 await page.addInitScript(({items,marks,now})=>{
  const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='sphRecallV1')throw new DOMException('Quota full','QuotaExceededError');return original.call(this,k,v);};
  if(!localStorage.getItem('sanrioNewsListCacheV3:https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/api2580.php')){
   localStorage.setItem('sanrioCloudSyncKey','test-key');
   localStorage.setItem('sanrioNewsListCacheV3:https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/api2580.php',JSON.stringify({version:1,savedAt:now,items}));
   localStorage.setItem('sanrioNewsMarks',JSON.stringify(marks));
  }
 },{items:[today,tomorrow,future,unclear,skipped,unrelated],marks,now});
 const root=path.resolve(__dirname,'..'),mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
 let xApi=0,ai=0;
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname!=='sph.test'){
   if(/(^|\.)api\.(x|twitter)\.com$/.test(u.hostname))xApi++;
   if(/action=ai|openai|groq/.test(u.href))ai++;
   return r.fulfill({status:404,body:''});
  }
  const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);
  return file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file,contentType:mime[path.extname(file)]||undefined}):r.fulfill({status:404,body:''});
 });
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.goto('http://sph.test/',{waitUntil:'load'});
 await page.getByRole('tab',{name:'再告知'}).click();
 const list=page.locator('#recallList');
 await expect(list.locator('h3')).toHaveText([today.title,tomorrow.title,future.title]);
 for(const width of [320,390]){
   await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   expect(await page.locator('.candidate-tabs > button').evaluateAll(nodes=>new Set(nodes.map(node=>Math.round(node.getBoundingClientRect().top))).size)).toBe(1);
 }
 await list.locator('article').filter({hasText:tomorrow.title}).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#recallText')).toHaveValue(/明日 発売情報/);
 await page.locator('#recallAffiliate').fill('https://a.r10.to/example');
 await page.locator('#recallAddLink').click();
 await expect(page.locator('#recallText')).toHaveValue(/#pr/);
 await page.locator('#recallDone').click();
 await expect(list.locator('h3')).toHaveText([today.title,future.title]);
 await page.reload({waitUntil:'load'});await page.getByRole('tab',{name:'再告知'}).click();await expect(list.locator('h3')).toHaveText([today.title,future.title]);
 await expect(page.locator('#recallStatus')).not.toContainText('保存できない');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('sanrioNewsMarks')))).toEqual(marks);
 await page.clock.setFixedTime(new Date(now+86400000));
 await page.locator('#recallReload').click();
 await expect(list.locator('article').filter({hasText:tomorrow.title})).toContainText('本日');
 await page.locator('#recallManual').locator('summary').click();
 await page.locator('#recallManualTitle').fill('セール商品');
 await page.locator('#recallManualDay').fill('2026-12-26');
 await page.locator('#recallManualUrl').fill('https://www.sanrio.co.jp/news/goods/sale/');
 await page.locator('#recallManualForm button').click();
 await expect(list.locator('article').filter({hasText:'セール商品'})).toContainText('本日締切');
 await page.locator('#accountOta').click();
 await expect(page.locator('#recallPanel')).toBeHidden();
 await page.locator('#accountSanrio').click();
 await expect(page.locator('#recallPanel')).toBeVisible();
 await page.getByRole('tab',{name:'今日の候補'}).click();
 await expect(page.locator('#todayHomePanel')).toBeVisible();
 await expect(page.locator('#recallPanel')).toBeHidden();
 expect([xApi,ai]).toEqual([0,0]);
});
