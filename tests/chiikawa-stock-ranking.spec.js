const {test,expect}=require('@playwright/test');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAAF0lEQVR4nGP8f+A0AyHARFDFqKIBUAQAeUACoqVWA9wAAAAASUVORK5CYII=','base64');
const stamp=()=>Math.floor(Date.now()/1000);
const make=(code,title,shop='casmin',maker='スケーター')=>({code:shop+':'+code,title,url:`https://item.rakuten.co.jp/${shop}/${code}/`,affiliate:'https://hb.afl.rakuten.co.jp/hgc/test-link123/?pc='+encodeURIComponent(`https://item.rakuten.co.jp/${shop}/${code}/`),image:`https://thumbnail.image.rakuten.co.jp/@0_mall/${shop}/cabinet/${code}.jpg?_ex=128x128`,shop:maker+' 楽天市場店',maker,price:880,inStock:true});
async function setup(page,rows,history=[],check=()=>({status:'unknown'})){
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const writes=[],calls=[];
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/otaota.php?**',r=>r.fulfill({json:{ok:true,items:[],failed:[]}}));
 await page.route('**/chiikawa-collect.php?source=feeds',r=>r.fulfill({json:{ok:true,feeds:{}}}));
 await page.route('**/chiikawa-collect.php?source=today',r=>r.fulfill({json:{ok:true,asOf:day,candidates:[]}}));
 await page.route('**/chiikawa-collect.php?source=history',r=>{if(r.request().method()==='POST'){writes.push(...r.request().postDataJSON());return r.fulfill({json:{ok:true,stored:writes.length}})}return r.fulfill({json:{ok:true,entries:history}})});
 await page.route('**/product-flow.php?**',r=>{const a=new URL(r.request().url()).searchParams.get('action');if(a==='image')return r.fulfill({body:png,contentType:'image/png'});if(a==='chiikawa-stock-check'){const {url}=r.request().postDataJSON();calls.push(url);return r.fulfill({json:{ok:true,url,checkedAt:stamp(),...check(url)}})}if(a==='chiikawa-stock')return r.fulfill({json:{ok:true,checkedAt:stamp(),items:rows.filter(x=>x.code.startsWith(r.request().postDataJSON().shop+':'))}});return r.fulfill({json:{ok:true,items:[]}})});
 await page.route('**/amazon-creators.php?**',r=>r.fulfill({json:{ok:true,checkedAt:stamp(),items:[],partnerTag:'test-22'}}));
 await page.route('https://thumbnail.image.rakuten.co.jp/**',r=>r.fulfill({body:png,contentType:'image/png'}));
 await page.route('https://image.rakuten.co.jp/**',r=>r.fulfill({body:png,contentType:'image/png'}));
 await page.goto('/');await page.locator('#accountOta').click();await page.locator('#otaTodayTab').click();await page.locator('[data-ota-today-mode=affiliate]').click();return {writes,calls};
}

test('exact post CTR and adequately sampled category/character data outrank price, unknown stock and weak evidence never claimed',async({page})=>{
 const exact=make('exact','ちいかわ うさぎ リップクリーム'),category=make('category','ちいかわ ハチワレ タオル'),weak=make('weak','ちいかわ モモンガ バッグ'),cheap=make('cheap','ちいかわ 弁当箱'),unknown={...make('unknown','ちいかわ ラッコ マグカップ'),inStock:false};
 exact.price=2980;category.price=2200;weak.price=880;cheap.price=605;
 const posts={
  '123456789':{tags:[],products:['rakuten:/casmin/exact'],views:1000,clicks:160,likes:50},
  '123456790':{tags:[],products:['rakuten:/casmin/exact'],views:10000,clicks:null,likes:1},
  '123456791':{tags:['キャラ｜ハチワレ'],products:['rakuten:/casmin/other1'],views:400,clicks:30,likes:4},
  '123456792':{tags:['キャラ｜ハチワレ'],products:[],views:400,clicks:30,likes:4},
  '123456793':{tags:['キャラ｜ハチワレ'],products:[],views:400,clicks:30,likes:4},
  '123456794':{tags:['キャラ｜モモンガ'],products:[],views:100000,clicks:90000,likes:2000}
 };
 await page.addInitScript(posts=>localStorage.setItem('chiPerformanceV1',JSON.stringify(posts)),posts);
 await setup(page,[cheap,weak,category,unknown,exact]);
 const cards=page.locator('#otaTodayList .chi-evergreen-row');await expect(cards).toHaveCount(4);
 await expect(cards.nth(0)).toContainText('リップクリーム');
 await expect(cards.nth(0).locator('.chi-stock-reason')).toContainText('同一リンクを含む投稿 160クリック・CTR 16.00%（1件）');
 await expect(cards.nth(1)).toContainText('ハチワレ タオル');
 await expect(cards.nth(1).locator('.chi-stock-reason')).toContainText('ハチワレの過去投稿 3件・CTR 7.50%');
 await expect(cards.filter({hasText:'モモンガ'}).locator('.chi-stock-reason')).toContainText('反応実績は未評価');
 await expect(cards.filter({hasText:'モモンガ'}).locator('.chi-stock-reason')).not.toContainText('90.00%');
 await expect(cards.filter({hasText:'ラッコ マグカップ'})).toHaveCount(0);
 await expect(cards.filter({hasText:'弁当箱'}).locator('.chi-stock-reason')).toContainText('1,000円以下');
 await cards.nth(0).getByRole('button',{name:'投稿準備'}).click();await expect(page.locator('#otaRakuten')).toHaveValue(exact.affiliate);
});

test('restock remains first even above a strong click score and five-card deck includes diverse categories',async({page})=>{
 const time=Date.now()-300000,restock=make('restock','ちいかわ ラッコ タオル'),high=make('high','ちいかわ うさぎ リップクリーム');
 const rows=[restock,high,...Array.from({length:6},(_,i)=>make('lip'+i,'ちいかわ リップクリーム '+i)),make('pen','ちいかわ ハチワレ ペン','cocobeaumo','粧美堂'),make('cable','ちいかわ モモンガ 充電ケーブル','gourmandise','グルマンディーズ')];
 const history=[{id:restock.url+'#sph-stock-wait',kind:'stock-wait',keys:['stock-wait:'+restock.url],state:'skip',time,item:{url:restock.url,title:restock.title,source:'楽天',otaTopic:'chiikawa',ideaShop:true,manual:true,evergreen:{provider:'rakuten',maker:restock.maker,shop:restock.shop,image:restock.image}}}];
 await page.addInitScript(()=>localStorage.setItem('chiPerformanceV1',JSON.stringify({'123456789':{tags:[],products:['rakuten:/casmin/high'],views:1000,clicks:150,likes:25}})));
 await setup(page,rows,history);
 const cards=page.locator('#otaTodayList .chi-evergreen-row');await expect(cards).toHaveCount(5);await expect(cards.nth(0)).toContainText('再入荷・在庫確認済み');await expect(cards.nth(1)).toContainText('うさぎ リップクリーム');
 await expect(cards.filter({hasText:'ハチワレ ペン'})).toHaveCount(1);await expect(cards.filter({hasText:'充電ケーブル'})).toHaveCount(1);
 await page.locator('#chiEvergreenNext').click();await expect(cards).toHaveCount(10);
});

test('thumbnail is not called high quality; actual decoded original size is only shown after opening product',async({page})=>{
 const item=make('resolution','ちいかわ うさぎ リップクリーム');
 await setup(page,[item]);
 const card=page.locator('#otaTodayList .chi-evergreen-row');await expect(card).toHaveCount(1);await expect(card.locator('.chi-stock-reason')).not.toContainText('元画像');
 await card.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#otaPhotoStatus')).toContainText('12×12px',{timeout:15000});
 await page.locator('#otaBack').click();
 await expect(card.locator('.chi-stock-reason')).toContainText('元画像 12×12px（小さめ）');
});
