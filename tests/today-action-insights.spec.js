const {test,expect}=require('@playwright/test'),path=require('node:path'),fs=require('node:fs');
async function prep(page,width=390){
 await page.setViewportSize({width,height:844});
 const js=fs.readFileSync(path.join(__dirname,'../today-action-insights.js'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../today-action-insights.css'),'utf8');
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-only'));
 await page.route('https://fixture.local/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="UTF-8"><meta name="viewport" content="width=device-width"><style>'+css+'</style><section id="todayHomePanel" data-feed="focus"><nav id="workQuick"></nav></section><section id="operationsPanel"><div class="opsContent"></div></section><script>'+js+'</script>'}));
 await page.goto('https://fixture.local/');
 await page.evaluate(()=>{window.clicked=[];const make=(id,available=true,productKeys=[])=>({id,title:'商品 '+id,reason:available?'在庫確認済み':'販売状況未確認',available,review:!available,photos:true,hasLink:true,character:'',productKeys,item:{title:'商品 '+id},open:()=>window.clicked.push(id)});window.sphActionInsights.setArchive([make('a',true,['asin:A']),make('b',true,['asin:B']),make('sold',false)]);window.sphActionInsights.setDaily([{id:'blog:https://sanrio-fan.site/sample/',title:'朝のブログ',reason:'投稿案準備済み',productKeys:['asin:A'],open:()=>window.clicked.push('blog')}]);});
 await page.locator('#todayPriorityActions > summary').click();
}
for(const width of [320,390,430])test('priority actions use existing editor and do not duplicate products at '+width,async({page})=>{
 await prep(page,width);
 const panel=page.locator('#todayPriorityActions');await expect(panel).toContainText('今日の優先行動（2件）');await expect(panel).toContainText('朝のブログ');await expect(panel).toContainText('商品 b');await expect(panel).not.toContainText('商品 a');await expect(panel).not.toContainText('商品 sold');
 await panel.getByRole('button',{name:'投稿準備'}).first().click();expect(await page.evaluate(()=>window.clicked)).toEqual(['blog']);
 const within=await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1);expect(within).toBeTruthy();
});
