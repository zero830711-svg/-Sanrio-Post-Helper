const fs=require('node:fs'),path=require('node:path');
const {test,expect}=require('@playwright/test');
test('再告知は日程別・既存の投稿済み状態とは独立し、X APIなしで動く',async({page})=>{
 const now=Date.parse('2026-12-24T23:00:00Z');
 await page.clock.setFixedTime(new Date(now));
 const listing=(slug,title,schedule)=>({url:'https://www.sanrio.co.jp/news/goods/'+slug+'/',title,source:'サンリオ公式',date:'2026/12/20',schedule,facts:[]});
 const today=listing('today','ハローキティ ポーチ','2026年12月25日発売');
 const tomorrow=listing('tomorrow','クロミ バッグ','2026年12月26日発売');
 const future=listing('future','シナモロール マスコット','2026年12月28日発売');
 const unclear=listing('unclear','ポチャッコ カプセル','2027年1月発売予定');
 const unrelated={...listing('unrelated','しろたん ハッピーバッグ','2026年12月25日発売'),url:'https://prtimes.jp/main/html/rd/p/000000001.000001234.html',source:'PR TIMES'};
 const skipped=listing('skipped','キティ 見送り商品','2026年12月25日発売');
 const marks={[today.url]:{kind:'done'},[skipped.url]:{kind:'skip'}};
 await page.addInitScript(({items,marks,now})=>{
  const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='sphRecallV1')throw new DOMException('Quota full','QuotaExceededError');return original.call(this,k,v);};
  if(!localStorage.getItem('sanrioNewsListCacheV3:https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/api2580.php')){
   localStorage.setItem('sanrioCloudSyncKey','test-key');
   localStorage.setItem('sanrioNewsListCacheV3:https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/api2580.php',JSON.stringify({version:1,savedAt:now,items}));
   localStorage.setItem('sanrioNewsMarks',JSON.stringify(marks));
  }
 },{items:[today,tomorrow,future,unclear,skipped,unrelated],marks,now});
 const root=path.resolve(__dirname,'..'),mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
 let xApi=0,ai=0;
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname!=='sph.test'){
   if(/(^|\.)api\.(x|twitter)\.com$/.test(u.hostname))xApi++;
   if(/action=ai|openai|groq/.test(u.href))ai++;
   return r.fulfill({status:404,body:''});
  }
  const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);
  return file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file,contentType:mime[path.extname(file)]||undefined}):r.fulfill({status:404,body:''});
 });
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.goto('http://sph.test/',{waitUntil:'load'});
 await page.getByRole('tab',{name:'再告知'}).click();
 const list=page.locator('#recallList');
 await expect(list.locator('h3')).toHaveText([today.title,tomorrow.title,future.title]);
 for(const width of [320,390]){
   await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   expect(await page.locator('.candidate-tabs > button').evaluateAll(nodes=>new Set(nodes.map(node=>Math.round(node.getBoundingClientRect().top))).size)).toBe(1);
 }
 await list.locator('article').filter({hasText:tomorrow.title}).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#recallText')).toHaveValue(/明日 発売情報/);
 const amazon='https://link.amazon/B0-example',rakuten='https://a.r10.to/example';
 await page.locator('#recallText').fill((await page.locator('#recallText').inputValue())+' #クロミ\n\n#サンリオ\n公式 https://example.test/product#details');
 await page.locator('#recallAffiliateAmazon').fill(amazon);
 await page.locator('#recallAffiliateRakuten').fill(rakuten);
 await page.locator('#recallAddLink').click();
 let body=await page.locator('#recallText').inputValue();
 expect(body).toContain(amazon);expect(body).toContain(rakuten);expect(body).toContain('https://example.test/product#details');expect(body.endsWith('#サンリオ #クロミ #pr')).toBe(true);expect((body.match(/#pr\b/g)||[]).length).toBe(1);
 await page.locator('#recallAddLink').click();
 body=await page.locator('#recallText').inputValue();expect(body.split(amazon).length).toBe(2);expect(body.split(rakuten).length).toBe(2);expect(body.endsWith('#サンリオ #クロミ #pr')).toBe(true);
 await page.locator('#recallAddReply').click();
 body=await page.locator('#recallText').inputValue();expect(body).not.toContain(amazon);expect(body).not.toContain(rakuten);expect(body.endsWith('#サンリオ #クロミ')).toBe(true);expect(body).not.toContain('#pr');
 let reply=await page.locator('#recallReply').inputValue();expect(reply).toContain(amazon);expect(reply).toContain(rakuten);expect(reply).toContain(tomorrow.url);expect((reply.match(/#pr\b/g)||[]).length).toBe(1);
 await page.locator('#recallBack').click();await page.reload({waitUntil:'load'});await page.getByRole('tab',{name:'再告知'}).click();
 await list.locator('article').filter({hasText:tomorrow.title}).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#recallAffiliateAmazon')).toHaveValue(amazon);await expect(page.locator('#recallAffiliateRakuten')).toHaveValue(rakuten);await expect(page.locator('#recallReply')).toHaveValue(reply);
 await page.locator('#recallAffiliateAmazon').fill(rakuten);await page.locator('#recallAddLink').click();await expect(page.locator('#recallEditorStatus')).toContainText('Amazonの紹介リンクを確認');
 await page.locator('#recallAffiliateAmazon').fill(amazon);await page.locator('#recallAddLink').click();
 await expect(page.locator('#recallText')).toHaveValue(/#pr/);
 await page.locator('#recallDone').click();
 await expect(list.locator('h3')).toHaveText([today.title,future.title]);
 await page.reload({waitUntil:'load'});await page.getByRole('tab',{name:'再告知'}).click();await expect(list.locator('h3')).toHaveText([today.title,future.title]);
 await expect(page.locator('#recallStatus')).not.toContainText('保存できない');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('sanrioNewsMarks')))).toEqual(marks);
 await page.clock.setFixedTime(new Date(now+86400000));
 await page.locator('#recallReload').click();
 await expect(list.locator('article').filter({hasText:tomorrow.title})).toContainText('本日');
 await page.locator('#recallManual').locator('summary').click();
 await page.locator('#recallManualTitle').fill('セール商品');
 await page.locator('#recallManualDay').fill('2026-12-26');
 await page.locator('#recallManualUrl').fill('https://www.sanrio.co.jp/news/goods/sale/');
 await page.locator('#recallManualForm button').click();
 await expect(list.locator('article').filter({hasText:'セール商品'})).toContainText('本日締切');
 await page.locator('#accountOta').click();
 await expect(page.locator('#recallPanel')).toBeHidden();
 await page.locator('#accountSanrio').click();
 await expect(page.locator('#recallPanel')).toBeVisible();
 await page.getByRole('tab',{name:'今日の候補'}).click();
 await expect(page.locator('#todayHomePanel')).toBeVisible();
 await expect(page.locator('#recallPanel')).toBeHidden();
 expect([xApi,ai]).toEqual([0,0]);
});

test('re-announcement resolves exact official gallery, selects originals, makes useful text and excludes unrelated retail',async({page})=>{
 const now=Date.parse('2026-12-25T00:30:00Z');
 await page.clock.setFixedTime(new Date(now));
 const bandai={url:'https://toy.bandai.co.jp/ja/item/01_21091/',title:'ぷちとも Sanrio characters みんなでにっぽん',source:'バンダイ おもちゃ',date:'2026/12/22',schedule:'2026年12月26日発売',facts:[]};
 const piano={url:'https://prtimes.jp/main/html/rd/p/000001423.000036659.html',title:'【Maison de FLEUR】「マイスウィートピアノ」と新年をお祝い！2027年1月1日より発売',source:'PR TIMES',date:'2026/12/23',schedule:'2027年1月1日発売',facts:[]};
 const unrelated={url:'https://prtimes.jp/main/html/rd/p/000000002.000001234.html',title:'ドン・キホーテ系列店舗限定☆しろたんとコラボした「ハッピーバッグ」が登場！',source:'ドン・キホーテ',publisher:'PR TIMES',date:'2026/12/23',schedule:'2027年1月1日発売',facts:[]};
 const imgs=['https://bandai-a.akamaihd.net/bc/img/model/xl/1000256423_1.jpg','https://bandai-a.akamaihd.net/bc/img/model/xl/1000256423_2.jpg'];
 const pianoImgs=['https://prcdn.freetls.fastly.net/release_image/36659/1423/36659-1423-7946f9b6a5aec958bd9967ae97b3cc77-1100x550.jpg?format=jpeg&width=1600&fit=bounds','https://prcdn.freetls.fastly.net/release_image/36659/1423/36659-1423-fc00d92123c04d915a25c2f421133205-1500x1800.jpg?format=jpeg&width=1600&fit=bounds'];
 const delayed={url:'https://www.sanrio.co.jp/news/goods/recall-delayed/',title:'クロミ ぬいぐるみ',source:'サンリオ公式',date:'2026/12/23',schedule:'2027年1月6日発売',facts:[]};
 const cutoff={url:'https://www.sanrio.co.jp/news/goods/recall-cutoff/',title:'ハローキティ 予約セット',source:'サンリオ公式',date:'2026/12/23',schedule:'予約受付期間：2026年12月20日〜2027年1月2日',facts:[]};
 const restock={url:'https://www.sanrio.co.jp/news/goods/recall-restock/',title:'マイメロディ 再入荷のお知らせ',source:'サンリオ公式',date:'2026/12/24',facts:[]};
 const unclear={url:'https://www.sanrio.co.jp/news/goods/recall-unclear/',title:'シナモロール 予約締切',source:'サンリオ公式',date:'2026/12/23',schedule:'2027年1月予定',facts:[]};
 
 const footer='https://prcdn.freetls.fastly.net/release_image/36659/1423/36659-1423-affc58ff2eaa5d1800a00d75482f610c-2835x1890.jpg?format=jpeg&width=1600&fit=bounds';
 const details={[bandai.url]:{...bandai,images:imgs,facts:[{kind:'price',text:'価格：770円（税込）'}],paragraphs:['全19種のフロッキードール。']},[piano.url]:{...piano,images:[...pianoImgs,footer],image:footer,paragraphs:['バッグ、ポーチ、チャームなど全6型。']}};
 await page.addInitScript(({items,now})=>{
  localStorage.setItem('sanrioCloudSyncKey','test-key');localStorage.setItem('sanrioNewsListCacheV3:https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/api2580.php',JSON.stringify({version:1,savedAt:now,items}));
  Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.__recallShare={text:data.text,files:data.files?.map(f=>({name:f.name,size:f.size}))};}});
  Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
 },{items:[bandai,piano,unrelated,delayed,cutoff,restock,unclear],now});
 const root=path.resolve(__dirname,'..'),mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAKAAAABaCAIAAACwpMoFAAAAn0lEQVR42u3RAQ0AAAjDsEu/c/ABTaZgzbQ6XCwALMACLMACLMACDFiABViABViABRiwAAuwAAuwAAuwAAMWYAEWYAEWYAEGLMACLMACLMACDFiABViABViABViAAQuwAAuwAAuwAAMWYAEWYAEWYAEG7AJgARZgARZgARZgwAIswAIswAIswIAFWIAFWIAFWIAFGLAAC7AAC7AAC/CvFnifTlHLkxKbAAAAAElFTkSuQmCC','base64');
 let xApi=0,ai=0,bandaiImageRequests=[],pianoImageRequests=[];
 page.on('console',msg=>{if(msg.text().includes('Recall collage:'))console.log(msg.text());});
 await page.route(/^https:\/\//,r=>{
  const u=new URL(r.request().url());
  if(u.hostname!=='sph.test'){
   if(/(^|\.)api\.(x|twitter)\.com$/.test(u.hostname))xApi++;
   if(/action=ai|openai|groq/.test(u.href))ai++;
   if(imgs.includes(u.href))return r.fulfill({status:200,contentType:'image/png',body:png});
   if(pianoImgs.includes(u.href))return r.fulfill({status:200,contentType:'image/png',body:png,headers:{'Access-Control-Allow-Origin':'*'}});
   if(u.pathname.endsWith('/news.php')&&u.searchParams.get('action')==='image'&&u.searchParams.get('url')===bandai.url){bandaiImageRequests.push(Number(u.searchParams.get('index')));return r.fulfill({status:200,contentType:'image/png',body:png,headers:{'Access-Control-Allow-Origin':'*'}});}
   if(u.pathname.endsWith('/news.php')&&u.searchParams.get('action')==='image'&&u.searchParams.get('url')===piano.url){pianoImageRequests.push(Number(u.searchParams.get('index')));return r.fulfill({status:200,contentType:'image/png',body:png,headers:{'Access-Control-Allow-Origin':'*'}});}
   if(u.pathname.endsWith('/news.php')&&u.searchParams.get('action')==='detail')return r.fulfill({json:{ok:true,item:details[u.searchParams.get('url')]}});
   if(u.pathname.endsWith('/api2580.php'))return r.fulfill({json:{ok:true,items:[]}});
   return r.fulfill({status:404,body:''});
  }
  const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);
  return file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file,contentType:mime[path.extname(file)]||undefined}):r.fulfill({status:404,body:''});
 });
 await page.goto('/',{waitUntil:'load'});
 await page.evaluate(async ({bandai,now})=>{
  await dbPut({id:'recall-exact-match',title:'ぷちとも',text:'過去投稿テスト\nhttps://link.amazon/test-old-amazon\nhttps://a.r10.to/test-old-rakuten',postedAt:'2026-12-21T00:00:00Z',impressions:3456,productIds:[]});
  localStorage.setItem('sphDomesticEvidenceV1',JSON.stringify({[bandai.url]:{url:bandai.url,title:bandai.title,source:bandai.source,verified:true,manual:true,observedAt:new Date(now-3600000).toISOString(),publishedAt:bandai.date,release:{value:'2026-12-26',precision:'day',text:'2026-12-26'},reservation:null,postIds:['recall-exact-match'],ids:[],event:'new',evidence:[]}}));
 },{bandai,now});
 await page.getByRole('tab',{name:'再告知'}).click();
 const list=page.locator('#recallList');
 await expect(list.locator('h3')).toHaveCount(5);await expect(list.locator('article').filter({hasText:'ぷちとも'})).toContainText('過去投稿一致');
 await expect(list).toContainText('クロミ ぬいぐるみ');await expect(list).not.toContainText('シナモロール 予約締切');
 await page.locator('#recallCategories').getByRole('button',{name:'締切',exact:true}).click();await expect(list.locator('h3')).toHaveCount(1);await expect(list).toContainText('ハローキティ 予約セット');
 await page.locator('#recallCategories').getByRole('button',{name:'再入荷・再販',exact:true}).click();await expect(list.locator('h3')).toHaveCount(1);await expect(list).toContainText('マイメロディ');
 await page.locator('#recallCategories').getByRole('button',{name:'全日程',exact:true}).click();
 await expect(list).not.toContainText('しろたん');
 await expect(list.locator('article').filter({hasText:'マイスウィートピアノ'}).locator('img')).toBeVisible();
 await list.locator('article').filter({hasText:'ぷちとも'}).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#recallText')).toHaveValue(/全19種/);await expect(page.locator('#recallText')).toHaveValue(/770円/);await expect(page.locator('#recallSearchQuery')).toHaveValue(/バンダイ/);
 await expect(page.locator('#recallPreview input:checked')).toHaveCount(2);
 await expect(page.locator('#recallPreview .recall-photo')).toHaveCount(2);expect(await page.locator('#recallPreview').evaluate(el=>[...el.children].every(c=>c.getBoundingClientRect().width>=el.clientWidth*.45))).toBe(true);
 await expect(page.locator('#recallShare')).toBeEnabled();
 expect([...new Set(bandaiImageRequests)].sort()).toEqual([0,1]);
 await expect(page.locator('#recallSavedLinks')).toContainText('過去投稿一致');await expect(page.locator('#recallAffiliateAmazon')).toHaveValue('');
 await page.locator('#recallSavedLinks .recall-saved-link').filter({hasText:'Amazon'}).getByRole('button',{name:'入力欄へ'}).click();
 await expect(page.locator('#recallAffiliateAmazon')).toHaveValue('https://link.amazon/test-old-amazon');await expect(page.locator('#recallText')).not.toHaveValue(/test-old-amazon/);
 await page.getByRole('button',{name:'写真 2 を拡大'}).click();await expect(page.locator('#recallPhotoDialog')).toBeVisible();
 await page.locator('#recallZoomIn').click();expect(await page.locator('#recallZoomImage').evaluate(img=>img.style.width)).toBe('150%');
 await page.locator('#recallZoomFirst').click();await expect(page.locator('#recallZoomCurrent')).toContainText('1枚目');
 await page.locator('#recallZoomClose').click();await expect(page.locator('#recallPhotoDialog')).toBeHidden();await expect(page.locator('#recallShare')).toBeEnabled();
 await page.locator('#recallShare').click();expect((await page.evaluate(()=>window.__recallShare)).files.map(f=>f.name)).toEqual(['news-2.png','news-1.png']);
 await page.locator('#recallPreview input').nth(1).uncheck();await expect(page.locator('#recallShare')).toBeEnabled();
 await page.locator('#recallShare').click();expect((await page.evaluate(()=>window.__recallShare)).files.length).toBe(1);
 await page.locator('#recallBackTop').click();
 await list.locator('article').filter({hasText:'マイスウィートピアノ'}).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#recallText')).toHaveValue(/全6型/);await expect(page.locator('#recallText')).toHaveValue(/1\/1 12時/);
 await expect(page.locator('#recallPreview img')).toHaveCount(2);await expect(page.locator('#recallPhotoStatus')).toContainText('共有用 2枚',{timeout:20000});await expect(page.locator('#recallShare')).toBeEnabled();expect([...new Set(pianoImageRequests)].sort()).toEqual([0,1]);
 await page.locator('#recallPhotoModes button[data-size="2"]').click();await expect(page.locator('#recallPhotoStatus')).toContainText('共有用 1枚');
 await expect(page.locator('#recallShare')).toBeEnabled();await page.getByRole('button',{name:'共有用まとめ画像 1 を拡大'}).click();await expect(page.locator('#recallPhotoDialog')).toBeVisible();await expect(page.locator('#recallZoomOrder')).toBeHidden();await page.locator('#recallZoomClose').click();await page.locator('#recallShare').click();
 expect((await page.evaluate(()=>window.__recallShare)).files.length).toBe(1);
 expect([xApi,ai]).toEqual([0,0]);
});

test('recall consolidates launch synonyms, prioritizes deadlines and exact archive, previews style without auto AI',async({page})=>{
 const now=Date.parse('2026-12-25T01:00:00Z');await page.clock.setFixedTime(new Date(now));
 const base='https://www.sanrio.co.jp/news/goods/';
 const item=(slug,title,impressions=0)=>({url:base+slug+'/',title,source:'サンリオ公式',date:'2026/12/24',recallArchive:impressions?{impressions}:null,facts:[{kind:'price',text:'価格：1,650円（税込）'}],paragraphs:['ポーチに入れてカスタマイズしたり、旅行先やお出かけ先で写真を撮ったりそれぞれの工夫で楽しむことができます。','はぴだんぶいのキャラクターの着ぐるみを着た小さなドール、全6種。','全長約70mmのドールです。']});
 const popular=item('popular','ぷちリカちゃん はぴだんぶいコレクション',34567),popular2={...popular,url:base+'popular-copy/'},other=item('other','クロミ リボンポーチ'),deadline=item('deadline','ハローキティ 予約セット'),past=item('past','ポチャッコ マスコット');
 const event=(v,kind,day='2026-12-26')=>({item:v,kind,day,label:day,offset:1});
 const dates=[event(popular,'発売'),event(popular,'登場'),event(popular2,'登場'),event(other,'発売'),event(deadline,'予約締切','2026-12-25'),event(popular,'予約開始','2026-12-26'),event(past,'登場')];
 await page.addInitScript(({past})=>{localStorage.setItem('sanrioCloudSyncKey','test-key');localStorage.setItem('sphRecallV1',JSON.stringify({marks:{[JSON.stringify([past.url.replace(/\/$/,''),'発売','2026-12-26','明日'])]:'done'},drafts:{},manual:[]}));},{past});
 let ai=0;
 const byUrl=Object.fromEntries([popular,popular2,other,deadline,past].map(r=>[r.url,r]));
 await page.route(/^https:\/\//,r=>{
  const u=new URL(r.request().url());
  if(u.pathname.endsWith('/news.php')&&u.searchParams.get('action')==='detail')return r.fulfill({json:{ok:true,item:byUrl[u.searchParams.get('url')]}});
  if(u.pathname.endsWith('/news.php')&&u.searchParams.get('action')==='post-ai-draft'){ai++;return r.fulfill({json:{ok:true,configured:true,text:'🎀💖【明日発売】💖🎀\nぷちリカちゃん はぴだんぶいコレクション\n12/26 発売予定\n1,650円（税込）'}});}
  if(u.pathname.endsWith('/api2580.php'))return r.fulfill({json:{ok:true,items:[]}});
  return r.fulfill({status:404,body:''});
 });
 await page.goto('/',{waitUntil:'load'});
 await page.evaluate(dates=>{window.sphRecallRelevant=()=>true;window.sphRecallSource=async()=>({dates,news:[],refreshFailed:false});},dates);
 await page.getByRole('tab',{name:'再告知'}).click();const list=page.locator('#recallList');
 await expect(list.locator('h3')).toHaveCount(4);
 await expect(list.locator('article').first()).toContainText('ハローキティ 予約セット');
 await expect(list.locator('article').nth(1)).toContainText('ぷちリカちゃん');
 await expect(list.locator('article').filter({hasText:'ぷちリカちゃん'})).toHaveCount(2);
 await expect(list).not.toContainText('ポチャッコ マスコット');
 const launch=list.locator('article').filter({hasText:'ぷちリカちゃん'}).filter({hasText:'発売'});
 await expect(launch).toHaveCount(1);await expect(launch).toContainText('34,567表示');
 await launch.getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#recallText')).toHaveValue(/全6種/);await expect(page.locator('#recallText')).toHaveValue(/1,650円/);
 const original=await page.locator('#recallText').inputValue();
 await page.locator('#recallDraftModes button[data-style="fancy"]').click();
 await expect(page.locator('#recallDraftPreview')).toHaveValue(/全6種/);await expect(page.locator('#recallDraftPreview')).toHaveValue(/1,650円/);
 await expect(page.locator('#recallText')).toHaveValue(original);
 await page.locator('#recallDraftModes button[data-style="cute"]').click();
 await expect(page.locator('#recallDraftPreview')).toHaveValue(/チェックして/);
 await page.locator('#recallAffiliateAmazon').fill('https://link.amazon/example');
 await page.locator('#recallAddLink').click();await page.locator('#recallDraftModes button[data-style="cute"]').click();
 await expect(page.locator('#recallDraftPreview')).toHaveValue(/https:\/\/link\.amazon\/example/);
 await page.locator('#recallDraftUse').click();
 await expect(page.locator('#recallText')).toHaveValue(/チェックして/);
 expect((await page.locator('#recallText').inputValue()).match(/#pr\b/g)).toHaveLength(1);
 expect((await page.locator('#recallText').inputValue()).endsWith('#サンリオ #pr')).toBe(true);
 expect(ai).toBe(0);
 await page.locator('#recallAiGenerate').click();
 await expect(page.locator('#recallDraftPreview')).toHaveValue(/明日発売/);
 expect(ai).toBe(1);await expect(page.locator('#recallText')).toHaveValue(/チェックして/);
 expect((await page.locator('#recallDraftPreview').inputValue()).endsWith('#pr')).toBe(true);
 await page.locator('#recallDraftCancel').click();
 await page.locator('#recallDone').click();await expect(list.locator('article').filter({hasText:'ぷちリカちゃん'})).toHaveCount(1);
 await page.locator('#recallFilters').getByRole('button',{name:'投稿済み'}).click();
 await expect(list.locator('article').filter({hasText:'ぷちリカちゃん'})).toHaveCount(1);
});

test('recall cleans official-style wording, keeps verified retailer timing, and uses JAN for normal goods',async({page})=>{
 const now=Date.parse('2026-12-25T01:00:00Z');await page.clock.setFixedTime(new Date(now));const base='https://www.sanrio.co.jp/news/goods/';
 const avail={url:base+'mx-avail-20261218/',title:'12/26（土）～アベイルにサンリオキャラクターの新作グッズが登場！',source:'アベイル',date:'2026/12/18',paragraphs:['ブラック系とピンク系のグッズがいろいろ並ぶよ♪ お出かけ先で楽しんでね☆','同日12：00から、オンラインストアで販売開始！'],facts:[]};
 const item={url:base+'demo-jan/',title:'12/26（土）～クロミ リボンポーチが発売！',source:'サンリオ公式',date:'2026/12/24',facts:[{kind:'jan',text:'JANコード：4901234567894'},{kind:'price',text:'価格：1,100円（税込）'}],paragraphs:['リボンをあしらったデザインのポーチです♪ お気に入りを見つけてね☆']};
 const event={url:base+'demo-event/',title:'12/26（土） ポチャッコがアリーナに登場！',source:'サンリオ公式',date:'2026/12/24',facts:[],paragraphs:[]};
 const events=[avail,item,event].map((item,i)=>({item,kind:i===2?'登場':'発売',day:'2026-12-26',offset:1,label:'12/26'}));
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 const byUrl=Object.fromEntries([avail,item,event].map(v=>[v.url,v]));
 await page.route(/^https:\/\//,r=>{const u=new URL(r.request().url());if(u.pathname.endsWith('/news.php')&&u.searchParams.get('action')==='detail')return r.fulfill({json:{ok:true,item:byUrl[u.searchParams.get('url')]}});if(u.pathname.endsWith('/api2580.php'))return r.fulfill({json:{ok:true,items:[]}});return r.fulfill({status:404,body:''});});
 await page.goto('/',{waitUntil:'load'});
 await page.evaluate(events=>{window.sphRecallRelevant=()=>true;window.sphRecallSource=async()=>({dates:events,news:[],refreshFailed:false});},events);
 await page.getByRole('tab',{name:'再告知'}).click();const list=page.locator('#recallList');
 await expect(list.locator('h3')).toHaveCount(3);
 await list.locator('article').filter({hasText:'アベイル'}).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#recallTitle')).toHaveText('アベイル サンリオキャラクターの新作グッズ');
 await expect(page.locator('#recallText')).toHaveValue(/しまむらパークは同日12:00/);
 const copy=await page.locator('#recallText').inputValue();expect(copy.match(/12\/26/g)).toHaveLength(1);expect(copy).not.toMatch(/[☆★♪♡♥]/u);expect(copy).not.toContain('楽しんで');
 await expect(page.locator('#recallAffiliateDetails')).not.toHaveAttribute('open','');await expect(page.locator('#recallLinkType')).toContainText('公式リンクを優先');await expect(page.locator('#recallOfficialLink')).toHaveAttribute('href',avail.url);await expect(page.locator('#recallReply')).toHaveValue(new RegExp('mx-avail-20261218'));
 await page.locator('#recallAffiliateDetails summary').click();await expect(page.locator('#recallSearchQuery')).not.toHaveValue(/12\/26/);
 await page.locator('#recallBackTop').click();
 await list.locator('article').filter({hasText:'クロミ'}).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#recallAffiliateDetails')).toHaveAttribute('open','');await expect(page.locator('#recallSearchQuery')).toHaveValue('4901234567894');
 await expect(page.locator('#recallQueryHint')).toContainText('JANで検索');await expect(page.locator('#recallText')).not.toHaveValue(/[☆★♪♡♥]/u);
 await page.locator('#recallSearchQuery').fill('クロミ リボンポーチ 手動検索');await page.locator('#recallDetailRetry').click();
 await expect(page.locator('#recallDetailStatus')).toContainText('取得しました');await expect(page.locator('#recallSearchQuery')).toHaveValue('クロミ リボンポーチ 手動検索');
 await page.locator('#recallQueryReset').click();await expect(page.locator('#recallSearchQuery')).toHaveValue('4901234567894');
 await page.locator('#recallBackTop').click();await list.locator('article').filter({hasText:'ポチャッコ'}).getByRole('button',{name:'投稿準備'}).click();
 await expect(page.locator('#recallLinkType')).toContainText('イベント');await expect(page.locator('#recallAffiliateDetails')).not.toHaveAttribute('open','');
});

test('recall finds saved links by exact split product name, avoids lookalikes, and expands readable body',async({page})=>{
 const now=Date.parse('2026-12-25T01:00:00Z');await page.clock.setFixedTime(new Date(now));
 const item={url:'https://toy.bandai.co.jp/ja/item/01_21091/',title:'ぷちとも Sanrio characters みんなでにっぽん',source:'バンダイ おもちゃ',date:'2026/12/22',schedule:'2026年12月26日発売',facts:[]};
 const other={url:'https://www.sanrio.co.jp/news/goods/past-test/',title:'サンリオキャラクターズ 防水ペンケース 特別デザイン',source:'サンリオ公式',date:'2026/12/22',schedule:'2026年12月26日発売',facts:[]};
 await page.addInitScript(({items,now})=>{localStorage.setItem('sanrioCloudSyncKey','test-key');localStorage.setItem('sanrioNewsListCacheV3:https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/api2580.php',JSON.stringify({version:1,savedAt:now,items}));},{items:[item,other],now});
 const byUrl=Object.fromEntries([item,other].map(v=>[v.url,v]));
 await page.route(/^https:\/\//,r=>{const u=new URL(r.request().url());if(u.pathname.endsWith('/news.php')&&u.searchParams.get('action')==='detail')return r.fulfill({json:{ok:true,item:byUrl[u.searchParams.get('url')]}});if(u.pathname.endsWith('/api2580.php'))return r.fulfill({json:{ok:true,items:[]}});return r.fulfill({status:404,body:''});});
 await page.goto('/',{waitUntil:'load'});
 await page.evaluate(async ({other,now})=>{
  await dbPut({id:'exact-title-only',title:'旧投稿',text:'🎀【新作情報】🎀\nぷちとも Sanrio characters\nみんなでにっぽん🌸\n詳細はこちら\nhttps://link.amazon/test-exact-archive\nhttps://a.r10.to/test-exact-archive',postedAt:'2026-12-21T00:00:00Z',productIds:[],xUrl:'https://x.com/example/status/123456789'});
  await dbPut({id:'lookalike-title',title:'ぷちとも Sanrio characters みんなでにっぽん BOXセット',text:'ぷちとも Sanrio characters みんなでにっぽん BOXセット\nhttps://link.amazon/test-incorrect-box',postedAt:'2026-12-22T00:00:00Z',productIds:[]});
  await newsRestoreDrafts();newsState.drafts.set(other.url,{item:{...other,images:[]},text:'既存の下書き',affiliateLinks:{amazon:'https://link.amazon/test-news-draft'},savedAt:now});
 },{other,now});
 await page.getByRole('tab',{name:'再告知'}).click();const list=page.locator('#recallList');
 await expect(list.locator('article').filter({hasText:'ぷちとも'})).toHaveCount(1);
 await expect(list.locator('article').filter({hasText:'ぷちとも'})).not.toContainText('過去投稿一致');
 await list.locator('article').filter({hasText:'ぷちとも'}).getByRole('button',{name:'投稿準備'}).click();
 const host=page.locator('#recallSavedLinks');
 await expect(host).toContainText('商品名一致・要確認');await expect(host.locator('a[href="https://link.amazon/test-exact-archive"]')).toHaveCount(1);await expect(host.locator('a[href="https://a.r10.to/test-exact-archive"]')).toHaveCount(1);
 await expect(host.locator('a[href="https://link.amazon/test-incorrect-box"]')).toHaveCount(0);
 await expect(page.locator('#recallAffiliateAmazon')).toHaveValue('');await expect(page.locator('#recallAffiliateRakuten')).toHaveValue('');
 await host.getByRole('button',{name:'同じ記録のAmazon・楽天を入力'}).click();
 await expect(page.locator('#recallAffiliateAmazon')).toHaveValue('https://link.amazon/test-exact-archive');await expect(page.locator('#recallAffiliateRakuten')).toHaveValue('https://a.r10.to/test-exact-archive');
 await expect(page.locator('#recallText')).not.toHaveValue(/test-exact-archive/);await expect(page.locator('#recallReply')).not.toHaveValue(/test-exact-archive/);
 await page.locator('#recallAddReply').click();await expect(page.locator('#recallReply')).toHaveValue(/test-exact-archive/);
 const body=page.locator('#recallText');
 for(const width of [320,390]){await page.setViewportSize({width,height:844});await expect.poll(()=>body.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(2);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 await body.fill(Array.from({length:24},(_,i)=>'投稿文の確認 '+i+'：長文を表示するテスト').join('\n'));
 await expect(page.locator('#recallTextExpand')).toBeVisible();await page.locator('#recallTextExpand').click();
 await expect.poll(()=>body.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(2);
 await page.locator('#recallTextExpand').click();await expect(page.locator('#recallTextExpand')).toHaveText('全文表示');
 await page.locator('#recallBackTop').click();await list.locator('article').filter({hasText:'防水ペンケース'}).getByRole('button',{name:'投稿準備'}).click();
 await expect(host).toContainText('ニュース下書き・掲載元一致');await expect(host.locator('a[href="https://link.amazon/test-news-draft"]')).toHaveCount(1);await expect(page.locator('#recallAffiliateAmazon')).toHaveValue('');
});
