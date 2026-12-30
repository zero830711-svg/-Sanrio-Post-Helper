const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),now=Date.parse('2026-12-30T08:00:00Z');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
const day='2026-12-30',checkedAt=new Date(now-60000).toISOString();
const items=['ハローキティ ポーチ','シナモロール ハンカチ','クロミ ヘアクリップ'].map((displayTitle,i)=>{
 const url='https://item.rakuten.co.jp/sanrio/item'+i+'/';
 return {code:'sanrio:item'+i,title:displayTitle,displayTitle,url,price:500+i*100,checkedAt,affiliate:'https://hb.afl.rakuten.co.jp/hgc/12345678.12345678.12345678.12345678/?pc='+encodeURIComponent(url),affiliateVerified:true,image:'https://image.rakuten.co.jp/sanrio/cabinet/item'+i+'.jpg',shopLabel:'サンリオ公式店',photoUse:'review-only',blogUrl:i===0?'https://sanrio-fan.site/kitty-pouch/':null};
});
const draft=['🎀💖【サンリオ 1,000円以下のグッズ3選】💖🎀',...items.map(x=>'💗 '+x.displayTitle+'　'+x.price+'円\n'+(x.blogUrl||x.affiliate)),'🗓️ 12/30 16:59確認。掲載価格・在庫は変動します。','#サンリオ #pr'].join('\n\n');
const theme={id:'theme:'+day,day,kind:'budget',title:'1,000円以下のグッズ',checkedAt,items,draft};
async function setup(page,callback,which=theme){
 await page.clock.setFixedTime(new Date(now));
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
  Object.defineProperty(navigator,'share',{value:async d=>{window.__themeShare=d.text;},configurable:true});
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__themeCopy=t;}},configurable:true});
 });
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname==='sph.test'){
   const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);
   return file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file,contentType:mime[path.extname(file)]||undefined}):r.fulfill({status:404,body:''});
  }
  if(u.pathname.endsWith('/daily-pipeline.php'))return r.fulfill({json:u.searchParams.get('action')==='workspace'?{ok:true,rows:[]}:{ok:true,day,checkedAt,items:[],publishedCount:0,theme:which}});
  if(u.pathname.endsWith('/daily-stock-check.php'))return r.fulfill({json:{ok:true,items:r.request().postDataJSON().items.map((t,i)=>({url:t.url,status:'in_stock',price:items[i].price,checkedAt:Math.floor(now/1000),...callback?.(t,i)}))}});
  if(u.pathname.endsWith('/api2580.php'))return r.fulfill({json:{ok:true,items:[]}});
  if(u.pathname.endsWith('/news.php'))return r.fulfill({json:{ok:true,items:[]}});
  return r.fulfill({status:404,body:''});
 });
 await page.goto('http://sph.test/',{waitUntil:'load'});
 await page.locator('#homeTodayTab').click();
}
async function open(page){
 const shelf=page.locator('#todayThemeShelf');
 await expect(shelf).toBeVisible();await shelf.locator('summary').click();
 await shelf.getByRole('button',{name:'特集の投稿準備'}).click();
 return shelf;
}
test('private daily theme uses only existing exact blog or original affiliate; fresh verification permits manual share',async({page})=>{
 await setup(page);
 const shelf=await open(page);
 await expect(shelf).toContainText('画像は商品照合用');
 await expect(page.locator('#themeStockStatus')).toContainText('全3商品を直前確認');
 await expect(shelf.getByRole('link',{name:'公開ブログ'})).toHaveAttribute('href',items[0].blogUrl);
 await page.locator('#themePostCopy').click();
 const copied=await page.evaluate(()=>window.__themeCopy);
 expect(copied).toContain(items[0].blogUrl);expect(copied).not.toContain(items[0].affiliate);
 expect(copied).toContain(items[1].affiliate);
 await page.locator('#themePostShare').click();
 await expect.poll(()=>page.evaluate(()=>window.__themeShare)).toBe(copied);
 page.on('dialog',d=>d.accept());
 await page.locator('#themeDone').click();
 await expect(shelf).toContainText('特集投稿済み');
 // The original affiliate records still exist in the private daily feed.
 expect(await page.evaluate(()=>Object.values(sphWork.values('posted')).filter(x=>x.done).length)).toBeGreaterThanOrEqual(3);
 await shelf.getByRole('button',{name:'記録を戻す'}).click();
 await expect(shelf.getByText('1,000円以下のグッズ 3選')).toBeVisible();
});
test('budget item price increase above 1000 and uncertain stock prevent share',async({page})=>{
 await setup(page,(t,i)=>i===1?{price:1001}:{});
 await open(page);await expect(page.locator('#themeStockStatus')).toContainText('1,000円を超えた');
 await page.locator('#themePostShare').click();expect(await page.evaluate(()=>window.__themeShare)).toBeUndefined();
});
test('swapping prices between exact products is rejected; stale or duplicate themes are not shown',async({page})=>{
 await setup(page);await open(page);
 await expect(page.locator('#themeStockStatus')).toContainText('全3商品を直前確認');
 const text=await page.locator('#themePostText').inputValue();
 await page.locator('#themePostText').fill(text.replace('500円','600円'));
 await page.locator('#themePostCopy').click();await expect(page.locator('#themeStockStatus')).toContainText('本文の価格');
 expect(await page.evaluate(()=>window.__themeCopy)).toBeUndefined();
 // Bad upstream duplicate item: hide the theme, never show inconsistent stock/links.
 await page.evaluate(t=>sphThemeSet({...t,items:[t.items[0],t.items[0],t.items[2]]}),theme);
 await expect(page.locator('#todayThemeShelf')).toBeHidden();
});
