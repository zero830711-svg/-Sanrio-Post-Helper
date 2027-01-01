const {test,expect}=require('@playwright/test');
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF9sAAAAASUVORK5CYII=';
test('候補のリンク編集と追加写真を保存し共有へ反映する',async({page})=>{
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.goto('/');
 const old='https://amzn.to/old',next='https://link.amazon/new',search='https://search.rakuten.co.jp/search/mall/test/?scid=af_test&x=%2F';
 const unrelated='https://example.com/source';
 const open=()=>page.evaluate(async ({old,search,unrelated})=>{
  window.originalCandidate={id:'candidate-edit-test',title:'マイメロディのバッグ',
   text:'バッグ紹介\nAmazon '+old+'\n楽天 '+search+'\n詳細 '+unrelated,amazon:old,affiliateUrl:[old,search,unrelated].join('\n'),images:[]};
  await showTodayDetail(originalCandidate);
 },{old,search,unrelated});
 await open();await page.locator('#candidateLinkEditor summary').click();
 await expect(page.locator('#candidateAmazonLink')).toHaveValue('');
 await expect(page.locator('#candidateRakutenLink')).toHaveValue('');
 await page.locator('#candidateLinksSave').click();
 await expect(page.locator('#candidateEditStatus')).toHaveText('保存済みのリンクを使います。');
 await expect(page.locator('#detailCandidateTools a.affiliate-open-amazon')).toHaveAttribute('href',old);
 await page.locator('#candidateAmazonLink').fill(search);
 await page.locator('#candidateLinksSave').click();
 await expect(page.locator('#candidateEditStatus')).toContainText('AmazonのHTTPSリンク');
 await page.locator('#candidateAmazonLink').fill(next);
 await page.locator('#candidateLinksSave').click();
 await expect(page.locator('#candidateEditStatus')).toContainText('リンクを更新しました');
 await expect(page.locator('#detailCandidateTools a.affiliate-open-amazon')).toHaveAttribute('href',next);
 await expect(page.locator('#detailCandidateTools a.affiliate-open-rakuten')).toHaveAttribute('href',search);
 const state=await page.evaluate(()=>({original:originalCandidate.amazon,
  prompts:[buildRewritePrompt(detailSelectedItem(),''),buildBlogPrompt(detailSelectedItem()),buildThreadsPrompt(detailSelectedItem())]}));
 expect(state.original).toBe(old);
 for(const prompt of state.prompts){
  expect(prompt).toContain(next);expect(prompt).toContain(search);expect(prompt).toContain(unrelated);expect(prompt).not.toContain(old);
 }
 await page.locator('#candidatePhotos').setInputFiles({name:'added.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await expect(page.locator('#candidatePhotoStatus')).toContainText('1枚追加');await expect(page.locator('#detailMedia img')).toHaveCount(1);
 await expect.poll(()=>page.evaluate(()=>detailJpegBlobs.filter(Boolean).length)).toBe(1);
 await page.evaluate(()=>{Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});Object.defineProperty(navigator,'share',{value:async d=>{window.candidateShared={text:d.text,photos:d.files.length};},configurable:true});});
 await page.locator('#detailChatGPTShare').click();await expect.poll(()=>page.evaluate(()=>window.candidateShared?.photos)).toBe(1);expect(await page.evaluate(()=>window.candidateShared.text)).toContain(search);
 await page.reload();await open();expect(await page.evaluate(()=>detailCurrentItem.amazon)).toBe(next);await expect(page.locator('#detailCandidateTools a.affiliate-open-rakuten')).toHaveAttribute('href',search);await expect(page.locator('#detailMedia img')).toHaveCount(1);
 await page.locator('#candidateLinkEditor summary').click();
 const rakutenNext='https://a.r10.to/replacement';
 await page.locator('#candidateRakutenLink').fill(rakutenNext);
 await page.locator('#candidateLinksSave').click();
 await expect(page.locator('#detailCandidateTools a.affiliate-open-rakuten')).toHaveAttribute('href',rakutenNext);
 await expect(page.locator('#detailCandidateTools a.affiliate-open-amazon')).toHaveAttribute('href',next);
 expect(await page.evaluate(()=>buildRewritePrompt(detailSelectedItem(),''))).not.toContain(search);
 expect(await page.evaluate(()=>candidateLinkKind('https://amazon.com.evil.test/x'))).toBe('');
});

test('repost missing links are discoverable, selectable and retained without touching original or other link',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 const amazon='https://www.amazon.co.jp/dp/B012345678/?tag=test-22';
 const rakuten='https://hb.afl.rakuten.co.jp/hgc/123abcde.123abcde.123abcde.123abcde/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fshop%2Ftowel%2F';
 const search='https://hb.afl.rakuten.co.jp/hgc/123abcde.123abcde.123abcde.123abcde/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2Ftowel%2F';
 await page.route('**/amazon-creators.php?action=search',r=>{
   expect(r.request().postDataJSON().keywords).toBe('サンリオ お手ふきタオル');
   return r.fulfill({json:{ok:true,partnerTag:'test-22',items:[
    {title:'サンリオ ループ付きお手ふきタオル',url:amazon},
    {title:'別のタグ',url:amazon.replace('test-22','wrong-22')}
   ]}});
 });
 await page.route('**/product-flow.php?action=affiliate-search',r=>r.fulfill({json:{ok:true,items:[{title:'サンリオ お手ふきタオル',affiliate:rakuten}],searchAffiliate:search}}));
 await page.goto('/');
 const f={id:'no-affiliate-towel',title:'サンリオのお手ふきタオル、種類がすごい！',text:'サンリオのお手ふきタオル、種類がすごい！\n#サンリオ #pr',images:[],urlClicks:461};
 const open=()=>page.evaluate(async f=>{window.originalCandidate=f;await showTodayDetail(f);},f);
 await open();
 await expect(page.locator('#candidateFindMissing')).toHaveText('Amazon・楽天の紹介リンクを探す');
 await page.locator('#candidateFindMissing').click();await expect(page.locator('#candidateShopQuery')).toHaveValue('サンリオ お手ふきタオル');
 const keyword=encodeURIComponent('サンリオ お手ふきタオル');
 await expect(page.locator('#candidateShopAmazonWeb')).toHaveAttribute('href','googlechromes://www.amazon.co.jp/s?k='+keyword+'&nodl=1');
 await expect(page.locator('#candidateShopRakutenWeb')).toHaveAttribute('href','googlechromes://search.rakuten.co.jp/search/mall/'+keyword+'/');
 expect(await page.locator('#candidateShopAmazonWeb').getAttribute('target')).toBeNull();
 expect(await page.locator('#candidateShopRakutenWeb').getAttribute('target')).toBeNull();
 await page.locator('#candidateShopAmazon').click();
 await expect(page.locator('#candidateShopResults .candidate-shop-result')).toHaveCount(1);
 await page.locator('#candidateShopResults button').click();
 await expect(page.locator('#candidateAmazonLink')).toHaveValue(amazon);
 await page.locator('#candidateLinksSave').click();
 await expect(page.locator('#candidateFindMissing')).toHaveText('楽天の紹介リンクを探す');
 await page.locator('#candidateShopRakuten').click();
 await expect(page.locator('#candidateShopUseSearch')).toBeVisible();
 await page.locator('#candidateShopUseSearch').click();
 await expect(page.locator('#candidateRakutenLink')).toHaveValue(search);
 await page.locator('#candidateLinksSave').click();
 await expect(page.locator('#candidateFindMissing')).toBeHidden();
 await expect(page.locator('#detailCandidateTools a.affiliate-open-amazon')).toHaveAttribute('href',amazon);
 await expect(page.locator('#detailCandidateTools a.affiliate-open-rakuten')).toHaveAttribute('href',search);
 const result=await page.evaluate(()=>({original:originalCandidate.text,body:document.getElementById('detailReuseText').value,prompt:buildRewritePrompt(detailSelectedItem(),'')}));
 expect(result.original).toBe(f.text);expect(result.body).toContain(amazon);expect(result.body).toContain(search);expect(result.prompt).toContain(amazon);expect(result.prompt).toContain(search);expect(result.body.match(/#pr/gi)).toHaveLength(1);
 await page.reload();await open();await expect(page.locator('#candidateFindMissing')).toBeHidden();
 await expect(page.locator('#detailCandidateTools a.affiliate-open-rakuten')).toHaveAttribute('href',search);
 for(const width of [320,390,430]){await page.setViewportSize({width,height:844});await page.locator('#candidateLinkEditor summary').click();expect(await page.locator('#todayDetailModal').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);if(await page.locator('#candidateLinkEditor').evaluate(el=>el.open))await page.locator('#candidateLinkEditor summary').click();}
});

test('repost search API failure and changing candidate never insert a wrong or stale affiliate link',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/amazon-creators.php?action=search',r=>r.fulfill({status:502,json:{ok:false}}));
 await page.route('**/amazon-creators.php?action=settings',r=>r.fulfill({json:{ok:true,partnerTag:'test-22'}}));
 await page.route('**/product-flow.php?action=affiliate-search',r=>r.fulfill({status:503,json:{ok:false}}));
 await page.route('**/product-flow.php?action=affiliate-search-link',r=>r.fulfill({status:503,json:{ok:false}}));
 await page.goto('/');
 await page.evaluate(()=>showTodayDetail({id:'failure-a',title:'サンリオ タオル',text:'サンリオ タオル',images:[]}));
 await page.locator('#candidateFindMissing').click();
 await page.locator('#candidateShopAmazon').click();
 await expect(page.locator('#candidateShopUseSearch')).toBeVisible();
 await expect(page.locator('#candidateAmazonLink')).toHaveValue('');
 await page.locator('#candidateShopRakuten').click();
 await expect(page.locator('#candidateShopStatus')).toContainText('APIで商品を確認できませんでした');
 await expect(page.locator('#candidateShopUseSearch')).toBeHidden();
 await expect(page.locator('#candidateRakutenLink')).toHaveValue('');
 await page.evaluate(()=>showTodayDetail({id:'failure-b',title:'クロミ バッグ',text:'クロミ バッグ',images:[]}));
 await page.locator('#candidateFindMissing').click();
 await expect(page.locator('#candidateShopQuery')).toHaveValue('クロミ バッグ');
 await expect(page.locator('#candidateShopStatus')).toBeEmpty();
 await expect(page.locator('#candidateShopResults')).toBeEmpty();
 await expect(page.locator('#candidateShopUseSearch')).toBeHidden();
});
