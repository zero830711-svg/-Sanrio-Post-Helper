const {test,expect}=require('@playwright/test');

test('キャラ別新着は同一商品をまとめ、予約で絞り込み、端末に投稿候補を保存できる',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
  const shared={
    source:'リーメント',url:'https://www.re-ment.co.jp/product/kitty-kuromi/',
    title:'ハローキティとクロミのポーチ',jan:'1234567890123',products:[],
    schedule:'予約開始日：2099年12月13日',facts:[{text:'価格：1,100円'}]
  };
  const shop={
    ...shared,source:'サンリオ公式 楽天市場店',url:'https://item.rakuten.co.jp/sanrio/kitty-kuromi/',
    title:'クロミのポーチ',schedule:'',facts:[]
  };
  const other={
    source:'リーメント',url:'https://www.re-ment.co.jp/product/charmmy/',title:'チャーミーキティのケース',products:[]
  };
  const extras=Array.from({length:30},(_,index)=>({
    source:'リーメント',url:'https://www.re-ment.co.jp/product/cinnamoroll-'+index,title:'シナモロール 商品 '+index,products:[]
  }));
  await page.route('**/api2580.php?**',route=>route.fulfill({json:{ok:true,items:[]}}));
  await page.route('**/archive-media-batch.php?**',route=>route.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}}));
  await page.route('**/lovely-watch.php?**',route=>{
    const query=new URL(route.request().url()).searchParams;
    if(query.get('action')==='detail'){
      return route.fulfill({json:{ok:true,item:[shared,shop].find(item=>item.url===query.get('url'))}});
    }
    const items=query.get('source')==='rement'?[shared,other,...extras]:query.get('source')==='sanrio'?[shop]:[];
    return route.fulfill({json:{ok:true,items}});
  });
  await page.goto('/');
  const tab=page.getByRole('tab',{name:'キャラ別新着'});
  const panel=page.getByRole('tabpanel',{name:'キャラ別新着'});
  const card=panel.locator('.character-product');
  await expect(page.getByRole('tab',{name:'楽天ファッション'}).locator('xpath=following-sibling::button[1]')).toHaveAccessibleName('キャラ別新着');
  const tabs=page.getByRole('tablist',{name:'投稿候補の切り替え'});
  for(const width of [320,375,402]){
    await page.setViewportSize({width,height:844});
    const positions=await tabs.getByRole('tab').evaluateAll(buttons=>buttons.map(button=>{
      const {x,y,right,height}=button.getBoundingClientRect();
      const range=document.createRange();
      range.selectNodeContents(button);
      const label=range.getBoundingClientRect();
      return {x,y,right,height,labelFits:label.left>=x&&label.right<=right};
    }));
    expect(positions).toHaveLength(10);expect(new Set(positions.map(p=>p.y)).size).toBe(2);
    expect(positions[6].x).toBeGreaterThan(positions[5].x);
    expect(positions[5].right).toBeLessThanOrEqual(width);
    expect(positions.every(position=>position.height>=44&&position.labelFits)).toBe(true);
    expect(await tabs.evaluate(list=>list.scrollWidth===list.clientWidth)).toBe(true);
  }
  await page.getByRole('tab',{name:'今日の候補'}).press('End');await expect(page.locator('#homeRecallTab')).toBeFocused();await page.keyboard.press('ArrowLeft');
  await expect(tab).toBeFocused();
  await expect(tab).toHaveAttribute('aria-selected','true');
  expect(await tabs.evaluate(list=>list.scrollLeft)).toBe(0);
  await expect(panel.locator('#characterStatus')).toContainText('取得完了');
  await expect(card).toHaveCount(30);
  await panel.getByRole('button',{name:'もっと見る'}).click();
  await expect(card).toHaveCount(32);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);

  const picker=panel.getByRole('group',{name:'キャラクター'});
  await expect(panel.getByRole('combobox',{name:'キャラを選ぶ'})).toHaveCount(0);
  for(const width of [320,402]){
    await page.setViewportSize({width,height:844});
    const pickerLayout=await picker.evaluate(group=>({
      rows:new Set([...group.children].map(button=>button.getBoundingClientRect().top)).size,
      fits:group.scrollWidth===group.clientWidth
    }));
    expect(pickerLayout.rows).toBeGreaterThan(1);
    expect(pickerLayout.fits).toBe(true);
    const compact=await card.first().evaluate(product=>{
      const height=selector=>product.querySelector(selector).getBoundingClientRect().height;
      const actions=product.querySelector('.character-actions');
      return {
        row:height('.character-product-row'),thumb:height('.lovely-thumb'),
        card:product.getBoundingClientRect().height,
        actionsFit:actions.scrollWidth===actions.clientWidth
      };
    });
    expect(compact.row).toBe(compact.thumb);
    expect(compact.card-compact.thumb).toBeLessThanOrEqual(10);
    expect(compact.actionsFit).toBe(true);
  }
  await picker.getByRole('button',{name:'はぴだんぶい',exact:true}).click();
  expect(await picker.evaluate(group=>group.scrollLeft)).toBe(0);
  await expect(picker.getByRole('button',{name:'はぴだんぶい',exact:true})).toHaveAttribute('aria-pressed','true');
  await picker.getByRole('button',{name:'ハローキティ',exact:true}).click();
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('1,100円');
  const shopLink=card.getByRole('link',{name:'サンリオ公式 楽天市場店を開く'});
  await expect(shopLink).toBeHidden();
  await card.getByRole('button',{name:'詳細を確認'}).click();
  await expect(shopLink).toBeVisible();
  await expect(shopLink).toHaveAttribute('href',shop.url);
  await card.getByRole('button',{name:'詳細を閉じる'}).click();
  await expect(shopLink).toBeHidden();
  await picker.getByRole('button',{name:'クロミ',exact:true}).click();
  await panel.getByRole('combobox',{name:'商品の種類'}).selectOption('reservation');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('予約開始 2099年12月13日');
  await card.getByRole('button',{name:'候補に追加'}).click();
  await panel.getByRole('button',{name:'クロミを固定'}).click();
  await panel.getByRole('combobox',{name:'商品の種類'}).selectOption('saved');
  await card.getByRole('button',{name:'投稿準備'}).click();
  await expect(panel.locator('#lovelyEditor')).toBeVisible();
  await expect(panel.locator('#lovelyConfirmed')).toBeEnabled();
  await panel.locator('#lovelyBack').click();
  await expect(panel.getByRole('combobox',{name:'商品の種類'})).toHaveValue('saved');
  await expect(card.getByRole('button',{name:'投稿準備'})).toBeFocused();

  await page.reload();
  await tab.click();
  const pinned=panel.locator('#characterPicker').getByRole('button',{name:'クロミ'});
  await pinned.click();
  await expect(pinned).toHaveAttribute('aria-pressed','true');
  await expect(panel.getByRole('button',{name:'クロミの固定を解除'})).toBeVisible();
  await panel.getByRole('combobox',{name:'商品の種類'}).selectOption('saved');
  await expect(card).toHaveCount(1);
  await card.getByRole('button',{name:'追加済み（解除）'}).click();
  await expect(card).toHaveCount(0);
});

test('更新詳細を閉じて商品を見せ、未取得だけ再試行し、確認済みの日付で並べ替える',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
  const items=[
    {title:'クロミ 日付未確認の商品',firstSeenAt:'2026-12-11T00:00:00Z',schedule:''},
    {title:'クロミ 次回発売の商品',firstSeenAt:'2026-12-10T00:00:00Z',schedule:'発売日：2099年12月19日'},
    {title:'クロミ まもなく予約の商品',firstSeenAt:'2026-12-09T00:00:00Z',schedule:'予約開始日：2099年12月13日'},
    {title:'クロミ 発売月のみ確認の商品',firstSeenAt:'2026-12-08T00:00:00Z',schedule:'発売時期：2099年11月'}
  ].map((item,index)=>({...item,source:'リーメント',url:'https://www.re-ment.co.jp/product/date-'+index,products:[]}));
  const sources=[];
  await page.route('**/api2580.php?**',route=>route.fulfill({json:{ok:true,items:[]}}));
  await page.route('**/archive-media-batch.php?**',route=>route.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}}));
  await page.route('**/lovely-watch.php?**',route=>{
    const source=new URL(route.request().url()).searchParams.get('source')||'lovely';
    const partial=source==='rement'&&!sources.includes(source);
    sources.push(source);
    return route.fulfill({json:{ok:true,items:source==='rement'?items:[],partial,warnings:partial?['一部ページの確認が必要です。']:[]}});
  });

  await page.goto('/');
  await page.getByRole('tab',{name:'キャラ別新着'}).click();
  const panel=page.getByRole('tabpanel',{name:'キャラ別新着'});
  const cards=panel.locator('.character-product');
  const status=panel.locator('#characterStatus');
  await expect(status).toHaveText(/^\d{2}:\d{2}更新 · 一部未取得$/);
  await expect(panel.getByText('一部ページの確認が必要です。')).toBeHidden();
  await expect(cards.first()).toContainText('発売・価格未確認');
  await expect(cards.first().locator('strong')).toHaveCSS('-webkit-line-clamp','2');
  await status.click();
  await expect(panel.getByText('一部ページの確認が必要です。')).toBeVisible();
  const before=sources.length;
  await panel.getByRole('button',{name:'未取得の情報元を再試行'}).click();
  await expect(status).toContainText('取得完了');
  expect(sources.slice(before)).toEqual(['rement']);
  await expect(panel.getByRole('button',{name:'未取得の情報元を再試行'})).toBeHidden();
  await status.click();

  const order=panel.getByRole('combobox',{name:'並び順'});
  await order.selectOption('upcoming');
  await expect(cards.locator('strong')).toHaveText([items[2].title,items[1].title,items[0].title,items[3].title]);
  await order.selectOption('recent');
  await expect(cards.locator('strong')).toHaveText(items.map(item=>item.title));
});

test('件数が少ないキャラは取得済みの続きと明記されたラインナップから商品を追加する',async({page})=>{
  const item=(key,title,extra={})=>({
    source:'リーメント',url:'https://www.re-ment.co.jp/product/coverage-'+key,title,products:[],...extra
  });
  const introduced=item('used','タキシードサム 紹介済み');
  const first=item('first','タキシードサム 最初の商品');
  const lineup=item('lineup','サンリオ アクリルチャーム',{productInfo:{description:'ラインナップ：ポチャッコ、タキシードサム'}});
  const related=item('related','サンリオ 別の商品',{productInfo:{description:'関連商品：タキシードサム'}});
  const last=item('last','タキシードサム 追加ページの商品');
  const official={source:'サンリオ公式 楽天市場店',url:'https://item.rakuten.co.jp/sanrio/sam-fixture/',title:'タキシードサム 公式店のマスコット',products:[]};
  await page.addInitScript(url=>{
    localStorage.setItem('sanrioCloudSyncKey','test-key');
    localStorage.setItem('sphLovelyDiscoveryV1',JSON.stringify({hidden:{[url]:'used'}}));
  },introduced.url);
  await page.route('**/api2580.php?**',route=>route.fulfill({json:{ok:true,items:[]}}));
  await page.route('**/archive-media-batch.php?**',route=>route.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}}));
  const pages=[],officialSearches=[];
  await page.route('**/lovely-watch.php?**',route=>{
    const query=new URL(route.request().url()).searchParams,source=query.get('source')||'lovely',number=Number(query.get('page')||1);
    if(source==='sanrio'&&query.get('character')==='タキシードサム'){
      officialSearches.push(number);
      return route.fulfill({json:{ok:true,items:[official,{...official,url:'https://item.rakuten.co.jp/sanrio/unrelated-fixture/',title:'別のキャラの商品'}]}});
    }
    if(source==='sunart')return route.fulfill({json:{ok:true,items:[],partial:true,warnings:['サンアートは一部未取得です。']}});
    if(source!=='rement')return route.fulfill({json:{ok:true,items:[]}});
    pages.push(number);
    return route.fulfill({json:{ok:true,items:[[first,introduced],[lineup,related],[last],[]][number-1],nextPage:number<4?number+1:null}});
  });
  await page.goto('/');
  await page.getByRole('tab',{name:'キャラ別新着'}).click();
  const panel=page.getByRole('tabpanel',{name:'キャラ別新着'});
  const count=panel.locator('#characterCount');
  await expect(panel.locator('#characterStatus')).toContainText('一部未取得');
  await expect(count).toContainText('取得済み 1件');
  await panel.getByRole('button',{name:'タキシードサム',exact:true}).click();
  await expect(count).toHaveText('タキシードサム · 取得済み 4件');
  await expect(panel.locator('.character-product').filter({hasText:lineup.title})).toHaveCount(1);
  await expect(panel.locator('.character-product').filter({hasText:related.title})).toHaveCount(0);
  expect(pages).toEqual([1,2,3]);
  expect(officialSearches).toEqual([1]);
  await expect(panel.locator('.character-product').filter({hasText:official.title})).toHaveCount(1);
  await expect(panel.locator('.character-product').filter({hasText:'別のキャラの商品'})).toHaveCount(0);
  await panel.getByRole('combobox',{name:'商品の種類'}).selectOption('all-introduced');
  await expect(count).toHaveText('タキシードサム · 取得済み 5件');
  await panel.getByRole('button',{name:'次の商品を取得'}).click();
  await expect(panel.getByRole('button',{name:'次の商品を取得'})).toBeHidden();
  await expect(panel.locator('#characterStatus')).toContainText('一部未取得');
  expect(pages).toEqual([1,2,3,4]);
});

test('キャラ別の商品7点をまとめ、写真を合成して投稿後に一括で記録できる',async({page})=>{
  const names=['バニティポーチ','折り畳みミラー','アクリルキーホルダー','ぬいぐるみヘアゴム','洗濯ネット2P','窓付きポーチ','折りたたみ傘ポーチ'];
  const affiliate='https://hb.afl.rakuten.co.jp/hgc/example-link/?pc=exact-product';
  const summaryLink='https://a.r10.to/hDemoLink?x=A%2Fb';
  const items=names.map((name,index)=>({
    title:'シュガーバニーズ '+name+' サンキューマート公式',source:'サンキューマート公式 楽天市場店',
    url:'https://item.rakuten.co.jp/thank-you-mart/batch-'+index+'/',products:[],
    ...(index===0?{matchedAffiliate:{itemCode:'thank-you-mart:batch-0',url:affiliate}}:{}),
    productInfo:{itemCode:'thank-you-mart:batch-'+index,images:['https://image.rakuten.co.jp/thank-you-mart/cabinet/item-'+index+'.png'],imageProofs:['proof-'+index]}
  }));
  const photo=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwnwAFBQIAWkX8WQAAAABJRU5ErkJggg==','base64');
  const images=[],directDownloads=[];
  await page.addInitScript(()=>{
    localStorage.setItem('sanrioCloudSyncKey','test-key');
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedBatchText=text;}}});
    Object.defineProperty(navigator,'canShare',{value:()=>true});
    Object.defineProperty(navigator,'share',{value:async data=>{window.batchChatGPTShare={text:data.text,files:data.files?.length||0};}});
  });
  await page.route('**/api2580.php?**',route=>route.fulfill({json:{ok:true,items:[]}}));
  await page.route('**/archive-media-batch.php?**',route=>route.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}}));
  await page.route('https://image.rakuten.co.jp/**',route=>{
    const url=route.request().url();
    if(route.request().resourceType()==='fetch'){
      directDownloads.push(url);
      if(url.endsWith('/item-0.png'))return route.abort();
    }
    const usable=url.endsWith('/item-1.png');
    return route.fulfill({body:photo,contentType:'image/png',headers:usable?{'Access-Control-Allow-Origin':'*'}:{}});
  });
  await page.route('**/lovely-watch.php?**',route=>{
    const query=new URL(route.request().url()).searchParams;
    if(query.get('action')==='image'){
      images.push(query.get('code'));
      const item=items.find(entry=>entry.productInfo.itemCode===query.get('code'));
      expect(query.get('photo')).toBe(item.productInfo.images[0]);
      expect(query.get('photoProof')).toBe(item.productInfo.imageProofs[0]);
      if(['thank-you-mart:batch-0','thank-you-mart:batch-1'].includes(query.get('code')))return route.fulfill({status:502,json:{ok:false}});
      return route.fulfill({body:photo,contentType:'image/png'});
    }
    return route.fulfill({json:{ok:true,items:query.get('source')==='thankyou-shop'?items:[]}});
  });

  await page.goto('/');
  await page.getByRole('tab',{name:'キャラ別新着'}).click();
  const panel=page.getByRole('tabpanel',{name:'キャラ別新着'});
  await expect(panel.locator('#characterStatus')).toContainText('取得完了');
  await panel.getByRole('button',{name:'シュガーバニーズ',exact:true}).click();
  await panel.getByRole('button',{name:'まとめ投稿',exact:true}).click();
  for(const name of names){
    await panel.locator('.character-product').filter({hasText:'シュガーバニーズ '+name+' サンキューマート公式'}).getByRole('button',{name:'選ぶ',exact:true}).click();
  }
  await expect(panel.locator('#characterBatchCount')).toHaveText('7件選択');
  await panel.getByRole('button',{name:'まとめて準備'}).click();
  const editor=panel.locator('#newsBatchEditor');
  await expect(editor.getByRole('heading')).toHaveText('キャラ別商品のまとめ投稿');
  const text=editor.getByRole('textbox',{name:'投稿文（編集できます）'});
  await expect(text).toHaveValue(/シュガーバニーズ グッズまとめ/);
  for(const name of names)expect(await text.inputValue()).toContain('💖 '+name);
  const status=editor.locator('#newsBatchStatus');
  const previews=editor.locator('#newsBatchPreview img');
  const modes=editor.getByRole('group',{name:'写真まとめ'});
  await expect(status).toContainText('写真 6件');
  await expect(status).toContainText('1件は未取得');
  await expect(previews).toHaveCount(2);
  const missing=editor.getByLabel(/件目の端末写真を選ぶ/);
  await expect(missing).toHaveCount(1);
  await missing.setInputFiles({name:'vanity.png',mimeType:'image/png',buffer:photo});
  await expect(status).toContainText('写真 7件');
  await modes.getByRole('button',{name:'全部を1枚'}).click();
  await expect(previews).toHaveCount(1);
  await expect(modes.getByRole('button',{name:'全部を1枚'})).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>previews.first().evaluate(img=>[img.naturalWidth,img.naturalHeight])).toEqual([1600,1600]);
  await modes.getByRole('button',{name:'個別写真'}).click();
  await expect(previews).toHaveCount(7);
  await modes.getByRole('button',{name:'6枚ずつ'}).click();
  await expect(previews).toHaveCount(2);
  await modes.getByRole('button',{name:'4枚ずつ'}).click();
  await expect(status).toContainText('写真 7件 · 共有写真 2枚');
  expect(images).toHaveLength(7);
  expect(directDownloads.map(url=>url.split('/').at(-1)).sort()).toEqual(['item-0.png','item-1.png']);
  expect(new Set(images)).toEqual(new Set(items.map(item=>item.productInfo.itemCode)));
  await editor.getByText('紹介リンクを確認・追加').click();
  const common=editor.getByRole('textbox',{name:'まとめ用の紹介リンク'});
  await expect(editor.getByRole('textbox',{name:items[0].title,exact:true})).toHaveValue(affiliate);
  await common.fill('https://item.rakuten.co.jp/thank-you-mart/not-an-affiliate/');
  await editor.getByRole('button',{name:'ChatGPTへ送る'}).click();
  await expect(common).toHaveAttribute('aria-invalid','true');
  expect(await page.evaluate(()=>window.batchChatGPTShare)).toBeUndefined();
  await common.fill(summaryLink);
  await editor.getByRole('button',{name:'依頼文をコピー'}).click();
  await expect.poll(()=>page.evaluate(()=>window.copiedBatchText)).toContain(summaryLink);
  await editor.getByRole('button',{name:'ChatGPTへ送る'}).click();
  const shared=await page.evaluate(()=>window.batchChatGPTShare);
  expect(shared.files).toBe(2);
  expect(shared.text).toContain('出力は投稿文のテキストだけ');
  expect(shared.text).toContain('まとめ用紹介リンク：\n'+summaryLink);
  expect(shared.text).toContain('紹介URL：'+affiliate);
  expect(shared.text).toContain('#pr');
  await expect(editor.getByRole('button',{name:'X投稿後にまとめて投稿済み'})).toBeDisabled();
  await editor.getByRole('button',{name:'本文をコピー'}).click();
  await expect.poll(()=>page.evaluate(()=>window.copiedBatchText)).toContain('折りたたみ傘ポーチ');
  await editor.getByRole('button',{name:'X投稿後にまとめて投稿済み'}).click();
  await expect(panel.locator('#characterActionStatus')).toContainText('まとめて投稿済み');
  await expect(panel.locator('.character-product')).toHaveCount(0);
  expect(await page.evaluate(urls=>{
    const saved=JSON.parse(localStorage.getItem('sphLovelyDiscoveryV1'));
    return urls.every(url=>saved.hidden[url]==='used');
  },items.map(item=>item.url))).toBe(true);
});

test('ほかのキャラを別名で検索し、商品を絞り込んで固定できる',async({page})=>{
  const items=[
    {title:'USAHANA ハンドタオル',url:'https://www.re-ment.co.jp/product/usahana/'},
    {title:'ヨシキティ ミニポーチ',url:'https://www.re-ment.co.jp/product/yoshikitty/'},
    {title:'ハローキティ ポーチ',url:'https://www.re-ment.co.jp/product/kitty/'}
  ].map(item=>({...item,source:'リーメント',products:[]}));
  await page.addInitScript(()=>{
    localStorage.setItem('sanrioCloudSyncKey','test-key');
    if(!localStorage.getItem('sphLovelyDiscoveryV1'))localStorage.setItem('sphLovelyDiscoveryV1',JSON.stringify({
      characterPins:['ミュークルドリーミー','おさるのもんきち','yoshikitty']
    }));
  });
  await page.route('**/api2580.php?**',route=>route.fulfill({json:{ok:true,items:[]}}));
  await page.route('**/archive-media-batch.php?**',route=>route.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}}));
  await page.route('**/lovely-watch.php?**',route=>{
    const source=new URL(route.request().url()).searchParams.get('source');
    return route.fulfill({json:{ok:true,items:source==='rement'?items:[]}});
  });
  await page.goto('/');
  await page.getByRole('tab',{name:'キャラ別新着'}).click();
  const panel=page.getByRole('tabpanel',{name:'キャラ別新着'});
  const more=panel.getByText('ほかのキャラ（1）');
  const extra=panel.getByRole('group',{name:'ほかのキャラ'});
  const main=panel.getByRole('group',{name:'キャラクター'});
  await expect(extra).toBeHidden();
  await more.click();
  await expect(extra.getByRole('button')).toHaveText(['ウサハナ']);
  for(const name of ['ミュークルドリーミー','おさるのもんきち','yoshikitty','ハミングミント']){
    await expect(panel.getByRole('button',{name,exact:true})).toHaveCount(0);
  }
  await panel.getByRole('searchbox',{name:'キャラ名で検索'}).fill('ヨシキティ');
  await expect(extra.getByText('一致するキャラはありません。')).toBeVisible();
  await panel.getByRole('searchbox',{name:'キャラ名で検索'}).fill('うさはな');
  await expect(extra.getByRole('button')).toHaveCount(1);
  await extra.getByRole('button',{name:'ウサハナ'}).click();
  await expect(extra).toBeHidden();
  await expect(main.getByRole('button',{name:'ウサハナ'})).toHaveAttribute('aria-pressed','true');
  await expect(panel.locator('.character-product strong')).toHaveText(['USAHANA ハンドタオル']);
  await panel.getByRole('button',{name:'ウサハナを固定'}).click();
  await main.getByRole('button',{name:'ハローキティ',exact:true}).click();
  await expect(panel.locator('.character-product strong')).toHaveText(['ハローキティ ポーチ']);
  await page.reload();
  await page.getByRole('tab',{name:'キャラ別新着'}).click();
  await expect(main.getByRole('button').nth(1)).toHaveText('ウサハナ');
});

test('新着にないがおぱわるぅを楽天公式店で直接検索し、投稿準備に使える',async({page})=>{
  const item={
    source:'サンリオ公式 楽天市場店',url:'https://item.rakuten.co.jp/sanrio/char-test/',
    title:'がおぱわるぅ カスタムタグチャーム',products:[],productIds:['rakuten:sanrio:char-test'],
    productInfo:{itemCode:'sanrio:char-test',images:[]}
  };
  const requests=[];
  await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
  await page.route('**/api2580.php?**',route=>route.fulfill({json:{ok:true,items:[]}}));
  await page.route('**/archive-media-batch.php?**',route=>route.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}}));
  await page.route('**/lovely-watch.php?**',route=>{
    const query=new URL(route.request().url()).searchParams;
    if(query.get('action')==='detail'){
      requests.push({code:query.get('code')});
      return route.fulfill({json:{ok:true,item}});
    }
    if(query.has('character')){
      requests.push({name:query.get('character'),source:query.get('source')});
      return route.fulfill({json:{ok:true,items:[item,{...item,url:'https://item.rakuten.co.jp/sanrio/other/',title:'無関係なポーチ'}]}});
    }
    return route.fulfill({json:{ok:true,items:[]}});
  });
  await page.goto('/');
  await page.getByRole('tab',{name:'キャラ別新着'}).click();
  const panel=page.getByRole('tabpanel',{name:'キャラ別新着'});
  await expect(panel.locator('#characterStatus')).toContainText('取得完了');
  await expect(panel.getByText('ほかのキャラ（0）')).toBeHidden();
  await panel.getByRole('button',{name:'がおぱわるぅ',exact:true}).click();
  await expect(panel.locator('#characterShopStatus')).toHaveText('楽天公式店で1件取得');
  await expect(panel.locator('.character-product strong')).toHaveText([item.title]);
  await expect(panel.getByRole('link',{name:'楽天市場で探す'})).toHaveAttribute('href',/search\.rakuten\.co\.jp/);
  await panel.getByRole('button',{name:'投稿準備'}).click();
  await expect(panel.locator('#lovelyTitle')).toHaveText(item.title);
  await expect(panel.locator('#lovelyConfirmed')).toBeEnabled();
  expect(requests).toEqual([{name:'がおぱわるぅ',source:'sanrio'},{code:'sanrio:char-test'}]);
});

test('Amazonの照合済み商品を追加し、楽天と同じJANは1行にまとめて紹介リンクを引き継ぐ',async({page})=>{
  const rakuten={
    title:'がおぱわるぅ マスコットホルダー',source:'サンリオ公式 楽天市場店',url:'https://item.rakuten.co.jp/sanrio/n-2410-664367/',
    products:[],productIds:['rakuten:sanrio:n-2410-664367'],productInfo:{itemCode:'sanrio:n-2410-664367',images:[]},
  };
  const matches=[
    {asin:'B000000001',jan:'4550624664363',url:'https://www.amazon.co.jp/dp/B000000001?tag=test-22'},
    {asin:'B000000002',jan:'4550624664301',url:'https://www.amazon.co.jp/dp/B000000002?tag=test-22'},
    {asin:'B000000003',jan:'9999999999999',url:'https://www.amazon.co.jp/dp/B000000003?tag=test-22'},
  ];
  await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','test-key'));
  await page.route('**/api2580.php?**',route=>route.fulfill({json:{ok:true,items:[]}}));
  await page.route('**/archive-media-batch.php?**',route=>route.fulfill({json:{ok:true,items:[],manifest:[],stats:{}}}));
  await page.route('**/lovely-watch.php?**',route=>{
    const query=new URL(route.request().url()).searchParams;
    return route.fulfill({json:{ok:true,items:query.get('source')==='sanrio'?[rakuten]:[]}});
  });
  const retailer={asin:'B000000004',jan:'4548643197801',url:'https://www.amazon.co.jp/dp/B000000004?tag=test-22',
    seller:'テスト玩具店',needsSellerReview:true};
  await page.route('**/amazon-creators.php?action=verified-character',route=>{
    const query=route.request().postDataJSON();
    if(query.keywords===retailer.jan){
      expect(query).toEqual({keywords:retailer.jan,jans:[retailer.jan],page:1});
      return route.fulfill({json:{ok:true,items:[retailer],hasMore:false}});
    }
    if(query.keywords==='4548643197818'){
      expect(query).toEqual({keywords:'4548643197818',jans:['4548643197818'],page:1});
      return route.fulfill({json:{ok:true,items:[],hasMore:false}});
    }
    expect(query).toEqual({keywords:'がおぱわるぅ',jans:['4550624664301','4550624664363','4550624152075','4548643197801','4548643197818'],page:1});
    return route.fulfill({json:{ok:true,items:matches,hasMore:false}});
  });
  await page.goto('/');
  await page.getByRole('tab',{name:'キャラ別新着'}).click();
  const panel=page.getByRole('tabpanel',{name:'キャラ別新着'});
  await panel.getByRole('button',{name:'がおぱわるぅ',exact:true}).click();
  await expect(panel.locator('.character-product')).toHaveCount(1);
  await panel.getByRole('button',{name:'Amazonの商品を探す'}).click();
  await expect(panel.locator('.character-product')).toHaveCount(2);
  await expect(panel.locator('#characterAmazonStatus')).toContainText('2件追加');
  const combined=panel.locator('.character-product').filter({hasText:rakuten.title});
  await combined.getByRole('button',{name:'詳細を確認'}).click();
  await expect(combined.getByRole('link',{name:'Amazon.co.jp（販売元確認）を開く'})).toHaveAttribute('href',matches[0].url);
  const amazon=panel.locator('.character-product').filter({hasText:'がおぱわるぅ ぬいぐるみ'});
  await amazon.getByRole('button',{name:'投稿準備'}).click();
  await expect(panel.locator('#lovelyAmazon')).toHaveValue(matches[1].url);
  await panel.locator('#lovelyBack').click();
  await panel.getByRole('button',{name:'メーカー品をJANで探す'}).click();
  await expect(panel.locator('#characterAmazonReviewLabel')).toHaveText('Amazonの販売元を確認（1件）');
  await expect(panel.locator('#characterResults .character-product')).toHaveCount(2);
  await panel.locator('#characterAmazonReviewLabel').click();
  await expect(panel.getByText('ナカジマコーポレーション ／ 販売元 テスト玩具店', {exact:true})).toBeVisible();
  await expect(panel.getByRole('link',{name:'Amazonで販売元を確認'})).toHaveAttribute('href',retailer.url);
  await panel.getByRole('button',{name:'確認して一覧に追加'}).click();
  await expect(panel.locator('#characterResults .character-product')).toHaveCount(3);
  await panel.getByRole('button',{name:'まとめ投稿',exact:true}).click();
  for(const row of await panel.locator('#characterResults .character-product').all())await row.getByRole('button',{name:'選ぶ'}).click();
  await panel.getByRole('button',{name:'まとめて準備'}).click();
  await panel.locator('#newsBatchAffiliateSummary').click();
  const links=await panel.locator('#newsBatchItemLinks textarea').evaluateAll(fields=>fields.map(field=>field.value));
  expect(links).toEqual(expect.arrayContaining([...matches.slice(0,2),retailer].map(match=>match.url)));
});
