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
