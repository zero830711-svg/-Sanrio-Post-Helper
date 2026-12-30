const fs=require('node:fs'),path=require('node:path');
const {test,expect}=require('@playwright/test');
test('意外な新作 uses today’s existing sources, stays in Sanrio, and opens existing preparation',async({page})=>{
 const now=Date.parse('2026-12-15T11:35:00Z');
 await page.clock.setFixedTime(new Date(now));
 const listing=(slug,title,date='2026/12/15')=>({url:'https://www.sanrio.co.jp/news/goods/'+slug+'/',title,source:'サンリオ公式',date});
 const tea=listing('kt-yamaka-minoyaki-20261215','美濃焼の寿司湯呑にハローキティデザインが新登場！');
 const repeat=listing('tea-other','美濃焼の寿司湯呑にハローキティデザインが新登場！');
 const rare=listing('rare','ウサハナのマスコット');
 const generic=listing('generic','ハローキティ ポーチ');
 const skip=listing('skip','チョコキャットのキーホルダー');
 const old=listing('old','チャーミーキティのポーチ','2026/12/01');
 const flash=listing('flash','ハローキティ×新幹線 コラボキーホルダー');
 let list=0,detail=0,newsAI=0;
 await page.addInitScript(({items,skip,now})=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  localStorage.setItem('sanrioNewsListCacheV3:https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/api2580.php',JSON.stringify({version:1,savedAt:now,items}));
  localStorage.setItem('sanrioNewsMarks',JSON.stringify({[skip]:{kind:'skip'}}));
 },{items:[tea,repeat,rare,generic,skip,old],skip:skip.url,now});
 const root=path.resolve(__dirname,'..');
 const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
 await page.route('**/*',r=>{
  const url=new URL(r.request().url());
  if(url.hostname!=='sph.test')return r.fulfill({status:404,body:''});
  const file=path.join(root,url.pathname==='/'?'index.html':url.pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''});
  return r.fulfill({path:file,contentType:mime[path.extname(file)]||undefined});
 });
 await page.route('**/flash-push.php?**',r=>r.fulfill({json:{checked:now,sourceCount:9,active:['サンリオ公式'],rows:[{...flash,at:now-60000}]}}));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/news.php?**',r=>{
  const q=new URL(r.request().url()).searchParams;
  if(q.get('action')==='list'){list++;return r.fulfill({json:{ok:true,items:[tea,rare]}});}
  if(q.get('action')==='detail'){detail++;return r.fulfill({json:{ok:true,item:{...tea,paragraphs:[],facts:[],images:[],tags:[]}}});}
  newsAI++;return r.fulfill({json:{ok:true}});
 });
 await page.goto('http://sph.test/',{waitUntil:'load'});
 const mode=page.getByRole('button',{name:'意外な新作',exact:true});
 await page.locator('#todayModeDetails>summary').click();
 await expect(page.locator('#todayModes').getByRole('button',{name:'今日のおすすめ'})).toHaveAttribute('aria-pressed','true');
 await mode.click();
 const cards=page.locator('#todayFeed .surprise-pick');
 await expect(cards).toHaveCount(3);
 await expect(cards.locator('h3')).toHaveText([flash.title,tea.title,rare.title]);
 await expect(cards.nth(1)).toContainText('書き出し案：🍣 お寿司屋さん気分の湯呑に、ハローキティ🎀');
 await expect(cards.nth(1)).toContainText('本日掲載');
 await expect(page.locator('#todayTaskCounts')).toBeVisible();
 for(const width of [320,375,390]){
  await page.setViewportSize({width,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect((await cards.nth(1).getByRole('button',{name:'投稿準備'}).boundingBox()).height).toBeGreaterThanOrEqual(44);
 }
 expect([list,detail,newsAI]).toEqual([0,0,0]);
 await page.locator('#accountOta').click();
 await expect(mode).toBeHidden();
 await page.locator('#accountSanrio').click();
 await expect(cards).toHaveCount(3);
 await cards.nth(1).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#newsTitle')).toHaveText(tea.title);
 expect(detail).toBeGreaterThan(0);
 expect(newsAI).toBe(0);
});
