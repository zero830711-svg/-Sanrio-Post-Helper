import importlib.util,sys,json,unittest
from pathlib import Path
from unittest.mock import patch
from lxml import html
path=Path(__file__).resolve().parents[1]/'scripts'/'sanrio-overseas.py'
spec=importlib.util.spec_from_file_location('so',path);so=importlib.util.module_from_spec(spec);spec.loader.exec_module(so)
class TestOfficial(unittest.TestCase):
 def test_sources_and_seed(self):
  self.assertEqual(len(so.SOURCES),26)
  self.assertEqual({s[2] for s in so.SOURCES},{'TW','KR','CN','HK'})
  seeds=so.seed_rows();self.assertTrue(all(r['verification']=='official' and r['manualVerified'] for r in seeds))
  tw=[r for r in seeds if r['sourceId']=='tw711'];self.assertEqual(len({r['identity'] for r in tw}),2)
  self.assertTrue(all(not r['dateFacts'].get('release') for r in tw))
  self.assertEqual(seeds[0]['dateFacts']['pickup'],'2026-12-31')
 def test_photo_scope(self):
  raw='http://wx2.sinaimg.cn/middle/abc.jpg'
  self.assertEqual(so.image_urls('https://www.sina.cn/',[raw,'https://evil.example/p.jpg','https://tvax2.sinaimg.cn/avatar.jpg','https://shoplineimg.com/other/p.jpg']),['https://wx2.sinaimg.cn/middle/abc.jpg'])
 def test_easycard(self):
  day=so.today().isoformat()
  d=html.fromstring(f'<div class="item"><div class="cover"><h3 class="head">三麗鷗玩伴變裝SuperCard造型悠遊卡-酷洛米</h3><p>發行日期：{day}<br>售價：每張新臺幣498元</p></div><div class="inner"><h3 class="title">三麗鷗玩伴變裝SuperCard造型悠遊卡-酷洛米</h3><div class="img"><img src="/_upload/images/one.jpg"></div></div></div>')
  r=so.easycard(so.SRC['easycard'],d)[0]
  self.assertEqual(r['dateFacts']['release'],day);self.assertEqual(r['date'],'');self.assertIn('NT$498',r['details'][0]);self.assertEqual(len(r['images']),1)
 def test_sina_wrong_author_and_greeting(self):
  d=html.fromstring('<div><a class="post-link" href="/news/detail/123.html"><div class="uname">fan</div><div class="time">2026-12-25</div><div class="post-text">三丽鸥新品上市</div></a><a class="post-link" href="/news/detail/456.html"><div class="uname">HelloKitty_Sanrio官方</div><div class="time">2026-12-25</div><div class="post-text">#三丽鸥Family# 生日快乐</div></a></div>')
  self.assertEqual(so.sina(so.SRC['cn_weibo'],d),[])
 def test_sina_freeplus_specific_facts_and_own_source_only(self):
  r={'sourceId':'cn_weibo','url':'https://www.sina.cn/news/detail/5379261005565356.html','title':'ハローキティ × freeplus（フリープラス）コラボ','details':[]}
  source='Hello Kitty✖芙丽芳丝 联名 好物 氨心净卸'
  so.sina_details(r,source);self.assertIn('クレンジングをテーマ',r['details'][0]);self.assertIn('化粧水・乳液セット',r['details'][1]);self.assertEqual(r['detailSources'][0]['url'],so.FREEPLUS_PREVIEW)
  self.assertNotIn('発売日',''.join(r['details']));self.assertNotIn('価格',''.join(r['details']))
  # No unrelated collaboration could inherit facts from the supplement.
  wrong=dict(r,url='https://www.sina.cn/news/detail/123.html',details=[]);wrong.pop('detailSources',None);so.sina_details(wrong,source);self.assertEqual(wrong['details'],[]);self.assertNotIn('detailSources',wrong)
 def test_sina_actual_campaign_conditions_only(self):
  r={'sourceId':'cn_weibo','title':'上海 Sanrio characters Cafe 冬季限定メニュー','details':[]}
  so.sina_details(r,'Sanrio characters Cafe 冬日约会 购买活动任意餐饮即可获得限定明信片一张 数量有限，赠完即止')
  self.assertIn('対象メニュー購入',r['details'][0])
  wrong={'sourceId':'cn_weibo','title':r['title'],'details':[]};so.sina_details(wrong,'Sanrio characters Cafe 冬日约会 购买活动任意餐饮')
  self.assertEqual(wrong['details'],[])
 def test_toptoy_variant_labels_only(self):
  d={'variants':[{'title':'ONE BOX (RANDOM)','price':9999},{'title':'SET OF 8 BOXES(NON-REPEAT)','price':99999},{'title':'SET OF 99 BOXES(NON-REPEAT)'}]}
  self.assertEqual(so.toptoy_details(d),['公式掲載販売単位：ランダム1箱','重複なしの8箱セットも公式掲載'])
  self.assertEqual(so.toptoy_details({'variants':[{'title':'SET OF 3 BOXES'}]}),[])
 def test_hk_and_huashan_conditions(self):
  t='復古掌上電子遊戲機 7款獨家Sanrio characters 復古掌上電子遊戲機 黑白螢幕 專用掛帶 由2026年12月23日早上7時起至2027年1月1日止 6張電子/實體印花加 $150 隨機換購 2件'
  out=so.hk711_details(t,[]);self.assertEqual(len(out),2);self.assertIn('HK$150',out[1])
  self.assertEqual(so.hk711_details('由2026年12月23日早上7時起至2027年1月1日止',[]),[])
  t='店內消費滿 NT$ 900 即可隨機獲贈 限定三麗鷗角色金屬吊飾 送完為止'
  self.assertIn('NT$900以上',so.huashan_details(t,[])[0]);self.assertEqual(so.huashan_details('店內消費滿 NT$ 900',[]),[])
 def test_giftgate(self):
  d=html.fromstring('<a class="Product-item" href="https://www.sanriogiftgate.com.hk/en/products/test"><div class="boxify-image" style="background-image:url(https://shoplineimg.com/5cc813ba527c4b0001a31e32/abc/400x.jpg?)"></div><div class="title">KUROMI TILE STICKERS</div><span class="price">HK$19.00</span></a>')
  r=so.giftgate(so.SRC['giftgate'],d)[0]
  self.assertTrue(r['listing']);self.assertEqual(r['dateFacts'],{});self.assertIn('HK$19.00',r['details'][1]);self.assertEqual(len(r['images']),1)
  d.set('href','https://www.sanriogiftgate.com.hk/products/test');n=so.giftgate(so.SRC['giftgate'],d)[0]
  self.assertEqual(n['identity'],r['identity']);so.preserve_giftgate_url(n,r);self.assertEqual(n['url'],r['url'])
  d.set('href','https://www.sanriogiftgate.com.hk/products/test-other-variant');v=so.giftgate(so.SRC['giftgate'],d)[0]
  self.assertNotEqual(v['identity'],r['identity']);so.preserve_giftgate_url(v,r);self.assertNotEqual(v['url'],r['url'])
 def test_korean_product_scope(self):
  name='js tomie sanrio characters hoodie[black]'
  listing=html.fromstring(f'<div class="name_wrap"><a class="name" href="/product/detail.html?product_no=4903"><span>상품명</span><span>{name}</span></a><a class="name" href="/product/detail.html?product_no=999"><span>상품명</span><span>not sanrio unrelated</span></a></div>')
  detail=html.fromstring(f'<html><head><meta property="og:type" content="product"/><meta property="og:title" content="{name}"/><meta property="product:productId" content="4903"/><meta property="product:price:amount" content="99000"/><meta property="product:price:currency" content="KRW"/><meta property="og:image" content="https://niceghostclub.cafe24.com/product/example.jpg"/></head><body><div class="detail_swiper"><img src="//niceghostclub.com/web/product/extra/small/photo.jpg"/></div><img src="https://niceghostclub.cafe24.com/product/unrelated.jpg"/></body></html>')
  with patch.object(so,'fetch',return_value=detail):r=so.niceghost(so.SRC['niceghost'],listing)[0]
  self.assertEqual(r['dateFacts'],{});self.assertEqual(r['date'],'');self.assertTrue(r['listing']);self.assertIn('99,000ウォン',r['details'][-1]);self.assertEqual(len(r['images']),2)
  self.assertNotIn('https://niceghostclub.cafe24.com/product/unrelated.jpg',r['images'])
  detail.xpath('//meta[@property="product:productId"]')[0].set('content','0000')
  with patch.object(so,'fetch',return_value=detail):
   with self.assertRaises(ValueError):so.niceghost(so.SRC['niceghost'],listing)
 def test_toytron_exact_image_and_stock(self):
  def card(num,title,price,imageid):
   return f'<div class="item_cont"><div class="item_photo_box"><img src="https://godomall.speedycdn.net/3389a8ce9a60e19be9e9c1359129582d/goods/{imageid}/image/main/photo.jpg"></div><a href="/goods/goods_view.php?goodsNo={num}"><strong class="item_name">{title}</strong></a><strong class="item_price">{price}</strong></div>'
  d=html.fromstring('<div>'+card('1000003939','위드림 마이멜로디&amp;쿠로미 봉제스퀴시 만들기','41,900원','1000003939')+card('999','산리오 다른상품','31,000원','888')+card('111','산리오 품절상품','품절','111')+'</div>')
  rows=so.toytron(so.SRC['toytron'],d);self.assertEqual(len(rows),1);self.assertTrue(rows[0]['listing']);self.assertEqual(rows[0]['dateFacts'],{});self.assertIn('41,900ウォン',rows[0]['details'][-1])
 def test_new_image_host_prefixes(self):
  base='https://niceghostclub.com/'
  urls=['https://niceghostclub.cafe24.com/product/good.jpg','https://niceghostclub.cafe24.com/outside.jpg','https://niceghostclub.com/web/product/extra/small/good.png','https://niceghostclub.com/notice/bad.png','https://godomall.speedycdn.net/wrong/goods/123/image/main/bad.jpg','https://godomall.speedycdn.net/3389a8ce9a60e19be9e9c1359129582d/goods/123/image/main/good.jpg','https://vision-toy.com/Upload/test/good.webp','https://vision-toy.com/other/bad.jpg','https://www.shiern-chiu.com/upload/images/good.jpg','https://www.shiern-chiu.com/upload/bad.jpg']
  self.assertEqual(so.image_urls(base,urls),[urls[i] for i in [0,2,5,6,8]])
 def test_dated_tw_only(self):
  date=so.today().isoformat()
  old=(so.today()-so.dt.timedelta(days=100)).isoformat()
  d=html.fromstring(f'<div><a href="https://www.shiern-chiu.com/news_detail/1" title="SANRIO聯名新品"><time datetime="{date}"/></a><a href="https://www.shiern-chiu.com/news_detail/2" title="SANRIO周邊新品"><time datetime="{old}"/></a></div>')
  detail=html.fromstring(f'<section><header class="news-header"><time datetime="{date}"/><h1>SANRIO聯名新品</h1></header><article itemprop="articleBody"><img src="/upload/images/actual.jpg"/></article></section>')
  with patch.object(so,'fetch',return_value=detail) as fetch:
   rows=so.shiern(so.SRC['shiern'],d)
  self.assertEqual(len(rows),1);self.assertEqual(fetch.call_count,1);self.assertEqual(rows[0]['date'],date);self.assertFalse(rows[0]['dateFacts']);self.assertEqual(len(rows[0]['images']),1)
if __name__=='__main__':unittest.main()
