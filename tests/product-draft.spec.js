const {test,expect}=require('@playwright/test');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAY0lEQVR4nO3PQQ3AIADAQEArslHCayJ4XJb0FLTznj3+bOmAVw1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oH7HbAroYlc+nAAAAAElFTkSuQmCC','base64');
const link='https://a.r10.to/hPDrWT';
const item={url:'https://lovely-fancy.net/sanrio/2026/10/',title:'ウサハナ コスメポーチ',date:'2026-10-03',products:[{store:'楽天',url:'https://item.rakuten.co.jp/shop/pouch/'}],productIds:['rakuten:shop:pouch'],productInfo:{title:'販売ページ名',itemCode:'shop:pouch',url:'https://item.rakuten.co.jp/shop/pouch/',price:9999,availability:1,specs:{サイズ:'約200×130×55mm',素材:'ポリエステル'},images:['https://example.com/pouch.png']}};
async function setup(page){
 await page.addInitScript(()=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
  Object.defineProperty(navigator,'share',{value:async data=>{window.sharedDraft={text:data.text,files:(data.files||[]).map(f=>({name:f.name,type:f.type}))}},configurable:true});
 });
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/archive-media-batch.php?**',r=>r.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}}));
 await page.route('**/news.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/lovely-watch.php?**',r=>{
  const q=new URL(r.request().url()).searchParams;
  if(q.get('action')==='image')return r.fulfill({contentType:'image/png',body:png});
  if(q.get('action')==='detail')return r.fulfill({json:{ok:true,item}});
  if(q.get('action')==='affiliate')return r.fulfill({json:{ok:true,affiliate:{itemCode:'shop:pouch',url:'https://a.r10.to/hPDrWT'}}});
  return r.fulfill({json:{ok:true,items:q.get('source')==='hatakeyama'?[]:[item],nextPage:null}});
 });
 await page.goto('/');await page.getByRole('tab',{name:'新着商品',exact:true}).click();await page.locator('#lovelyList button').click();
 await expect(page.locator('#lovelyRakuten')).toHaveValue(link);
}
test('楽天ブラウザ検索は同じ検索条件を開く',async({page})=>{
 await setup(page);const app=page.locator('#lovelyRakutenSearch'),browser=page.locator('#lovelyRakutenBrowserSearch');
 await expect(browser).toHaveAttribute('href',(await app.getAttribute('href')).replace(/^https:/,'googlechromes:'));
 await expect(browser).toHaveText('楽天ブラウザで探す');
});
test('iPhoneでは楽天の検索条件を保ってChromeで開く',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'userAgent',{value:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',configurable:true}));
 await setup(page);const app=await page.locator('#lovelyRakutenSearch').getAttribute('href');
 await expect(page.locator('#lovelyRakutenBrowserSearch')).toHaveAttribute('href',app.replace(/^https:/,'googlechromes:'));
 await expect(page.locator('#lovelyRakutenBrowserSearch')).not.toHaveAttribute('target','_blank');
});

test('商品情報の下書きと自分のリンクをそのままXに写真付き共有する',async({page})=>{
 await setup(page);
 const draft=page.locator('#lovelyPostText');
 await expect(draft).toHaveValue(/🎀 ウサハナ コスメポーチ ✨/);
 const text=await draft.inputValue();expect(text).toContain(link);expect(text).toContain('約200×130×55mm');expect(text).toContain('#pr');expect(text).not.toMatch(/9999|発売|在庫|素材|ポリエステル/);
 await expect(page.locator('#lovelyAiPanel')).toHaveCount(0);
 await page.locator('[data-lovely-image="0"]').check();await expect(page.locator('#lovelyPhotoCount')).toContainText('1枚準備済み');
 await page.locator('#lovelyConfirmed').check();await page.locator('#lovelyPostShare').click();
 const shared=await page.evaluate(()=>window.sharedDraft);expect(shared.text).toBe(text);expect(shared.files).toEqual([{name:'product-1.png',type:'image/png'}]);
 await page.locator('#lovelyShare').click();expect((await page.evaluate(()=>window.sharedDraft)).text).toContain('Sanrio fan info向け');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('写真を選ばずに本文と紹介リンクを共有できる',async({page})=>{
 await setup(page);
 const text=await page.locator('#lovelyPostText').inputValue();
 await page.locator('#lovelyConfirmed').check();await page.locator('#lovelyPostShare').click();
 const shared=await page.evaluate(()=>window.sharedDraft);expect(shared.text).toBe(text);expect(shared.text).toContain(link);expect(shared.files).toEqual([]);
 await expect(page.locator('#lovelyPostStatus')).toContainText('本文を確認');
});

test('商品AIはボタンで生成し、素材を送らずリンクを保持して写真と共有する',async({page})=>{
 await setup(page);let calls=0;
 const generated='🎀💖 ウサハナのコスメポーチ ✨\n💖 三角マチ付き。サイズは約200×130×55mm\n\n楽天：'+link+'\n\n#サンリオ #pr';
 await page.route('**/news.php?**',async route=>{
  const action=new URL(route.request().url()).searchParams.get('action');
  if(action!=='product-groq-draft')return route.fulfill({json:{ok:true,items:[]}});
  calls++;const input=route.request().postDataJSON();expect(input.mode).toBe('product');expect(input.text).not.toMatch(/素材|ポリエステル|9999|在庫/);expect(input.text).toContain('約200×130×55mm');expect(input.links).toEqual([{kind:'rakuten',url:link}]);
  return route.fulfill({json:{ok:true,configured:true,generation:'verified-rewrite',text:generated}});
 });
 expect(calls).toBe(0);await expect(page.locator('#lovelyConfirmed')).not.toBeChecked();await page.locator('#lovelyPostAi').click();await expect(page.locator('#lovelyPostText')).toHaveValue(generated);await expect(page.locator('#lovelyPostAiStatus')).toContainText('AI生成済み');await expect(page.locator('#lovelyConfirmed')).not.toBeChecked();
 await page.locator('[data-lovely-image="0"]').check();await expect(page.locator('#lovelyPhotoCount')).toContainText('1枚準備済み');await page.locator('#lovelyConfirmed').check();await page.locator('#lovelyPostShare').click();expect((await page.evaluate(()=>window.sharedDraft)).text).toBe(generated);
 await page.reload();await page.getByRole('tab',{name:'新着商品',exact:true}).click();await expect(page.locator('#lovelyPostText')).toHaveValue(generated);
});

test('商品AI待機中の編集とリンク変更を保護し、失敗しても本文を残す',async({page})=>{
 await setup(page);let release,calls=0;
 await page.route('**/news.php?**',async route=>{
  if(new URL(route.request().url()).searchParams.get('action')!=='product-groq-draft')return route.fulfill({json:{ok:true,items:[]}});
  calls++;if(calls===1){await new Promise(resolve=>release=resolve);return route.fulfill({json:{ok:true,configured:true,generation:'verified-rewrite',text:'🎀 商品紹介\n楽天：'+link+'\n#pr'}});}
  return route.fulfill({status:429,json:{ok:false,error:'Groqの利用上限です（429）。'}});
 });
 await page.locator('#lovelyConfirmed').check();await page.locator('#lovelyPostAi').click();await expect.poll(()=>calls).toBe(1);await expect(page.locator('#lovelyPostAi')).toBeDisabled();
 await page.locator('#lovelyPostText').fill('手で編集した紹介文');await expect(page.locator('#lovelyLinkTools')).toHaveAttribute('open','');await page.locator('#lovelyRakuten').fill('https://a.r10.to/hNEW123');release();await expect(page.locator('#lovelyPostAiStatus')).toContainText('編集中');await expect(page.locator('#lovelyPostText')).toHaveValue('手で編集した紹介文');
 await page.locator('#lovelyConfirmed').check();await page.locator('#lovelyPostAi').click();await expect(page.locator('#lovelyPostAiStatus')).toContainText('429');await expect(page.locator('#lovelyPostText')).toHaveValue('手で編集した紹介文');await expect(page.locator('#lovelyPostAi')).toBeEnabled();
});
test('手直しした文章を保持し、リンク変更後は作り直してから共有する',async({page})=>{
 await setup(page);const draft=page.locator('#lovelyPostText');
 const manual='🎀 私の紹介文 ✨\n'+link+'\n#サンリオ #pr';await draft.fill(manual);
 await expect(page.locator('#lovelyLinkTools')).toHaveAttribute('open','');await page.locator('#lovelyRakuten').fill('https://a.r10.to/hNEW123');
 await expect(draft).toHaveValue(manual);await page.locator('#lovelyConfirmed').check();await page.locator('#lovelyPostShare').click();
 await expect(page.locator('#lovelyPostStatus')).toContainText('作り直す');expect(await page.evaluate(()=>window.sharedDraft)).toBeUndefined();
 await page.locator('#lovelyPostReset').click();await expect(draft).toHaveValue(/hNEW123/);await expect(page.locator('#lovelyConfirmed')).not.toBeChecked();
 const saved=await draft.inputValue();await draft.fill(saved.replace('🎀','💖'));await page.reload();await page.getByRole('tab',{name:'新着商品',exact:true}).click();await expect(draft).toHaveValue(saved.replace('🎀','💖'));
});

test('Amazon短縮リンクと紹介ID付き検索URLを原文のままAIへ渡し、再読込後も保持する',async({page})=>{
 await setup(page);await expect(page.locator('#lovelyLinkTools')).toHaveAttribute('open','');const calls=[];
 await page.route('**/news.php?**',r=>{
  if(new URL(r.request().url()).searchParams.get('action')!=='product-groq-draft')return r.fulfill({json:{ok:true,items:[]}});
  const input=r.request().postDataJSON();calls.push(input.links);
  return r.fulfill({json:{ok:true,configured:true,generation:'verified-rewrite',text:'🎀 ウサハナのコスメポーチ ✨\n'+input.links.map(l=>l.url).join('\n')+'\n#pr'}});
 });
 const urls=['https://link.amazon/B00Yq3m5X','https://amzn.asia/d/example','https://a.co/d/example','https://www.amazon.co.jp/s?k=TOPTOY%20%E3%82%B5%E3%83%B3%E3%83%AA%E3%82%AA&tag=original-22'];
 for(const url of urls){await page.locator('#lovelyAmazon').fill(url);await page.locator('#lovelyPostAi').click();await expect(page.locator('#lovelyPostAiStatus')).toContainText('AI生成済み');await expect(page.locator('#lovelyPostText')).toHaveValue(new RegExp(url.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));expect(calls.at(-1)).toEqual([{kind:'amazon',url},{kind:'rakuten',url:link}]);}
 const saved=await page.locator('#lovelyPostText').inputValue();await page.reload();await page.getByRole('tab',{name:'新着商品',exact:true}).click();await expect(page.locator('#lovelyPostText')).toHaveValue(saved);await expect(page.locator('#lovelyAmazon')).toHaveValue(urls.at(-1));
});
test('Amazonを装ったドメインや認証情報付きURLは拒否し、編集本文を保持する',async({page})=>{
 await setup(page);await expect(page.locator('#lovelyLinkTools')).toHaveAttribute('open','');await page.locator('#lovelyPostText').fill('手動で編集した本文');let calls=0;
 await page.route('**/news.php?**',r=>{if(new URL(r.request().url()).searchParams.get('action')==='product-groq-draft')calls++;return r.fulfill({json:{ok:true,items:[]}});});
 for(const url of ['https://link.amazon.evil.test/B00Yq3m5X','https://user:pass@link.amazon/B00Yq3m5X','https://www.amazon.co.jp/s?k=kitty']){await page.locator('#lovelyAmazon').fill(url);await page.locator('#lovelyPostAi').click();await expect(page.locator('#lovelyPostAiStatus')).toContainText('リンク');await expect(page.locator('#lovelyPostText')).toHaveValue('手動で編集した本文');}
 expect(calls).toBe(0);
});

for(const [button,mark] of [['lovelyDone','used'],['lovelySkip','skip']]){
 test(`新着商品の ${mark} は端末の保存容量が上限でも再読み込み後に残る`,async({page})=>{
  await page.addInitScript(()=>{
   const setItem=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
    if(key==='sphLovelyDiscoveryV1'&&sessionStorage.getItem('block-discovery-writes'))throw new DOMException('Storage is full','QuotaExceededError');
    return setItem.call(this,key,value);
   };
  });
  await setup(page);
  await page.evaluate(()=>sessionStorage.setItem('block-discovery-writes','1'));
  await page.locator('#'+button).click();
  await expect(page.locator('#lovelyEditor')).toBeHidden();
  await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveCount(0);
  await page.reload();
  await page.getByRole('tab',{name:'新着商品',exact:true}).click();
  await expect.poll(()=>page.evaluate(async url=>(await lovelyWatch.backupState()).hidden[url],item.url)).toBe(mark);
  await expect(page.locator('#lovelyRefresh')).toBeEnabled();
  await expect(page.locator('#lovelyEditor')).toBeHidden();
  await expect(page.locator('#lovelyList [data-lovely-select]')).toHaveCount(0);
  if(mark==='used'){
   await page.locator('#lovelyFilter').selectOption('used');
   await expect(page.locator('#lovelyList')).toContainText(item.title);
  }
 });
}

test('AIの3案は一度の生成で切り替え、写真は任意で1枚、手直しと紹介リンクを保持',async({page})=>{
 await setup(page);let calls=0;let payload;
 const body=['🎀 ウサハナ コスメポーチ','💖 ウサハナのコスメポーチをチェック','✨ ウサハナのポーチが可愛い'];
 await page.route('**/news.php?**',r=>{
  if(new URL(r.request().url()).searchParams.get('action')!=='product-groq-draft')return r.fulfill({json:{ok:true,items:[]}});
  calls++;payload=r.request().postDataJSON();
  return r.fulfill({json:{ok:true,configured:true,generation:'verified-rewrite',text:body[0]+'\n楽天：'+link+'\n#pr',drafts:body.map(t=>({text:t+'\n楽天：'+link+'\n#pr'})),photoStatus:'used',photoObservation:'白い柄',callsToday:3}});
 });
 await page.locator('[data-lovely-image="0"]').check();await expect(page.locator('#lovelyPhotoCount')).toContainText('1枚準備済み');
 await page.locator('#lovelyAiPhoto').check();
 await page.locator('#lovelyPostAi').click();
 await expect(page.locator('#lovelyPostAiStatus')).toContainText('AI生成済み');await expect(page.locator('#lovelyAiChoices')).toBeVisible();
 expect(calls).toBe(1);expect(payload.variantCount).toBe(3);expect(payload.photo).toMatch(/^data:image\/jpeg;base64,/);
 await expect(page.locator('#lovelyAiPhotoRead')).toContainText('要目視確認');
 await page.locator('#lovelyAiChoices [data-ai-choice="1"]').click();await expect(page.locator('#lovelyPostText')).toHaveValue(new RegExp(body[1]));
 await page.locator('#lovelyPostText').fill('手で調整した投稿\n'+link+'\n#pr');
 await page.locator('#lovelyAiChoices [data-ai-choice="2"]').click();
 await page.locator('#lovelyAiChoices [data-ai-choice="1"]').click();await expect(page.locator('#lovelyPostText')).toHaveValue('手で調整した投稿\n'+link+'\n#pr');
 expect(calls).toBe(1);
 await page.reload();await page.getByRole('tab',{name:'新着商品',exact:true}).click();await page.locator('#lovelyList button').click();
 await expect(page.locator('#lovelyPostText')).toHaveValue('手で調整した投稿\n'+link+'\n#pr');
 await expect(page.locator('#lovelyAiChoices')).toBeVisible();
});

test('根拠照合を通過した2案だけを残し、種類・リンク・手直しを保存する',async({page})=>{
 await setup(page);
 const body=['🎀 ウサハナのコスメポーチ','✨ ウサハナ好きさん、コスメポーチも可愛いですね'];
 await page.route('**/news.php?**',r=>{
  if(new URL(r.request().url()).searchParams.get('action')!=='product-groq-draft')return r.fulfill({json:{ok:true,items:[]}});
  return r.fulfill({json:{ok:true,configured:true,generation:'verified-rewrite',reliability:'evidence-id-v1',drafts:[{slot:0,text:body[0]+'\n楽天：'+link+'\n#pr'},{slot:2,text:body[1]+'\n楽天：'+link+'\n#pr'}]}});
 });
 await page.locator('#lovelyPostAi').click();
 await expect(page.locator('#lovelyPostAiStatus')).toContainText('照合を通過した2案');
 await expect(page.locator('#lovelyAiChoices')).toBeVisible();
 await expect(page.locator('#lovelyAiChoices [data-ai-choice="1"]')).toHaveText('可愛い');
 await expect(page.locator('#lovelyAiChoices [data-ai-choice="2"]')).toBeHidden();
 await page.locator('#lovelyAiChoices [data-ai-choice="1"]').click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(body[1]+'\n楽天：'+link+'\n#pr');
 await page.locator('#lovelyPostText').fill('手動で調整\n'+link+'\n#pr');
 await page.locator('#lovelyAiChoices [data-ai-choice="0"]').click();
 await page.locator('#lovelyAiChoices [data-ai-choice="1"]').click();
 await expect(page.locator('#lovelyPostText')).toHaveValue('手動で調整\n'+link+'\n#pr');
});

test('かんたん投稿準備 keeps the same draft, selection and exact links through share and switching layout',async({page})=>{
 await setup(page);await page.setViewportSize({width:320,height:740});
 await page.locator('#lovelyEditorQuickToggle').click();const compact=page.locator('#lovelyEditorQuickPanel');await expect(compact).toBeVisible();
 await expect(compact.locator('#lovelyPostText')).toHaveCount(1);await expect(compact.locator('#lovelyPostShare')).toBeVisible();
 const draft='🎀 手動編集の紹介文\n楽天：'+link+'\n#pr';await compact.locator('#lovelyPostText').fill(draft);
 await compact.getByRole('button',{name:'写真を確認・変更'}).click();await page.locator('[data-lovely-image="0"]').check();await expect(page.locator('#lovelyPhotoCount')).toContainText('1枚準備済み');
 await expect(compact.locator('.sph-quick-info')).toContainText('1枚');await expect(compact.locator('.sph-quick-info')).toContainText('楽天設定済み');
 await compact.locator('#lovelyConfirmed').check();await compact.locator('#lovelyPostShare').click();expect(await page.evaluate(()=>window.sharedDraft)).toMatchObject({text:draft,files:[{name:'product-1.png'}]});
 await page.locator('#lovelyEditorQuickToggle').click();await expect(compact).toBeHidden();await expect(page.locator('#lovelyPostText')).toHaveValue(draft);await expect(page.locator('[data-lovely-image="0"]')).toBeChecked();
 await expect(page.locator('#lovelyRakuten')).toHaveValue(link);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
