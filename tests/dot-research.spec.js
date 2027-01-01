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
 await page.locator('#todayMonitoring>summary').click();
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

const dotImage='https://image.example.com/product.jpg';
const dotPng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
const affiliate='https://a.r10.to/hDotSavedExample';
async function setupReady(page){
 const at=Math.floor(Date.now()/1000);
 const base={state:'ready',priority:'A',imageState:'verified',imageUrls:[dotImage],saleState:'preorder',saleCheckedAt:at,saleEvidence:'一般予約受付ページ',reviewState:'new',foundAt:'1/2 発見',firstAt:at,lastAt:at,maker:'テストメーカー',characters:'確認したキャラクター',release:'2027年4月予定',jans:[]};
 const san={...base,id:'1'.repeat(64),ip:'sanrio',title:'サンリオ テストぬいぐるみ',sourceUrls:['https://item.rakuten.co.jp/testshop/dot-kitty/'],saleEvidenceUrl:'https://item.rakuten.co.jp/testshop/dot-kitty/',rakutenUrl:'https://item.rakuten.co.jp/testshop/dot-kitty/'};
 const chi={...base,id:'2'.repeat(64),ip:'chiikawa',title:'ちいかわ テストポーチ',sourceUrls:['https://item.rakuten.co.jp/testshop/dot-chi/'],saleEvidenceUrl:'https://item.rakuten.co.jp/testshop/dot-chi/',rakutenUrl:'https://item.rakuten.co.jp/testshop/dot-chi/'};
 const stale={...san,id:'3'.repeat(64),title:'古い販売確認',saleCheckedAt:at-90000};
 const pending={...san,id:'4'.repeat(64),title:'商品写真未公開',imageState:'placeholder',imageUrls:['https://image.example.com/logo.png']};
 const records=[san,chi,stale,pending],calls={review:0,share:0,ai:0};
 await page.addInitScript(({source,affiliate})=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  localStorage.setItem('sphLovelyDiscoveryV1',JSON.stringify({drafts:{[source]:{url:source,title:'元の下書き',postText:'元の手動本文',ownRakuten:affiliate,postEdited:true}},shortLinks:{}}));
  localStorage.setItem('otaotaAccountV1','sanrio');
  Object.defineProperty(navigator,'share',{value:async()=>{window.dotShared=true},configurable:true});
  Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
 },{source:san.saleEvidenceUrl,affiliate});
 const cors={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
 await page.route('https://fan-info.zombie.jp/**',r=>r.fulfill({headers:cors,json:{ok:true,items:[],rows:[],entries:[],manifest:[],stats:{}}}));
 await page.route('**/dot-research.php?**',async r=>{
  const p=new URL(r.request().url()).searchParams;if(r.request().method()==='OPTIONS')return r.fulfill({headers:cors,status:204});
  expect(r.request().headers().authorization).toBe('Bearer test-key');
  if(p.get('action')==='review'){calls.review++;const body=r.request().postDataJSON();records.find(x=>x.id===body.id).reviewState=body.reviewState;return r.fulfill({headers:cors,json:{ok:true}});}
  return r.fulfill({headers:cors,json:{ok:true,checkedAt:at,items:records.filter(x=>x.ip===p.get('ip'))}});
 });
 await page.route(dotImage,r=>r.fulfill({headers:{'access-control-allow-origin':'*'},contentType:'image/png',body:dotPng}));
 await page.route('**/news.php?**',r=>{
  const action=new URL(r.request().url()).searchParams.get('action');
  if(action==='product-groq-draft'){
   calls.ai++;const d=r.request().postDataJSON();expect(d.links).toEqual([{kind:'rakuten',url:affiliate}]);
   return r.fulfill({headers:cors,json:{ok:true,configured:true,generation:'verified-rewrite',drafts:[{slot:0,text:'サンリオ テストぬいぐるみ 🎀\n楽天：'+affiliate+'\n#pr'}]}});
  }return r.fulfill({headers:cors,json:{ok:true,items:[]}});
 });
 await page.goto('/');
 return {san,chi,stale,pending,calls};
}
test('ready Dot Sanrio item opens native product editor, keeps original affiliate draft and private handoff edits',async({page})=>{
 const {san,stale,pending,calls}=await setupReady(page);
 await page.locator('#todayMonitoring>summary').click();
 const box=page.locator('#dotResearch-sanrio'),ready=box.locator('[data-dot-id="'+san.id+'"]');
 await expect(ready.getByRole('button',{name:'投稿準備',exact:true})).toBeVisible();
 for(const row of [stale,pending])await expect(box.locator('[data-dot-id="'+row.id+'"]').getByRole('button',{name:'投稿準備',exact:true})).toHaveCount(0);
 await ready.getByRole('button',{name:'投稿準備',exact:true}).click();
 const editor=page.locator('#dotSanrioEditorHost #lovelyEditor');
 await expect(editor).toBeVisible();await expect(page.locator('#lovelyTitle')).toHaveText(san.title);
 await expect(page.locator('#lovelySource')).toHaveAttribute('href',san.saleEvidenceUrl);
 await expect(page.locator('#lovelyPostText')).toHaveValue(new RegExp('サンリオ テストぬいぐるみ'));
 await expect(page.locator('#lovelyPostText')).toHaveValue(new RegExp(san.saleEvidenceUrl));
 await expect(page.locator('#lovelyAmazon')).toHaveValue('');await expect(page.locator('#lovelyRakuten')).toHaveValue('');
 await expect(editor.getByRole('textbox',{name:'Threads親投稿'})).toHaveValue(/サンリオ テストぬいぐるみ/);
 await expect(editor.locator('[data-lovely-image="0"]')).toBeChecked();
 await page.locator('#lovelyRakuten').fill(affiliate);await page.locator('#lovelyPostAi').click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(/#pr$/);await expect.poll(()=>calls.ai).toBe(1);
 await page.locator('#lovelyPostText').fill('手動修正したDot下書き '+affiliate+' #pr');
 await editor.getByRole('textbox',{name:'Threads親投稿'}).fill('手動修正したThreads下書き');
 await page.locator('#lovelyBack').click();await expect(box).toBeVisible();
 await ready.getByRole('button',{name:'投稿準備',exact:true}).click();
 await expect(editor).toBeVisible();await expect(page.locator('#lovelyPostText')).toHaveValue('手動修正したDot下書き '+affiliate+' #pr');
 await expect(editor.getByRole('textbox',{name:'Threads親投稿'})).toHaveValue('手動修正したThreads下書き');
 const original=await page.evaluate(source=>JSON.parse(localStorage.getItem('sphLovelyDiscoveryV1')).drafts[source],san.saleEvidenceUrl);
 expect(original.postText).toBe('元の手動本文');expect(original.ownRakuten).toBe(affiliate);
 expect(calls.review).toBe(0);expect(await page.evaluate(()=>window.dotShared)).toBeUndefined();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBeTruthy();
});
test('ready Dot Chiikawa item opens native account editor and restores its own draft without marking posted',async({page})=>{
 const {chi,calls}=await setupReady(page);
 await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
 const box=page.locator('#dotResearch-chiikawa'),ready=box.locator('[data-dot-id="'+chi.id+'"]');
 await expect(ready.getByRole('button',{name:'投稿準備',exact:true})).toBeVisible();
 await expect(box).not.toContainText('サンリオ テストぬいぐるみ');
 await ready.getByRole('button',{name:'投稿準備',exact:true}).click();
 const editor=page.locator('#otaEditor');await expect(editor).toBeVisible();
 await expect(page.locator('#otaTitle')).toHaveText(chi.title);
 await expect(page.locator('#otaSource')).toHaveAttribute('href',chi.saleEvidenceUrl);
 await expect(page.locator('#otaText')).toHaveValue(/ちいかわ テストポーチ/);
 await expect(page.locator('#otaReply')).toHaveValue(new RegExp(chi.saleEvidenceUrl));
 await expect(page.locator('#otaRakuten')).toHaveValue('');await expect(page.locator('#otaAmazon')).toHaveValue('');
 await expect(editor.getByRole('textbox',{name:'Threads親投稿'})).toHaveValue(/ちいかわ テストポーチ/);
 await expect(editor.getByRole('checkbox',{name:'写真1を選択'})).toBeChecked();
 await page.locator('#otaText').fill('ちいかわの手動下書き');
 await page.locator('#otaBack').click();await expect(box).toBeVisible();
 await ready.getByRole('button',{name:'投稿準備',exact:true}).click();
 await expect(page.locator('#otaText')).toHaveValue('ちいかわの手動下書き');
 expect(calls.review).toBe(0);expect(await page.evaluate(()=>window.dotShared)).toBeUndefined();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBeTruthy();
});
