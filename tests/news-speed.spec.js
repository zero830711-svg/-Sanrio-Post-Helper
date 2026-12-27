const {test,expect}=require('@playwright/test');
async function openNewsFilters(page){
 if(!await page.locator('#newsFilterPanel').isVisible())await page.locator('#newsFilterToggle').click();
}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
const item={title:'ハローキティのリボンバッグ',source:'PR TIMES',url:'https://prtimes.jp/main/html/rd/p/000000122.000013308.html',paragraphs:['かわいいバッグです。'],images:Array.from({length:6},(_,i)=>'https://example.invalid/image'+i+'.png')};
async function setup(page,handler){
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/news.php?**',handler);
 await page.goto('/');await page.getByRole('tab',{name:'新作ニュース',exact:true}).click();
}
test('選択した共有写真だけ取得し、失敗した1枚だけを再試行する',async({page})=>{
 const calls=[];let failed=false;
 await setup(page,r=>{
  const u=new URL(r.request().url()),action=u.searchParams.get('action');
  if(action==='image'){
   const i=Number(u.searchParams.get('index'));calls.push(i);
   if(i===1&&!failed){failed=true;return r.fulfill({status:502,json:{ok:false,error:'写真取得失敗'}});}
   return r.fulfill({contentType:'image/png',body:png});
  }
  return r.fulfill({json:action==='list'?{ok:true,items:[item]}:{ok:true,item}});
 });
 await page.locator('#newsList').getByRole('button',{name:'投稿準備',exact:true}).click();
 await expect(page.getByRole('button',{name:'写真2を再試行',exact:true})).toBeVisible();
 await expect(page.locator('#newsPhotoStatus3')).toContainText('準備しました');
 expect(calls.sort()).toEqual([0,1,2,3]);await expect(page.locator('#newsShare')).toBeDisabled();
 await page.getByRole('button',{name:'写真2を再試行',exact:true}).click();await expect(page.locator('#newsShare')).toBeEnabled();
 expect(calls.filter(i=>i===1)).toHaveLength(2);expect(calls.filter(i=>i!==1)).toHaveLength(3);
 await page.locator('.news-photo').filter({has:page.getByAltText('記事の写真 1',{exact:true})}).getByRole('checkbox').uncheck();
 await page.locator('.news-photo').filter({has:page.getByAltText('記事の写真 5',{exact:true})}).getByRole('checkbox').check();
 await expect(page.locator('#newsPhotoStatus4')).toContainText('準備しました');await expect(page.locator('#newsShare')).toBeEnabled();expect(calls.filter(i=>i===4)).toHaveLength(1);expect(calls).not.toContain(5);
});
test('一覧から見送りと復元ができ、詳細や写真を取得しない',async({page})=>{
 let detailCalls=0;
 await setup(page,r=>{const action=new URL(r.request().url()).searchParams.get('action');if(['detail','image'].includes(action))detailCalls++;return r.fulfill({json:{ok:true,items:[item]}});});
 await page.locator('#newsList').getByLabel('記事の操作').click();
 await page.locator('#newsList').getByRole('button',{name:'見送り',exact:true}).click();await expect(page.locator('#newsList article')).toHaveCount(0);
 await openNewsFilters(page);await page.locator('#newsFilterButtons').getByRole('button',{name:'投稿済み・見送り',exact:true}).click();await expect(page.locator('#newsList')).toContainText('見送り');
 await page.locator('#newsList').getByRole('button',{name:'戻す',exact:true}).click();await openNewsFilters(page);await page.locator('#newsFilterButtons').getByRole('button',{name:'未投稿',exact:true}).click();await expect(page.locator('#newsList article')).toHaveCount(1);expect(detailCalls).toBe(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('情報元を折りたたみ、待機状況から1社だけ再試行できる',async({page})=>{
 let retried='';
 await setup(page,r=>{
  const u=new URL(r.request().url());
  if(u.searchParams.get('action')==='list-source'){
   retried=u.searchParams.get('source');
   return r.fulfill({json:{ok:true,items:[],sourceStatuses:{[retried]:{state:'ok',count:0}}}});
  }
  return r.fulfill({json:{ok:true,items:[item],warnings:['内部エラー詳細'],sourceStatuses:{'サンリオ公式':{state:'ok',count:0},'PR TIMES':{state:'partial',count:1},'サンキューマート':{state:'failed',count:0}}}});
 });
 await expect(page.locator('#newsList article')).toHaveCount(1);
 await expect(page.locator('#newsSourceButtons')).toBeHidden();
 await expect(page.locator('#newsStatus')).toHaveText('1件中1件表示');
 await page.locator('#newsUpdateSummary').click();
 await expect(page.locator('#newsUpdateSources')).toContainText('PR TIMES：一部更新待ち');
 await page.getByRole('button',{name:'サンキューマートを再試行'}).click();
 await expect(page.locator('#newsUpdateSummary')).toHaveText('更新待ち 1件');
 expect(retried).toBe('サンキューマート');
 await expect(page.locator('#newsList article')).toHaveCount(1);
 await openNewsFilters(page);
 await page.locator('#newsSourceDetails summary').click();
 await page.getByRole('searchbox',{name:'情報元を検索'}).fill('サンキュー');
 await expect(page.locator('#newsSourceButtons button:visible')).toHaveCount(1);
 await page.locator('#newsSourceButtons').getByRole('button',{name:'サンキューマート',exact:true}).click();
 await page.locator('#newsSourceDetails summary').click();
 await expect(page.locator('#newsSourceQuick').getByRole('button',{name:'サンキューマート',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#newsList article')).toHaveCount(0);
 await page.locator('#newsSourceQuick').getByRole('button',{name:'すべて',exact:true}).click();
 await expect(page.locator('#newsList article')).toHaveCount(1);
});


test('一覧の見送りは同じ記事をまとめて保存し、画面に結果を知らせる',async({page})=>{
 const first={...item,title:'ハローキティのリボンバッグ 第1弾'};
 const copy={...first,source:'サンリオ公式',url:'https://www.sanrio.co.jp/news/goods/skip-test/'};
 const others=Array.from({length:12},(_,i)=>({...item,title:`サンリオのおでかけグッズ 第${i+2}弾`,url:`https://prtimes.jp/main/html/rd/p/${i+1000}.12345.html`}));
 let detailCalls=0;await setup(page,r=>{const action=new URL(r.request().url()).searchParams.get('action');if(['detail','image'].includes(action))detailCalls++;return r.fulfill({json:{ok:true,items:[first,copy,...others]}});});
 await expect(page.locator('#newsList article')).toHaveCount(5);
 const row=page.locator('#newsList article').filter({hasText:'ハローキティのリボンバッグ 第1弾'});await expect(row).toHaveCount(1);await row.getByLabel('記事の操作').click();await row.getByRole('button',{name:'見送り',exact:true}).click();
 await expect(page.locator('#newsActionNotice')).toHaveText('見送りました');await expect(page.locator('#newsActionNotice')).toBeVisible();await expect(page.locator('#newsList')).not.toContainText(first.title);
 const marks=await page.evaluate(()=>JSON.parse(localStorage.getItem('sanrioNewsMarks')));expect(marks[first.url].kind).toBe('skip');expect(marks[copy.url].kind).toBe('skip');expect(detailCalls).toBe(0);
 await page.reload();await page.getByRole('tab',{name:'新作ニュース',exact:true}).click();await expect(page.locator('#newsList')).not.toContainText(first.title);
 await openNewsFilters(page);await page.locator('#newsFilterButtons').getByRole('button',{name:'投稿済み・見送り',exact:true}).click();const skipped=page.locator('#newsList article').filter({hasText:first.title});await expect(skipped).toHaveCount(1);await skipped.getByRole('button',{name:'戻す',exact:true}).click();await expect(page.locator('#newsActionNotice')).toHaveText('一覧に戻しました');
 await openNewsFilters(page);await page.locator('#newsFilterButtons').getByRole('button',{name:'未投稿',exact:true}).click();await expect(page.locator('#newsList')).toContainText(first.title);
});

test('見送りを保存できないときは一覧に残して画面内に理由を示す',async({page})=>{
 await page.addInitScript(()=>{const open=IDBFactory.prototype.open;IDBFactory.prototype.open=function(name,...args){if(name==='sanrioNewsStatus')throw new Error('storage disabled');return open.call(this,name,...args);};const set=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='sanrioNewsMarks')throw new DOMException('quota','QuotaExceededError');return set.call(this,key,value);};});
 await setup(page,r=>r.fulfill({json:{ok:true,items:[item]}}));
 await page.locator('#newsList').getByLabel('記事の操作').click();
 await page.locator('#newsList').getByRole('button',{name:'見送り',exact:true}).click();
 await expect(page.locator('#newsList article')).toHaveCount(1);await expect(page.locator('#newsActionNotice')).toContainText('見送りを保存できませんでした');await expect(page.locator('#newsActionNotice')).toBeVisible();
 expect(await page.evaluate(()=>localStorage.getItem('sanrioNewsMarks'))).toBeNull();
});

test('容量超過時も詳細から投稿済みを保存し、再読込後に戻せる',async({page})=>{
 await page.addInitScript(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='sanrioNewsMarks')throw new DOMException('quota','QuotaExceededError');return set.call(this,key,value);};});
 await setup(page,r=>r.fulfill({json:{ok:true,items:[item],item}}));
 await page.locator('#newsList').getByRole('button',{name:'投稿準備',exact:true}).click();
 await expect(page.locator('#newsDone')).toBeEnabled();
 await page.locator('#newsDone').click();
 await expect(page.locator('#newsActionNotice')).toHaveText('投稿済みにしました');
 await page.reload();await page.getByRole('tab',{name:'新作ニュース',exact:true}).click();
 await openNewsFilters(page);await page.locator('#newsFilterButtons').getByRole('button',{name:'投稿済み・見送り',exact:true}).click();
 await page.locator('#newsList').getByRole('button',{name:'戻す',exact:true}).click();
 await expect(page.locator('#newsActionNotice')).toHaveText('一覧に戻しました');
 await page.reload();await page.getByRole('tab',{name:'新作ニュース',exact:true}).click();
 await expect(page.locator('#newsList article')).toHaveCount(1);
});

test('日程をまとめ、一覧の位置と展開件数を保ったまま下書きから戻る',async({page})=>{
 const items=Array.from({length:12},(_,i)=>({...item,title:i===0?'12/5（土）～アベイルに新作グッズが登場♪':'サンリオ商品 '+i,url:'https://prtimes.jp/main/html/rd/p/'+(200+i)+'.000013308.html',date:'2026-11-27',facts:i===0?[{kind:'schedule',text:'発売日：12月5日（土） ※オンラインストアは同日12:00～'}]:[],images:[]}));
 await setup(page,r=>{
  const u=new URL(r.request().url());
  return r.fulfill({json:u.searchParams.get('action')==='list'?{ok:true,items}:{ok:true,item:items.find(i=>i.url===u.searchParams.get('url'))}});
 });
 await expect(page.locator('.news-schedule').first()).toHaveText('12/5発売・オンライン 12:00');
 await page.locator('#newsMore').click();
 const row=page.locator('#newsList article').nth(7);
 await row.locator('button').first().scrollIntoViewIfNeeded();
 const top=await row.evaluate(el=>el.getBoundingClientRect().top);
 await row.getByRole('button',{name:'投稿準備'}).click();
 await page.locator('#newsText').fill('保存する下書き');
 await page.locator('#newsBack').click();
 await expect(page.locator('#newsStatus')).toHaveText('12件中10件表示');
 await expect(row).toContainText('下書きあり');
 await expect(row.getByRole('button',{name:'続きを編集'})).toBeVisible();
 const restored=await row.evaluate(el=>el.getBoundingClientRect().top);
 expect(Math.abs(restored-top)).toBeLessThan(10);
});
test('まとめ投稿は下部から準備でき、代表画像と順番を変えても編集した本文を保持する',async({page})=>{
 const items=[item,{...item,title:'クロミのポーチ',url:'https://prtimes.jp/main/html/rd/p/000000123.000013308.html'}];
 const images=[];
 await page.route('https://example.invalid/**',r=>r.fulfill({contentType:'image/png',body:png}));
 await setup(page,r=>{
  const u=new URL(r.request().url());
  if(u.searchParams.get('action')==='image'){
   images.push(u.searchParams.get('index'));
   return r.fulfill({contentType:'image/png',body:png});
  }
  return r.fulfill({json:u.searchParams.get('action')==='list'?{ok:true,items}:{ok:true,item:items.find(i=>i.url===u.searchParams.get('url'))}});
 });
 await page.locator('#newsBatchToggle').click();
 await page.locator('#newsList article').nth(0).getByRole('button',{name:'選ぶ'}).click();
 await page.locator('#newsList article').nth(1).getByRole('button',{name:'選ぶ'}).click();
 await expect(page.locator('#newsBatchCount')).toHaveText('2件選択');
 const bar=await page.locator('#newsBatchBar').evaluate(el=>({position:getComputedStyle(el).position,visible:el.getBoundingClientRect().bottom<=innerHeight+1}));
 expect(bar).toEqual({position:'fixed',visible:true});
 await page.locator('#newsBatchOpen').click();
 const photo=page.getByRole('combobox',{name:'代表画像 1を選ぶ'});
 await expect(photo).toBeEnabled();
 await photo.selectOption('2');await expect(photo).toBeEnabled();await expect(photo).toHaveValue('2');expect(images).toContain('2');
 await page.locator('#newsBatchText').fill('編集済みのまとめ');
 await page.getByRole('button',{name:'2件目を前へ'}).click();
 await expect(page.locator('#newsBatchItems strong').first()).toHaveText('クロミのポーチ');
 await expect(page.locator('#newsBatchText')).toHaveValue('編集済みのまとめ');
 await page.locator('#newsBatchApplyOrder').click();
 await expect(page.locator('#newsBatchText')).toHaveValue(/クロミのポーチ[\s\S]*ハローキティのリボンバッグ/);
});

test('新作ニュースは設定を折りたたみ、見送りの取り消しで下書きも戻せる',async({page})=>{
 await setup(page,r=>{
  const action=new URL(r.request().url()).searchParams.get('action');
  return r.fulfill({json:action==='list'?{ok:true,items:[item]}:{ok:true,item:{...item,images:[]}}});
 });
 const row=page.locator('#newsList article').first();
 await expect(row).toBeInViewport();
 await expect(page.locator('#newsFilterPanel')).toBeHidden();
 await expect(page.locator('#newsBatchToggle')).toBeInViewport();
 const controls=await page.locator('#newsQuickFilters button').evaluateAll(buttons=>buttons.map(button=>button.getBoundingClientRect().top));
 expect(new Set(controls).size).toBe(1);
 expect((await row.boundingBox()).height).toBeLessThan(92);
 await page.locator('#newsTodayOnly').click();
 await expect(row).toBeHidden();
 await page.locator('#newsTodayOnly').click();
 await row.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#newsDone')).toBeEnabled();
 await page.locator('#newsText').fill('取り消しで戻す下書き');
 await page.locator('#newsBack').click();
 await page.locator('#newsDraftOnly').click();
 await expect(row.getByRole('button',{name:'続きを編集'})).toBeVisible();
 await expect(row.getByRole('button',{name:'見送り',exact:true})).toBeHidden();
 await row.getByLabel('記事の操作').click();
 await row.getByRole('button',{name:'見送り',exact:true}).click();
 await expect(row).toBeHidden();
 await page.getByRole('button',{name:'取り消す',exact:true}).click();
 await row.getByRole('button',{name:'続きを編集'}).click();
 await expect(page.locator('#newsText')).toHaveValue('取り消しで戻す下書き');
});
