const {test,expect}=require('@playwright/test');
const copy=require('../product-copy-style.js');
const now=Date.now(),postedAt=new Date(now-86400000).toISOString();
function posts(title='ウサハナ コスメポーチ'){
 return Array.from({length:8},(_,i)=>({id:'post'+i,title,postedAt,impressions:1000,urlClicks:i<4?80:8,bookmarks:5,text:(i<4?'柄が可愛いポーチ':'持ち歩きたいポーチ')+' ARCHIVE_PRIVATE_SENTINEL'}));
}
test('only a sufficient relevant type/character sample selects an anonymous style enum',()=>{
 const h=posts(),rate=copy.build(h,now);
 expect(rate({title:'ウサハナ コスメポーチ'})).toBe('design');
 expect(rate({title:'ポムポムプリン コスメポーチ'})).toBe('design'); // category scope if character data unavailable
 expect(rate({title:'クロミ 水筒'})).toBe('');
 expect(rate({title:'ウサハナ コスメポーチ',comparison:[{},{}]})).toBe('');
 expect(copy.build(h.slice(0,6),now)({title:h[0].title})).toBe('');
 expect(copy.build(h.map(x=>({...x,id:'same'})),now)({title:h[0].title})).toBe('');
 expect(copy.build(h.map(x=>({...x,urlClicks:40})),now)({title:h[0].title})).toBe('');
 expect(copy.build(h.map(x=>({...x,bookmarks:null})),now)({title:h[0].title})).toBe('');
});
test('browser user-triggered copy sends exact facts + anonymous style, no archive text or hidden personal note; optional photo remains off',async({page})=>{
 const url='https://item.rakuten.co.jp/shop/pouch/',link='https://a.r10.to/hPDrWT',item={url:'https://lovely-fancy.net/sanrio/2026/10/',title:'ウサハナ コスメポーチ',date:'2026-10-03',products:[{store:'楽天',url}],productIds:['rakuten:shop:pouch'],productInfo:{title:'ウサハナ コスメポーチ',itemCode:'shop:pouch',url,description:'ウサハナのイラスト入り。',specs:{サイズ:'約200×130mm'},images:[]}};
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
 await page.route('**/api2580.php?**',r=>r.fulfill({json:{ok:true,items:[]}}));
 await page.route('**/archive-media-batch.php?**',r=>r.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}}));
 await page.route('**/lovely-watch.php?**',r=>{
  const q=new URL(r.request().url()).searchParams;
  if(q.get('action')==='detail')return r.fulfill({json:{ok:true,item}});
  if(q.get('action')==='affiliate')return r.fulfill({json:{ok:true,affiliate:{itemCode:'shop:pouch',url:link}}});
  return r.fulfill({json:{ok:true,items:q.get('source')==='hatakeyama'?[]:[item],nextPage:null}});
 });
 const bodies=['🎀 ウサハナのイラスト入りコスメポーチ','💖 ウサハナのイラスト入り。約200×130mmのコスメポーチをチェック','✨ ウサハナ好きさんへ、コスメポーチも気になりますね。'];
 let payload;
 await page.route('**/news.php?**',r=>{
  if(new URL(r.request().url()).searchParams.get('action')!=='product-groq-draft')return r.fulfill({json:{ok:true,items:[]}});
  payload=r.request().postDataJSON();
  return r.fulfill({json:{ok:true,configured:true,generation:'verified-rewrite',copyQuality:'fan-v3',drafts:bodies.map(t=>({text:t+'\n'+link+'\n#pr'}))}});
 });
 await page.goto('/');await page.getByRole('tab',{name:'新着商品',exact:true}).click();await page.locator('#lovelyList button').click();
 await expect(page.locator('#lovelyRakuten')).toHaveValue(link);
 await page.evaluate(async rows=>{await dbPutMany(rows);document.getElementById('lovelyNote').value='HIDDEN_PERSONAL_NOTE';},posts());
 await page.locator('#lovelyPostAi').click();await expect(page.locator('#lovelyPostAiStatus')).toContainText('類似投稿の反応傾向');
 expect(payload.style).toBe('design');
 expect(payload.text).toContain('ウサハナのイラスト入り');expect(payload.text).toContain('約200×130mm');
 expect(JSON.stringify(payload)).not.toContain('ARCHIVE_PRIVATE_SENTINEL');expect(JSON.stringify(payload)).not.toContain('HIDDEN_PERSONAL_NOTE');
 expect(payload.photo).toBeUndefined();expect(payload.links).toEqual([{kind:'rakuten',url:link}]);
 await expect(page.locator('#lovelyAiChoices')).toBeVisible();
 await page.locator('#lovelyAiChoices [data-ai-choice="2"]').click();
 await expect(page.locator('#lovelyPostText')).toHaveValue(new RegExp(bodies[2]));
});
