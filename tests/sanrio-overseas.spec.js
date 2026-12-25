const {test,expect}=require('@playwright/test');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGP43zHzPwgzwBgAcEwMfWyXKDkAAAAASUVORK5CYII=','base64');
const pic='https://www.easycard.com.tw/_upload/images/test.jpg';
const fixture=(id,source,region,url,title,more={})=>({identity:source+':'+id.repeat(24),sourceId:source,region,url,title,originalTitle:title+' Sanrio',source:'公式 '+source,kind:'goods',date:'2026-12-25',dateFacts:{},firstSeen:'2026-12-25',details:[],images:[],verification:'official',...more});
const tw=fixture('a','easycard','TW','https://www.easycard.com.tw/museum','台湾 クロミカード',{images:[pic],dateFacts:{release:'2026-12-26'},details:['掲載価格：NT$498']});
const kr=fixture('b','tmoney','KR','https://www.tmoney.co.kr/aeb/cmnctn/news/readNewsView.dev?bdSeqNo=4510','韓国 T-money',{dateFacts:{booking_deadline:'2026-12-16',pickup:'2026-12-31'}});
const cn=fixture('c','cn_weibo','CN','https://www.sina.cn/news/detail/123.html','中国 ハローキティ');
const hk=fixture('d','hk711','HK','https://www.7-eleven.com.hk/zh/Promotions/collectible-programme','香港 サンリオイベント',{kind:'event',dateFacts:{event_start:'2026-12-01',event_end:'2027-01-01'}});
const stale=fixture('e','huashan','TW','https://www.huashan1914.com/exhibition/old','終了済みイベント',{kind:'event',dateFacts:{event_end:'2026-12-20'}});
const bad={...cn,identity:'cn_weibo:'+('f'.repeat(24)),url:'https://evil.example/product',title:'偽物'};
const data={schema:1,fetchedAt:'2026-12-25T23:00:00Z',items:[tw,kr,cn,hk,stale,bad],sources:[{id:'easycard',name:'悠遊カード',region:'TW',url:tw.url,state:'ok',count:1},{id:'tmoney',name:'T-money',region:'KR',url:kr.url,state:'failed',count:0},{id:'cn_weibo',name:'公式Weibo',region:'CN',url:'https://www.sina.cn/media/1797901553',state:'ok',count:1},{id:'hk711',name:'香港7-ELEVEN',region:'HK',url:hk.url,state:'manual',count:1}]};
async function setup(page,fallback=false){
 let post=0,ai=0,proxy=0;
 await page.clock.setFixedTime(new Date('2026-12-25T23:20:00Z'));
 await page.addInitScript(({fallback})=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');
  if(fallback){const orig=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='sphSanrioOverseasV1')throw new DOMException('Quota full','QuotaExceededError');return orig.call(this,k,v);};}
  window.shared=[];Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
  Object.defineProperty(navigator,'share',{configurable:true,value:async p=>window.shared.push({text:p.text,files:p.files?.map(f=>f.name)})});
 },{fallback});
 for(const key of ['api2580','archive-media-batch','news'])await page.route('**/'+key+'.php?**',r=>r.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}}));
 await page.route('**/data/sanrio-overseas.json',r=>r.fulfill({json:data}));
 await page.route('**/sanrio-overseas/overseas.json',r=>r.fulfill({json:data}));
 await page.route(pic,r=>r.fulfill({status:403,body:''}));
 await page.route('**/sanrio-overseas-photo.php?**',r=>{proxy++;return r.fulfill({contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization'},body:png});});
 page.on('request',r=>{if(/api\.(x|twitter)\.com/.test(r.url()))post++;if(/openai|action=ai/.test(r.url()))ai++;});
 await page.goto('/');await page.getByRole('tab',{name:'海外情報',exact:true}).click();
 await expect(page.locator('#soList')).toContainText(tw.title);
 return ()=>({post,ai,proxy});
}
test('海外タブは2番目、地域・終了前・公式のみ、既存タブと独立',async({page})=>{
 const calls=await setup(page);
 await expect(page.locator('.candidate-tabs [role=tab]').nth(1)).toHaveAttribute('id','homeSanrioOverseasTab');
 await expect(page.locator('#soList .so-row')).toHaveCount(4);
 await expect(page.locator('#soList')).not.toContainText('偽物');
 await page.locator('[data-so-region=KR]').click();await expect(page.locator('#soList .so-row')).toHaveCount(1);
 await expect(page.locator('#soSourceSummary')).toContainText('要確認 1');
 await page.locator('[data-so-kind=booking]').click();await expect(page.locator('#soList .so-row')).toHaveCount(1);await page.locator('[data-so-kind=all]').click();
 await page.locator('[data-so-region=TW]').click();await page.locator('[data-so-state=all]').click();await expect(page.locator('#soList .so-row')).toHaveCount(2);
 for(const width of [320,390]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 await page.locator('#accountOta').click();await expect(page.locator('#sanrioOverseasPanel')).toBeHidden();
 await page.locator('#accountSanrio').click();await expect(page.locator('#sanrioOverseasPanel')).toBeVisible();
 expect(calls().post).toBe(0);expect(calls().ai).toBe(0);
});
test('公式写真の選択、本人のアフィリンクだけ、下書きと投稿記録の復元',async({page})=>{
 const calls=await setup(page,true);
 await page.locator('#soList article').filter({hasText:tw.title}).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#soText')).toHaveValue(/海外グッズ情報｜台湾/);
 await page.locator('#soPhotos input').check();await expect(page.locator('#soPhotoStatus')).toContainText('1枚準備済み');
 await expect(page.locator('#soShare')).toBeDisabled();await page.locator('#soPermission').check();await expect(page.locator('#soShare')).toBeEnabled();
 await page.locator('#soShare').click();expect(await page.evaluate(()=>window.shared.length)).toBe(1);expect(calls().proxy).toBeGreaterThan(0);
 await page.locator('#soAffiliate summary').click();await page.locator('#soAmazon').fill('https://link.amazon/B0example');await page.locator('#soRakuten').fill('https://a.r10.to/example');
 await page.locator('#soMatched').check();await page.locator('#soLinkInsert').click();await expect(page.locator('#soText')).toHaveValue(/#サンリオ #pr$/);
 await page.locator('#soText').fill('編集済みの投稿文 #pr');
 await expect(page.locator('#soSaveStatus')).toContainText('保存済み');await page.locator('#soBack').click();await page.reload();await page.getByRole('tab',{name:'海外情報',exact:true}).click();
 await page.locator('#soList article').filter({hasText:tw.title}).getByRole('button',{name:'続きから'}).click();
 await expect(page.locator('#soText')).toHaveValue('編集済みの投稿文 #pr');await expect(page.locator('#soPhotos input')).toBeChecked();
 await page.locator('#soMarkDone').click();await expect(page.locator('#soList')).not.toContainText(tw.title);
 await page.locator('#soUndo').click();await expect(page.locator('#soList')).toContainText(tw.title);
 expect(calls().post).toBe(0);expect(calls().ai).toBe(0);
});
