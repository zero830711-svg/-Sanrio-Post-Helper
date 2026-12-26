const {test,expect}=require('@playwright/test');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGP43zHzPwgzwBgAcEwMfWyXKDkAAAAASUVORK5CYII=','base64');
const pic='https://www.easycard.com.tw/_upload/images/test.jpg';
const hkGood='https://www.7-eleven.com.hk/sites/default/files/hk-good.png',hkBad='https://www.7-eleven.com.hk/sites/default/files/hk-bad.png';
const fixture=(id,source,region,url,title,more={})=>({identity:source+':'+id.repeat(24),sourceId:source,region,url,title,originalTitle:title+' Sanrio',source:'公式 '+source,kind:'goods',date:'2026-12-25',dateFacts:{},firstSeen:'2026-12-25',details:[],images:[],verification:'official',...more});
const tw=fixture('a','easycard','TW','https://www.easycard.com.tw/museum','台湾 クロミカード',{images:[pic],dateFacts:{release:'2026-12-26'},details:['掲載価格：NT$498']});
const kr=fixture('b','tmoney','KR','https://www.tmoney.co.kr/aeb/cmnctn/news/readNewsView.dev?bdSeqNo=4510','韓国 T-money',{dateFacts:{booking_deadline:'2026-12-16',pickup:'2026-12-31'}});
const cn=fixture('c','cn_weibo','CN','https://www.sina.cn/news/detail/123.html','中国 ハローキティ',{details:['クレンジング関連コラボ','化粧水・乳液セット'],detailSources:[{url:'https://www.sina.cn/news/detail/456.html',label:'ブランド公式情報'},{url:'https://evil.example/fake',label:'不正なリンク'}]});
const hk=fixture('d','hk711','HK','https://www.7-eleven.com.hk/zh/Promotions/collectible-programme','香港 サンリオイベント',{kind:'event',images:[hkGood,hkBad],dateFacts:{event_start:'2026-12-01',event_end:'2027-01-01'}});
const stale=fixture('e','huashan','TW','https://www.huashan1914.com/exhibition/old','終了済みイベント',{kind:'event',dateFacts:{event_end:'2026-12-20'}});
const series1=fixture('1','easycard','TW',tw.url,'サンリオお友だち変装SuperCardデザイン悠遊カード-シナモロール',{images:[pic],dateFacts:{release:'2026-11-25'},details:['台湾掲載価格：NT$498']});
const series2=fixture('2','easycard','TW',tw.url,'サンリオお友だち変装SuperCardデザイン悠遊カード-ハローキティ',{images:[pic+'?v=2'],dateFacts:{release:'2026-11-25'},details:['台湾掲載価格：NT$498']});
const koreanListing=fixture('3','toytron','KR','https://www.toytronmall.co.kr/goods/goods_view.php?goodsNo=123','韓国 公式商品',{originalTitle:'마이멜로디',listing:true,date:'',images:['https://godomall.speedycdn.net/3389a8ce9a60e19be9e9c1359129582d/goods/123/image/a.jpg']});
const bad={...cn,identity:'cn_weibo:'+('f'.repeat(24)),url:'https://evil.example/product',title:'偽物'};
const data={schema:1,fetchedAt:'2026-12-25T23:00:00Z',items:[tw,kr,cn,hk,stale,bad,series1,series2,koreanListing],sources:[{id:'easycard',name:'悠遊カード',region:'TW',url:tw.url,state:'ok',count:1},{id:'tmoney',name:'T-money',region:'KR',url:kr.url,state:'failed',count:0},{id:'cn_weibo',name:'公式Weibo',region:'CN',url:'https://www.sina.cn/media/1797901553',state:'ok',count:1},{id:'hk711',name:'香港7-ELEVEN',region:'HK',url:hk.url,state:'manual',count:1}]};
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
 await page.route('https://www.easycard.com.tw/_upload/images/test.jpg*',r=>r.fulfill({status:403,body:''}));await page.route(hkBad,r=>r.fulfill({status:404,body:''}));await page.route(koreanListing.images[0],r=>r.fulfill({status:403,body:''}));
 await page.route('**/sanrio-overseas-photo.php?**',r=>{proxy++;if(new URL(r.request().url()).searchParams.get('image')===hkBad)return r.fulfill({status:502,body:''});return r.fulfill({contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization'},body:png});});
 page.on('request',r=>{if(/api\.(x|twitter)\.com/.test(r.url()))post++;if(/openai|action=ai/.test(r.url()))ai++;});
 await page.goto('/');await page.getByRole('tab',{name:'海外情報',exact:true}).click();
 await expect(page.locator('#soList')).toContainText(tw.title);
 return ()=>({post,ai,proxy});
}
test('海外タブは2番目、地域・終了前・公式のみ、既存タブと独立',async({page})=>{
 const calls=await setup(page);
 await expect(page.locator('.candidate-tabs [role=tab]').nth(1)).toHaveAttribute('id','homeSanrioOverseasTab');
 await expect(page.locator('#soList > .so-row')).toHaveCount(5);await expect(page.locator('#soList')).toContainText('終了予定 01/01');
 await expect(page.locator('#soList')).not.toContainText('偽物');
 await page.locator('[data-so-region=KR]').click();await expect(page.locator('#soList > .so-row')).toHaveCount(1);await expect(page.locator('#soList')).toContainText(koreanListing.title);await expect(page.locator('#soList')).not.toContainText(kr.title);
 await expect(page.locator('#soSourceSummary')).toContainText('要確認 1');
 await page.locator('#soFilters summary').click();await page.locator('[data-so-state=all]').click();await page.locator('[data-so-kind=booking]').click();await expect(page.locator('#soList > .so-row')).toHaveCount(1);await expect(page.locator('#soList')).toContainText('予約受付終了');await page.locator('[data-so-kind=all]').click();
 await page.locator('[data-so-region=TW]').click();await page.locator('[data-so-state=all]').click();await expect(page.locator('#soList > .so-row')).toHaveCount(3);
 for(const width of [320,390]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 await page.locator('#accountOta').click();await expect(page.locator('#sanrioOverseasPanel')).toBeHidden();
 await page.locator('#accountSanrio').click();await expect(page.locator('#sanrioOverseasPanel')).toBeVisible();
 expect(calls().post).toBe(0);expect(calls().ai).toBe(0);
});
test('公式写真の選択、本人のアフィリンクだけ、下書きと投稿記録の復元',async({page})=>{
 const calls=await setup(page,true);
 await page.locator('#soList article').filter({hasText:tw.title}).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#soText')).toHaveValue(/海外グッズ情報｜台湾/);
 await expect(page.locator('#soPhotoTotal')).toContainText('取得済み 1 / 掲載 1枚');await page.locator('#soPhotos input').check();await expect(page.locator('#soPhotoStatus')).toContainText('1枚準備済み');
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

test('香港公式画像の部分取得では白紙を選択せず、失敗を明示',async({page})=>{
 const calls=await setup(page);await page.locator('[data-so-region=HK]').click();await page.locator('#soList > .so-row').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#soPhotoTotal')).toContainText('取得済み 1 / 掲載 2枚（失敗 1枚）');
 await expect(page.locator('#soPhotos img')).toHaveCount(1);await expect(page.locator('#soPhotos input').nth(1)).toBeDisabled();
 await page.locator('#soChooseAll').click();await expect(page.locator('#soPhotos input').first()).toBeChecked();await expect(page.locator('#soPhotos input').nth(1)).not.toBeChecked();
 await expect(page.locator('#soPhotoStatus')).toContainText('1枚準備済み');expect(calls().proxy).toBeGreaterThan(1);
});
test('同日同価格の公式シリーズのみ集約、個別の下書きと投稿記録を保持',async({page})=>{
 await setup(page);await page.locator('[data-so-region=TW]').click();const group=page.locator('#soList > .so-row').filter({hasText:'個別商品を見る（2件）'});
 await expect(group).toHaveCount(1);await group.locator('summary').click();await expect(group.locator('.so-series article')).toHaveCount(2);
 await group.getByRole('button',{name:'まとめて投稿準備'}).click();await expect(page.locator('#soText')).toHaveValue(/シナモロール・ハローキティ/);await expect(page.locator('#soPhotoTotal')).toContainText('取得済み 2 / 掲載 2枚');await page.locator('#soChooseAll').click();await page.locator('[data-so-layout="2"]').click();await expect(page.locator('#soPrepared img')).toHaveCount(1);
 await expect(page.locator('#soPhotos .so-photo-order')).toHaveCount(2);await expect(page.locator('#soPreflight')).toContainText('完成画像');await expect(page.locator('#soPreflight')).toContainText('1枚');
 await page.locator('#soPrepared button').click();await expect(page.locator('#soImageDialog')).toBeVisible();await page.locator('#soImageClose').click();await expect(page.locator('#soImageDialog')).toBeHidden();
 await page.locator('#soText').fill('グループ下書き');await page.locator('#soBack').click();await page.reload();await page.getByRole('tab',{name:'海外情報',exact:true}).click();
 await page.locator('#soList > .so-row').filter({hasText:'個別商品を見る（2件）'}).getByRole('button',{name:'続きから'}).click();await expect(page.locator('#soText')).toHaveValue('グループ下書き');await page.locator('#soMarkDone').click();
 await expect(page.locator('#soList > .so-row').filter({hasText:series1.title})).toBeVisible();await expect(page.locator('#soList > .so-row').filter({hasText:series2.title})).toBeVisible();
});

test('無料文案は確認済み事実を使い、元記事リンク3方式と手動編集を保持',async({page})=>{
 const calls=await setup(page);await page.locator('[data-so-region=CN]').click();await page.locator('#soList > .so-row').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#soText')).toHaveValue(/クレンジング関連コラボ/);await expect(page.locator('#soText')).toHaveValue(/化粧水・乳液セット/);
 await expect(page.locator('#soText')).not.toHaveValue(/sina\.cn/);await expect(page.locator('#soReply')).toHaveValue('🔎 公式発表はこちら\n'+cn.url);
 await page.locator('#soEditor details').first().locator('summary').click();await expect(page.locator('#soDetailSources a')).toHaveCount(1);
 await page.locator('[data-so-jump=soLinkSection]').click();await page.locator('[data-so-source=body]').click();
 let body=await page.locator('#soText').inputValue();expect(body.split(cn.url).length).toBe(2);expect(body.endsWith('#サンリオ')).toBe(true);
 await page.locator('[data-so-source=body]').click();expect((await page.locator('#soText').inputValue()).split(cn.url).length).toBe(2);
 await page.locator('[data-so-source=reply]').click();await expect(page.locator('#soText')).not.toHaveValue(/sina\.cn/);
 await page.locator('[data-so-source=none]').click();await expect(page.locator('#soReplyPanel')).toBeHidden();
 await page.locator('[data-so-variant=cute]').click();await expect(page.locator('#soText')).toHaveValue(/キティ好き/);
 await page.locator('#soText').fill('自分で編集した本文\n#サンリオ');page.once('dialog',d=>d.dismiss());await page.locator('[data-so-variant=flash]').click();
 await expect(page.locator('#soText')).toHaveValue('自分で編集した本文\n#サンリオ');await page.locator('[data-so-source=body]').click();
 body=await page.locator('#soText').inputValue();expect(body).toContain('自分で編集した本文');expect(body).toContain(cn.url);expect(body.endsWith('#サンリオ')).toBe(true);
 await page.locator('#soBack').click();await page.reload();await page.getByRole('tab',{name:'海外情報',exact:true}).click();
 await page.locator('#soList > .so-row').filter({hasText:cn.title}).getByRole('button',{name:'続きから'}).click();await expect(page.locator('#soText')).toHaveValue(body);await expect(page.locator('[data-so-source=body]')).toHaveAttribute('aria-pressed','true');
 expect(calls().ai).toBe(0);expect(calls().post).toBe(0);
});
test('既存URL付き下書きは自動変更せず、写真・本文・共有へ移動して次の候補と取消',async({page})=>{
 const legacy='既存の編集済み本文\n🔎 '+tw.url+'\n#サンリオ';
 await page.addInitScript(({tw,legacy,pic})=>{localStorage.setItem('sphSanrioOverseasV1',JSON.stringify({updatedAt:1,drafts:{[tw.identity]:{item:tw,text:legacy,photos:[pic],layout:0,permission:true,updated:1}},marks:{}}));},{tw,legacy,pic});
 const calls=await setup(page);await page.locator('#soList > .so-row').filter({hasText:tw.title}).getByRole('button',{name:'続きから'}).click();
 await expect(page.locator('#soText')).toHaveValue(legacy);await expect(page.locator('[data-so-source=body]')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#soPhotoStatus')).toContainText('1枚準備済み');
 await page.locator('[data-so-jump=soPhotoSection]').click();await expect(page.locator('#soPhotos .so-photo-rec')).toHaveText('おすすめ');
 await page.locator('.so-photo-jump').click();await expect(page.locator('#soPreflight')).toContainText('保存済み');await expect(page.locator('#soPreflight')).toContainText('選択写真');await expect(page.locator('#soShare')).toBeEnabled();
 for(const width of [320,390]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 await page.locator('#soMarkNext').click();await expect(page.locator('#soTitle')).not.toHaveText(tw.title);await expect(page.locator('#soEditorStatus')).toContainText('次の候補');
 await page.locator('#soEditorUndo').click();await expect(page.locator('#soEditorStatus')).toContainText('戻しました');await page.locator('#soBack').click();await expect(page.locator('#soList > .so-row').filter({hasText:tw.title})).toBeVisible();
 expect(calls().post).toBe(0);expect(calls().ai).toBe(0);
});
