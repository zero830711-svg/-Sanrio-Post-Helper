const {test,expect}=require('@playwright/test');
const names={lovely:'Lovely Fancy',hatakeyama:'畑山商事',gourmandise:'グルマンディーズ',skater:'スケーター',nakajima:'ナカジママーケット',takarajima:'宝島チャンネル',sanrio:'サンリオ公式 楽天市場店'};
const item=(source,key,productIds=[])=>({source:names[source],url:'https://example.com/'+source+'/'+key,title:names[source]+' '+key,date:'2026-10-04',products:[],productIds,needsReview:true});
const fresh=Object.fromEntries(Object.keys(names).map(source=>[source,item(source,'未紹介商品')]));
const blogUsed=item('lovely','紹介済み商品',['rakuten:test:shared']);
const makerUsed=item('hatakeyama','同じ紹介済み商品',['rakuten:test:shared']);
async function setup(page,{pages=false,recent=false,extra={}}={}){
 const requests=[];
 await page.addInitScript(({blogUsed,fresh,recent})=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  const saved={hidden:{[blogUsed.url]:'used'}};
  if(recent){saved.sourceChecks=Object.fromEntries(Object.keys(fresh).map(source=>[source,{initialized:true,recentUrls:[]}]));saved.firstSeen={[blogUsed.url]:'2026-10-01T00:00:00Z'};}
  localStorage.setItem('sphLovelyDiscoveryV1',JSON.stringify(saved));
 },{blogUsed,fresh,recent});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/archive-media-batch.php?**',r=>r.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}}));
 await page.route('**/news.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/lovely-watch.php?**',r=>{
  const q=new URL(r.request().url()).searchParams,source=q.get('source')||'lovely',p=Number(q.get('page')||1);
  if(q.get('action')==='detail')return r.fulfill({json:{ok:true,item:{...fresh[source],url:q.get('url')}}});
  requests.push({source,page:p});
  const items=p===1?[extra[source]||fresh[source],...(source==='lovely'?[blogUsed]:source==='hatakeyama'?[makerUsed]:[])].filter(Boolean):[item(source,'追加商品')];
  return r.fulfill({json:{ok:true,items,nextPage:pages&&p===1&&!['nakajima','takarajima'].includes(source)?2:null}});
 });
 await page.goto('/');await page.getByRole('tab',{name:'新着商品',exact:true}).click();await expect(page.locator('#lovelyRefresh')).toBeEnabled();
 await page.locator('#lovelyBrowse .compact-sources summary').click();
 return requests;
}
test('各情報元で絞り、すべてへ戻すと統合一覧を表示する',async({page})=>{
 const requests=await setup(page);await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveCount(Object.keys(names).length);
 for(const source of Object.keys(names)){
  await page.locator('#lovelySourceButtons [data-source="'+source+'"]').click();
  await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveCount(1);
  await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveAttribute('data-lovely-select',fresh[source].url);
  await expect(page.locator('#lovelyCount')).toContainText('未紹介・要確認 1件');
 }
 await page.locator('#lovelySourceButtons [data-source="all"]').click();await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveCount(Object.keys(names).length);
 for(const source of Object.keys(names))expect(requests.some(r=>r.source===source)).toBeTruthy();
 for(const selector of ['#lovelySourceButtons button:first-child','#lovelyFilter']){
  const size=await page.locator(selector).boundingBox();expect(size.height).toBeGreaterThanOrEqual(selector.includes("Buttons")?24:32);
  expect(await page.locator(selector).evaluate(e=>parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(selector.includes("Buttons")?11:12);
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
test('別の情報元で紹介済みの同じ商品を未紹介に戻さず、投稿準備から戻っても絞り込みを保つ',async({page})=>{
 await setup(page);await page.locator('#lovelySourceButtons [data-source="hatakeyama"]').click();
 await expect(page.locator('#lovelyCount')).toContainText('紹介済み 1件');
 await page.locator('#lovelyFilter').selectOption('used');
 await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveCount(1);
 await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveAttribute('data-lovely-select',makerUsed.url);
 await expect(page.locator('#lovelyList')).toContainText('紹介済み ・ 畑山商事');
 await page.locator('#lovelyFilter').selectOption('new');await page.locator('#lovelyList [data-lovely-select]').click();
 await expect(page.locator('#lovelyConfirmed')).toBeEnabled();await page.locator('#lovelyBack').click();
 await expect(page.locator('#lovelySourceFilter')).toHaveValue('hatakeyama');await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveCount(1);
 // Reload without the seed init-script overwriting this user choice.
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('sphLovelyDiscoveryV1')).sourceFilter)).toBe('hatakeyama');
});
test('情報元で絞ったもっと見るはその情報元のみを追加し、ほかの続きも保持する',async({page})=>{
 await page.addInitScript(()=>{delete window.IntersectionObserver;});
 const requests=await setup(page,{pages:true});await page.locator('#lovelySourceButtons [data-source="skater"]').click();await page.locator('#lovelyMore').click();
 await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveCount(2);await expect(page.locator('#lovelyMore')).toBeDisabled();
 expect(requests.filter(x=>x.page===2)).toEqual([{source:'skater',page:2}]);
 await page.locator('#lovelySourceButtons [data-source="gourmandise"]').click();await expect(page.locator('#lovelyMore')).toBeVisible();await page.locator('#lovelyMore').click();
 await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveCount(2);
 expect(requests.filter(x=>x.page===2)).toEqual([{source:'skater',page:2},{source:'gourmandise',page:2}]);
 await page.locator('#lovelySourceButtons [data-source="all"]').click();await expect(page.locator('#lovelyMore')).toBeVisible();
});
test('前回確認後に追加と情報元の条件を同時に適用する',async({page})=>{
 await setup(page,{recent:true});await page.locator('#lovelyFilter').selectOption('recent');
 await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveCount(Object.keys(names).length);
 await page.locator('#lovelySourceButtons [data-source="lovely"]').click();await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveCount(1);
 await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveAttribute('data-lovely-select',fresh.lovely.url);
 await expect(page.locator('#lovelyRecentHelp')).toBeVisible();
});

test('楽天市場の商品画面をアプリで開くリンクを投稿準備に表示する',async({page})=>{
 fresh.lovely.products=[{store:'楽天',url:'https://item.rakuten.co.jp/shop/kitty/'}];
 await setup(page);
 await page.locator('#lovelySourceButtons [data-source="lovely"]').click();
 await page.locator('#lovelyList [data-lovely-select]').first().click();
 await expect(page.locator('#lovelyRakutenAppOpen')).toBeVisible();
 await expect(page.locator('#lovelyRakutenAppOpen')).toHaveAttribute('href','https://item.rakuten.co.jp/shop/kitty/');
 await expect(page.locator('#lovelyRakutenAffiliateOpen')).toContainText(/楽天アフィリエイトを(?:Chromeで)?開く/);
});

test('丸眞・エンスカイ・カミオジャパンはボタンから選べて、初回取得や出荷日を発売日にしない',async({page})=>{
 const makers={
  marushin:{source:'丸眞',url:'https://sunheart-shop.com/c/gr1/sanrio/jewelpet/3725023200',thumbnail:'https://marushinbtoc.itembox.cloud/product/253/000000025381/000000025381-01.jpg?size=m&w=Mzg1&t=20261125102802'},
  ensky:{source:'エンスカイ',url:'https://www.enskyshop.com/products/detail/32959',thumbnail:'https://www.enskyshop.com/html/upload/save_image/1007150254_6ac5e08e40f20.jpg',schedule:'初回出荷予定：2027年1月14日'},
  kamiojapan:{source:'カミオジャパン',url:'https://www.kamiojapan.shop/view/item/000000002282',thumbnail:'https://makeshop-multi-images.akamaized.net/kamiojapan/itemimages/0000000022822_jFIowfR.webp'},
  lec:{source:'レック（LEC）',url:'https://www.lec-online.com/c/sanrio/4903320000445',thumbnail:'https://lecinc.itembox.cloud/product/025/000000002568/000000002568-01.jpg?size=m&w=NDAw&t=20260730171410'}
 };
 for(const row of Object.values(makers))Object.assign(row,{date:'',title:row.source+' サンリオ'});
 await page.route(/\.(?:jpg|webp)(?:\?|$)/,route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'}));
 const requests=await setup(page,{extra:makers});
 const filter=page.locator('#lovelySourceFilter');
 await expect(filter).toBeHidden();
 for(const [key,row] of Object.entries(makers)){
  expect(requests.some(x=>x.source===key)).toBeTruthy();
  const button=page.locator('#lovelySourceButtons [data-source="'+key+'"]');
  await expect(button).toBeVisible();
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed','true');
  await expect(filter).toHaveValue(key);
  await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveAttribute('data-lovely-select',row.url);
  await expect(page.locator('#lovelyList .lovely-thumb img')).toHaveAttribute('src',row.thumbnail);
  const evidence=await page.evaluate(row=>domesticCandidates.extract(row),row);
  expect(evidence.verified).toBe(true);expect(evidence.release).toBeNull();expect(evidence.reservation).toBeNull();
 }
 await page.locator('#lovelySourceButtons [data-source="all"]').click();
 await expect(filter).toHaveValue('all');
});
