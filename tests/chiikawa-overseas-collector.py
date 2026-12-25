import importlib.util
import pathlib
import unittest
from lxml import html
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('collector',pathlib.Path(__file__).resolve().parents[1]/'scripts/chiikawa-overseas.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class CollectorTests(unittest.TestCase):
    def src(self,key):return next(x for x in m.SOURCES if x[0]==key)
    def test_verified_account_only_and_publication_is_not_release(self):
        day=m.today().isoformat()
        source=self.src('cn_official')
        doc=html.fromstring(f'''<a class="post-link" href="/news/detail/123.html"><div class="uname">{m.SINA_AUTHORS[source[0]]}</div><div class="time">{day} 12:00</div><div class="post-text">CHIIKAWA 新品上架</div></a><a class="post-link" href="/news/detail/124.html"><div class="uname">普通用户</div><div class="time">{day}</div><div class="post-text">CHIIKAWA 新品上架</div></a>''')
        rows=m.parse_sina(source,doc)
        self.assertEqual(len(rows),1);self.assertEqual(rows[0]['date'],day);self.assertEqual(rows[0]['dateFacts'],{})
    def test_huashan_exact_dates_and_image(self):
        a=m.today();b=a+m.dt.timedelta(days=8)
        doc=html.fromstring(f'<a href="/exhibition/chiikawa"><time>{a.strftime("%Y.%m.%d")} - {b.strftime("%Y.%m.%d")}</time><h3>Chiikawa Clinic 華山快閃店</h3><img src="/_ipx/test/https://files.huashan1914.com/photo.jpg"></a>')
        row=m.parse_huashan(self.src('huashan'),doc)[0]
        self.assertEqual(row['dateFacts'],{'event_start':a.isoformat(),'event_end':b.isoformat()});self.assertEqual(row['images'],['https://files.huashan1914.com/photo.jpg'])
    def test_korean_day_and_failed_feed_preserves_previous(self):
        self.assertEqual(m.as_day('2026년 12월 19일'),'2026-12-19')
        prev=[{'sourceId':'popcon','url':'https://www.popcondplay.com/ip/news/view/1'}]
        with patch.object(m,'fetch',side_effect=ValueError('blocked')):
            status,rows=m.collect(self.src('popcon'),prev)
        self.assertEqual(status['state'],'stale');self.assertEqual(rows,prev)
    def test_dedup_prefers_supported_photo_not_different_source(self):
        a={'identity':'same','date':'2026-12-25','url':'https://official.example/1','images':[]}
        b={'identity':'same','date':'2026-12-24','url':'https://official.example/2','images':['https://official.example/image.jpg']}
        self.assertEqual(m.merge([a,b]),[b])
    def test_distinct_clinic_announcements_have_distinct_labels(self):
        self.assertEqual(m.jp_title('吉伊卡哇诊所 上海站 第二弹预约'), 'ちいかわ診所 上海 第2弾予約案内')
        self.assertEqual(m.jp_title('吉伊卡哇诊所 深圳站 预约'), 'ちいかわ診所 深圳 入場予約案内')
    def test_calbee_gifts_after_hashtag_and_unknown_price(self):
        row={'identity':'CN:calbee-third-gift','sourceId':'calbee','dateFacts':{}}
        m.enrich_sina(row,'CHIIKAWA第三弹 #主题# 天猫超市 首发上线 贺春薯片礼盒 内含7口味10件零食 赠CHIIKAWA零食收纳袋*1 混合口味豌豆脆礼包 2种口味 赠CHIIKAWA贴纸*1')
        text=' '.join(x['text'] for x in row['details'])
        self.assertIn('7味・10点＋収納バッグ1点付き',text)
        self.assertIn('2種の味＋ステッカー1点付き',text)
        self.assertIn('天猫超市',text)
        self.assertFalse(any(x['kind']=='price' for x in row['details']))
        self.assertEqual(row['dateFacts'],{})
    def test_no_price_inferred_from_spending_threshold(self):
        row={'identity':'test','sourceId':'cn_official','dateFacts':{}}
        m.enrich_sina(row,'CHIIKAWA 新品 满100元送礼 赠品价格：20元')
        self.assertFalse(any(x['kind']=='price' for x in row.get('details',[])))
    def test_yz_taiwan_price_not_copied_to_hong_kong(self):
        doc=html.fromstring('<div>LINE事前報名制<div><div><img src="https://yz-store.com/cdn/Chiikawa_Item_List2_A.png" alt="Gal NINETY Mascot Keychain"></div>Gal NINETY Mascot Keychain NT$830（含稅）</div><div><div><img src="https://yz-store.com/cdn/Chiikawa_Item_List2_B.png" alt="Gal Roomwear NINETY Mascot Keychain"></div>Gal Roomwear NINETY Mascot Keychain NT$830（含稅）</div></div>')
        tw={'sourceId':'yz_tw','url':'https://yz-store.com/zh-hant/pages/9090-chiikawa-taiwan','dateFacts':{}}
        hk={'sourceId':'yz_hk','url':'https://yz-store.com/zh-hant/pages/9090-chiikawa','dateFacts':{}}
        m.yz_details(tw,doc,{'入場方式':'全日程事前報名制'});m.yz_details(hk,doc)
        self.assertTrue(any('NT$830' in x['text'] for x in tw['details']))
        self.assertFalse(any(x['kind']=='price' for x in hk['details']))
        self.assertEqual(set(tw['photoRoles'].values()),{'character'})
    def test_release_and_announcement_distinct(self):
        row={'identity':'CN:shanghai-ramen-open','sourceId':'cn_official','dateFacts':{}}
        m.enrich_sina(row,'吉伊卡哇拉面店 正式营业时间：2026年12月23日起 正式营业预约开放时间：2026年12月22日 20:00')
        self.assertEqual(row['dateFacts'],{'event_start':'2026-12-23','reservation':'2026-12-22'})
    def test_non_official_photo_is_rejected(self):
        self.assertEqual(m.photos('https://www.sina.cn/', ['https://www.sina.cn/avatar.jpg','https://evil.example/x.jpg','https://wx1.sinaimg.cn/middle/official.jpg']),['https://wx1.sinaimg.cn/middle/official.jpg'])
    def test_detail_photo_distinguishes_absent_failure_and_retained_exact_photo(self):
        source=self.src('calbee')
        row=m.item(source,'https://www.sina.cn/news/detail/123.html','CHIIKAWA 新品','goods',key='CN:test')
        old={**row,'images':['https://wx1.sinaimg.cn/middle/test.jpg']}
        with patch.object(m,'fetch',return_value=html.fromstring('<article class="article-content"><p>CHIIKAWA 新品</p></article>')):
            empty=m.detail_photo(dict(row),[old])
        self.assertEqual(empty['photoState'],'none')
        self.assertEqual(empty['images'],[])
        with patch.object(m,'fetch',side_effect=ValueError('unavailable')):
            stale=m.detail_photo(dict(row),[old])
            failed=m.detail_photo(dict(row),[{**old,'url':'https://www.sina.cn/news/detail/456.html'}])
        self.assertEqual(stale['photoState'],'stale')
        self.assertEqual(stale['images'],old['images'])
        self.assertEqual(failed['photoState'],'failed')
        self.assertEqual(failed['images'],[])
if __name__=='__main__':unittest.main()
