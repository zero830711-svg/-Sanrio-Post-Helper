const {test,expect}=require('@playwright/test');
const product='https://item.rakuten.co.jp/shop1/kitty/';
const affiliate='https://hb.afl.rakuten.co.jp/hgc/12345678.12345678.12345678.12345678/?pc='+encodeURIComponent(product);
const search='https://hb.afl.rakuten.co.jp/hgc/12345678.12345678.12345678.12345678/?pc='+encodeURIComponent('https://search.rakuten.co.jp/search/mall/4901234567894/');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
function entry(link=true){
 return {id:'test-id',item:{rakuten:true,rakutenService:'market',rakutenCode:'market:shop1:kitty',code:'market:shop1:kitty',url:product,title:'ハローキティのマスコット',source:'楽天市場',images:[],paragraphs:['JAN：4901234567894']},body:'🎀 ハローキティのマスコットが登場',selected:[],identity:{jan:'4901234567894',model:'',keyword:'4901234567894'},match:{link:link?search:'',linkMode:link?'search':'none',searchAffiliate:link?search:'',itemAffiliate:link?affiliate:'',searchUrl:'https://search.rakuten.co.jp/search/mall/4901234567894/',shopCount:link?2:0,matchStatus:link?'JAN・型番で照合済み':'商品一致の確認待ち',candidates:[]},warnings:[],createdAt:1,updatedAt:1,mark:''};
}
async function setup(page,row,{candidate=false,daily=null}={}){
 if(daily)await page.route('**/daily-stock-check.php',r=>r.fulfill({json:{ok:true,items:r.request().postDataJSON().items.map(({url})=>({url,status:'in_stock',price:daily.items.flatMap(i=>i.comparison?.length?i.comparison:[i]).find(i=>i.url===url)?.price||1200,checkedAt:Math.floor(Date.now()/1000)}))}}));
 if(!daily)await page.route('**/daily-pipeline.php',r=>r.fulfill({status:404,json:{ok:false}}));
 else await page.route('**/daily-pipeline.php',r=>r.fulfill({json:daily}));
 const calls=[];let enabled=true,entries=candidate?[]:[row];
 const sources=candidate?[{code:row.item.code,service:'market',sourceLabel:'楽天市場',title:row.item.title,url:product,price:1500,shop:'テスト店'}]:[];
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/product-flow.php?**',r=>{
  const action=new URL(r.request().url()).searchParams.get('action');
  if(action==='image')return r.fulfill({contentType:'image/png',body:png});
  const data=r.request().postDataJSON();calls.push({action,data});
  if(action==='prepare-stock')entries=[row];
  if(action==='save'){row.body=data.body;row.selected=data.selected;row.match.linkMode=data.linkMode;}
  if(action==='mark')row.mark=data.mark;
  if(action==='settings')enabled=data.enabled;
  return r.fulfill({json:{ok:true,entries,entry:row,sources,sourceUpdatedAt:Math.floor(Date.now()/1000),enabled,rakutenConfigured:true,aiConfigured:true}});
 });
 await page.goto('/');await page.locator('#homeProductFlowTab').click();
 await expect(page.locator('#flowCount')).toHaveText((candidate?'0':'1')+'件の楽天在庫下書き');
 return calls;
}
test('楽天検索も共通の投稿準備を開き編集・復元して検索一覧へ戻る',async({page})=>{
 const row=entry(),calls=await setup(page,row);
 await page.getByRole('button',{name:'確認・共有',exact:true}).click();
 await expect(page.locator('#productFlowPanel #lovelyEditor')).toBeVisible();
 await expect(page.locator('#homeProductFlowTab')).toHaveAttribute('aria-selected','true');
 await expect(page.locator('#lovelyRakuten')).toHaveValue(search);
 await expect(page.locator('#lovelyLinkTools')).toHaveAttribute('open','');
 const manual='🎀 編集した本文\n'+search+'\n#pr';
 await page.locator('#lovelyPostText').fill(manual);await page.locator('#lovelyBack').click();
 await expect(page.locator('#flowBrowse')).toBeVisible();
 expect(calls.filter(c=>c.action==='save').at(-1).data.body).toBe(manual);
 await page.getByRole('button',{name:'確認・共有',exact:true}).click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(manual);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.locator('#homeNewTab').click();
 await expect(page.locator('#lovelyPanel #lovelyEditor')).toHaveCount(1);
});
test('楽天候補から同じ写真・リンク・本文操作を開く',async({page})=>{
 const row=entry(false),calls=await setup(page,row,{candidate:true});
 await page.locator('#flowSources').getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#productFlowPanel #lovelyEditor')).toBeVisible();
 await expect(page.locator('#lovelyTitle')).toHaveText(row.item.title);
 await expect(page.locator('#lovelyRakuten')).toHaveValue('');
 await expect(page.locator('#lovelyRakutenAppOpen')).toHaveAttribute('href',product);
 await expect(page.locator('#lovelyPostAi')).toBeVisible();
 expect(calls.filter(c=>c.action==='prepare-stock').map(c=>c.data)).toEqual([{code:row.item.code}]);
});
test('共通画面の投稿済み・見送りを楽天検索側へ記録する',async({page})=>{
 const calls=await setup(page,entry());await page.locator('#flowAuto').uncheck();
 expect(calls.find(c=>c.action==='settings').data.enabled).toBe(false);
 await page.getByRole('button',{name:'確認・共有',exact:true}).click();await page.locator('#lovelyDone').click();
 await expect(page.locator('#flowBrowse')).toBeVisible();
 await expect(page.locator('#flowCount')).toHaveText('0件の楽天在庫下書き');
 await page.locator('#flowFilter').selectOption('done');
 await page.getByRole('button',{name:'確認・共有',exact:true}).click();await page.locator('#lovelySkip').click();
 await expect.poll(()=>calls.filter(c=>c.action==='mark').map(c=>c.data.mark)).toEqual(['done','skip']);
});
test('楽天検索の写真を共通画面で選びリンク付き本文を共有する',async({page})=>{
 const row=entry();row.item.images=['https://image.rakuten.co.jp/test/image.png'];
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
  Object.defineProperty(navigator,'share',{value:async d=>{window.__shared={text:d.text,count:d.files.length};},configurable:true});
 });
 const calls=await setup(page,row);await page.getByRole('button',{name:'確認・共有',exact:true}).click();
 await page.locator('[data-lovely-image="0"]').check();
 await expect(page.locator('#lovelyPhotoCount')).toContainText('1枚準備済み');
 await page.locator('#lovelyConfirmed').check();await page.locator('#lovelyPostShare').click();
 expect(await page.evaluate(()=>window.__shared.count)).toBe(1);
 expect(await page.evaluate(()=>window.__shared.text)).toContain(search);
 expect(calls.some(c=>c.action==='retry')).toBe(false);
});
test('AIはボタンでのみ生成し入力済みのリンクと本文を保持する',async({page})=>{
 const row=entry();row.edited=false;row.body='以前の自動生成';await setup(page,row);let calls=0;
 const generated='🎀 キティのマスコット\n'+search+'\n#pr';
 await page.route('**/news.php?**',r=>{
  if(new URL(r.request().url()).searchParams.get('action')!=='product-groq-draft')return r.fulfill({json:{ok:true,items:[]}});
  calls++;expect(r.request().postDataJSON().links).toEqual([{kind:'rakuten',url:search}]);
  return r.fulfill({json:{ok:true,configured:true,generation:'verified-rewrite',text:generated}});
 });
 await page.getByRole('button',{name:'確認・共有',exact:true}).click();expect(calls).toBe(0);
 await expect(page.locator('#lovelyPostText')).not.toHaveValue(/以前の自動生成/);
 await page.locator('#lovelyPostAi').click();await expect(page.locator('#lovelyPostText')).toHaveValue(generated);expect(calls).toBe(1);
 await page.locator('#lovelyBackBottom').click();await page.getByRole('button',{name:'確認・共有',exact:true}).click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(generated);
});
test('新着商品の詳細取得中に楽天検索へ切り替えても操作を継続できる',async({page})=>{
 const row=entry();await setup(page,row);let release;
 const pending={url:'https://lovely-fancy.net/pending/',title:'取得待ちの商品',source:'Lovely Fancy',products:[]};
 await page.route('**/lovely-watch.php?**',async r=>{
  if(new URL(r.request().url()).searchParams.get('action')==='detail'){
   await new Promise(resolve=>release=resolve);return r.fulfill({json:{ok:true,item:pending}});
  }
  return r.fulfill({json:{ok:true,items:[pending],nextPage:null}});
 });
 await page.locator('#homeNewTab').click();await page.locator('#lovelyList [data-lovely-select="'+pending.url+'"]').click();
 await expect(page.locator('#lovelyConfirmed')).toBeDisabled();await expect.poll(()=>!!release).toBe(true);
 await page.locator('#homeProductFlowTab').click();await page.getByRole('button',{name:'確認・共有',exact:true}).click();
 await expect(page.locator('#lovelyConfirmed')).toBeEnabled();await expect(page.locator('#lovelyPhotos')).toBeEnabled();
 release();await expect(page.locator('#lovelyTitle')).toHaveText(row.item.title);
});

test('毎日の優先候補からブログ下書きとSNS準備を開く（既存の紹介リンクを保持）',async({page})=>{
 const item={code:'shop1:kitty',title:'ハローキティ マスコット',displayTitle:'ハローキティ マスコット',image:'https://image.rakuten.co.jp/shop1/kitty.jpg',affiliate,url:product,price:1200,shopLabel:'楽天公式店',checkedAt:new Date().toISOString(),specs:{サイズ:'約10cm'},draftId:123};
 await setup(page,entry(),{daily:{ok:true,checkedAt:new Date().toISOString(),verified:8,items:[item]}});
 const shelf=page.locator('#dailyPipeline');
 await expect(shelf.getByRole('link',{name:'ブログ下書き'})).toHaveAttribute('href','https://sanrio-fan.site/wp-admin/post.php?post=123&action=edit');
 await shelf.getByRole('button',{name:'SNS投稿準備'}).click();
 await expect(page.locator('#productFlowPanel #lovelyEditor')).toBeVisible();
 await expect(page.locator('#lovelyRakuten')).toHaveValue(affiliate);
 await expect(page.locator('#lovelyPostText')).toHaveValue(new RegExp('ハローキティ'));
 await page.locator('#lovelyRakuten').fill(search);
 await page.locator('#lovelyBack').click();
 await shelf.getByRole('button',{name:'SNS投稿準備'}).click();
 await expect(page.locator('#lovelyRakuten')).toHaveValue(search);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
test('前日の取得結果は在庫確認を促しSNS準備ボタンを出さない',async({page})=>{
 const stale=new Date(Date.now()-25*3600000).toISOString();
 await setup(page,entry(),{daily:{ok:true,checkedAt:stale,verified:1,items:[{code:'shop1:kitty',title:'ハローキティ マスコット',image:'https://image.rakuten.co.jp/shop1/kitty.jpg',affiliate,url:product,draftId:123}]}});
 const shelf=page.locator('#dailyPipeline');
 await expect(shelf.getByText('販売状況を再確認')).toBeVisible();
 await expect(shelf.getByRole('button',{name:'SNS投稿準備'})).toHaveCount(0);
 await expect(shelf.getByRole('link',{name:'商品を確認'})).toBeVisible();
});

test('今日タブに公開記事とSNS投稿準備を最大3件表示し、共通エディターから戻る',async({page})=>{
 const now=new Date().toISOString(),url='https://sanrio-fan.site/sf-daily-product-0123456789abcdef0123/';
 const item={code:'shop1:kitty',title:'ハローキティ 自動準備商品',displayTitle:'ハローキティ 自動準備商品',image:'https://image.rakuten.co.jp/shop1/kitty.jpg',images:['https://image.rakuten.co.jp/shop1/kitty.jpg','https://image.rakuten.co.jp/shop1/kitty2.jpg'],affiliate,url:product,price:1200,shopLabel:'楽天公式店',checkedAt:now,specs:{サイズ:'約10cm'},blogUrl:url};
 const other=[1,2,3].map(i=>({...item,code:'shop1:kitty'+i,title:'別商品'+i,displayTitle:'別商品'+i,url:'https://item.rakuten.co.jp/shop1/kitty'+i+'/',blogUrl:'https://sanrio-fan.site/sf-daily-product-'+String(i).repeat(20)+'/'}));
 await setup(page,entry(),{daily:{ok:true,checkedAt:now,verified:8,publishedCount:3,items:[item,...other]}});
 await page.locator('#homeTodayTab').click();
 const shelf=page.locator('#todayDailyPipeline');
 await expect(shelf.getByRole('link',{name:'公開ブログ'})).toHaveCount(3);
 await expect(shelf.getByRole('link',{name:'公開ブログ'}).first()).toHaveAttribute('href',url);
 await expect(shelf.getByRole('button',{name:'SNS投稿準備'})).toHaveCount(3);
 await shelf.getByRole('button',{name:'SNS投稿準備'}).first().click();
 await expect(page.locator('#todayDailyEditor #lovelyEditor')).toBeVisible();
 await expect(page.locator('#lovelyRakuten')).toHaveValue(affiliate);
 await expect(page.locator('#lovelyBlogLink')).toHaveAttribute('href',url);
 await expect(page.locator('#lovelyLinkTools')).not.toHaveAttribute('open','');
 await expect(page.locator('#lovelyPostText')).toHaveValue(new RegExp(url));
 expect(await page.locator('#lovelyPostText').inputValue()).not.toContain(affiliate);
 await page.locator('#lovelyPostReset').click();
 expect(await page.locator('#lovelyPostText').inputValue()).toContain(url);
 await page.locator('#lovelyBack').click();
 for(let i=0;i<2;i++){
  await shelf.getByRole('button',{name:'SNS投稿準備'}).nth(i+1).click();
  await expect(page.locator('#lovelyBlogLink')).toHaveAttribute('href',other[i].blogUrl);
  await expect(page.locator('#lovelyPostText')).toHaveValue(new RegExp(other[i].blogUrl));
  expect((await page.locator('#lovelyPostText').inputValue()).match(/https?:\/\/[^\s<>]+/g)).toEqual([other[i].blogUrl]);
  await page.locator('#lovelyBack').click();
 }
 await expect(page.locator('#todayDailyBrowse')).toBeVisible();
 await expect(page.locator('#homeTodayTab')).toHaveAttribute('aria-selected','true');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('公開ブログ誘導ではAI・コピー・共有も記事URLだけ、元の楽天下書きは保持',async({page})=>{
 const blog='https://sanrio-fan.site/sf-daily-product-0bdb0ed643b3435532c5/',now=new Date().toISOString();
 const item={code:'shop1:kitty',title:'ハローキティ マスコット',image:'https://image.rakuten.co.jp/shop1/kitty.jpg',images:['https://image.rakuten.co.jp/shop1/kitty.jpg'],affiliate,url:product,price:1200,checkedAt:now,blogUrl:blog,specs:{サイズ:'約10cm'}};
 const old='🎀 以前編集した紹介文\n\n楽天：'+search+'\n\n#pr';
 await page.addInitScript(({product,old,search})=>{
  localStorage.setItem('sphLovelyDiscoveryV1',JSON.stringify({drafts:{[product]:{url:product,postText:old,postEdited:true,ownRakuten:search}}}));
  Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
  Object.defineProperty(navigator,'share',{value:async d=>{window.__shared={text:d.text,count:d.files?.length||0};},configurable:true});
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__copied=t;}},configurable:true});
 },{product,old,search});
 await setup(page,entry(),{daily:{ok:true,checkedAt:now,publishedCount:1,items:[item]}});
 await page.route('**/news.php?**',r=>{
  if(new URL(r.request().url()).searchParams.get('action')!=='product-groq-draft')return r.fulfill({json:{ok:true,items:[]}});
  expect(r.request().postDataJSON().links).toEqual([{kind:'rakuten',url:search}]);
  return r.fulfill({json:{configured:true,generation:'verified-rewrite',text:'🎀 キティのマスコット\n\n楽天：'+search+'\n\n#サンリオ #pr'}});
 });
 await page.locator('#homeTodayTab').click();
 await page.locator('#todayDailyPipeline').getByRole('button',{name:'SNS投稿準備'}).click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(/以前編集した紹介文/);
 expect((await page.locator('#lovelyPostText').inputValue()).match(/https?:\/\/[^\s<>]+/g)).toEqual([blog]);
 await page.locator('#lovelyPostAi').click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(/キティのマスコット/);
 expect((await page.locator('#lovelyPostText').inputValue()).match(/https?:\/\/[^\s<>]+/g)).toEqual([blog]);
 await expect(page.locator('#lovelyPhotoCount')).toContainText('1枚準備済み');
 await page.locator('#lovelyConfirmed').check();
 await page.locator('#lovelyPostCopy').click();
 expect(await page.evaluate(()=>window.__copied)).toContain(blog);
 expect(await page.evaluate(()=>window.__copied)).not.toContain(search);
 await page.locator('#lovelyPostShare').click();
 expect(await page.evaluate(()=>window.__shared.text)).toContain(blog);
 expect(await page.evaluate(()=>window.__shared.text)).not.toContain(search);
 await page.locator('#lovelyShare').click();
 expect(await page.evaluate(()=>window.__shared.text)).toContain('自分の公開ブログ記事：'+blog);
 expect(await page.evaluate(()=>window.__shared.text)).not.toContain(search);
 await page.locator('#lovelyBack').click();
 await page.locator('#todayDailyPipeline').getByRole('button',{name:'SNS投稿準備'}).click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(/キティのマスコット/);
 expect(await page.evaluate(({product})=>JSON.parse(localStorage.getItem('sphLovelyDiscoveryV1')).drafts[product].postText,{product})).toBe(old);
 await page.locator('#lovelyBack').click();
 await page.locator('#homeProductFlowTab').click();
 await page.getByRole('button',{name:'確認・共有',exact:true}).click();
 await expect(page.locator('#lovelyBlogLinkBox')).toBeHidden();
 expect(await page.locator('#lovelyPostText').inputValue()).toContain(search);
});

test('iPhone保存容量超過でも今日の投稿済み・見送り・ブログ下書きが再起動後も保持される',async({page})=>{
 const now=new Date().toISOString();
 const items=[0,1,2].map(i=>({code:'shop1:quota'+i,title:'ハローキティ 商品'+i,url:'https://item.rakuten.co.jp/shop1/quota'+i+'/',image:'https://image.rakuten.co.jp/shop1/quota'+i+'.jpg',affiliate,price:1200,checkedAt:now,blogUrl:'https://sanrio-fan.site/sf-daily-product-'+String(i+1).repeat(20)+'/',specs:{サイズ:'約10cm'}}));
 const legacy={earlier:{reason:'used',time:42}};
 await page.addInitScript(({legacy})=>{
   const real=Storage.prototype.setItem;
   // The browser can read its existing data but future writes to localStorage fail.
   real.call(localStorage,'sphDailyPipelineMarksV1',JSON.stringify(legacy));
   Storage.prototype.setItem=function(k,v){if(k==='sphDailyPipelineMarksV1'||k==='sphLovelyDiscoveryV1'||k.startsWith('sphDailyBlogDraftV2:'))throw new DOMException('The quota has been exceeded.','QuotaExceededError');return real.call(this,k,v);};
 },{legacy});
 await setup(page,entry(),{daily:{ok:true,checkedAt:now,publishedCount:3,items}});
 await page.locator('#homeTodayTab').click();
 const shelf=page.locator('#todayDailyPipeline');
 await expect(shelf.getByRole('button',{name:'SNS投稿準備'})).toHaveCount(3);
 await shelf.getByRole('button',{name:'SNS投稿準備'}).first().click();
 const manual='🎀 編集したブログ紹介文\n'+items[0].blogUrl+'\n#pr';
 await page.locator('#lovelyPostText').fill(manual);
 await page.locator('#lovelyBack').click();
 await shelf.getByRole('button',{name:'SNS投稿準備'}).first().click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(manual);
 await page.locator('#lovelyDone').click();
 await expect(shelf.getByRole('button',{name:'SNS投稿準備'})).toHaveCount(2);
 await expect(page.locator('#todayDailyBrowse')).toBeVisible();
 await shelf.getByRole('button',{name:'SNS投稿準備'}).first().click();
 await page.locator('#lovelySkip').click();
 await expect(shelf.getByRole('button',{name:'SNS投稿準備'})).toHaveCount(1);
 await expect(shelf.getByText('ハローキティ 商品2')).toBeVisible();
 // The old localStorage mark record and all prior data remain unchanged.
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('sphDailyPipelineMarksV1')))).toEqual(legacy);
 await page.reload();await page.locator('#homeTodayTab').click();
 await expect(shelf.getByRole('button',{name:'SNS投稿準備'})).toHaveCount(1);
 await expect(shelf.getByText('ハローキティ 商品2')).toBeVisible();
});

test('comparison draft pairs each price with its photo and links only to blog',async({page})=>{
 const blog='https://sanrio-fan.site/sf-daily-product-0bdb0ed643b3435532c5/',now=new Date().toISOString();
 const comparison=['キティ','クロミ','プリン','シナモン'].map((title,i)=>({title,price:1200+i*100,url:i?'https://item.rakuten.co.jp/shop1/item'+i+'/':product,image:'https://image.rakuten.co.jp/shop1/item'+i+'.jpg'}));
 const item={...comparison[0],comparison,topic:'ポーチ',code:'shop1:kitty',affiliate,checkedAt:now,blogUrl:blog};
 await setup(page,entry(),{daily:{ok:true,checkedAt:now,publishedCount:1,items:[item]}});
 await page.locator('#homeTodayTab').click();
 await page.locator('#todayDailyPipeline').getByRole('button',{name:'SNS投稿準備'}).click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(new RegExp(blog));
 const body=await page.locator('#lovelyPostText').inputValue();
 expect(body).toContain(blog);expect(body).toContain('4点を比較');expect(body).toContain('1,500円');expect(body).not.toContain('rakuten.co.jp');
 await expect(page.locator('#lovelyCollagePreview img')).toHaveCount(1);
});
test('score separates shop, blog and posts without outbound links',()=>{
 const api=require('../archive-score.js');
 const posts=Array.from({length:15},(_,i)=>({postId:String(i),text:'ポーチ '+(i<3?'https://a.r10.to/x':i<7?'https://sanrio-fan.site/post':'衣装'),impressions:2000,urlClicks:i<7?40:0,bookmarks:5,reposts:10}));
 const r=api.build(posts)({title:'ポーチ'});
 expect([r.metrics.shop.count,r.metrics.blog.count,r.metrics.ctr.count,r.metrics.spread.count,r.clicks]).toEqual([3,4,7,15,40]);
});

test('今日のブログ用の3案は対応記事だけをリンクし、確認価格を渡す',async({page})=>{
 const blog='https://sanrio-fan.site/sf-daily-product-7dc5172ec7a76330ffe9/',now=new Date().toISOString();
 const item={code:'shop1:pouch',title:'ポムポムプリン ティッシュポーチ',image:'https://image.rakuten.co.jp/shop1/pouch.jpg',images:['https://image.rakuten.co.jp/shop1/pouch.jpg'],affiliate,url:product,price:429,checkedAt:now,blogUrl:blog,specs:{サイズ:'横14cm×縦10.5cm'}};
 await setup(page,entry(),{daily:{ok:true,checkedAt:now,publishedCount:1,items:[item]}});
 let calls=0;
 await page.route('**/news.php?**',r=>{
  if(new URL(r.request().url()).searchParams.get('action')!=='product-groq-draft')return r.fulfill({json:{ok:true,items:[]}});
  calls++;const input=r.request().postDataJSON();
  expect(input.blogUrl).toBe(blog);expect(input.priceFact.yen).toBe(429);expect(input.photo).toBeUndefined();expect(input.variantCount).toBe(3);
  const drafts=['🎀 プリンのポーチ','💛 ポムポムプリンのティッシュポーチ','🍮 お出かけにも可愛いポーチ'].map(t=>({text:t+'\n\n🔎 ブログで詳細をチェック\n'+blog+'\n\n#サンリオ #pr'}));
  return r.fulfill({json:{ok:true,configured:true,generation:'verified-rewrite',text:drafts[0].text,drafts}});
 });
 await page.locator('#homeTodayTab').click();await page.locator('#todayDailyPipeline').getByRole('button',{name:'SNS投稿準備'}).click();
 await page.locator('#lovelyPostAi').click();await expect(page.locator('#lovelyPostAiStatus')).toContainText('AI生成済み');await expect(page.locator('#lovelyAiChoices')).toBeVisible();
 for(let i=0;i<3;i++){await page.locator('#lovelyAiChoices [data-ai-choice="'+i+'"]').click();expect((await page.locator('#lovelyPostText').inputValue()).match(/https?:\/\/[^\s<>]+/g)).toEqual([blog]);}
 expect(calls).toBe(1);
});
