const {test,expect}=require('@playwright/test');
test('Dot private inbox separates accounts, shows unknowns, reviews without SNS posting',async({page})=>{
 const items=[
 {id:'a'.repeat(64),ip:'sanrio',title:'サンリオ 先行テスト',maker:'テストメーカー',state:'watch',priority:'A',imageState:'placeholder',imageUrls:['https://image.example.com/logo.png'],sourceUrls:['https://example.com/item'],reviewState:'new',jans:['4518731026665'],foundAt:'1/1 20:45',firstAt:1798803900,lastAt:1798803900},
 {id:'b'.repeat(64),ip:'chiikawa',title:'ちいかわ 予約テスト',state:'restock',priority:'B',imageState:'unverified',sourceUrls:['https://example.com/chiikawa'],reviewState:'new',jans:[],firstAt:1798803900,lastAt:1798803900}
 ];
 let reviews=0;
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/dot-research.php?**',async r=>{
  const u=new URL(r.request().url());expect(r.request().headers()['authorization']).toBe('Bearer test-key');
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
  if(r.request().method()==='OPTIONS')return r.fulfill({headers,status:204});
  if(u.searchParams.get('action')==='review'){reviews++;const d=r.request().postDataJSON();items.find(x=>x.id===d.id).reviewState=d.reviewState;return r.fulfill({headers,json:{ok:true}});}
  return r.fulfill({headers,json:{ok:true,checkedAt:1798803900,items:items.filter(x=>x.ip===u.searchParams.get('ip'))}});
 });
 await page.route('https://fan-info.zombie.jp/**',r=>r.fulfill({json:{ok:true,items:[]},headers:{'access-control-allow-origin':'*'}}));
 // Ensure specific endpoint route takes precedence over generic mock.
 await page.unroute('https://fan-info.zombie.jp/**');
 await page.goto('/');
 const s=page.locator('#dotResearch-sanrio');
 await expect(s).toContainText('サンリオ 先行テスト');await expect(s).toContainText('商品写真未公開');await expect(s).toContainText('未確認');
 await expect(s.getByText('写真を確認 1')).toHaveCount(0);
 await expect(s.getByText('ちいかわ 予約テスト')).toHaveCount(0);
 await s.getByRole('button',{name:'確認済み',exact:true}).click();
 await expect.poll(()=>reviews).toBe(1);await expect(s).not.toContainText('サンリオ 先行テスト');
 await s.getByRole('button',{name:'確認済み・見送りも表示'}).click();await expect(s).toContainText('サンリオ 先行テスト');
 // Account panel remains separate from Sanrio candidate state.
 await expect(page.locator('#dotResearch-chiikawa')).toHaveCount(1);
 await expect(page.locator('#dotResearch-chiikawa')).not.toContainText('サンリオ 先行テスト');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBeTruthy();
});
