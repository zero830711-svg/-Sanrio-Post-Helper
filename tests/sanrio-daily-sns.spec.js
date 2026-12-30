const {test,expect}=require('@playwright/test');
const product='https://item.rakuten.co.jp/sanrio/kitty/';
const blog='https://sanrio-fan.site/sf-daily-product-0123456789abcdef0123/';
const affiliate='https://hb.afl.rakuten.co.jp/hgc/12345678.12345678.12345678.12345678/?pc='+encodeURIComponent(product);
const texts=['🎀 朝のキティ マスコット','💖 ハローキティのマスコット','✨ キティグッズの詳細'].map(t=>t+'\n\n🔎 ブログで詳細をチェック\n'+blog+'\n#サンリオ #pr');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
async function setup(page,options={}){
 const now=new Date().toISOString(),item={code:'sanrio:kitty',title:'ハローキティ マスコット',image:'https://image.rakuten.co.jp/sanrio/cabinet/kitty.jpg',images:['https://image.rakuten.co.jp/sanrio/cabinet/kitty.jpg'],affiliate,url:product,price:1200,shopLabel:'楽天公式店',checkedAt:now,specs:{サイズ:'約10cm'},blogUrl:blog,snsPreparation:{generation:options.fallback?'safe-fallback':'verified-ai',blogUrl:blog,drafts:texts.map(text=>({text}))}};
 if(options.invalid)item.snsPreparation.drafts[0].text+='\nhttps://a.r10.to/wrong';
 await page.route('**/daily-pipeline.php?**',r=>r.fulfill({json:{ok:true,items:[item],checkedAt:now,day:now.slice(0,10),publishedCount:1}}));
 await page.route('**/daily-pipeline.php',r=>r.fulfill({json:{ok:true,items:[item],checkedAt:now,day:now.slice(0,10),publishedCount:1}}));
 await page.route('**/product-flow.php?**',r=>{
  const action=new URL(r.request().url()).searchParams.get('action');
  if(action==='image')return r.fulfill({contentType:'image/png',body:png});
  return r.fulfill({json:{ok:true,entries:[],sources:[],sourceUpdatedAt:Math.floor(Date.now()/1000),rakutenConfigured:true,aiConfigured:true}});
 });
 let aiCalls=0;
 await page.route('**/news.php?**',r=>{if(new URL(r.request().url()).searchParams.get('action')==='product-groq-draft')aiCalls++;return r.fulfill({json:{ok:true,items:[]}})});
 await page.addInitScript(({blog,p,affiliate,options})=>{
   localStorage.setItem('sanrioCloudSyncKey','test-key');
   if(options.saved)localStorage.setItem('sphDailyBlogDraftV2:'+blog,JSON.stringify({url:p,ownRakuten:affiliate,postEdited:true,postText:'🎀 手動編集したブログ本文\n'+blog+'\n#pr',postLinks:JSON.stringify([blog])}));
   if(options.legacy)localStorage.setItem('sphLovelyDiscoveryV1',JSON.stringify({drafts:{[p]:{url:p,ownRakuten:affiliate,postEdited:true,postText:'🎀 元の手動編集\n'+affiliate+'\n#pr'}}}));
 },{blog,p:product,affiliate,options});
 await page.goto('/');await page.locator('#homeTodayTab').click();
 const shelf=page.locator('#todayDailyPipeline');
 await expect(shelf.getByRole('button',{name:'SNS投稿準備'})).toBeVisible();
 await shelf.getByRole('button',{name:'SNS投稿準備'}).click();
 await expect(page.locator('#todayDailyEditor #lovelyEditor')).toBeVisible();
 return ()=>aiCalls;
}
test('朝のAI3案は記事URLだけで即座に選択でき、AI再呼び出し不要',async({page})=>{
 const calls=await setup(page);
 await expect(page.locator('#lovelyPostText')).toHaveValue(texts[0]);
 await expect(page.locator('#lovelyAiChoices')).toBeVisible();
 await expect(page.locator('#lovelyRakuten')).toHaveValue(affiliate);
 await expect(page.locator('#lovelyPostAiStatus')).toContainText('朝のAI3案');
 await expect(page.locator('#lovelyPhotoCount')).toContainText('1枚準備済み');
 await page.locator('#lovelyAiChoices [data-ai-choice="1"]').click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(texts[1]);
 await page.locator('#lovelyAiChoices [data-ai-choice="2"]').click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(texts[2]);
 expect(calls()).toBe(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('AI失敗の簡易3案とユーザー編集の優先、再開後も本文維持',async({page})=>{
 const calls=await setup(page,{fallback:true});
 await expect(page.locator('#lovelyPostAiStatus')).toContainText('AI未取得');
 const text='🎀 手動優先\n'+blog+'\n#pr';
 await page.locator('#lovelyPostText').fill(text);await page.locator('#lovelyBack').click();
 await page.locator('#todayDailyPipeline').getByRole('button',{name:'SNS投稿準備'}).click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(text);
 expect(calls()).toBe(0);
});
for(const kind of ['saved','legacy','invalid'])test('朝の生成文は'+kind+'を破壊しない',async({page})=>{
 await setup(page,{[kind]:true});
 if(kind==='saved')await expect(page.locator('#lovelyPostText')).toHaveValue(/手動編集したブログ本文/);
 else if(kind==='legacy')await expect(page.locator('#lovelyPostText')).toHaveValue(/元の手動編集/);
 else await expect(page.locator('#lovelyPostText')).not.toHaveValue(/朝のキティ/);
 expect((await page.locator('#lovelyPostText').inputValue()).match(/https?:\/\/[^\s<>]+/g)).toEqual([blog]);
});
