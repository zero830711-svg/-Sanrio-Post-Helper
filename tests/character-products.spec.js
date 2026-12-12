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
  await expect(page.getByRole('tab',{name:'楽天ファッション'}).locator('xpath=following-sibling::button[1]')).toHaveText('キャラ別新着');
  await tab.click();
  await expect(panel.locator('#characterStatus')).toContainText('取得した順');
  await expect(card).toHaveCount(30);
  await panel.getByRole('button',{name:'もっと見る'}).click();
  await expect(card).toHaveCount(32);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);

  await panel.getByRole('button',{name:'ハローキティ',exact:true}).click();
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('1,100円');
  await card.getByText('詳細を確認').click();
  await expect(card.getByRole('link',{name:'サンリオ公式 楽天市場店を開く'})).toHaveAttribute('href',shop.url);
  await panel.getByRole('button',{name:'クロミ',exact:true}).click();
  await panel.getByRole('combobox',{name:'商品の種類'}).selectOption('reservation');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('予約開始 2099年12月13日');
  await card.getByRole('button',{name:'投稿候補に追加'}).click();
  await panel.getByRole('button',{name:'キャラを固定'}).click();
  await panel.getByRole('combobox',{name:'商品の種類'}).selectOption('saved');
  await card.getByRole('button',{name:'投稿準備'}).click();
  await expect(panel.locator('#lovelyEditor')).toBeVisible();
  await expect(panel.locator('#lovelyConfirmed')).toBeEnabled();
  await panel.locator('#lovelyBack').click();
  await expect(panel.getByRole('combobox',{name:'商品の種類'})).toHaveValue('saved');
  await expect(card.getByRole('button',{name:'投稿準備'})).toBeFocused();

  await page.reload();
  await tab.click();
  await expect(panel.locator('#characterPicker button').nth(1)).toHaveText('クロミ');
  await panel.getByRole('combobox',{name:'商品の種類'}).selectOption('saved');
  await expect(card).toHaveCount(1);
  await card.getByRole('button',{name:'追加済み（解除）'}).click();
  await expect(card).toHaveCount(0);
});
