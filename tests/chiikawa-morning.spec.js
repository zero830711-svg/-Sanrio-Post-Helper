const {test,expect}=require('@playwright/test');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAAF0lEQVR4nGP8f+A0AyHARFDFqKIBUAQAeUACoqVWA9wAAAAASUVORK5CYII=','base64');
const now=()=>Math.floor(Date.now()/1000);
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
const make=(code,title)=>({code:'casmin:'+code,title,url:'https://item.rakuten.co.jp/casmin/'+code+'/',affiliate:'https://hb.afl.rakuten.co.jp/hgc/test-link/?pc='+encodeURIComponent('https://item.rakuten.co.jp/casmin/'+code+'/'),image:'https://image.rakuten.co.jp/casmin/cabinet/'+code+'.jpg',shop:'公式 楽天市場店',maker:'スケーター',price:880,inStock:true});
const prepare=(item)=>({kind:'stock',provider:'rakuten',url:item.url,title:item.title,image:item.image,affiliate:item.affiliate,price:item.price,checkedAt:now(),width:900,height:900,generation:'ai',drafts:['🎀【'+item.title+'】🎀\n推しの小物をチェック💖\n#ちいかわ','💖 '+item.title+'\n#ちいかわ','✨ '+item.title+'\n#ちいかわ']});
async function setup(page,live,morning,history=[],existing={}){
 await page.addInitScript(({existing})=>{localStorage.setItem('sanrioCloudSyncKey','test-key');localStorage.setItem('otaotaNewsV1',JSON.stringify(existing));},{existing});
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-morning.php',r=>r.fulfill({json:{ok:true,asOf:day(),preparedAt:now(),items:morning}}));
 await page.route('**/chiikawa-collect.php?**',r=>r.fulfill({json:{ok:true,asOf:day(),candidates:[],feeds:{},entries:history}}));
 await page.route('**/product-flow.php?**',r=>r.request().url().includes('action=image')?r.fulfill({body:png,contentType:'image/png'}):r.fulfill({json:{ok:true,checkedAt:now(),items:r.request().url().includes('action=chiikawa-stock')&&r.request().postDataJSON().shop==='casmin'?live:[]}}));
 await page.route('**/amazon-creators.php?**',r=>r.fulfill({json:{ok:true,checkedAt:now(),items:[],partnerTag:'test-22'}}));
 await page.route('https://image.rakuten.co.jp/**',r=>r.fulfill({body:png,contentType:'image/png'}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();
}
test('ready section uses fresh exact stock and existing affiliate, opens cached text without generation, no duplicated candidate',async({page})=>{
 const item=make('ready','ちいかわ リップクリーム'),other=make('other','ちいかわ 弁当箱');
 await setup(page,[item,other],[prepare(item)]);
 await expect(page.locator('#chiMorningDeck')).toBeVisible();
 await expect(page.locator('.chi-morning-row')).toHaveCount(1);
 await expect(page.locator('.chi-evergreen-row')).toHaveCount(0);
 await page.locator('#chiMorningDeck').getByRole('button',{name:'準備済み'}).click();
 await expect(page.locator('#otaText')).toHaveValue(/推しの小物をチェック/);
 await expect(page.locator('#otaRakuten')).toHaveValue(item.affiliate);
 await expect(page.locator('#otaOfficialAiPreview')).toBeVisible();
 await expect(page.locator('#otaImages img')).toHaveCount(1);
});
test('posted, changed price, missing stock and saved drafts excluded from prepared deck',async({page})=>{
 const done=make('done','ちいかわ ノート'),changed=make('changed','ちいかわ リップクリーム'),missing=make('missing','ちいかわ ハンカチ'),draft=make('draft','ちいかわ カップ'),ok=make('ok','ちいかわ マスコット');
 await setup(page,[done,{...changed,price:980},draft,ok],[done,changed,missing,draft,ok].map(prepare),[{id:done.url,keys:['url:'+done.url],state:'done',time:Date.now()-1000,item:{url:done.url,title:done.title}}],{[draft.url]:{item:{url:draft.url,title:draft.title,source:'楽天',manual:true,ideaShop:true},text:'私の下書き',rakuten:draft.affiliate,touchedAt:Date.now()}});
 await expect(page.locator('.chi-morning-row')).toHaveCount(1);
 await expect(page.locator('#chiMorningDeck')).toContainText('ちいかわ マスコット');
 await expect(page.locator('#chiMorningDeck')).not.toContainText('ちいかわ ノート');
 await expect(page.locator('#chiMorningDeck')).not.toContainText('ちいかわ リップクリーム');
});
