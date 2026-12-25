import importlib.util,sys,json,unittest
from pathlib import Path
from lxml import html
path=Path(__file__).resolve().parents[1]/'scripts'/'sanrio-overseas.py'
spec=importlib.util.spec_from_file_location('so',path);so=importlib.util.module_from_spec(spec);spec.loader.exec_module(so)
class TestOfficial(unittest.TestCase):
 def test_sources_and_seed(self):
  self.assertEqual(len(so.SOURCES),24)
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
 def test_giftgate(self):
  d=html.fromstring('<a class="Product-item" href="https://www.sanriogiftgate.com.hk/en/products/test"><div class="boxify-image" style="background-image:url(https://shoplineimg.com/5cc813ba527c4b0001a31e32/abc/400x.jpg?)"></div><div class="title">KUROMI TILE STICKERS</div><span class="price">HK$19.00</span></a>')
  r=so.giftgate(so.SRC['giftgate'],d)[0]
  self.assertTrue(r['listing']);self.assertEqual(r['dateFacts'],{});self.assertIn('HK$19.00',r['details'][1]);self.assertEqual(len(r['images']),1)
if __name__=='__main__':unittest.main()
