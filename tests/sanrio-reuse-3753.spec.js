const fs=require('node:fs'),path=require('node:path');
const {test,expect}=require('@playwright/test');
const root=path.resolve(__dirname,'..'),now=Date.parse('2026-12-25T22:00:00Z');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
const old='https://link.amazon/oldA',rakuten='https://a.r10.to/oldR',replacement='https://link.amazon/newA';
const fixture={id:'stand',title:'国内人気商品 ＼ インテリアにもオススメ♡ ／ グルマンディーズより好評発売中のサンリオ',text:'国内人気商品 ＼ インテリアにもオススメ♡ ／ グルマンディーズより好評発売中のサンリオキャラクターズ「マスコットモバイルスタンド」✨\n価格2,000円\nAmazon '+old+'\n楽天 '+rakuten+'\n#サンリオ #pr',amazon:old,rakuten,postedAt:'2026-07-02T00:00:00Z',images:[],urlClicks:4862,impressions:400143};
async function setup(page){
 await page.clock.setFixedTime(new Date(now));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname==='sph.test'){
   const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);
   return file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file,contentType:mime[path.extname(file)]||undefined}):r.fulfill({status:404,body:''});
  }
  if(u.pathname.endsWith('/api2580.php'))return r.fulfill({json:{ok:true,items:[]}});
  if(u.pathname.endsWith('/news.php'))return r.fulfill({json:{ok:true,items:[]}});
  return r.fulfill({status:404,body:''});
 });
 await page.goto('http://sph.test/',{waitUntil:'load'});
}
test('Sanrio reuse product name and free draft keep original, exact links, tags last and edits after reload',async({page})=>{
 await setup(page);
 await page.evaluate(async f=>{await dbPutMany([f]);await renderToday();await showTodayDetail(f)},fixture);
 await expect(page.locator('#detailTitle')).toHaveText('グルマンディーズ マスコットモバイルスタンド');
 await expect(page.locator('#detailTextPreview')).toContainText('好評発売中');
 await expect(page.locator('#detailReuseCopy')).toBeVisible();
 await page.locator('#detailReuseEditor summary').click();
 const draft=page.locator('#detailReuseText');
 let body=await draft.inputValue();expect(body).toContain('マスコットモバイルスタンド');expect(body).not.toContain('好評発売中');expect(body).not.toContain('2,000円');expect(body).toContain(old);expect(body).toContain(rakuten);expect(body.endsWith('#サンリオ #pr')).toBe(true);
 await draft.fill('推しのスタンド🎀 #サンリオ\n'+old+'\n'+rakuten+'\n#pr');
 await page.locator('#candidateLinkEditor summary').click();await page.locator('#candidateAmazonLink').fill(replacement);await page.locator('#candidateLinksSave').click();
 await expect(page.locator('#detailReuseNote')).toContainText('紹介リンクが更新');
 await expect(draft).toHaveValue(/推しのスタンド/);
 await page.locator('#detailReuseApplyLinks').click();body=await draft.inputValue();expect(body).toContain(replacement);expect(body).not.toContain(old);expect(body).toContain(rakuten);expect(body.endsWith('#サンリオ #pr')).toBe(true);
 expect(await page.evaluate(async()=> (await dbGetAll()).find(x=>x.id==='stand').amazon)).toBe(old);
 await page.reload();await page.evaluate(async f=>showTodayDetail(f),fixture);await page.locator('#detailReuseEditor summary').click();
 await expect(draft).toHaveValue(body);
 await expect(page.locator('#detailTextPreview')).toContainText('好評発売中');
 for(const width of [320,390]){await page.setViewportSize({width,height:844});expect(await page.locator('#todayDetailModal').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);}
});
test('Sanrio reuse Amazon ASIN listing is not stock, Rakuten and manual check are explicit, undo reversible',async({page})=>{
 await setup(page);
 const x={...fixture,id:'amazon-exact',amazon:'https://www.amazon.co.jp/dp/B012345678/?tag=test',rakuten:'',text:'商品情報'};
 await page.route('**/amazon-creators.php?action=search',r=>r.fulfill({json:{ok:true,items:[{url:x.amazon,title:'正確な商品の掲載'}]}}));
 const result=await page.evaluate(async x=>{const ok=await todayOps.checkAmazon(x);return {ok,state:todayOps.checkStatus(x),record:todayOps.observation(x)};},x);
 expect(result.ok).toBe(true);expect(result.state.kind).toBe('review');expect(result.state.label).toContain('在庫要確認');
 await page.evaluate(async x=>{await dbPutMany([x]);await renderToday();await showTodayDetail(x)},x);
 await page.locator('#detailStockControls summary').click();await expect(page.locator('#detailStockStatus')).toContainText('Amazon掲載確認');
 page.once('dialog',d=>d.accept());await page.locator('#detailStockAvailable').click();await expect(page.locator('#detailStockStatus')).toContainText('販売確認済み');
 await page.locator('#detailStockReset').click();await expect(page.locator('#detailStockStatus')).toContainText('販売状況を要確認');
 await page.locator('#closeDetailModal').click();await page.locator('#todayStockUndo').click();
 expect(await page.evaluate(x=>todayOps.checkStatus(x).kind,x)).toBe('available');
});
test('Sanrio reuse revenue factors and exact product-photo grouping do not merge conflicting ASIN variants',async({page})=>{
 await setup(page);
 const out=await page.evaluate(f=>{
  const photo='https://pbs.twimg.com/media/same-photo.jpg',a={...f,id:'a',images:[photo],amazon:'https://www.amazon.co.jp/dp/B012345678/',rakuten:'',text:'グルマンディーズより「マスコットモバイルスタンド」発売',urlClicks:100,impressions:10000};
  const b={...a,id:'b',title:'別の紹介文',text:'グルマンディーズの「マスコットモバイルスタンド」',amazon:'',images:[photo]};
  const c={...a,id:'c',amazon:'https://www.amazon.co.jp/dp/B012345679/'};
  const d={...a,id:'d',amazon:'https://www.amazon.co.jp/dp/B012345670/',urlClicks:120,impressions:100000};
  const revenue=new Map([['asin:B012345678',3000]]);
  return {groups:groupTodayPosts([a,b,c]).map(g=>g.map(x=>x.id)),preferred:todayOps.revenueScore(a,revenue)>todayOps.revenueScore(d,revenue)};
 },fixture);
 expect(out.groups).toEqual([['a','b'],['c']]);expect(out.preferred).toBe(true);
});

test('reported three mascot mobile stand captions group despite different photos, titles and short links',async({page})=>{
 await setup(page);
 const rows=[
  {...fixture,images:['https://pbs.twimg.com/media/stand-july2-a.jpg','https://pbs.twimg.com/media/stand-july2-b.jpg']},
  {...fixture,id:'stand-sept7',title:'人気商品ピックアップ グルマンディーズのロングセラー',text:'グルマンディーズより「サンリオキャラクターズ マスコットモバイルスタンド」✨\nAmazon https://link.amazon/sept\n楽天 https://a.r10.to/sept\n#サンリオ',postedAt:'2026-09-07T00:00:00Z',images:['https://pbs.twimg.com/media/stand-sept-a.jpg','https://pbs.twimg.com/media/stand-sept-b.jpg'],urlClicks:661,impressions:75113,amazon:'https://link.amazon/sept',rakuten:'https://a.r10.to/sept'},
  {...fixture,id:'stand-july16',title:'マスコットモバイルスタンド',text:'「マスコットモバイルスタンド」お気に入りの推しを飾りたい🎀\nAmazon https://link.amazon/july\n楽天 https://a.r10.to/july\n#サンリオ',postedAt:'2026-07-16T00:00:00Z',images:['https://pbs.twimg.com/media/stand-july16-a.jpg','https://pbs.twimg.com/media/stand-july16-b.jpg'],urlClicks:430,impressions:58108,amazon:'https://link.amazon/july',rakuten:'https://a.r10.to/july'},
  {...fixture,id:'other-product',title:'グルマンディーズ スマホスタンド',text:'グルマンディーズの「スマホスタンド」違う商品です。',images:['https://pbs.twimg.com/media/other.jpg'],amazon:'https://link.amazon/other',rakuten:'',impressions:100,urlClicks:10}
 ];
 const result=await page.evaluate(async rows=>{
  await dbDeleteMany((await dbGetAll()).map(x=>x.id));
  await dbPutMany(rows);
  const groups=groupTodayPosts([...rows].sort(compareTodayPosts)).map(group=>group.map(x=>x.id));
  const directRows=rows.slice(0,3).map((x,i)=>({...x,amazon:'https://www.amazon.co.jp/dp/B01234567'+i+'/',rakuten:'https://item.rakuten.co.jp/shop'+i+'/stand/'}));
  const direct=groupTodayPosts(directRows).map(group=>group.map(x=>x.id));
  if(direct.length!==1||direct[0].length!==3)throw new Error('Series overviews with differing retailer identifiers must group: '+JSON.stringify(direct));
  stampRecommendations=async()=>{};await renderToday();
  return groups;
 },rows);
 expect(result).toEqual([['stand','stand-sept7','stand-july16'],['other-product']]);
 await expect(page.locator('.today-news-row')).toHaveCount(2);
 const group=page.locator('.today-news-row').filter({has:page.getByText('元投稿3件を見る',{exact:true})});
 await expect(group.locator('h3')).toHaveText('グルマンディーズ マスコットモバイルスタンド');
 await page.locator('#todayList > details[data-reuse-group]').first().locator('summary').first().click();
 await group.getByText('元投稿3件を見る',{exact:true}).click();
 await expect(group.locator('.today-original')).toHaveCount(3);
 await group.locator('.today-original').filter({hasText:'人気商品ピックアップ'}).getByRole('button',{name:'この元投稿で準備'}).click();
 await expect(page.locator('#detailCandidateTools a[href="https://link.amazon/sept"]')).toHaveCount(1);
 await expect(page.locator('#detailCandidateTools a[href="https://link.amazon/oldA"]')).toHaveCount(0);
 await page.locator('#closeDetailModal').click();
 // Marking just one original as used suppresses the other copies without rewriting their history.
 const checks=await page.evaluate(async rows=>{
  const recent={...rows[1],lastRepostedAt:new Date().toISOString()};
  const candidateRows=[rows[0],recent,rows[2],rows[3]];
  const a=candidatePoolAnalysis(candidateRows);
  const separate={...rows[2],id:'separate'};separatedProductIds.add(separate.id);
  const separated=groupTodayPosts([rows[0],separate]).length;separatedProductIds.delete(separate.id);
  const edition={...rows[2],id:'edition',text:rows[2].text+'\n限定版'};
  return {ready:a.ready.map(x=>x.id),sameProduct:a.counts.sameProduct,separated,editions:groupTodayPosts([rows[0],edition]).length,saved:(await dbGetAll()).map(x=>({id:x.id,amazon:x.amazon})).sort((a,b)=>a.id.localeCompare(b.id))};
 },rows);
 expect(checks.ready).toEqual(['other-product']);expect(checks.sameProduct).toBe(2);expect(checks.separated).toBe(2);expect(checks.editions).toBe(2);
 expect(checks.saved).toEqual(rows.map(x=>({id:x.id,amazon:x.amazon})).sort((a,b)=>a.id.localeCompare(b.id)));
});

test('sold-out post and duplicate move to persistent restock shelf; same product confirmation restores candidate without changing original',async({page})=>{
 await setup(page);
 const p={id:'travel',title:'TOP TOY ポチャッコ「旅行日記」シリーズ',text:'TOP TOY ポチャッコの旅行日記シリーズをご紹介します。海と空のデザイン。',amazon:'https://www.amazon.co.jp/dp/B0FX3B4VS4/',rakuten:'https://item.rakuten.co.jp/shop/pochacco-travel/',postedAt:'2026-09-12T00:00:00Z',impressions:35095,urlClicks:348};
 const dup={...p,id:'travel-copy',title:'ポチャッコ旅行日記 再紹介',impressions:900};
 const other={...p,id:'other',title:'別商品',text:'別のサンリオの商品を紹介する十分に長い本文です。',amazon:'https://www.amazon.co.jp/dp/B012345678/',rakuten:'https://item.rakuten.co.jp/shop/other/'};
 await page.evaluate(async rows=>{await dbDeleteMany((await dbGetAll()).map(x=>x.id));await dbPutMany(rows);await renderToday();await showTodayDetail(rows[0]);},[p,dup,other]);
 await expect(page.locator('#detailStockWait')).toBeVisible();
 await page.locator('#detailStockWait').click();
 await expect(page.locator('#todayDetailModal')).toBeHidden();
 await expect(page.locator('#todayRestockSummary')).toHaveText('再入荷待ち（1件）');
 await expect(page.locator('#todayList')).not.toContainText('旅行日記');
 await page.reload();
 await expect(page.locator('#todayRestockSummary')).toHaveText('再入荷待ち（1件）');
 await expect(page.locator('#todayList')).not.toContainText('旅行日記');
 await page.locator('#todayMonitoring>summary').click();
 await page.locator('#todayRestockSummary').click();
 await expect(page.locator('#todayRestockRows a[href="https://www.amazon.co.jp/dp/B0FX3B4VS4/"]')).toHaveCount(1);
 for(const width of [320,390]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 await page.route('**/amazon-creators.php?action=search',r=>r.fulfill({json:{ok:true,items:[{url:p.amazon,title:p.title}]}}));
 const stillWaiting=await page.evaluate(async p=>[await todayOps.checkAmazon(p),todayOps.checkStatus(p).kind,todayOps.observation(p,Date.now()+31*86400000).state],p);
 expect(stillWaiting).toEqual([false,'waiting','waiting']);
 await page.route('**/product-flow.php?action=affiliate-search',r=>r.fulfill({json:{ok:true,items:[{code:'shop:other',url:other.rakuten}]}}));
 expect(await page.evaluate(async p=>[await todayOps.checkRakuten(p),todayOps.checkStatus(p).kind],p)).toEqual([false,'waiting']);
 await page.route('**/product-flow.php?action=affiliate-search',r=>r.fulfill({json:{ok:true,items:[{code:'shop:pochacco-travel',url:p.rakuten}]}}));
 expect(await page.evaluate(async p=>[await todayOps.checkRakuten(p),todayOps.checkStatus(p).kind],p)).toEqual([true,'available']);
 await page.evaluate(()=>renderToday());
 await expect(page.locator('#todayRestockShelf')).toBeHidden();
 const top=page.locator('#workRestocks .workRow').first();
 await expect(top).toContainText('再入荷確認');
 await top.getByRole('button',{name:'投稿準備',exact:true}).click();
 await page.locator('#detailReuseEditor summary').click();
 await expect(page.locator('#detailReuseText')).toHaveValue(/再入荷情報/);
 expect(await page.evaluate(async p=>{const row=(await dbGetAll()).find(x=>x.id===p.id);return [row.text,row.amazon,row.rakuten,row.lastRepostedAt||null]},p)).toEqual([p.text,p.amazon,p.rakuten,null]);
});

test('reuse AI variants preserve original affiliate URLs, manual edits, history and fail safely',async({page})=>{
 await setup(page);
 const drafts=[
  {slot:0,text:'🎀 マスコットモバイルスタンド💖\n'+old+'\n'+rakuten+'\n#サンリオ #pr'},
  {slot:1,text:'💖 お気に入りのスタンドで推し活🎀\n'+old+'\n'+rakuten+'\n#サンリオ #pr'},
  {slot:2,text:'💖 サンリオのスタンドが可愛い🎀\n'+old+'\n'+rakuten+'\n#サンリオ #pr'}
 ];
 let payload,fail=false;
 await page.route('**/news.php?action=product-groq-draft',r=>{
  payload=r.request().postDataJSON();
  return r.fulfill({json:fail?{ok:false,error:'一時的なエラー'}:{ok:true,configured:true,generation:'verified-rewrite',drafts}});
 });
 await page.evaluate(async f=>{await dbPutMany([f]);await showTodayDetail(f)},fixture);
 await expect(page.locator('#detailReuseAi')).toBeVisible();
 await page.locator('#detailReuseAi').click();
 await expect(page.locator('#detailReuseAiStatus')).toContainText('AI案 3件');
 expect(payload.mode).toBe('rewrite');expect(payload.variantCount).toBe(3);expect(payload.links.map(x=>x.url)).toEqual(expect.arrayContaining([old,rakuten]));expect(payload.text).toContain('好評発売中');expect(payload).not.toHaveProperty('urlClicks');
 const editor=page.locator('#detailReuseText');
 await expect(editor).toHaveValue(drafts[0].text);
 await page.getByRole('button',{name:'華やか',exact:true}).click();await expect(editor).toHaveValue(drafts[1].text);
 await editor.fill('手動編集した本文\n'+old+'\n'+rakuten+'\n#pr');
 await page.locator('#detailReuseAi').click();await expect(page.locator('#detailReuseAiStatus')).toContainText('使う案を選ぶ');
 await expect(editor).toHaveValue(/手動編集した本文/);
 fail=true;await page.locator('#detailReuseAi').click();await expect(page.locator('#detailReuseAiStatus')).toContainText('現在の本文は保持');
 await expect(editor).toHaveValue(/手動編集した本文/);
 expect(await page.evaluate(async()=> (await dbGetAll()).find(x=>x.id==='stand').text)).toBe(fixture.text);
 await page.reload();await page.evaluate(f=>showTodayDetail(f),fixture);await page.locator('#detailReuseEditor summary').click();
 await expect(editor).toHaveValue(/手動編集した本文/);
 for(const width of [320,390]){await page.setViewportSize({width,height:844});expect(await page.locator('#todayDetailModal').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);}
});
